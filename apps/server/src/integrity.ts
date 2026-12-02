import fs from 'node:fs';
import path from 'node:path';
import { round2 } from '@kanakku/shared';
import { all } from './db';
import { UPLOADS } from './paths';

export interface CheckResult { key: string; ok: boolean; problems: number; samples: string[] }

const MAX_SAMPLES = 5;
const check = (key: string, rows: unknown[], fmt: (r: any) => string): CheckResult => // eslint-disable-line @typescript-eslint/no-explicit-any
  ({ key, ok: rows.length === 0, problems: rows.length, samples: rows.slice(0, MAX_SAMPLES).map(fmt) });

const close = (a: number, b: number) => Math.abs(a - b) < 0.01;

/**
 * Checks that every link between tables points at something real and that stored totals add up.
 * Read-only; safe to run any time. Each check lists a few example problems.
 */
export function runIntegrity(): CheckResult[] {
  const out: CheckResult[] = [];

  // ---------- Links (no orphans) ----------
  out.push(check('entry_party', all(`SELECT e.id, e.party_id FROM entries e WHERE e.party_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM parties p WHERE p.id=e.party_id)`),
    r => `entry #${r.id} → missing person #${r.party_id}`));
  out.push(check('entry_load', all(`SELECT e.id, e.load_id FROM entries e WHERE e.load_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM loads l WHERE l.id=e.load_id)`),
    r => `entry #${r.id} → missing load #${r.load_id}`));
  out.push(check('entry_needs_party', all(`SELECT id, type FROM entries WHERE type IN ('given','received') AND party_id IS NULL`),
    r => `${r.type} entry #${r.id} has no person`));
  out.push(check('receipt_against_advance', all(`
    SELECT r.id, r.against_id FROM entries r WHERE r.type='received' AND r.against_type='entry' AND NOT EXISTS (
      SELECT 1 FROM entries g WHERE g.id=r.against_id AND g.type='given' AND g.returnable=1 AND g.party_id=r.party_id)`),
    r => `receipt #${r.id} → advance #${r.against_id} missing or for another person`));
  out.push(check('receipt_against_bill', all(`
    SELECT r.id, r.against_id FROM entries r WHERE r.against_type='bill' AND (r.type<>'received' OR NOT EXISTS (
      SELECT 1 FROM bills b WHERE b.id=r.against_id AND b.party_id=r.party_id))`),
    r => `receipt #${r.id} → bill #${r.against_id} missing or for another person`));
  out.push(check('payment_against_purchase', all(`
    SELECT g.id, g.against_id FROM entries g WHERE g.against_type='purchase' AND (g.type<>'given' OR g.returnable<>0 OR NOT EXISTS (
      SELECT 1 FROM purchases u WHERE u.id=g.against_id AND u.party_id=g.party_id))`),
    r => `payment #${r.id} → purchase #${r.against_id} missing or for another person`));
  out.push(check('adjustment_link', all(`
    SELECT e.id, e.link FROM entries e WHERE e.link LIKE 'purchase:%' AND NOT EXISTS (
      SELECT 1 FROM purchases u WHERE u.id=CAST(substr(e.link,10) AS INTEGER))`),
    r => `advance adjustment #${r.id} → ${r.link} missing`));
  out.push(check('bill_party_load', all(`
    SELECT b.id, b.bill_no FROM bills b WHERE NOT EXISTS (SELECT 1 FROM parties p WHERE p.id=b.party_id)
      OR (b.load_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM loads l WHERE l.id=b.load_id))`),
    r => `bill ${r.bill_no} → missing buyer or load`));
  out.push(check('purchase_party_load', all(`
    SELECT u.id, u.purchase_no FROM purchases u WHERE NOT EXISTS (SELECT 1 FROM parties p WHERE p.id=u.party_id)
      OR (u.load_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM loads l WHERE l.id=u.load_id))`),
    r => `purchase ${r.purchase_no} → missing farmer or load`));
  out.push(check('loan_links', all(`
    SELECT 'loan ' || n.loan_no AS what FROM loans n WHERE NOT EXISTS (SELECT 1 FROM parties p WHERE p.id=n.party_id)
    UNION ALL SELECT 'loan-load ' || a.loan_id || '/' || a.load_id FROM loan_loads a
      WHERE NOT EXISTS (SELECT 1 FROM loans n WHERE n.id=a.loan_id) OR NOT EXISTS (SELECT 1 FROM loads l WHERE l.id=a.load_id)
    UNION ALL SELECT 'repayment #' || r.id FROM loan_payments r WHERE NOT EXISTS (SELECT 1 FROM loans n WHERE n.id=r.loan_id)`),
    r => `${r.what} → missing lender, loan or load`));
  out.push(check('load_updates', all(`SELECT u.id, u.load_id FROM load_updates u WHERE NOT EXISTS (SELECT 1 FROM loads l WHERE l.id=u.load_id)`),
    r => `load update #${r.id} → missing load #${r.load_id}`));
  out.push(check('load_items', all(`
    SELECT 'goods line #' || i.id AS what FROM load_items i WHERE NOT EXISTS (SELECT 1 FROM loads l WHERE l.id=i.load_id)
    UNION ALL SELECT 'load ' || l.load_no || ' has no goods line' FROM loads l WHERE NOT EXISTS (SELECT 1 FROM load_items i WHERE i.load_id=l.id)
    UNION ALL SELECT 'package #' || p.id FROM load_packages p LEFT JOIN load_items i ON i.id=p.item_id WHERE i.id IS NULL OR i.load_id<>p.load_id`),
    r => `${r.what} → not linked properly`));
  out.push(check('package_totals', all(`
    SELECT i.id, i.name, i.quantity, ROUND(SUM(p.weight),3) AS sum FROM load_items i JOIN load_packages p ON p.item_id=i.id
    GROUP BY i.id HAVING ABS(COALESCE(i.quantity,0) - SUM(p.weight)) > 0.01`),
    r => `goods line "${r.name}" says ${r.quantity} but its packages add up to ${r.sum}`));
  out.push(check('load_charges', all(`
    SELECT e.id, e.link FROM entries e WHERE e.link LIKE 'load:%' AND (e.load_id IS NULL OR e.link NOT LIKE 'load:' || e.load_id || ':%')
    UNION ALL SELECT e.id, e.link FROM entries e WHERE e.link LIKE 'loadupdate:%'
      AND NOT EXISTS (SELECT 1 FROM load_updates u WHERE 'loadupdate:' || u.id = e.link AND u.load_id = e.load_id)`),
    r => `expense #${r.id} (${r.link}) → its load / update is missing`));

  const ownerTable: Record<string, string> = { entry: 'entries', load: 'loads', bill: 'bills', party: 'parties', purchase: 'purchases', loan: 'loans' };
  const att = all('SELECT id, owner_type, owner_id, stored_name, file_name FROM attachments');
  out.push(check('attachment_owner', att.filter(a => !ownerTable[a.owner_type] || !all(`SELECT 1 FROM ${ownerTable[a.owner_type]} WHERE id=?`, a.owner_id).length),
    a => `file "${a.file_name}" → missing ${a.owner_type} #${a.owner_id}`));
  out.push(check('attachment_file', att.filter(a => !fs.existsSync(path.join(UPLOADS, a.stored_name))),
    a => `file "${a.file_name}" (#${a.id}) is missing on disk`));

  // ---------- Totals add up ----------
  const bills = all('SELECT id, bill_no, items, charges, discount, total, COALESCE(written_off,0) AS written_off FROM bills');
  out.push(check('bill_totals', bills.filter(b => {
    const items = JSON.parse(b.items || '[]') as { qty: number; rate: number; amount: number }[];
    const charges = JSON.parse(b.charges || '[]') as { amount: number }[];
    const lineOk = items.every(i => close(i.amount, round2(i.qty * i.rate)));
    return !lineOk || !close(b.total, round2(items.reduce((s, i) => s + i.amount, 0) + charges.reduce((s, c) => s + c.amount, 0) - (b.discount || 0)));
  }), b => `bill ${b.bill_no}: items/charges do not add up to ₹${b.total}`));
  const purchases = all('SELECT id, purchase_no, items, deductions, gross, total FROM purchases');
  out.push(check('purchase_totals', purchases.filter(p => {
    const items = JSON.parse(p.items || '[]') as { qty: number; rate: number; amount: number }[];
    const ded = JSON.parse(p.deductions || '[]') as { amount: number }[];
    const gross = round2(items.reduce((s, i) => s + i.amount, 0));
    return !items.every(i => close(i.amount, round2(i.qty * i.rate))) || !close(p.gross, gross) || !close(p.total, round2(gross - ded.reduce((s, d) => s + d.amount, 0)));
  }), p => `purchase ${p.purchase_no}: items/deductions do not add up to ₹${p.total}`));
  out.push(check('bill_overcollected', all(`
    SELECT b.bill_no, b.total, COALESCE(b.written_off,0) AS wo, COALESCE(SUM(r.amount),0) AS got FROM bills b
    LEFT JOIN entries r ON r.type='received' AND r.against_type='bill' AND r.against_id=b.id
    GROUP BY b.id HAVING got + wo > b.total + 0.01`),
    r => `bill ${r.bill_no}: received ₹${r.got} + written off ₹${r.wo} is more than ₹${r.total}`));
  out.push(check('purchase_overpaid', all(`
    SELECT u.purchase_no, u.total, COALESCE(SUM(g.amount),0) AS paid FROM purchases u
    LEFT JOIN entries g ON g.type='given' AND g.against_type='purchase' AND g.against_id=u.id
    GROUP BY u.id HAVING paid > u.total + 0.01`),
    r => `purchase ${r.purchase_no}: paid ₹${r.paid} is more than ₹${r.total}`));
  out.push(check('loan_allocation', all(`
    SELECT n.loan_no, n.principal, SUM(a.amount) AS used FROM loans n JOIN loan_loads a ON a.loan_id=n.id
    GROUP BY n.id HAVING used > n.principal + 0.01`),
    r => `loan ${r.loan_no}: ₹${r.used} given to loads but the loan is ₹${r.principal}`));
  out.push(check('amounts_positive', all(`
    SELECT 'entry #' || id AS what FROM entries WHERE amount <= 0
    UNION ALL SELECT 'repayment #' || id FROM loan_payments WHERE amount <= 0
    UNION ALL SELECT 'loan ' || loan_no FROM loans WHERE principal <= 0
    UNION ALL SELECT 'package #' || id FROM load_packages WHERE weight <= 0`),
    r => `${r.what} has a zero or negative amount`));
  out.push(check('dates_valid', all(`
    SELECT 'entry #' || id AS what, date FROM entries WHERE date NOT GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'
    UNION ALL SELECT 'bill ' || bill_no, date FROM bills WHERE date NOT GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'
    UNION ALL SELECT 'purchase ' || purchase_no, date FROM purchases WHERE date NOT GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'`),
    r => `${r.what} has a bad date "${r.date}"`));

  // ---------- Numbers are unique ----------
  out.push(check('unique_numbers', all(`
    SELECT 'bill ' || bill_no AS what FROM bills GROUP BY bill_no HAVING COUNT(*) > 1
    UNION ALL SELECT 'purchase ' || purchase_no FROM purchases GROUP BY purchase_no HAVING COUNT(*) > 1
    UNION ALL SELECT 'load ' || load_no FROM loads GROUP BY load_no HAVING COUNT(*) > 1
    UNION ALL SELECT 'loan ' || loan_no FROM loans GROUP BY loan_no HAVING COUNT(*) > 1`),
    r => `${r.what} is used more than once`));

  return out;
}
