import crypto from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { userInput, userUpdateInput, type SessionUser } from '@kanakku/shared';
import { all, bad, get, HttpError, insert, notFound, run } from './db';

declare module 'fastify' {
  interface FastifyRequest { user?: SessionUser }
}

const COOKIE = 'kanakku_session';
const SESSION_DAYS = 30;
const MAX_TRIES = 5;
const LOCK_MINUTES = 5;
const nowSql = () => new Date().toLocaleString('sv-SE'); // local "YYYY-MM-DD HH:MM:SS", same as SQLite localtime

// ---------- PIN hashing (scrypt, per-user salt) ----------
export function hashPin(pin: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pin, salt, 32).toString('hex')}`;
}
function checkPin(pin: string, stored: string) {
  const [salt, hash] = stored.split(':');
  const a = Buffer.from(hash, 'hex'), b = crypto.scryptSync(pin, salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- Sessions ----------
const cookieToken = (req: FastifyRequest) =>
  (req.headers.cookie || '').split(';').map(c => c.trim().split('=')).find(([k]) => k === COOKIE)?.[1];

function startSession(reply: FastifyReply, userId: number) {
  const token = crypto.randomBytes(32).toString('hex');
  insert('sessions', { token, user_id: userId });
  reply.header('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DAYS * 86400}`);
}
function sessionUser(req: FastifyRequest): SessionUser | undefined {
  const token = cookieToken(req);
  if (!token) return undefined;
  const u = get(`SELECT u.id, u.name, u.role, s.last_seen FROM sessions s JOIN users u ON u.id=s.user_id
                 WHERE s.token=? AND u.active=1`, token);
  if (!u) return undefined;
  if (Date.parse(u.last_seen.replace(' ', 'T')) < Date.now() - SESSION_DAYS * 864e5) { run('DELETE FROM sessions WHERE token=?', token); return undefined; }
  run('UPDATE sessions SET last_seen=? WHERE token=?', nowSql(), token);
  return { id: u.id, name: u.name, role: u.role };
}

// ---------- What staff may not do ----------
const OWNER_ONLY: [string, RegExp][] = [
  ['*', /^\/api\/(reports|book|cash-counts|loans|loan-payments|users|activity|backups?|restore|integrity)(\/|\?|$)/],
  ['POST', /^\/api\/settings/], ['PUT', /^\/api\/settings/],
  ['POST', /^\/api\/templates/], ['PUT', /^\/api\/templates/], // only the owner designs print templates
  ['POST', /^\/api\/loads\/\d+\/settle/], ['POST', /^\/api\/bills\/\d+\/writeoff/],
  ['DELETE', /^\/api\//], // only the owner deletes
];
const ownerOnly = (method: string, url: string) => OWNER_ONLY.some(([m, re]) => (m === '*' || m === method) && re.test(url));

// ---------- Activity log ----------
const SECRET_KEYS = /pin/i;
function scrub(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Buffer.isBuffer(body)) return null;
  const clean = JSON.stringify(body, (k, v) => (SECRET_KEYS.test(k) ? '••••' : v));
  return clean.length > 1500 ? clean.slice(0, 1500) + '…' : clean;
}
export function logActivity(user: SessionUser | undefined, action: string, entity: string | null, entityId: number | null, path: string, detail: string | null) {
  insert('activity', { user_id: user?.id ?? null, user_name: user?.name ?? null, action, entity, entity_id: entityId, path, detail });
}

