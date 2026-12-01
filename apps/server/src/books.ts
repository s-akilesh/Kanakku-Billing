import { bookOf, round2, type Book, type BookRow } from '@kanakku/shared';
import { all, getSetting } from './db';

type Move = Omit<BookRow, 'balance'>;

/** Every movement of real money. Advance adjustments ('adjust') move no cash and are left out. */
export function movements(): Move[] {
  const rows: Move[] = [];
  for (const e of all(`SELECT e.id, e.date, e.type, e.amount, e.mode, e.purpose, e.category, p.name AS party_name
                       FROM entries e LEFT JOIN parties p ON p.id=e.party_id WHERE COALESCE(e.mode,'')<>'adjust'`)) {
    const isIn = e.type === 'received';
    rows.push({ date: e.date, kind: 'entry', id: e.id, book: bookOf(e.mode), text: e.purpose || e.category || e.type,
      party_name: e.party_name, in: isIn ? e.amount : 0, out: isIn ? 0 : e.amount, link: `/entries/${e.id}` });
  }
  for (const l of all(`SELECT n.id, n.date, n.principal, n.mode, n.loan_no, p.name AS party_name FROM loans n JOIN parties p ON p.id=n.party_id`)) {
    rows.push({ date: l.date, kind: 'loan', id: l.id, book: bookOf(l.mode), text: `loan:${l.loan_no}`, party_name: l.party_name,
      in: l.principal, out: 0, link: `/loans/${l.id}` });
  }
  for (const r of all(`SELECT r.id, r.date, r.amount, r.mode, n.id AS loan_id, n.loan_no, p.name AS party_name
                       FROM loan_payments r JOIN loans n ON n.id=r.loan_id JOIN parties p ON p.id=n.party_id`)) {
    rows.push({ date: r.date, kind: 'loan_payment', id: r.id, book: bookOf(r.mode), text: `repay:${r.loan_no}`, party_name: r.party_name,
      in: 0, out: r.amount, link: `/loans/${r.loan_id}` });
  }
  const order = { loan: 0, entry: 1, loan_payment: 2 };
  return rows.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || a.id - b.id);
}

const openingSetting = (book: Book | 'all') =>
  book === 'cash' ? Number(getSetting('opening_cash')) || 0
    : book === 'bank' ? Number(getSetting('opening_bank')) || 0
      : (Number(getSetting('opening_cash')) || 0) + (Number(getSetting('opening_bank')) || 0);

/** Book (cash / bank / both) between two dates with a running balance. */
export function bookBetween(book: Book | 'all', from: string, to: string) {
  const start = getSetting('books_from') || '0000-00-00';
  const moves = movements().filter(m => (book === 'all' || m.book === book) && m.date >= start);
  let bal = openingSetting(book) + moves.filter(m => m.date < from).reduce((s, m) => s + m.in - m.out, 0);
  const opening = round2(bal);
  const rows: BookRow[] = moves.filter(m => m.date >= from && m.date <= to).map(m => ({ ...m, balance: round2((bal += m.in - m.out)) }));
  const money_in = round2(rows.reduce((s, r) => s + r.in, 0));
  const money_out = round2(rows.reduce((s, r) => s + r.out, 0));
  return { book, from, to, opening, money_in, money_out, closing: round2(opening + money_in - money_out), rows };
}

/** Balance at the end of a day. */
export const balanceOn = (book: Book | 'all', date: string) => bookBetween(book, date, date).closing;
