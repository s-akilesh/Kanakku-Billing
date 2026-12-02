import type { FastifyInstance } from 'fastify';
import { loadInput, loadUpdateInput, packageInput, packagesInput, PAY_MODES, round2, settleInput, today, type BillItem, type Load, type LoadItem } from '@kanakku/shared';
import { all, bad, exists, get, getSetting, insert, notFound, run, setSetting, tx, update } from '../db';
import {
  BILL_SELECT, decorateBills, decorateEntries, decorateLoans, decoratePurchases, deleteAttachments, ENTRY_SELECT,
  interestByLoad, interestShare, LOAD_MONEY, LOAN_SELECT, PURCHASE_SELECT, sum,
} from '../money';

type Id = { Params: { id: string } };
type LoadFields = ReturnType<typeof loadInput.parse>;

/** Item quantities come from their packages; the load's goods / quantity summarise its items. */
export function syncLoad(loadId: number) {
  run(`UPDATE load_items SET quantity=(SELECT ROUND(SUM(weight),3) FROM load_packages WHERE item_id=load_items.id)
       WHERE load_id=? AND EXISTS(SELECT 1 FROM load_packages WHERE item_id=load_items.id)`, loadId);
  const items = all<LoadItem>('SELECT * FROM load_items WHERE load_id=? ORDER BY sort, id', loadId);
  const units = new Set(items.map(i => i.unit || 'kg'));
  const one = units.size === 1;
  const qty = one && items.some(i => i.quantity != null) ? round2(sum(items, i => i.quantity || 0)) : null;
  run('UPDATE loads SET goods=?, quantity=?, unit=?, quality=? WHERE id=?',
    items.map(i => i.name).join(', ') || null, qty, one ? [...units][0] : null, items.length === 1 ? items[0].quality : null, loadId);
}

function saveItems(loadId: number, items: LoadFields['items']) {
  const have = new Set(all<{ id: number }>('SELECT id FROM load_items WHERE load_id=?', loadId).map(r => r.id));
  const keep = new Set<number>();
  items.forEach((it, sort) => {
    const row = { name: it.name!, unit: it.unit || 'kg', quality: it.quality, quality_notes: it.quality_notes, quantity: it.quantity, sort };
    if (it.id && have.has(it.id)) { update('load_items', it.id, row); keep.add(it.id); }
    else insert('load_items', { load_id: loadId, ...row });
  });
  for (const id of have) if (!keep.has(id)) { run('DELETE FROM load_packages WHERE item_id=?', id); run('DELETE FROM load_items WHERE id=?', id); }
  syncLoad(loadId);
}

const CHARGES = [
  { key: 'vehicle_rent', kind: 'vehicle', category: 'transport', label: 'Vehicle rent' },
  { key: 'driver_pay', kind: 'driver', category: 'driver', label: 'Driver payment' },
] as const;
const chargeLink = (loadId: number, kind: string) => `load:${loadId}:${kind}`;
const modeOf = (m: string | null) => ((PAY_MODES as readonly string[]).includes(m || '') ? m : 'cash');

/** Vehicle rent and driver pay are real expense entries for the load, so they count in profit and the cash book. */
function saveCharges(loadId: number, f: LoadFields, body: Record<string, unknown>) {
  for (const c of CHARGES) {
    if (!(c.key in body)) continue; // field not sent: leave it as it is
    const link = chargeLink(loadId, c.kind);
    const old = get<{ id: number }>('SELECT id FROM entries WHERE link=?', link);
    const amount = f[c.key];
    if (!amount) { if (old) run('DELETE FROM entries WHERE id=?', old.id); continue; }
    const row = { date: f.sent_date || f.date || today(), type: 'spent', load_id: loadId, amount, category: c.category, purpose: c.label, mode: modeOf(f.charge_mode), link };
    if (old) update('entries', old.id, row); else insert('entries', row);
  }
}

const loadFields = (f: LoadFields) => ({
  date: f.date || today(), loaded_time: f.loaded_time, sent_date: f.sent_date, sent_time: f.sent_time, expected_date: f.expected_date, received_date: f.received_date,
  from_place: f.from_place, to_place: f.to_place, vehicle_no: f.vehicle_no, driver_name: f.driver_name, driver_phone: f.driver_phone, notes: f.notes,
});