export default async function auth(app: FastifyInstance) {
  // Every /api call except sign-in needs a session; some need the owner.
  app.addHook('onRequest', async req => {
    const url = req.url;
    if (!url.startsWith('/api/') || url.startsWith('/api/auth/')) return;
    req.user = sessionUser(req);
    if (!req.user) throw new HttpError(401, 'Please sign in');
    if (req.user.role !== 'owner' && ownerOnly(req.method, url)) throw new HttpError(403, 'Only the owner can do this');
  });

  // Record every successful change: who, what, when.
  app.addHook('onSend', async (req, reply, payload) => {
    if (!['POST', 'PUT', 'DELETE'].includes(req.method) || !req.url.startsWith('/api/') || req.url.startsWith('/api/auth/')) return payload;
    if (reply.statusCode >= 400) return payload;
    const path = req.url.split('?')[0];
    const [, , entity, idPart, sub] = path.split('/');
    let id = Number(idPart) || null;
    if (!id && typeof payload === 'string') { try { id = JSON.parse(payload).id ?? null; } catch { /* not JSON */ } }
    const action = req.method === 'DELETE' ? 'delete' : sub ? sub : req.method === 'POST' ? 'create' : 'update';
    const detail = req.url.startsWith('/api/attachments') ? (req.query as { name?: string }).name ?? null : scrub(req.body);
    logActivity(req.user, action, entity, idPart && Number(idPart) ? Number(idPart) : id, path, detail);
    return payload;
  });

  app.get('/api/auth/status', req => {
    const setup_needed = !get('SELECT id FROM users LIMIT 1');
    return {
      setup_needed,
      user: setup_needed ? null : sessionUser(req) ?? null,
      users: all(`SELECT id, name, role FROM users WHERE active=1 ORDER BY role='owner' DESC, name COLLATE NOCASE`),
    };
  });

  /** First run: create the owner. */
  app.post('/api/auth/setup', (req, reply) => {
    if (get('SELECT id FROM users LIMIT 1')) throw bad('Setup is already done');
    const u = userInput.parse({ ...(req.body as object), role: 'owner' });
    const id = insert('users', { name: u.name!, pin_hash: hashPin(u.pin!), role: 'owner' });
    startSession(reply, id);
    logActivity({ id, name: u.name!, role: 'owner' }, 'setup', 'users', id, '/api/auth/setup', null);
    return { ok: true };
  });

  app.post<{ Body: { user_id?: number; pin?: string } }>('/api/auth/login', (req, reply) => {
    const u = get('SELECT * FROM users WHERE id=? AND active=1', Number(req.body?.user_id));
    if (!u) throw bad('Please choose your name');
    if (u.locked_until && Date.parse(u.locked_until.replace(' ', 'T')) > Date.now()) {
      throw new HttpError(429, `Too many wrong PINs. Try again after ${u.locked_until.slice(11, 16)}`);
    }
    if (!checkPin(String(req.body?.pin ?? ''), u.pin_hash)) {
      const failed = u.failed + 1;
      const lock = failed >= MAX_TRIES ? new Date(Date.now() + LOCK_MINUTES * 60e3).toLocaleString('sv-SE') : null;
      run('UPDATE users SET failed=?, locked_until=? WHERE id=?', lock ? 0 : failed, lock, u.id);
      logActivity({ id: u.id, name: u.name, role: u.role }, 'login_failed', 'users', u.id, '/api/auth/login', null);
      throw new HttpError(401, lock ? `Too many wrong PINs. Locked for ${LOCK_MINUTES} minutes` : `Wrong PIN (${MAX_TRIES - failed} tries left)`);
    }
    run('UPDATE users SET failed=0, locked_until=NULL WHERE id=?', u.id);
    startSession(reply, u.id);
    logActivity({ id: u.id, name: u.name, role: u.role }, 'login', 'users', u.id, '/api/auth/login', null);
    return { ok: true };
  });

  app.post('/api/auth/logout', (req, reply) => {
    const token = cookieToken(req);
    if (token) run('DELETE FROM sessions WHERE token=?', token);
    reply.header('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
    return { ok: true };
  });

  // ---------- Users (owner only, enforced by the hook) ----------
  const owners = () => get(`SELECT COUNT(*) AS n FROM users WHERE role='owner' AND active=1`).n as number;

  app.get('/api/users', () => all('SELECT id, name, role, active, created_at FROM users ORDER BY active DESC, name COLLATE NOCASE'));

  app.post('/api/users', req => {
    const u = userInput.parse(req.body);
    if (get('SELECT id FROM users WHERE name=? COLLATE NOCASE AND active=1', u.name!)) throw bad('A user with this name already exists');
    return { id: insert('users', { name: u.name!, pin_hash: hashPin(u.pin!), role: u.role }) };
  });

  app.put<{ Params: { id: string } }>('/api/users/:id', req => {
    const id = Number(req.params.id);
    const cur = get('SELECT * FROM users WHERE id=?', id);
    if (!cur) throw notFound();
    const u = userUpdateInput.parse(req.body);
    const role = u.role ?? cur.role, active = u.active ?? cur.active;
    // Never leave the shop without an owner who can sign in.
    if (cur.role === 'owner' && cur.active && (role !== 'owner' || !active) && owners() <= 1) throw bad('There must be at least one owner');
    run('UPDATE users SET name=?, role=?, active=? WHERE id=?', u.name ?? cur.name, role, active, id);
    if (u.pin) run('UPDATE users SET pin_hash=?, failed=0, locked_until=NULL WHERE id=?', hashPin(u.pin), id);
    if (!active || u.pin) run('DELETE FROM sessions WHERE user_id=? AND user_id<>?', id, req.user!.id);
    return { id };
  });

  app.get<{ Querystring: { user?: string; from?: string; to?: string; limit?: string } }>('/api/activity', req => {
    const where: string[] = [], p: (string | number)[] = [];
    if (req.query.user) { where.push('user_id=?'); p.push(Number(req.query.user)); }
    if (req.query.from) { where.push('substr(at,1,10)>=?'); p.push(req.query.from); }
    if (req.query.to) { where.push('substr(at,1,10)<=?'); p.push(req.query.to); }
    const limit = Math.min(Number(req.query.limit) || 300, 2000);
    return all(`SELECT * FROM activity ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ${limit}`, ...p);
  });
}

// Apply the hooks above to the whole app, not just this plugin (same as fastify-plugin).
(auth as unknown as Record<symbol, boolean>)[Symbol.for('skip-override')] = true;
