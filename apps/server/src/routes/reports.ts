import type { FastifyInstance } from 'fastify';
import {
  cashCountInput, computeLoan, daysBetween, rateInput, round2, today, type AgeBuckets, type BillItem, type DueItem, type PL, type Rate,
} from '@kanakku/shared';
import { all, bad, get, insert, run } from '../db';
import { allocate, allocatePayables, decorateBills, decoratePurchases, BILL_SELECT, PURCHASE_SELECT, sum } from '../money';
import { balanceOn, bookBetween } from '../books';

type Q = { Querystring: Record<string, string | undefined> };
const isDate = (v?: string) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const monthStart = () => today().slice(0, 8) + '01';
const dayBefore = (d: string) => new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10);
const range = (q: Record<string, string | undefined>) => {
  const from = isDate(q.from) ? q.from! : monthStart();
  const to = isDate(q.to) ? q.to! : today();
  if (from > to) throw bad('From date is after To date');
  return { from, to };
};

// ---------- Profit & loss for a period ----------
function loansWithPayments() {
  const loans = all('SELECT id, principal, interest_rate, rate_period, date FROM loans');
  const pays = all('SELECT loan_id, date, amount FROM loan_payments');
  return loans.map(l => ({ l, p: pays.filter(x => x.loan_id === l.id) }));
}
/** Interest built up on all loans by the end of a day (paid or not). */
const interestUpTo = (loans: ReturnType<typeof loansWithPayments>, d: string) =>
  loans.reduce((s, { l, p }) => s + (l.date > d ? 0 : computeLoan(l, p.filter(x => x.date <= d), d).interest_total), 0);

function profitAndLoss(from: string, to: string, loans = loansWithPayments()): PL {
  const s = (sql: string) => get(sql, from, to).s as number;
  const sales = s(`SELECT COALESCE(SUM(total),0) AS s FROM bills WHERE date BETWEEN ? AND ?`);
  const bad_debt = s(`SELECT COALESCE(SUM(written_off),0) AS s FROM bills WHERE date BETWEEN ? AND ?`);
  const purchases = s(`SELECT COALESCE(SUM(total),0) AS s FROM purchases WHERE date BETWEEN ? AND ?`)
    // Older direct goods payments that have no purchase bill.
    + s(`SELECT COALESCE(SUM(amount),0) AS s FROM entries WHERE date BETWEEN ? AND ? AND type='given' AND returnable=0
         AND category='goods' AND COALESCE(against_type,'')<>'purchase'`);
  const expenses = s(`SELECT COALESCE(SUM(amount),0) AS s FROM entries WHERE date BETWEEN ? AND ? AND type='spent'`);
  const interest = round2(interestUpTo(loans, to) - interestUpTo(loans, dayBefore(from)));
  return {
    sales: round2(sales), bad_debt: round2(bad_debt), purchases: round2(purchases), expenses: round2(expenses), interest,
    profit: round2(sales - bad_debt - purchases - expenses - interest),
  };
}

function monthsBetween(from: string, to: string) {
  const out: { month: string; from: string; to: string }[] = [];
  let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7));
  while (`${y}-${String(m).padStart(2, '0')}` <= to.slice(0, 7)) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    out.push({ month: key, from: key + '-01' < from ? from : key + '-01', to: last > to ? to : last });
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

function ageing(items: DueItem[]): AgeBuckets {
  const t = today();
  const b: AgeBuckets = { d0_30: 0, d31_60: 0, d61_90: 0, d90: 0, total: 0 };
  for (const i of items.filter(x => x.pending > 0.005)) {
    const days = daysBetween(i.due_date || i.date, t);
    const k = days <= 30 ? 'd0_30' : days <= 60 ? 'd31_60' : days <= 90 ? 'd61_90' : 'd90';
    b[k] = round2(b[k] + i.pending);
    b.total = round2(b.total + i.pending);
  }
  return b;
}

