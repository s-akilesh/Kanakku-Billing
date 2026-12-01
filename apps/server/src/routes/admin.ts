import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { SearchHit } from '@kanakku/shared';
import { all, bad, getSetting, notFound, setSetting } from '../db';
import { BACKUP_NAME, backupNow, listBackups, restoreFrom } from '../backup';
import { runIntegrity } from '../integrity';
import { BACKUPS, UPLOADS } from '../paths';

const MAX_RESTORE = 500 * 1024 * 1024;
const LOGO_TYPES: Record<string, string> = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };

export default async function admin(app: FastifyInstance) {
  // ---------- Backups (owner only, enforced in auth) ----------
  app.get('/api/backups', () => listBackups());
  app.post('/api/backups', () => ({ name: path.basename(backupNow('manual')) }));
  app.get<{ Params: { name: string } }>('/api/backups/:name', (req, reply) => {
    if (!BACKUP_NAME.test(req.params.name)) throw notFound();
    const file = path.join(BACKUPS, req.params.name);
    if (!fs.existsSync(file)) throw notFound();
    return reply.header('Content-Type', 'application/octet-stream')
      .header('Content-Disposition', `attachment; filename="kanakku-${req.params.name}"`).send(fs.createReadStream(file));
  });
  app.post<{ Params: { name: string } }>('/api/backups/:name/restore', req => {
    if (!BACKUP_NAME.test(req.params.name)) throw notFound();
    const file = path.join(BACKUPS, req.params.name);
    if (!fs.existsSync(file)) throw notFound();
    // Copy first: the restore itself writes a new safety backup into the same folder.
    const tmp = path.join(BACKUPS, `restoring-${Date.now()}.tmp`);
    fs.copyFileSync(file, tmp);
    try { return { ok: true, safety: restoreFrom(tmp) }; } finally { fs.rmSync(tmp, { force: true }); }
  });

  // Raw uploads: restore file and shop logo.
  app.register(async scope => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'buffer', bodyLimit: MAX_RESTORE }, (_req, body, done) => done(null, body));

    scope.post('/api/restore', req => {
      const raw = req.body as Buffer | undefined;
      if (!raw?.length) throw bad('Choose a backup file');
      const tmp = path.join(BACKUPS, `upload-${Date.now()}.tmp`);
      fs.writeFileSync(tmp, raw);
      try { return { ok: true, safety: restoreFrom(tmp) }; } finally { fs.rmSync(tmp, { force: true }); }
    });

    scope.post('/api/settings/logo', req => {
      const raw = req.body as Buffer | undefined;
      const ext = LOGO_TYPES[String(req.headers['content-type'] || '').split(';')[0].trim()];
      if (!ext) throw bad('Logo must be a PNG, JPG or WEBP image');
      if (!raw?.length || raw.length > 2 * 1024 * 1024) throw bad('Logo must be smaller than 2 MB');
      const old = getSetting('logo_file');
      if (old) fs.rmSync(path.join(UPLOADS, old), { force: true });
      const name = `logo-${Date.now()}${ext}`;
      fs.writeFileSync(path.join(UPLOADS, name), raw);
      setSetting('logo_file', name);
      return { ok: true, logo_file: name };
    });
  });

  app.delete('/api/settings/logo', () => {
    const old = getSetting('logo_file');
    if (old) fs.rmSync(path.join(UPLOADS, old), { force: true });
    setSetting('logo_file', '');
    return { ok: true };
  });

  app.get('/api/logo', (_req, reply) => {
    const name = getSetting('logo_file');
    if (!name || !/^logo-\d+\.(png|jpg|webp)$/.test(name) || !fs.existsSync(path.join(UPLOADS, name))) throw notFound();
    const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[name.split('.').pop() as 'png'];
    return reply.header('Content-Type', type).header('Cache-Control', 'no-cache').send(fs.createReadStream(path.join(UPLOADS, name)));
  });

  /** Data check: every link points at something real and stored totals add up. */
  app.get('/api/integrity', () => runIntegrity());

  // ---------- Search across everything ----------
  app.get<{ Querystring: { q?: string } }>('/api/search', req => {
    const q = (req.query.q || '').trim();
    if (q.length < 2) return [];
    const like = `%${q}%`;
    const hits: SearchHit[] = [];
    for (const p of all(`SELECT id, name, phone, place, role FROM parties WHERE name LIKE ? OR phone LIKE ? OR place LIKE ? ORDER BY name LIMIT 8`, like, like, like)) {
      hits.push({ kind: 'party', id: p.id, title: p.name, sub: [p.role, p.place, p.phone].filter(Boolean).join(' · '), link: `/people/${p.id}` });
    }
    for (const b of all(`SELECT b.id, b.bill_no, b.date, b.total, p.name FROM bills b JOIN parties p ON p.id=b.party_id
                         WHERE b.bill_no LIKE ? OR p.name LIKE ? ORDER BY b.date DESC LIMIT 6`, like, like)) {
      hits.push({ kind: 'bill', id: b.id, title: `${b.bill_no} · ${b.name}`, sub: `${b.date} · ₹${b.total.toLocaleString('en-IN')}`, link: `/bills/${b.id}` });
    }
    for (const u of all(`SELECT u.id, u.purchase_no, u.date, u.total, p.name FROM purchases u JOIN parties p ON p.id=u.party_id
                         WHERE u.purchase_no LIKE ? OR p.name LIKE ? ORDER BY u.date DESC LIMIT 6`, like, like)) {
      hits.push({ kind: 'purchase', id: u.id, title: `${u.purchase_no} · ${u.name}`, sub: `${u.date} · ₹${u.total.toLocaleString('en-IN')}`, link: `/purchases/${u.id}` });
    }
    for (const l of all(`SELECT id, load_no, goods, date, vehicle_no, driver_name FROM loads
                         WHERE load_no LIKE ? OR goods LIKE ? OR vehicle_no LIKE ? OR driver_name LIKE ? ORDER BY date DESC LIMIT 6`, like, like, like, like)) {
      hits.push({ kind: 'load', id: l.id, title: `${l.load_no} · ${l.goods}`, sub: [l.date, l.vehicle_no, l.driver_name].filter(Boolean).join(' · '), link: `/loads/${l.id}` });
    }
    if (req.user?.role === 'owner') {
      for (const n of all(`SELECT n.id, n.loan_no, n.principal, p.name FROM loans n JOIN parties p ON p.id=n.party_id
                           WHERE n.loan_no LIKE ? OR p.name LIKE ? LIMIT 5`, like, like)) {
        hits.push({ kind: 'loan', id: n.id, title: `${n.loan_no} · ${n.name}`, sub: `₹${n.principal.toLocaleString('en-IN')}`, link: `/loans/${n.id}` });
      }
    }
    for (const e of all(`SELECT e.id, e.date, e.type, e.amount, e.purpose, p.name FROM entries e LEFT JOIN parties p ON p.id=e.party_id
                         WHERE e.purpose LIKE ? OR e.notes LIKE ? ORDER BY e.date DESC LIMIT 6`, like, like)) {
      hits.push({ kind: 'entry', id: e.id, title: `${e.purpose}${e.name ? ' · ' + e.name : ''}`, sub: `${e.date} · ₹${e.amount.toLocaleString('en-IN')}`, link: `/entries/${e.id}` });
    }
    return hits;
  });
}
