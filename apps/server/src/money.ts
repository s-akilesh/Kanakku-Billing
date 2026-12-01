import fs from 'node:fs';
import path from 'node:path';
import { round2, today, type Bill, type DueItem, type Entry } from '@kanakku/shared';
import { all, run } from './db';
import { UPLOADS } from './paths';

/**
 * Money people must give us: returnable "given" entries + sale bills.
 * Receipts linked to an item pay it first; other receipts pay that person's oldest items.
 */
export function allocate() {
  const raw = [
    ...all(`SELECT 'entry' AS kind, id, party_id, date, due_date, amount, COALESCE(purpose, category) AS label
            FROM entries WHERE type='given' AND returnable=1 AND party_id IS NOT NULL`),
    ...all(`SELECT 'bill' AS kind, id, party_id, date, due_date, total AS amount, bill_no AS label FROM bills`),
  ];
  const items: DueItem[] = raw.map(i => ({ ...i, paid: 0, pending: 0, status: 'pending', overdue: false, days_late: 0 }));
  items.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const byKey = new Map(items.map(i => [`${i.kind}:${i.id}`, i]));
  const pool = new Map<number, number>();
  for (const r of all(`SELECT party_id, amount, against_type, against_id FROM entries
                       WHERE type='received' AND party_id IS NOT NULL ORDER BY date, id`)) {
    let left: number = r.amount;
    const it = r.against_type ? byKey.get(`${r.against_type}:${r.against_id}`) : undefined;
    if (it && it.party_id === r.party_id) {
      const take = Math.min(left, it.amount - it.paid);
      if (take > 0) { it.paid += take; left -= take; }
    }
    if (left > 0.001) pool.set(r.party_id, (pool.get(r.party_id) || 0) + left);
  }
  for (const it of items) {
    const p = pool.get(it.party_id) || 0;
    if (p <= 0) continue;
    const take = Math.min(p, it.amount - it.paid);
    if (take > 0) { it.paid += take; pool.set(it.party_id, p - take); }
  }
  const t = today();
  for (const it of items) {
    it.paid = round2(it.paid);
    it.pending = round2(it.amount - it.paid);
    it.status = it.pending <= 0.005 ? 'collected' : it.paid > 0 ? 'partial' : 'pending';
    it.overdue = !!(it.due_date && it.due_date < t && it.pending > 0.005);
    it.days_late = it.overdue ? Math.round((+new Date(t) - +new Date(it.due_date!)) / 864e5) : 0;
  }
  return { items, byKey };
}

const payOf = (it: DueItem | undefined) =>
  it ? { paid: it.paid, pending: it.pending, status: it.status, overdue: it.overdue, days_late: it.days_late } : {};

export function decorateEntries(rows: Entry[]): Entry[] {
  const { byKey } = allocate();
  return rows.map(e => (e.type === 'given' && e.returnable ? { ...e, ...payOf(byKey.get(`entry:${e.id}`)) } : e));
}
export function decorateBills(rows: Array<Omit<Bill, 'items' | 'charges'> & { items: string; charges: string }>): Bill[] {
  const { byKey } = allocate();
  return rows.map(b => ({
    ...b, items: JSON.parse(b.items || '[]'), charges: JSON.parse(b.charges || '[]'), ...payOf(byKey.get(`bill:${b.id}`)),
  }));
}

export const BALANCE_SQL = `
  COALESCE((SELECT SUM(amount) FROM entries WHERE party_id=p.id AND type='given' AND returnable=1),0)
+ COALESCE((SELECT SUM(total) FROM bills WHERE party_id=p.id),0)
- COALESCE((SELECT SUM(amount) FROM entries WHERE party_id=p.id AND type='received'),0)`;

export const ENTRY_SELECT = `SELECT e.*, p.name AS party_name, p.phone AS party_phone, l.load_no, l.goods AS load_goods,
  (SELECT COUNT(*) FROM attachments a WHERE a.owner_type='entry' AND a.owner_id=e.id) AS files
  FROM entries e LEFT JOIN parties p ON p.id=e.party_id LEFT JOIN loads l ON l.id=e.load_id`;

export const BILL_SELECT = `SELECT b.*, p.name AS party_name, p.phone AS party_phone, p.place AS party_place,
  l.load_no, l.goods AS load_goods, l.vehicle_no
  FROM bills b JOIN parties p ON p.id=b.party_id LEFT JOIN loads l ON l.id=b.load_id`;

export const LOAD_MONEY = `
  COALESCE((SELECT SUM(amount) FROM entries WHERE load_id=l.id AND type='given' AND returnable=0),0) AS purchase,
  COALESCE((SELECT SUM(amount) FROM entries WHERE load_id=l.id AND type='spent'),0) AS expenses,
  COALESCE((SELECT SUM(total) FROM bills WHERE load_id=l.id),0) AS sales`;

export const sum = <T>(arr: T[], f: (x: T) => number) => round2(arr.reduce((s, x) => s + (Number(f(x)) || 0), 0));

export function deleteAttachments(ownerType: string, ownerId: number) {
  for (const a of all('SELECT stored_name FROM attachments WHERE owner_type=? AND owner_id=?', ownerType, ownerId)) {
    fs.rm(path.join(UPLOADS, a.stored_name), { force: true }, () => {});
  }
  run('DELETE FROM attachments WHERE owner_type=? AND owner_id=?', ownerType, ownerId);
}
