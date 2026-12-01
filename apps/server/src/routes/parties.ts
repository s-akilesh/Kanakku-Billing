import type { FastifyInstance } from 'fastify';
import { partyInput, type Party } from '@kanakku/shared';
import { all, bad, exists, get, insert, notFound, run, update } from '../db';
import {
  allocate, allocatePayables, BALANCE_SQL, BILL_SELECT, decorateBills, decorateEntries, decorateLoans, decoratePurchases,
  deleteAttachments, ENTRY_SELECT, LOAN_SELECT, PURCHASE_SELECT,
} from '../money';

type Id = { Params: { id: string } };

export default async function parties(app: FastifyInstance) {
  app.get('/api/parties', () => all<Party>(`SELECT p.*, ROUND(${BALANCE_SQL},2) AS balance FROM parties p ORDER BY p.name COLLATE NOCASE`));

  app.post('/api/parties', req => {
    const id = insert('parties', partyInput.parse(req.body));
    return get('SELECT * FROM parties WHERE id=?', id);
  });

  app.get<Id>('/api/parties/:id', req => {
    const p = get<Party>(`SELECT p.*, ROUND(${BALANCE_SQL},2) AS balance FROM parties p WHERE p.id=?`, Number(req.params.id));
    if (!p) throw notFound();
    return {
      ...p,
      entries: decorateEntries(all(`${ENTRY_SELECT} WHERE e.party_id=? ORDER BY e.date, e.id`, p.id)),
      bills: decorateBills(all(`${BILL_SELECT} WHERE b.party_id=? ORDER BY b.date, b.id`, p.id)),
      purchases: decoratePurchases(all(`${PURCHASE_SELECT} WHERE u.party_id=? ORDER BY u.date, u.id`, p.id)),
      loans: decorateLoans(all(`${LOAN_SELECT} WHERE n.party_id=? ORDER BY n.date`, p.id)),
      dues: allocate().items.filter(i => i.party_id === p.id && i.pending > 0.005),
      payables: allocatePayables().items.filter(i => i.party_id === p.id && i.pending > 0.005),
    };
  });

  app.put<Id>('/api/parties/:id', req => {
    const id = Number(req.params.id);
    if (!exists('parties', id)) throw notFound();
    update('parties', id, partyInput.parse(req.body));
    return get('SELECT * FROM parties WHERE id=?', id);
  });

  app.delete<Id>('/api/parties/:id', req => {
    const id = Number(req.params.id);
    const used = get(`SELECT (SELECT COUNT(*) FROM entries WHERE party_id=?) + (SELECT COUNT(*) FROM bills WHERE party_id=?)
      + (SELECT COUNT(*) FROM purchases WHERE party_id=?) + (SELECT COUNT(*) FROM loans WHERE party_id=?) AS n`, id, id, id, id).n;
    if (used) throw bad('This person has money entries, bills, purchases or loans. Delete those first.');
    deleteAttachments('party', id);
    run('DELETE FROM parties WHERE id=?', id);
    return { ok: true };
  });
}