export default async function reports(app: FastifyInstance) {
  // ---------- Cash / bank book ----------
  app.get<Q>('/api/book', req => {
    const { from, to } = range(req.query);
    const book = req.query.book === 'bank' ? 'bank' : req.query.book === 'all' ? 'all' : 'cash';
    return bookBetween(book, from, to);
  });

  app.get('/api/cash-counts', () =>
    all('SELECT * FROM cash_counts ORDER BY date DESC, id DESC LIMIT 60').map(c => {
      const expected = balanceOn('cash', c.date);
      return { ...c, expected, difference: round2(c.counted - expected) };
    }));
  app.post('/api/cash-counts', req => {
    const b = cashCountInput.parse(req.body);
    const date = b.date || today();
    const expected = balanceOn('cash', date);
    const id = insert('cash_counts', { date, counted: b.counted!, note: b.note });
    return { id, expected, difference: round2(b.counted! - expected) };
  });
  app.delete<{ Params: { id: string } }>('/api/cash-counts/:id', req => { run('DELETE FROM cash_counts WHERE id=?', Number(req.params.id)); return { ok: true }; });

  // ---------- Reports ----------
  app.get<Q>('/api/reports', req => {
    const { from, to } = range(req.query);
    const loans = loansWithPayments();
    const bills = decorateBills(all(`${BILL_SELECT} WHERE b.date BETWEEN ? AND ?`, from, to));
    const purchases = decoratePurchases(all(`${PURCHASE_SELECT} WHERE u.date BETWEEN ? AND ?`, from, to));

    // Profit by vegetable: what was sold vs what was bought (before expenses and interest).
    const items = new Map<string, { item: string; bought_qty: number; cost: number; sold_qty: number; sales: number }>();
    const row = (name: string) => {
      const k = (name || '—').trim().toLowerCase();
      if (!items.has(k)) items.set(k, { item: (name || '—').trim(), bought_qty: 0, cost: 0, sold_qty: 0, sales: 0 });
      return items.get(k)!;
    };
    for (const b of bills) for (const i of b.items) { const r = row(i.name); r.sold_qty += i.qty; r.sales += i.amount; }
    for (const p of purchases) {
      // Spread the bill's deductions across its items so cost matches the net payable.
      const factor = p.gross ? p.total / p.gross : 1;
      for (const i of p.items as BillItem[]) { const r = row(i.name); r.bought_qty += i.qty; r.cost += i.amount * factor; }
    }

    const byParty = <T extends { party_id: number; party_name: string }>(list: T[]) => {
      const m = new Map<number, T[]>();
      for (const x of list) m.set(x.party_id, [...(m.get(x.party_id) || []), x]);
      return [...m.values()];
    };

    return {
      from, to,
      pl: profitAndLoss(from, to, loans),
      months: monthsBetween(from, to).map(m => ({ month: m.month, ...profitAndLoss(m.from, m.to, loans) })),
      items: [...items.values()].map(r => ({
        ...r, bought_qty: round2(r.bought_qty), sold_qty: round2(r.sold_qty), cost: round2(r.cost), sales: round2(r.sales),
        avg_buy: r.bought_qty ? round2(r.cost / r.bought_qty) : 0, avg_sell: r.sold_qty ? round2(r.sales / r.sold_qty) : 0,
        margin: round2(r.sales - r.cost),
      })).sort((a, b) => b.sales + b.cost - (a.sales + a.cost)),
      farmers: byParty(purchases).map(ps => {
        const qty = sum(ps.flatMap(p => p.items as BillItem[]), i => i.qty), amount = sum(ps, p => p.total);
        return { party_id: ps[0].party_id, name: ps[0].party_name, bills: ps.length, qty, amount, avg_rate: qty ? round2(amount / qty) : 0,
          paid: sum(ps, p => p.paid || 0), pending: sum(ps, p => p.pending || 0) };
      }).sort((a, b) => b.amount - a.amount),
      buyers: byParty(bills).map(bs => ({
        party_id: bs[0].party_id, name: bs[0].party_name, bills: bs.length, qty: sum(bs.flatMap(b => b.items), i => i.qty),
        amount: sum(bs, b => b.total), paid: sum(bs, b => b.paid || 0), pending: sum(bs, b => b.pending || 0), written_off: sum(bs, b => b.written_off || 0),
      })).sort((a, b) => b.amount - a.amount),
      ageing: { receivable: ageing(allocate().items), payable: ageing(allocatePayables().items) },
      expense_by_category: all<{ category: string; amount: number }>(
        `SELECT COALESCE(category,'other') AS category, ROUND(SUM(amount),2) AS amount FROM entries
         WHERE type='spent' AND date BETWEEN ? AND ? GROUP BY COALESCE(category,'other') ORDER BY amount DESC`, from, to),
      counts: {
        bills: bills.length, purchases: purchases.length,
        loads: get(`SELECT COUNT(*) AS n FROM loads WHERE date BETWEEN ? AND ?`, from, to).n as number,
        buyers: new Set(bills.map(b => b.party_id)).size, farmers: new Set(purchases.map(p => p.party_id)).size,
      },
    };
  });

  // ---------- Market rates ----------
  app.get<Q>('/api/rates', req => {
    const where: string[] = [], p: string[] = [];
    if (req.query.item) { where.push('item=? COLLATE NOCASE'); p.push(req.query.item); }
    return all<Rate>(`SELECT * FROM rates ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY date DESC, id DESC LIMIT 500`, ...p);
  });
  app.get('/api/rates/board', () => {
    const groups = new Map<string, Rate[]>();
    for (const r of all<Rate>('SELECT * FROM rates ORDER BY date, id')) {
      const k = `${r.item.toLowerCase()}|${(r.market || '').toLowerCase()}`;
      groups.set(k, [...(groups.get(k) || []), r]);
    }
    return [...groups.values()].map(list => {
      const latest = list[list.length - 1], previous = list.length > 1 ? list[list.length - 2] : null;
      return {
        item: latest.item, market: latest.market, unit: latest.unit, latest, previous,
        change: previous ? round2(latest.rate - previous.rate) : null,
        history: list.slice(-30).map(r => ({ date: r.date, rate: r.rate })),
      };
    }).sort((a, b) => b.latest.date.localeCompare(a.latest.date) || a.item.localeCompare(b.item));
  });
  app.post('/api/rates', req => {
    const r = rateInput.parse(req.body);
    return { id: insert('rates', { ...r, item: r.item!, rate: r.rate!, date: r.date || today() }) };
  });
  app.delete<{ Params: { id: string } }>('/api/rates/:id', req => { run('DELETE FROM rates WHERE id=?', Number(req.params.id)); return { ok: true }; });
}
