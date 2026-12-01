import type { FastifyInstance } from 'fastify';
import { billInput, round2, today, writeOffInput } from '@kanakku/shared';
import { all, bad, exists, get, getSetting, insert, notFound, run, setSetting, tx, update } from '../db';
import { allocate, BILL_SELECT, decorateBills, deleteAttachments, sum } from '../money';

type Id = { Params: { id: string } };

function billFields(body: unknown) {
  const b = billInput.parse(body);
  if (!exists('parties', b.party_id)) throw bad('Please select the buyer');
  if (b.load_id != null && !exists('loads', b.load_id)) throw bad('Load not found');
  const items = b.items.filter(i => i.name || i.qty || i.rate).map(i => ({ ...i, amount: round2(i.qty * i.rate) }));
  if (!items.length) throw bad('Please add at least one item');
  const charges = b.charges.filter(c => c.amount);
  const total = round2(sum(items, i => i.amount) + sum(charges, c => c.amount) - b.discount);
  if (total < 0) throw bad('Total cannot be less than 0');
  return {
    row: {
      date: b.date || today(), party_id: b.party_id!, load_id: b.load_id, due_date: b.due_date,
      items: JSON.stringify(items), charges: JSON.stringify(charges), discount: b.discount, total, notes: b.notes,
    },
    paidNow: b.paid_now, mode: b.mode,
  };
}

export default async function bills(app: FastifyInstance) {
  app.get<{ Querystring: { party?: string; q?: string } }>('/api/bills', req => {
    const where: string[] = [], p: (string | number)[] = [];
    if (req.query.party && Number.isInteger(Number(req.query.party))) { where.push('b.party_id=?'); p.push(Number(req.query.party)); }
    if (req.query.q?.trim()) { where.push('(p.name LIKE ? OR b.bill_no LIKE ?)'); p.push(`%${req.query.q.trim()}%`, `%${req.query.q.trim()}%`); }
    return decorateBills(all(`${BILL_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY b.date DESC, b.id DESC LIMIT 1000`, ...p));
  });

  app.get<Id>('/api/bills/:id', req => {
    const b = get(`${BILL_SELECT} WHERE b.id=?`, Number(req.params.id));
    if (!b) throw notFound();
    const [d] = decorateBills([b]);
    d.receipts = all(`SELECT id, date, amount, mode FROM entries WHERE type='received' AND against_type='bill' AND against_id=? ORDER BY date`, d.id);
    return d;
  });

  app.post('/api/bills', req => tx(() => {
    const { row, paidNow, mode } = billFields(req.body);
    const n = Number(getSetting('next_bill_no')) || 1;
    const billNo = getSetting('bill_prefix') + n;
    const id = insert('bills', { ...row, bill_no: billNo });
    setSetting('next_bill_no', n + 1);
    if (paidNow > 0) {
      insert('entries', { date: row.date, type: 'received', party_id: row.party_id, load_id: row.load_id, amount: paidNow,
        purpose: 'Bill ' + billNo, against_type: 'bill', against_id: id, mode: mode || 'cash' });
    }
    return { id };
  }));

  app.put<Id>('/api/bills/:id', req => {
    const id = Number(req.params.id);
    if (!exists('bills', id)) throw notFound();
    const { row } = billFields(req.body);
    // A bill cannot be made smaller than the money already received for it (plus anything written off).
    const taken = get(`SELECT COALESCE(SUM(amount),0) AS s FROM entries WHERE type='received' AND against_type='bill' AND against_id=?`, id).s
      + (get('SELECT COALESCE(written_off,0) AS w FROM bills WHERE id=?', id).w as number);
    if (row.total < taken - 0.005) throw bad(`₹${round2(taken).toLocaleString('en-IN')} is already received / written off on this bill; the total cannot be less`);
    update('bills', id, row);
    return { id };
  });

  /** Bad debt: stop expecting (part of) the balance. amount 0 undoes it; no amount = write off all that is pending. */
  app.post<Id>('/api/bills/:id/writeoff', req => {
    const id = Number(req.params.id);
    const it = allocate().byKey.get(`bill:${id}`);
    if (!it) throw notFound();
    const b = writeOffInput.parse(req.body);
    const max = round2(it.amount - it.paid);
    const amount = b.amount == null ? max : Math.min(b.amount, max);
    run('UPDATE bills SET written_off=?, write_off_note=? WHERE id=?', amount, amount ? b.note : null, id);
    return { ok: true, written_off: amount };
  });

  app.delete<Id>('/api/bills/:id', req => {
    const id = Number(req.params.id);
    const linked = get(`SELECT COUNT(*) AS n FROM entries WHERE type='received' AND against_type='bill' AND against_id=?`, id).n;
    if (linked) throw bad('Money was already received for this bill. Delete those received entries first.');
    deleteAttachments('bill', id);
    run('DELETE FROM bills WHERE id=?', id);
    return { ok: true };
  });
}
