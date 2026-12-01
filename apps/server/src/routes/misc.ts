import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { ATTACHMENT_OWNERS, DEFAULT_SETTINGS, today, type Summary } from '@kanakku/shared';
import { all, bad, db, get, insert, notFound, run, setSetting } from '../db';
import { allocate, allocatePayables, BALANCE_SQL, decorateEntries, decorateLoans, ENTRY_SELECT, LOAN_SELECT, sum } from '../money';
import { BACKUPS, UPLOADS } from '../paths';
import { balanceOn } from '../books';

const MAX_UPLOAD = 20 * 1024 * 1024;
const SAFE_INLINE = /^(image\/(png|jpe?g|gif|webp)|application\/pdf)$/;
type OwnerQ = { Querystring: { owner_type?: string; owner_id?: string; name?: string } };
const validOwner = (q: OwnerQ['Querystring']) =>
  (ATTACHMENT_OWNERS as readonly string[]).includes(q.owner_type || '') && Number.isInteger(Number(q.owner_id)) && !!q.owner_id;

export default async function misc(app: FastifyInstance) {
  // Home screen numbers
  app.get('/api/summary', (req): Summary => {
    const { items } = allocate();
    const month = today().slice(0, 7);
    // Advance adjustments move no cash, so they are left out of the month's money in/out.
    const monthSum = (type: string) => get(`SELECT COALESCE(SUM(amount),0) AS s FROM entries WHERE type=? AND substr(date,1,7)=? AND COALESCE(mode,'')<>'adjust'`, type, month).s;
    const balances = all<{ b: number }>(`SELECT ROUND(${BALANCE_SQL},2) AS b FROM parties p`).map(r => r.b);
    const late = items.filter(i => i.overdue);
    const loans = decorateLoans(all(`${LOAN_SELECT} WHERE n.status='open'`));
    const owner = req.user?.role === 'owner';
    return {
      // Staff don't see the cash box, bank or loans.
      cash_balance: owner ? balanceOn('cash', today()) : 0, bank_balance: owner ? balanceOn('bank', today()) : 0,
      to_pay_farmers: sum(allocatePayables().items, i => i.pending),
      loans_due: owner ? sum(loans, l => l.calc.total_due) : 0, loans_open: owner ? loans.length : 0, loans_late: owner ? loans.filter(l => l.overdue || l.due_soon).length : 0,
      month_purchases: get(`SELECT COALESCE(SUM(total),0) AS s FROM purchases WHERE substr(date,1,7)=?`, month).s,
      // Same total as the To Collect page: every unpaid item (a person's advance is not netted against what we owe them).
      to_collect: sum(items, i => i.pending),
      to_give: sum(balances.filter(b => b < 0), b => -b),
      overdue: sum(late, i => i.pending), overdue_count: late.length,
      month_given: monthSum('given'), month_received: monthSum('received'), month_spent: monthSum('spent'),
      month_sales: get(`SELECT COALESCE(SUM(total),0) AS s FROM bills WHERE substr(date,1,7)=?`, month).s,
      active_loads: get(`SELECT COUNT(*) AS n FROM loads WHERE status<>'closed'`).n,
      recent: decorateEntries(all(`${ENTRY_SELECT} ORDER BY e.id DESC LIMIT 8`)),
    };
  });

  // Settings
  app.get('/api/settings', () => Object.fromEntries(all('SELECT key, value FROM settings').map(r => [r.key, r.value])));
  app.put<{ Body: Record<string, unknown> }>('/api/settings', req => {
    const body = req.body || {};
    for (const k of Object.keys(DEFAULT_SETTINGS)) if (k in body && k !== 'logo_file') setSetting(k, String(body[k] ?? '').trim());
    return { ok: true };
  });

  // Backup: a full copy of the database
  app.get('/api/backup', (_req, reply) => {
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
    const file = path.join(BACKUPS, `billing-${stamp}.db`);
    fs.rmSync(file, { force: true });
    db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    return reply.header('Content-Type', 'application/octet-stream')
      .header('Content-Disposition', `attachment; filename="billing-${stamp}.db"`)
      .send(fs.createReadStream(file));
  });

  // Attachments: own scope so any file type is read as raw bytes
  app.register(async scope => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'buffer', bodyLimit: MAX_UPLOAD }, (_req, body, done) => done(null, body));

    scope.post<OwnerQ>('/api/attachments', req => {
      const q = req.query;
      if (!validOwner(q)) throw bad('Bad owner');
      const raw = req.body as Buffer | undefined;
      if (!raw?.length) throw bad('Empty file');
      const fileName = (q.name?.trim() || 'file').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);
      const ext = (path.extname(fileName).toLowerCase().match(/^\.[a-z0-9]{1,6}$/) || [''])[0];
      const stored = crypto.randomBytes(12).toString('hex') + ext;
      fs.writeFileSync(path.join(UPLOADS, stored), raw);
      const mime = String(req.headers['content-type'] || 'application/octet-stream').split(';')[0].trim();
      return { id: insert('attachments', { owner_type: q.owner_type!, owner_id: Number(q.owner_id), file_name: fileName, stored_name: stored, mime, size: raw.length }) };
    });
  });

  app.get<OwnerQ>('/api/attachments', req => {
    if (!validOwner(req.query)) throw bad('Bad owner');
    return all('SELECT id, file_name, mime, size, created_at FROM attachments WHERE owner_type=? AND owner_id=? ORDER BY id', req.query.owner_type!, Number(req.query.owner_id));
  });

  app.get<{ Params: { id: string } }>('/api/attachments/:id/file', (req, reply) => {
    const a = get('SELECT * FROM attachments WHERE id=?', Number(req.params.id));
    if (!a) throw notFound();
    const inline = SAFE_INLINE.test(a.mime);
    return reply
      .header('Content-Type', inline ? a.mime : 'application/octet-stream')
      .header('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(a.file_name)}`)
      .header('X-Content-Type-Options', 'nosniff')
      .send(fs.createReadStream(path.join(UPLOADS, a.stored_name)));
  });

  app.delete<{ Params: { id: string } }>('/api/attachments/:id', req => {
    const a = get('SELECT * FROM attachments WHERE id=?', Number(req.params.id));
    if (a) { fs.rm(path.join(UPLOADS, a.stored_name), { force: true }, () => {}); run('DELETE FROM attachments WHERE id=?', a.id); }
    return { ok: true };
  });
}
