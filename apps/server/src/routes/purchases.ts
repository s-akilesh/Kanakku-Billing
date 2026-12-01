import type { FastifyInstance } from 'fastify';
import { purchaseInput, round2, today } from '@kanakku/shared';
import { all, bad, exists, get, getSetting, insert, notFound, run, setSetting, tx, update } from '../db';
import { allocate, allocatePayables, decoratePurchases, deleteAttachments, PURCHASE_SELECT, sum } from '../money';

type Id = { Params: { id: string } };

function purchaseFields(body: unknown) {
  const b = purchaseInput.parse(body);
  if (!exists('parties', b.party_id)) throw bad('Please select the farmer');
  if (b.load_id != null && !exists('loads', b.load_id)) throw bad('Load not found');
  const items = b.items.filter(i => i.name || i.qty || i.rate).map(i => ({ ...i, amount: round2(i.qty * i.rate) }));
  if (!items.length) throw bad('Please add at least one item');
  const deductions = b.deductions.filter(d => d.amount);
  const gross = sum(items, i => i.amount);
  const total = round2(gross - sum(deductions, d => d.amount));
  if (total < 0) throw bad('Deductions cannot be more than the goods value');
  return {
    row: {
      date: b.date || today(), party_id: b.party_id!, load_id: b.load_id, due_date: b.due_date,
      items: JSON.stringify(items), deductions: JSON.stringify(deductions), gross, total, notes: b.notes,
    },
    advance: b.advance_adjust, paidNow: b.paid_now, mode: b.mode,
  };
}

export default async function purchases(app: FastifyInstance) {
  app.get<{ Querystring: { q?: string; party?: string } }>('/api/purchases', req => {
    const where: string[] = [], p: (string | number)[] = [];
    if (req.query.party && Number.isInteger(Number(req.query.party))) { where.push('u.party_id=?'); p.push(Number(req.query.party)); }
    if (req.query.q?.trim()) { where.push('(p.name LIKE ? OR u.purchase_no LIKE ?)'); p.push(`%${req.query.q.trim()}%`, `%${req.query.q.trim()}%`); }
    return decoratePurchases(all(`${PURCHASE_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY u.date DESC, u.id DESC LIMIT 1000`, ...p));
  });

  app.get<Id>('/api/purchases/:id', req => {
    const row = get(`${PURCHASE_SELECT} WHERE u.id=?`, Number(req.params.id));
    if (!row) throw notFound();
    const [d] = decoratePurchases([row]);
    d.payments = all(`SELECT id, date, amount, mode FROM entries WHERE type='given' AND against_type='purchase' AND against_id=? ORDER BY date, id`, d.id);
    return d;
  });

  /** Farmer's advances still pending — shown on the purchase form for adjustment. */
  app.get<{ Querystring: { party?: string } }>('/api/advances', req => {
    const party = Number(req.query.party);
    return allocate().items.filter(i => i.kind === 'entry' && i.party_id === party && i.pending > 0.005);
  });

  app.post('/api/purchases', req => tx(() => {
    const { row, advance, paidNow, mode } = purchaseFields(req.body);
    if (advance + paidNow > row.total + 0.005) throw bad('Advance + money paid is more than the bill amount');
    const n = Number(getSetting('next_purchase_no')) || 1;
    const no = getSetting('purchase_prefix') + n;
    const id = insert('purchases', { ...row, purchase_no: no });
    setSetting('next_purchase_no', n + 1);
    const link = `purchase:${id}`;

    if (advance > 0) {
      // Close the farmer's oldest pending advances, then count the same amount as paid on this bill.
      const advances = allocate().items.filter(i => i.kind === 'entry' && i.party_id === row.party_id && i.pending > 0.005);
      const available = sum(advances, i => i.pending);
      if (advance > available + 0.005) throw bad(`Only ₹${available.toLocaleString('en-IN')} advance is pending for this farmer`);
      let left = advance;
      for (const a of advances) {
        if (left <= 0.005) break;
        const take = round2(Math.min(left, a.pending));
        insert('entries', { date: row.date, type: 'received', party_id: row.party_id, amount: take, purpose: `Advance adjusted in ${no}`,
          against_type: 'entry', against_id: a.id, mode: 'adjust', link });
        left = round2(left - take);
      }
      insert('entries', { date: row.date, type: 'given', party_id: row.party_id, load_id: row.load_id, amount: advance, category: 'goods',
        purpose: `Advance adjusted in ${no}`, returnable: 0, against_type: 'purchase', against_id: id, mode: 'adjust', link });
    }
    if (paidNow > 0) {
      insert('entries', { date: row.date, type: 'given', party_id: row.party_id, load_id: row.load_id, amount: paidNow, category: 'goods',
        purpose: `Purchase ${no}`, returnable: 0, against_type: 'purchase', against_id: id, mode: mode || 'cash' });
    }
    return { id };
  }));

  app.put<Id>('/api/purchases/:id', req => {
    const id = Number(req.params.id);
    if (!exists('purchases', id)) throw notFound();
    const { row } = purchaseFields(req.body);
    const paid = get(`SELECT COALESCE(SUM(amount),0) AS s FROM entries WHERE type='given' AND against_type='purchase' AND against_id=?`, id).s;
    if (row.total < paid - 0.005) throw bad(`₹${paid.toLocaleString('en-IN')} is already paid on this bill; the total cannot be less`);
    update('purchases', id, row);
    return { id };
  });

  app.delete<Id>('/api/purchases/:id', req => tx(() => {
    const id = Number(req.params.id);
    const paid = get(`SELECT COUNT(*) AS n FROM entries WHERE type='given' AND against_type='purchase' AND against_id=? AND COALESCE(link,'')<>?`, id, `purchase:${id}`).n;
    if (paid) throw bad('Money was already paid on this purchase. Delete those payments first.');
    run('DELETE FROM entries WHERE link=?', `purchase:${id}`);
    deleteAttachments('purchase', id);
    run('DELETE FROM purchases WHERE id=?', id);
    return { ok: true };
  }));

  /** Who we must pay: pending purchase bills. */
  app.get<{ Querystring: { party?: string; late?: string } }>('/api/payables', req => {
    let items = allocatePayables().items.filter(i => i.pending > 0.005);
    if (req.query.party) items = items.filter(i => i.party_id === Number(req.query.party));
    if (req.query.late === '1') items = items.filter(i => i.overdue);
    const parties = new Map(all('SELECT id, name, phone, place FROM parties').map(p => [p.id as number, p]));
    return items
      .map(i => ({ ...i, party_name: parties.get(i.party_id)?.name, party_phone: parties.get(i.party_id)?.phone, party_place: parties.get(i.party_id)?.place }))
      .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || a.date.localeCompare(b.date));
  });
}

