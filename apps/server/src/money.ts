import fs from 'node:fs';
import path from 'node:path';
import { computeLoan, round2, today, type Bill, type DueItem, type Entry, type Loan, type Purchase } from '@kanakku/shared';
import { all, run } from './db';
import { UPLOADS } from './paths';

const finish = (items: DueItem[]) => {
  const t = today();
  for (const it of items) {
    it.paid = round2(it.paid);
    it.pending = round2(Math.max(0, it.amount - it.written_off - it.paid));
    it.status = it.pending > 0.005 ? (it.paid > 0 ? 'partial' : 'pending') : it.written_off > 0 && it.paid < it.amount - 0.005 ? 'written_off' : 'collected';
    it.overdue = !!(it.due_date && it.due_date < t && it.pending > 0.005);
    it.days_late = it.overdue ? Math.round((+new Date(t) - +new Date(it.due_date!)) / 864e5) : 0;
  }
  return items;
};
const blank = (i: Omit<DueItem, 'paid' | 'pending' | 'status' | 'overdue' | 'days_late' | 'written_off'> & { written_off?: number }): DueItem =>
  ({ written_off: 0, ...i, paid: 0, pending: 0, status: 'pending', overdue: false, days_late: 0 });

/**
 * Money people must give us: returnable "given" entries + sale bills (minus any written off).
 * Receipts linked to an item pay it first; other receipts pay that person's oldest items.
 */
export function allocate() {
  const items: DueItem[] = [
    ...all(`SELECT 'entry' AS kind, id, party_id, date, due_date, amount, COALESCE(purpose, category) AS label
            FROM entries WHERE type='given' AND returnable=1 AND party_id IS NOT NULL`),
    ...all(`SELECT 'bill' AS kind, id, party_id, date, due_date, total AS amount, COALESCE(written_off,0) AS written_off, bill_no AS label FROM bills`),
  ].map(blank);
  items.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const byKey = new Map(items.map(i => [`${i.kind}:${i.id}`, i]));
  const room = (i: DueItem) => i.amount - i.written_off - i.paid;
  const pool = new Map<number, number>();
  for (const r of all(`SELECT party_id, amount, against_type, against_id FROM entries
                       WHERE type='received' AND party_id IS NOT NULL ORDER BY date, id`)) {
    let left: number = r.amount;
    const it = r.against_type ? byKey.get(`${r.against_type}:${r.against_id}`) : undefined;
    if (it && it.party_id === r.party_id) {
      const take = Math.min(left, room(it));
      if (take > 0) { it.paid += take; left -= take; }
    }
    if (left > 0.001) pool.set(r.party_id, (pool.get(r.party_id) || 0) + left);
  }
  for (const it of items) {
    const p = pool.get(it.party_id) || 0;
    if (p <= 0) continue;
    const take = Math.min(p, room(it));
    if (take > 0) { it.paid += take; pool.set(it.party_id, p - take); }
  }
  return { items: finish(items), byKey };
}

/** Money we must pay farmers: purchase bills, paid by "given" entries linked to them. */
export function allocatePayables() {
  const items: DueItem[] = all(`SELECT 'purchase' AS kind, id, party_id, date, due_date, total AS amount, purchase_no AS label FROM purchases`).map(blank);
  items.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const byKey = new Map(items.map(i => [`purchase:${i.id}`, i]));
  for (const p of all(`SELECT against_id, amount FROM entries WHERE type='given' AND against_type='purchase'`)) {
    const it = byKey.get(`purchase:${p.against_id}`);
    if (it) it.paid += p.amount;
  }
  return { items: finish(items), byKey };
}

const payOf = (it: DueItem | undefined) =>
  it ? { paid: it.paid, pending: it.pending, status: it.status, overdue: it.overdue, days_late: it.days_late } : {};

export function decorateEntries(rows: Entry[]): Entry[] {
  const { byKey } = allocate();
  return rows.map(e => (e.type === 'given' && e.returnable ? { ...e, ...payOf(byKey.get(`entry:${e.id}`)) } : e));
}
type Json<T, K extends keyof T> = Omit<T, K> & Record<K, string>;
export function decorateBills(rows: Json<Bill, 'items' | 'charges'>[]): Bill[] {
  const { byKey } = allocate();
  return rows.map(b => ({
    ...b, written_off: b.written_off || 0, items: JSON.parse(b.items || '[]'), charges: JSON.parse(b.charges || '[]'), ...payOf(byKey.get(`bill:${b.id}`)),
  }));
}
export function decoratePurchases(rows: Json<Purchase, 'items' | 'deductions'>[]): Purchase[] {
  const { byKey } = allocatePayables();
  return rows.map(p => ({ ...p, items: JSON.parse(p.items || '[]'), deductions: JSON.parse(p.deductions || '[]'), ...payOf(byKey.get(`purchase:${p.id}`)) }));
}

// ---------- Loans ----------
export const LOAN_SELECT = `SELECT n.*, p.name AS party_name, p.phone AS party_phone, l.load_no, l.goods AS load_goods
  FROM loans n JOIN parties p ON p.id=n.party_id LEFT JOIN loads l ON l.id=n.load_id`;

