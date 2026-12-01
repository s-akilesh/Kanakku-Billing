import type { FastifyInstance } from 'fastify';
import { ENTRY_TYPES, entryInput, today, type Entry } from '@kanakku/shared';
import { all, bad, exists, get, insert, notFound, run, update } from '../db';
import { allocate, decorateEntries, deleteAttachments, ENTRY_SELECT } from '../money';

type Id = { Params: { id: string } };
type Q = Record<string, string | undefined>;
const isInt = (v?: string) => !!v && Number.isInteger(Number(v));
const isDate = (v?: string) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');

function entryFields(body: unknown, forceType?: string) {
  const e = entryInput.parse(forceType ? { ...(body as object), type: forceType } : body);
  if (e.party_id != null && !exists('parties', e.party_id)) throw bad('Person not found');
  if (e.load_id != null && !exists('loads', e.load_id)) throw bad('Load not found');
  let against_type: string | null = null, against_id: number | null = null;
  if (e.against) {
    const [k, i] = e.against.split(':');
    // Received money settles an advance or a sale bill; given money can pay a farmer's purchase bill.
    const ok = e.type === 'received' ? k === 'entry' || k === 'bill' : e.type === 'given' && k === 'purchase';
    if (ok && isInt(i)) { against_type = k; against_id = Number(i); }
  }
  // The thing being paid must exist and belong to the same person.
  if (against_type === 'purchase') {
    const p = get('SELECT party_id FROM purchases WHERE id=?', against_id);
    if (!p) throw bad('Purchase bill not found');
    if (p.party_id !== e.party_id) throw bad('That purchase bill belongs to another person');
  }
  if (against_type === 'bill') {
    const b = get('SELECT party_id FROM bills WHERE id=?', against_id);
    if (!b) throw bad('Bill not found');
    if (b.party_id !== e.party_id) throw bad('That bill belongs to another person');
  }
  if (against_type === 'entry') {
    const g = get(`SELECT party_id FROM entries WHERE id=? AND type='given' AND returnable=1`, against_id);
    if (!g) throw bad('That advance / loan was not found');
    if (g.party_id !== e.party_id) throw bad('That advance belongs to another person');
  }
  const returnable = e.type === 'given' && e.returnable !== 0 && against_type !== 'purchase' ? 1 : 0;
  return {
    date: e.date || today(), type: e.type, party_id: e.party_id, load_id: e.load_id, amount: e.amount!,
    purpose: e.purpose, category: e.category, returnable, due_date: returnable ? e.due_date : null,
    against_type, against_id, mode: e.mode, notes: e.notes,
  };
}

export default async function entries(app: FastifyInstance) {
  app.get<{ Querystring: Q }>('/api/entries', req => {
    const q = req.query;
    const where: string[] = [], p: (string | number)[] = [];
    if (q.type && (ENTRY_TYPES as readonly string[]).includes(q.type)) { where.push('e.type=?'); p.push(q.type); }
    if (isInt(q.party)) { where.push('e.party_id=?'); p.push(Number(q.party)); }
    if (isInt(q.load)) { where.push('e.load_id=?'); p.push(Number(q.load)); }
    if (isDate(q.from)) { where.push('e.date>=?'); p.push(q.from!); }
    if (isDate(q.to)) { where.push('e.date<=?'); p.push(q.to!); }
    if (q.q?.trim()) {
      where.push('(p.name LIKE ? OR e.purpose LIKE ? OR e.notes LIKE ? OR e.category LIKE ? OR l.load_no LIKE ?)');
      const s = `%${q.q.trim()}%`; p.push(s, s, s, s, s);
    }
    const limit = Math.min(isInt(q.limit) ? Number(q.limit) : 500, 2000);
    return decorateEntries(all<Entry>(`${ENTRY_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY e.date DESC, e.id DESC LIMIT ${limit}`, ...p));
  });

  app.get<Id>('/api/entries/:id', req => {
    const e = get<Entry>(`${ENTRY_SELECT} WHERE e.id=?`, Number(req.params.id));
    if (!e) throw notFound();
    const [d] = decorateEntries([e]);
    if (d.against_type === 'bill') d.against_label = get('SELECT bill_no FROM bills WHERE id=?', d.against_id)?.bill_no;
    if (d.against_type === 'purchase') d.against_label = get('SELECT purchase_no FROM purchases WHERE id=?', d.against_id)?.purchase_no;
    if (d.against_type === 'entry') d.against_label = get('SELECT COALESCE(purpose, category, date) AS l FROM entries WHERE id=?', d.against_id)?.l;
    d.receipts = d.type === 'given' && d.returnable
      ? all(`SELECT id, date, amount, mode FROM entries WHERE type='received' AND against_type='entry' AND against_id=? ORDER BY date`, d.id) : [];
    return d;
  });

  app.post('/api/entries', req => ({ id: insert('entries', entryFields(req.body)) }));

  app.put<Id>('/api/entries/:id', req => {
    const id = Number(req.params.id);
    const old = get('SELECT type FROM entries WHERE id=?', id);
    if (!old) throw notFound();
    update('entries', id, entryFields(req.body, old.type));
    return { id };
  });

  app.delete<Id>('/api/entries/:id', req => {
    const id = Number(req.params.id);
    const linked = get(`SELECT COUNT(*) AS n FROM entries WHERE type='received' AND against_type='entry' AND against_id=?`, id).n;
    if (linked) throw bad('Money was already received against this. Delete those received entries first.');
    deleteAttachments('entry', id);
    run('DELETE FROM entries WHERE id=?', id);
    return { ok: true };
  });

  app.get<{ Querystring: Q }>('/api/dues', req => {
    let items = allocate().items.filter(i => i.pending > 0.005);
    if (isInt(req.query.party)) items = items.filter(i => i.party_id === Number(req.query.party));
    if (req.query.late === '1') items = items.filter(i => i.overdue);
    const parties = new Map(all('SELECT id, name, phone, place FROM parties').map(p => [p.id as number, p]));
    return items
      .map(i => ({ ...i, party_name: parties.get(i.party_id)?.name, party_phone: parties.get(i.party_id)?.phone, party_place: parties.get(i.party_id)?.place }))
      .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || a.date.localeCompare(b.date));
  });
}
