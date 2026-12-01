import type { FastifyInstance } from 'fastify';
import { loadInput, loadUpdateInput, round2, today, type Load } from '@kanakku/shared';
import { all, exists, get, getSetting, insert, notFound, run, setSetting, tx, update } from '../db';
import { BILL_SELECT, decorateBills, decorateEntries, deleteAttachments, ENTRY_SELECT, LOAD_MONEY, sum } from '../money';

type Id = { Params: { id: string } };
const withProfit = (l: Load) => ({ ...l, profit: round2(l.sales - l.purchase - l.expenses) });

export default async function loads(app: FastifyInstance) {
  app.get<{ Querystring: { active?: string } }>('/api/loads', req =>
    all<Load>(`SELECT l.*, ${LOAD_MONEY} FROM loads l ${req.query.active === '1' ? "WHERE l.status<>'closed'" : ''} ORDER BY l.date DESC, l.id DESC`).map(withProfit));

  app.post('/api/loads', req => tx(() => {
    const f = loadInput.parse(req.body);
    const n = Number(getSetting('next_load_no')) || 1;
    const date = f.date || today();
    const id = insert('loads', { ...f, goods: f.goods!, date, load_no: getSetting('load_prefix') + String(n).padStart(4, '0'), status: 'bought' });
    setSetting('next_load_no', n + 1);
    insert('load_updates', { load_id: id, date, status: 'bought', note: f.notes });
    return { id };
  }));

  app.get<Id>('/api/loads/:id', req => {
    const l = get<Load>(`SELECT l.*, ${LOAD_MONEY} FROM loads l WHERE l.id=?`, Number(req.params.id));
    if (!l) throw notFound();
    const entries = decorateEntries(all(`${ENTRY_SELECT} WHERE e.load_id=? ORDER BY e.date, e.id`, l.id));
    const bills = decorateBills(all(`${BILL_SELECT} WHERE b.load_id=? ORDER BY b.date, b.id`, l.id));
    const byCat: Record<string, number> = {};
    for (const e of entries) if (e.type === 'spent') byCat[e.category || 'other'] = round2((byCat[e.category || 'other'] || 0) + e.amount);
    return {
      ...withProfit(l), collected: sum(bills, b => b.paid || 0), expenses_by_category: byCat, entries, bills,
      updates: all('SELECT * FROM load_updates WHERE load_id=? ORDER BY date, id', l.id),
    };
  });

  app.put<Id>('/api/loads/:id', req => {
    const id = Number(req.params.id);
    if (!exists('loads', id)) throw notFound();
    const f = loadInput.parse(req.body);
    update('loads', id, { ...f, goods: f.goods!, date: f.date || today() });
    return { id };
  });

  app.delete<Id>('/api/loads/:id', req => tx(() => {
    const id = Number(req.params.id);
    run('UPDATE entries SET load_id=NULL WHERE load_id=?', id);
    run('UPDATE bills SET load_id=NULL WHERE load_id=?', id);
    run('DELETE FROM load_updates WHERE load_id=?', id);
    deleteAttachments('load', id);
    run('DELETE FROM loads WHERE id=?', id);
    return { ok: true };
  }));

  app.post<Id>('/api/loads/:id/updates', req => tx(() => {
    const loadId = Number(req.params.id);
    if (!exists('loads', loadId)) throw notFound();
    const u = loadUpdateInput.parse(req.body);
    const id = insert('load_updates', { load_id: loadId, date: u.date || today(), status: u.status, note: u.note, driver_name: u.driver_name, driver_phone: u.driver_phone });
    if (u.status) run('UPDATE loads SET status=? WHERE id=?', u.status, loadId);
    if (u.driver_name) run('UPDATE loads SET driver_name=?, driver_phone=? WHERE id=?', u.driver_name, u.driver_phone, loadId);
    return { id };
  }));

  app.delete<Id>('/api/load-updates/:id', req => { run('DELETE FROM load_updates WHERE id=?', Number(req.params.id)); return { ok: true }; });
}
