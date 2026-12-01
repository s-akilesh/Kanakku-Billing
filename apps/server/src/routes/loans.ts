import type { FastifyInstance } from 'fastify';
import { loanInput, loanPaymentInput, today } from '@kanakku/shared';
import { all, bad, exists, get, getSetting, insert, notFound, run, setSetting, tx, update } from '../db';
import { decorateLoans, deleteAttachments, LOAN_SELECT, sum } from '../money';

type Id = { Params: { id: string } };

function loanFields(body: unknown) {
  const b = loanInput.parse(body);
  if (!exists('parties', b.party_id)) throw bad('Please select the lender');
  // Loads the money paid for. Older clients send a single load_id: that load used the whole loan.
  let loads = b.loads.filter(x => x.load_id != null && x.amount > 0) as { load_id: number; amount: number }[];
  if (!loads.length && b.load_id != null) loads = [{ load_id: b.load_id, amount: b.principal! }];
  const seen = new Set<number>();
  for (const x of loads) {
    if (!exists('loads', x.load_id)) throw bad('Load not found');
    if (seen.has(x.load_id)) throw bad('The same load is added twice');
    seen.add(x.load_id);
  }
  if (sum(loads, x => x.amount) > b.principal! + 0.005) throw bad('Amounts for loads add up to more than the loan');
  return {
    row: {
      party_id: b.party_id!, kind: b.kind, principal: b.principal!, interest_rate: b.interest_rate, rate_period: b.rate_period,
      date: b.date || today(), due_date: b.due_date, load_id: loads[0]?.load_id ?? null, mode: b.mode || 'cash', notes: b.notes,
    },
    loads,
  };
}
function saveLoads(loanId: number, loads: { load_id: number; amount: number }[]) {
  run('DELETE FROM loan_loads WHERE loan_id=?', loanId);
  for (const x of loads) insert('loan_loads', { loan_id: loanId, load_id: x.load_id, amount: x.amount });
}
const loanById = (id: number) => {
  const row = get(`${LOAN_SELECT} WHERE n.id=?`, id);
  if (!row) throw notFound();
  return { ...decorateLoans([row])[0], payments: all('SELECT * FROM loan_payments WHERE loan_id=? ORDER BY date, id', id) };
};
/** Close a loan automatically once nothing is due; reopen if a payment is removed. */
function syncStatus(id: number) {
  const row = get(`${LOAN_SELECT} WHERE n.id=?`, id);
  if (!row) return;
  const l = decorateLoans([row])[0];
  run('UPDATE loans SET status=? WHERE id=?', l.calc.total_due <= 0.005 ? 'closed' : 'open', id);
}

export default async function loans(app: FastifyInstance) {
  app.get<{ Querystring: { status?: string; party?: string } }>('/api/loans', req => {
    const where: string[] = [], p: (string | number)[] = [];
    if (req.query.status === 'open') where.push(`n.status='open'`);
    if (req.query.party) { where.push('n.party_id=?'); p.push(Number(req.query.party)); }
    return decorateLoans(all(`${LOAN_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY n.status DESC, n.date DESC, n.id DESC`, ...p));
  });

  app.get<Id>('/api/loans/:id', req => loanById(Number(req.params.id)));

  app.post('/api/loans', req => tx(() => {
    const { row, loads } = loanFields(req.body);
    const n = Number(getSetting('next_loan_no')) || 1;
    const id = insert('loans', { ...row, loan_no: getSetting('loan_prefix') + n, status: 'open' });
    setSetting('next_loan_no', n + 1);
    saveLoads(id, loads);
    return { id };
  }));

  app.put<Id>('/api/loans/:id', req => tx(() => {
    const id = Number(req.params.id);
    if (!exists('loans', id)) throw notFound();
    const { row, loads } = loanFields(req.body);
    update('loans', id, row);
    saveLoads(id, loads);
    syncStatus(id);
    return { id };
  }));

  app.delete<Id>('/api/loans/:id', req => tx(() => {
    const id = Number(req.params.id);
    // Repayments are part of the cash / bank book, so they must be removed one by one first.
    if (get('SELECT COUNT(*) AS n FROM loan_payments WHERE loan_id=?', id).n) throw bad('This loan has repayments. Delete those first.');
    run('DELETE FROM loan_loads WHERE loan_id=?', id);
    deleteAttachments('loan', id);
    run('DELETE FROM loans WHERE id=?', id);
    return { ok: true };
  }));

  app.post<Id>('/api/loans/:id/payments', req => tx(() => {
    const id = Number(req.params.id);
    if (!exists('loans', id)) throw notFound();
    const b = loanPaymentInput.parse(req.body);
    const pid = insert('loan_payments', { loan_id: id, date: b.date || today(), amount: b.amount!, mode: b.mode, notes: b.notes });
    syncStatus(id);
    return { id: pid };
  }));

  app.delete<Id>('/api/loan-payments/:id', req => tx(() => {
    const p = get('SELECT loan_id FROM loan_payments WHERE id=?', Number(req.params.id));
    if (!p) throw notFound();
    run('DELETE FROM loan_payments WHERE id=?', Number(req.params.id));
    syncStatus(p.loan_id);
    return { ok: true };
  }));
}
