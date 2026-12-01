import type { FastifyInstance } from 'fastify';
import { loadInput, loadUpdateInput, round2, settleInput, today, type BillItem, type Load } from '@kanakku/shared';
import { all, bad, exists, get, getSetting, insert, notFound, run, setSetting, tx, update } from '../db';
import {
  BILL_SELECT, decorateBills, decorateEntries, decorateLoans, decoratePurchases, deleteAttachments, ENTRY_SELECT,
  interestByLoad, interestShare, LOAD_MONEY, LOAN_SELECT, PURCHASE_SELECT, sum,
} from '../money';

type Id = { Params: { id: string } };
type Row = Omit<Load, 'interest' | 'profit' | 'settlement'> & { settlement: string | null };

/** Profit = sales − bad debts written off − goods cost − expenses − loan interest. */
function withMoney(l: Row, interest: Map<number, number>): Load {
  const i = interest.get(l.id) || 0;
  return {
    ...l, interest: i, written_off: l.written_off || 0, settlement: l.settlement ? JSON.parse(l.settlement) : null,
    profit: round2(l.sales - (l.written_off || 0) - l.purchase - l.expenses - i),
  };
}
const loadMoney = (id: number) => {
  const l = get<Row>(`SELECT l.*, ${LOAD_MONEY} FROM loads l WHERE l.id=?`, id);
  if (!l) throw notFound();
  return withMoney(l, interestByLoad());
};

export default async function loads(app: FastifyInstance) {
  app.get<{ Querystring: { active?: string } }>('/api/loads', req => {
    const interest = interestByLoad();
    return all<Row>(`SELECT l.*, ${LOAD_MONEY} FROM loads l ${req.query.active === '1' ? "WHERE l.status<>'closed'" : ''} ORDER BY l.date DESC, l.id DESC`)
      .map(l => withMoney(l, interest));
  });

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
    const l = loadMoney(Number(req.params.id));
    const entries = decorateEntries(all(`${ENTRY_SELECT} WHERE e.load_id=? ORDER BY e.date, e.id`, l.id));
    const bills = decorateBills(all(`${BILL_SELECT} WHERE b.load_id=? ORDER BY b.date, b.id`, l.id));
    const purchases = decoratePurchases(all(`${PURCHASE_SELECT} WHERE u.load_id=? ORDER BY u.date, u.id`, l.id));
    const byCat: Record<string, number> = {};
    for (const e of entries) if (e.type === 'spent') byCat[e.category || 'other'] = round2((byCat[e.category || 'other'] || 0) + e.amount);

    // Quantity check: bought (purchase bills) vs sold (sale bills).
    const boughtItems = purchases.flatMap(p => p.items as BillItem[]);
    const soldItems = bills.flatMap(b => b.items);
    const bought = sum(boughtItems, i => i.qty), sold = sum(soldItems, i => i.qty);
    const qty = {
      bought, sold, wastage: bought && sold ? round2(bought - sold) : 0,
      avg_buy: bought ? round2(sum(purchases, p => p.total) / bought) : 0,
      avg_sell: sold ? round2(sum(soldItems, i => i.amount) / sold) : 0,
      unit: l.unit || boughtItems[0]?.unit || soldItems[0]?.unit || '',
    };
    return {
      ...l, entries, bills, purchases, qty, expenses_by_category: byCat,
      collected: sum(bills, b => b.paid || 0), paid_to_farmers: sum(purchases, p => p.paid || 0),
      // Loans that paid for this load, with the part used here and its share of interest.
      loans: decorateLoans(all(`${LOAN_SELECT} WHERE n.id IN (SELECT loan_id FROM loan_loads WHERE load_id=?) ORDER BY n.date`, l.id)).map(n => {
        const allocated = n.allocations.find(a => a.load_id === l.id)?.amount || 0;
        return { ...n, allocated, interest_share: interestShare(n, allocated) };
      }),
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
    // A load holds the trade's profit record: refuse while money records still point at it.
    const used = get(`SELECT (SELECT COUNT(*) FROM entries WHERE load_id=?) + (SELECT COUNT(*) FROM bills WHERE load_id=?)
      + (SELECT COUNT(*) FROM purchases WHERE load_id=?) + (SELECT COUNT(*) FROM loan_loads WHERE load_id=?) AS n`, id, id, id, id).n;
    if (used) throw bad('This load has bills, purchases, money entries or loans. Delete those first.');
    run('UPDATE loans SET load_id=NULL WHERE load_id=?', id);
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

  /** Settle a load: freeze its profit/loss, record partner shares or the loss reason, and close it. */
  app.post<Id>('/api/loads/:id/settle', req => tx(() => {
    const l = loadMoney(Number(req.params.id));
    const s = settleInput.parse(req.body);
    const shares = s.shares.filter(x => x.name && x.percent > 0);
    if (sum(shares, x => x.percent) > 100.001) throw bad('Shares add up to more than 100%');
    if (l.profit < 0 && !s.loss_reason) throw bad('Please choose the reason for the loss');
    const settlement = {
      settled_at: today(), profit: l.profit,
      shares: l.profit > 0 ? shares.map(x => ({ ...x, amount: round2((l.profit * x.percent) / 100) })) : [],
      loss_reason: l.profit < 0 ? s.loss_reason : null, loss_bearer: l.profit < 0 ? s.loss_bearer : null, notes: s.notes,
    };
    run(`UPDATE loads SET status='closed', settled_at=?, settlement=? WHERE id=?`, settlement.settled_at, JSON.stringify(settlement), l.id);
    insert('load_updates', { load_id: l.id, date: today(), status: 'closed', note: `Settled: ${l.profit >= 0 ? 'profit' : 'loss'} ₹${Math.abs(l.profit).toLocaleString('en-IN')}` });
    return { ok: true };
  }));

  app.delete<Id>('/api/loads/:id/settle', req => {
    const id = Number(req.params.id);
    if (!exists('loads', id)) throw notFound();
    run(`UPDATE loads SET settled_at=NULL, settlement=NULL, status='delivered' WHERE id=?`, id);
    return { ok: true };
  });
}