function itemOf(id: number) {
  const it = get<LoadItem>('SELECT * FROM load_items WHERE id=?', id);
  if (!it) throw notFound();
  return it;
}
const packageTotals = (itemId: number) =>
  get<{ total: number; total_weight: number }>('SELECT COUNT(*) AS total, ROUND(COALESCE(SUM(weight),0),3) AS total_weight FROM load_packages WHERE item_id=?', itemId);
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
    const fields = loadFields(f);
    const id = insert('loads', { ...fields, load_no: getSetting('load_prefix') + String(n).padStart(4, '0'), status: 'bought' });
    setSetting('next_load_no', n + 1);
    saveItems(id, f.items);
    saveCharges(id, f, req.body as Record<string, unknown>);
    insert('load_updates', { load_id: id, date: fields.date, status: 'bought', note: f.notes });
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
      loaded: l.quantity || 0,
    };
    const charge = (kind: string) => entries.find(e => e.link === chargeLink(l.id, kind));
    return {
      ...l, entries, bills, purchases, qty, expenses_by_category: byCat,
      collected: sum(bills, b => b.paid || 0), paid_to_farmers: sum(purchases, p => p.paid || 0),
      // Loans that paid for this load, with the part used here and its share of interest.
      loans: decorateLoans(all(`${LOAN_SELECT} WHERE n.id IN (SELECT loan_id FROM loan_loads WHERE load_id=?) ORDER BY n.date`, l.id)).map(n => {
        const allocated = n.allocations.find(a => a.load_id === l.id)?.amount || 0;
        return { ...n, allocated, interest_share: interestShare(n, allocated) };
      }),
      updates: all('SELECT * FROM load_updates WHERE load_id=? ORDER BY date, id', l.id),
      items: all(`SELECT i.*, (SELECT COUNT(*) FROM load_packages p WHERE p.item_id=i.id) AS packages FROM load_items i WHERE i.load_id=? ORDER BY i.sort, i.id`, l.id),
      charges: { vehicle_rent: charge('vehicle')?.amount ?? null, driver_pay: charge('driver')?.amount ?? null, mode: (charge('vehicle') || charge('driver'))?.mode ?? null },
    };
  });

  app.put<Id>('/api/loads/:id', req => tx(() => {
    const id = Number(req.params.id);
    if (!exists('loads', id)) throw notFound();
    const f = loadInput.parse(req.body);
    update('loads', id, loadFields(f));
    saveItems(id, f.items);
    saveCharges(id, f, req.body as Record<string, unknown>);
    return { id };
  }));

  app.delete<Id>('/api/loads/:id', req => tx(() => {
    const id = Number(req.params.id);
    // A load holds the trade's profit record: refuse while money records still point at it.
    const used = get(`SELECT (SELECT COUNT(*) FROM entries WHERE load_id=?) + (SELECT COUNT(*) FROM bills WHERE load_id=?)
      + (SELECT COUNT(*) FROM purchases WHERE load_id=?) + (SELECT COUNT(*) FROM loan_loads WHERE load_id=?) AS n`, id, id, id, id).n;
    if (used) throw bad('This load has bills, purchases, money entries or loans. Delete those first.');
    run('UPDATE loans SET load_id=NULL WHERE load_id=?', id);
    run('DELETE FROM load_updates WHERE load_id=?', id);
    run('DELETE FROM load_packages WHERE load_id=?', id);
    run('DELETE FROM load_items WHERE load_id=?', id);
    deleteAttachments('load', id);
    run('DELETE FROM loads WHERE id=?', id);
    return { ok: true };
  }));

  app.post<Id>('/api/loads/:id/updates', req => tx(() => {
    const loadId = Number(req.params.id);
    if (!exists('loads', loadId)) throw notFound();
    const u = loadUpdateInput.parse(req.body);
    const date = u.date || today();
    const id = insert('load_updates', { load_id: loadId, date, status: u.status, note: u.note, driver_name: u.driver_name, driver_phone: u.driver_phone, amount: u.amount });
    if (u.status) run('UPDATE loads SET status=? WHERE id=?', u.status, loadId);
    if (u.status === 'delivered') run('UPDATE loads SET received_date=COALESCE(received_date, ?) WHERE id=?', date, loadId);
    if (u.driver_name) run('UPDATE loads SET driver_name=?, driver_phone=? WHERE id=?', u.driver_name, u.driver_phone, loadId);
    // Paying the new driver is an expense of this load.
    if (u.amount) insert('entries', {
      date, type: 'spent', load_id: loadId, amount: u.amount, category: 'driver_change', mode: modeOf(u.mode), link: `loadupdate:${id}`,
      purpose: u.driver_name ? `Driver change: ${u.driver_name}` : 'Driver change',
    });
    return { id };
  }));

  app.delete<Id>('/api/load-updates/:id', req => tx(() => {
    const id = Number(req.params.id);
    run('DELETE FROM entries WHERE link=?', `loadupdate:${id}`);
    run('DELETE FROM load_updates WHERE id=?', id);
    return { ok: true };
  }));

  // ---------- Packages: each goods line weighed package by package ----------
  app.get<Id & { Querystring: { offset?: string; limit?: string; q?: string } }>('/api/load-items/:id/packages', req => {
    const it = itemOf(Number(req.params.id));
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 1000), offset = Math.max(Number(req.query.offset) || 0, 0);
    const q = req.query.q?.trim();
    const where = q ? 'item_id=? AND (name LIKE ? OR CAST(seq AS TEXT)=?)' : 'item_id=?';
    const args = q ? [it.id, `%${q}%`, q] : [it.id];
    return {
      ...packageTotals(it.id), matches: get(`SELECT COUNT(*) AS n FROM load_packages WHERE ${where}`, ...args).n,
      rows: all(`SELECT id, item_id, seq, name, weight FROM load_packages WHERE ${where} ORDER BY seq DESC LIMIT ${limit} OFFSET ${offset}`, ...args),
    };
  });

  app.post<Id>('/api/load-items/:id/packages', req => tx(() => {
    const it = itemOf(Number(req.params.id));
    const { packages } = packagesInput.parse(req.body);
    let seq = get('SELECT COALESCE(MAX(seq),0) AS n FROM load_packages WHERE item_id=?', it.id).n as number;
    const ids: number[] = [];
    for (const p of packages) { seq++; ids.push(insert('load_packages', { load_id: it.load_id, item_id: it.id, seq, name: p.name || `${it.name} ${seq}`, weight: p.weight! })); }
    syncLoad(it.load_id);
    return { ids, ...packageTotals(it.id) };
  }));

  app.put<Id>('/api/load-packages/:id', req => tx(() => {
    const p = get<{ item_id: number; load_id: number }>('SELECT item_id, load_id FROM load_packages WHERE id=?', Number(req.params.id));
    if (!p) throw notFound();
    const b = packageInput.parse(req.body);
    run('UPDATE load_packages SET name=COALESCE(?, name), weight=? WHERE id=?', b.name, b.weight, Number(req.params.id));
    syncLoad(p.load_id);
    return packageTotals(p.item_id);
  }));

  app.delete<Id>('/api/load-packages/:id', req => tx(() => {
    const p = get<{ item_id: number; load_id: number }>('SELECT item_id, load_id FROM load_packages WHERE id=?', Number(req.params.id));
    if (!p) throw notFound();
    run('DELETE FROM load_packages WHERE id=?', Number(req.params.id));
    run(`UPDATE load_items SET quantity=NULL WHERE id=? AND NOT EXISTS (SELECT 1 FROM load_packages WHERE item_id=?)`, p.item_id, p.item_id);
    syncLoad(p.load_id);
    return packageTotals(p.item_id);
  }));

  app.delete<Id>('/api/load-items/:id/packages', req => tx(() => {
    const it = itemOf(Number(req.params.id));
    run('DELETE FROM load_packages WHERE item_id=?', it.id);
    run('UPDATE load_items SET quantity=NULL WHERE id=?', it.id); // the weight came from the packages, so it is unknown again
    syncLoad(it.load_id);
    return { ok: true };
  }));

  /** All packages of a load as rows for an Excel download. */
  app.get<Id>('/api/loads/:id/packages', req => all(
    `SELECT i.name AS goods, p.seq, p.name, p.weight, i.unit FROM load_packages p JOIN load_items i ON i.id=p.item_id
     WHERE p.load_id=? ORDER BY i.sort, i.id, p.seq`, Number(req.params.id)));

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