export function decorateLoans(rows: Omit<Loan, 'calc' | 'overdue' | 'due_soon' | 'allocations'>[]): Loan[] {
  if (!rows.length) return [];
  const ids = rows.map(r => r.id), marks = ids.map(() => '?').join(',');
  const pays = all(`SELECT loan_id, date, amount FROM loan_payments WHERE loan_id IN (${marks})`, ...ids);
  const allocs = all(`SELECT a.loan_id, a.load_id, a.amount, l.load_no, l.goods FROM loan_loads a JOIN loads l ON l.id=a.load_id
                      WHERE a.loan_id IN (${marks}) ORDER BY l.date, l.id`, ...ids);
  const t = today();
  const soon = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA');
  return rows.map(r => {
    const calc = computeLoan(r, pays.filter(p => p.loan_id === r.id), t);
    const open = r.status === 'open' && calc.total_due > 0.005;
    return {
      ...r, calc, overdue: open && !!r.due_date && r.due_date < t, due_soon: open && !!r.due_date && r.due_date >= t && r.due_date <= soon,
      allocations: allocs.filter(a => a.loan_id === r.id).map(({ loan_id: _x, ...a }) => a),
    };
  });
}
/** Share of a loan's interest that belongs to a load: by the amount that load used. */
export const interestShare = (l: Loan, amount: number) => (l.principal ? round2((l.calc.interest_total * amount) / l.principal) : 0);

/** Interest (paid + still due) charged to each load, split by how much of each loan it used. */
export function interestByLoad(): Map<number, number> {
  const m = new Map<number, number>();
  for (const l of decorateLoans(all(`${LOAN_SELECT} WHERE n.id IN (SELECT loan_id FROM loan_loads)`))) {
    for (const a of l.allocations) m.set(a.load_id, round2((m.get(a.load_id) || 0) + interestShare(l, a.amount)));
  }
  return m;
}

// ---------- SQL fragments ----------
/** Positive = they owe us; negative = we owe them. */
export const BALANCE_SQL = `
  COALESCE((SELECT SUM(amount) FROM entries WHERE party_id=p.id AND type='given' AND (returnable=1 OR against_type='purchase')),0)
+ COALESCE((SELECT SUM(total - COALESCE(written_off,0)) FROM bills WHERE party_id=p.id),0)
- COALESCE((SELECT SUM(amount) FROM entries WHERE party_id=p.id AND type='received'),0)
- COALESCE((SELECT SUM(total) FROM purchases WHERE party_id=p.id),0)`;

export const ENTRY_SELECT = `SELECT e.*, p.name AS party_name, p.phone AS party_phone, l.load_no, l.goods AS load_goods,
  (SELECT COUNT(*) FROM attachments a WHERE a.owner_type='entry' AND a.owner_id=e.id) AS files
  FROM entries e LEFT JOIN parties p ON p.id=e.party_id LEFT JOIN loads l ON l.id=e.load_id`;

export const BILL_SELECT = `SELECT b.*, p.name AS party_name, p.phone AS party_phone, p.place AS party_place,
  l.load_no, l.goods AS load_goods, l.vehicle_no
  FROM bills b JOIN parties p ON p.id=b.party_id LEFT JOIN loads l ON l.id=b.load_id`;

export const PURCHASE_SELECT = `SELECT u.*, p.name AS party_name, p.phone AS party_phone, p.place AS party_place,
  l.load_no, l.goods AS load_goods
  FROM purchases u JOIN parties p ON p.id=u.party_id LEFT JOIN loads l ON l.id=u.load_id`;

/** Goods cost = purchase bills + direct goods payments not tied to a purchase bill (older entries). */
export const LOAD_MONEY = `
  COALESCE((SELECT SUM(total) FROM purchases WHERE load_id=l.id),0)
  + COALESCE((SELECT SUM(amount) FROM entries WHERE load_id=l.id AND type='given' AND returnable=0 AND COALESCE(against_type,'')<>'purchase'),0) AS purchase,
  COALESCE((SELECT SUM(amount) FROM entries WHERE load_id=l.id AND type='spent'),0) AS expenses,
  COALESCE((SELECT SUM(total) FROM bills WHERE load_id=l.id),0) AS sales,
  COALESCE((SELECT SUM(written_off) FROM bills WHERE load_id=l.id),0) AS written_off`;

export const sum = <T>(arr: T[], f: (x: T) => number) => round2(arr.reduce((s, x) => s + (Number(f(x)) || 0), 0));

export function deleteAttachments(ownerType: string, ownerId: number) {
  for (const a of all('SELECT stored_name FROM attachments WHERE owner_type=? AND owner_id=?', ownerType, ownerId)) {
    fs.rm(path.join(UPLOADS, a.stored_name), { force: true }, () => {});
  }
  run('DELETE FROM attachments WHERE owner_type=? AND owner_id=?', ownerType, ownerId);
}
