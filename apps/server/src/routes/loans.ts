import type { FastifyInstance } from 'fastify';
import { loanInput, loanPaymentInput, today } from '@kanakku/shared';
import { all, bad, exists, get, getSetting, insert, notFound, run, setSetting, tx, update } from '../db';
import { decorateLoans, deleteAttachments, LOAN_SELECT } from '../money';

type Id = { Params: { id: string } };

function loanFields(body: unknown) {
  const b = loanInput.parse(body);
  if (!exists('parties', b.party_id)) throw bad('Please select the lender');
  if (b.load_id != null && !exists('loads', b.load_id)) throw bad('Load not found');
  return {
    party_id: b.party_id!, kind: b.kind, principal: b.principal!, interest_rate: b.interest_rate, rate_period: b.rate_period,
    date: b.date || today(), due_date: b.due_date, load_id: b.load_id, mode: b.mode || 'cash', notes: b.notes,
  };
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
    const f = loanFields(req.body);
    const n = Number(getSetting('next_loan_no')) || 1;
    const id = insert('loans', { ...f, loan_no: getSetting('loan_prefix') + n, status: 'open' });
    setSetting('next_loan_no', n + 1);
    return { id };
  }));

  app.put<Id>('/api/loans/:id', req => tx(() => {
    const id = Number(req.params.id);
    if (!exists('loans', id)) throw notFound();
    update('loans', id, loanFields(req.body));
    syncStatus(id);
    return { id };
  }));

  app.delete<Id>('/api/loans/:id', req => tx(() => {
    const id = Number(req.params.id);
    run('DELETE FROM loan_payments WHERE loan_id=?', id);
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
