/**
 * End-to-end money flow through the real API, on a throwaway database.
 * Scenario: one tomato load bought from three farmers at different rates, part paid by a loan,
 * sold to two buyers, one of whom never pays in full.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanakku-test-'));
process.env.BILLING_DATA = dir;
const { buildApp } = await import('../src/app');
const dbModule = await import('../src/db'); // namespace import: `db` is reassigned after a restore
const app = await buildApp({ serveWeb: false });

const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA');
let owner = '';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(method: string, url: string, body?: unknown, cookie = owner): Promise<{ status: number; body: any; cookie: string }> {
  const r = await app.inject({ method: method as 'GET', url, payload: body as object, headers: cookie ? { cookie } : {} });
  const set = r.headers['set-cookie'];
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null, cookie: set ? String(set).split(';')[0] : '' };
}
const ok = async (method: string, url: string, body?: unknown, cookie = owner) => {
  const r = await call(method, url, body, cookie);
  assert.ok(r.status < 300, `${method} ${url} -> ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};

before(async () => {
  const s = await call('GET', '/api/auth/status', undefined, '');
  assert.equal(s.body.setup_needed, true);
  assert.equal((await call('GET', '/api/summary', undefined, '')).status, 401);
  assert.equal((await call('POST', '/api/auth/setup', { name: 'Owner', pin: '12' }, '')).status, 400);
  const r = await call('POST', '/api/auth/setup', { name: 'Owner', pin: '1234' }, '');
  assert.equal(r.status, 200);
  owner = r.cookie;
});
after(async () => {
  await app.close();
  dbModule.db.close(); // Windows will not delete an open database file
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe('tomato load', () => {
  const ids: Record<string, number> = {};
  test('set up people, load, advance and loan', async () => {
    for (const [k, role] of [['A', 'farmer'], ['B', 'farmer'], ['C', 'farmer'], ['X', 'buyer'], ['Y', 'buyer'], ['L', 'lender']]) {
      ids[k] = (await ok('POST', '/api/parties', { name: `Party ${k}`, role })).id;
    }
    ids.load = (await ok('POST', '/api/loads', { goods: 'Tomato', quantity: 2000, unit: 'kg', date: daysAgo(15) })).id;
    await ok('POST', '/api/entries', { type: 'given', party_id: ids.A, amount: 5000, category: 'advance', returnable: 1, date: daysAgo(20) });
    ids.loan = (await ok('POST', '/api/loans', { party_id: ids.L, principal: 40000, interest_rate: 2, rate_period: 'month', date: daysAgo(15), load_id: ids.load })).id;
  });

  test('purchases at different rates, with advance adjustment and deductions', async () => {
    await ok('POST', '/api/purchases', { party_id: ids.A, load_id: ids.load, items: [{ name: 'Tomato', qty: 800, unit: 'kg', rate: 18 }], advance_adjust: 5000, paid_now: 9400 });
    await ok('POST', '/api/purchases', { party_id: ids.B, load_id: ids.load, items: [{ name: 'Tomato', qty: 700, unit: 'kg', rate: 20 }], deductions: [{ label: 'Coolie', amount: 500 }], paid_now: 5000 });
    ids.p3 = (await ok('POST', '/api/purchases', { party_id: ids.C, load_id: ids.load, items: [{ name: 'Tomato', qty: 500, unit: 'kg', rate: 19 }] })).id;
    const tooMuch = await call('POST', '/api/purchases', { party_id: ids.A, items: [{ name: 'T', qty: 1, rate: 100 }], advance_adjust: 50 });
    assert.equal(tooMuch.status, 400, 'advance already used up');
    await ok('POST', '/api/entries', { type: 'given', party_id: ids.C, amount: 2000, against: `purchase:${ids.p3}` });
    const wrong = await call('POST', '/api/entries', { type: 'given', party_id: ids.B, amount: 10, against: `purchase:${ids.p3}` });
    assert.equal(wrong.status, 400, 'cannot pay another farmer\'s bill');
  });

  test('expenses and sales with a bad debt', async () => {
    await ok('POST', '/api/entries', { type: 'spent', load_id: ids.load, amount: 7500, category: 'transport' });
    ids.b1 = (await ok('POST', '/api/bills', { party_id: ids.X, load_id: ids.load, items: [{ name: 'Tomato', qty: 1200, unit: 'kg', rate: 28 }], paid_now: 33600 })).id;
    ids.b2 = (await ok('POST', '/api/bills', { party_id: ids.Y, load_id: ids.load, items: [{ name: 'Tomato', qty: 700, unit: 'kg', rate: 26 }], paid_now: 10000 })).id;
    const wo = await ok('POST', `/api/bills/${ids.b2}/writeoff`, { note: 'Buyer ran away' });
    assert.equal(wo.written_off, 8200);
  });

  test('load profit and loss', async () => {
    const l = await ok('GET', `/api/loads/${ids.load}`);
    assert.equal(l.purchase, 37400);
    assert.equal(l.expenses, 7500);
    assert.equal(l.sales, 51800);
    assert.equal(l.written_off, 8200);
    assert.equal(l.interest, 400);
    assert.equal(l.profit, -1700);
    assert.deepEqual({ ...l.qty, unit: undefined }, { bought: 2000, sold: 1900, wastage: 100, avg_buy: 18.7, avg_sell: 27.26, unit: undefined, loaded: 2000 });
    assert.equal(l.paid_to_farmers, 21400);
  });

  test('who owes whom', async () => {
    const pay = await ok('GET', '/api/payables');
    assert.deepEqual(pay.map((p: { label: string; pending: number }) => [p.label, p.pending]).sort(), [['P-2', 8500], ['P-3', 7500]]);
    assert.deepEqual(await ok('GET', '/api/dues'), []);
    const bal = Object.fromEntries((await ok('GET', '/api/parties')).map((p: { name: string; balance: number }) => [p.name, p.balance]));
    assert.deepEqual(bal, { 'Party A': 0, 'Party B': -8500, 'Party C': -7500, 'Party L': 0, 'Party X': 0, 'Party Y': 0 });
  });

  test('cash book and P&L report', async () => {
    const book = await ok('GET', `/api/book?book=cash&from=${daysAgo(30)}`);
    // In: loan 40000 + bills 33600 + 10000. Out: advance 5000, paid 9400 + 5000 + 2000, transport 7500. Adjustments excluded.
    assert.equal(book.money_in, 83600);
    assert.equal(book.money_out, 28900);
    assert.equal(book.closing, 54700);
    const r = await ok('GET', `/api/reports?from=${daysAgo(30)}`);
    assert.deepEqual(r.pl, { sales: 51800, bad_debt: 8200, purchases: 37400, expenses: 7500, interest: 400, profit: -1700 });
    assert.equal(r.items[0].margin, 51800 - 37400);
    assert.deepEqual(r.expense_by_category, [{ category: 'transport', amount: 7500 }]);
    assert.deepEqual(r.counts, { bills: 2, purchases: 3, loads: 1, buyers: 2, farmers: 3 });
  });

  test('one loan shared by two loads splits interest by amount', async () => {
    const load2 = (await ok('POST', '/api/loads', { goods: 'Onion', date: daysAgo(10) })).id;
    await ok('POST', '/api/loans', { party_id: ids.L, principal: 30000, interest_rate: 3, rate_period: 'month', date: daysAgo(10),
      loads: [{ load_id: ids.load, amount: 20000 }, { load_id: load2, amount: 10000 }] });
    assert.equal((await ok('GET', `/api/loads/${ids.load}`)).interest, 400 + 200);
    assert.equal((await ok('GET', `/api/loads/${load2}`)).interest, 100);
    const over = await call('POST', '/api/loans', { party_id: ids.L, principal: 100, loads: [{ load_id: load2, amount: 150 }] });
    assert.equal(over.status, 400);
  });

  test('a bill cannot be cut below money already received', async () => {
    const r = await call('PUT', `/api/bills/${ids.b1}`, { party_id: ids.X, items: [{ name: 'Tomato', qty: 100, rate: 28 }] });
    assert.equal(r.status, 400);
  });

  test('loan repayment closes the loan', async () => {
    await ok('POST', `/api/loans/${ids.loan}/payments`, { amount: 20000 });
    let loan = await ok('GET', `/api/loans/${ids.loan}`);
    assert.equal(loan.calc.principal_out, 20400);
    await ok('POST', `/api/loans/${ids.loan}/payments`, { amount: 20400 });
    loan = await ok('GET', `/api/loans/${ids.loan}`);
    assert.equal(loan.status, 'closed');
  });

  test('settling a loss needs a reason', async () => {
    assert.equal((await call('POST', `/api/loads/${ids.load}/settle`, {})).status, 400);
    await ok('POST', `/api/loads/${ids.load}/settle`, { loss_reason: 'bad_debt' });
    const l = await ok('GET', `/api/loads/${ids.load}`);
    assert.equal(l.status, 'closed');
    assert.equal(l.settlement.loss_reason, 'bad_debt');
  });
});

describe('users and permissions', () => {
  let staff = '';
  test('staff can work but not see money reports or delete', async () => {
    const id = (await ok('POST', '/api/users', { name: 'Staff', pin: '5678', role: 'staff' })).id;
    const r = await call('POST', '/api/auth/login', { user_id: id, pin: '5678' }, '');
    assert.equal(r.status, 200);
    staff = r.cookie;
    assert.equal((await call('GET', '/api/reports', undefined, staff)).status, 403);
    assert.equal((await call('GET', '/api/loans', undefined, staff)).status, 403);
    assert.equal((await call('GET', '/api/book', undefined, staff)).status, 403);
    assert.equal((await call('PUT', '/api/settings', { business_name: 'x' }, staff)).status, 403);
    assert.equal((await call('DELETE', '/api/parties/1', undefined, staff)).status, 403);
    assert.equal((await call('POST', '/api/entries', { type: 'spent', amount: 50, category: 'toll' }, staff)).status, 200);
    const s = await ok('GET', '/api/summary', undefined, staff);
    assert.equal(s.cash_balance, 0);
    assert.equal(s.loans_due, 0);
  });

  test('changes are logged with who did them', async () => {
    const log = await ok('GET', '/api/activity');
    const mine = log.find((a: { user_name: string; entity: string; action: string }) => a.user_name === 'Staff' && a.entity === 'entries' && a.action === 'create');
    assert.ok(mine, 'staff entry is in the activity log');
    assert.ok(!JSON.stringify(log).includes('5678'), 'PINs are never logged');
  });

  test('five wrong PINs lock the user', async () => {
    const id = (await ok('POST', '/api/users', { name: 'Clumsy', pin: '1111', role: 'staff' })).id;
    for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/auth/login', { user_id: id, pin: '0000' }, '')).status, 401);
    assert.equal((await call('POST', '/api/auth/login', { user_id: id, pin: '1111' }, '')).status, 429);
  });

  test('the last owner cannot be removed', async () => {
    const users = await ok('GET', '/api/users');
    const me = users.find((u: { role: string }) => u.role === 'owner');
    assert.equal((await call('PUT', `/api/users/${me.id}`, { role: 'staff' })).status, 400);
    assert.equal((await call('PUT', `/api/users/${me.id}`, { active: false })).status, 400);
  });

  test('sign out ends the session', async () => {
    await ok('POST', '/api/auth/logout', undefined, staff);
    assert.equal((await call('GET', '/api/summary', undefined, staff)).status, 401);
  });
});

describe('print designs', () => {
  test('starter designs exist with one default per document', async () => {
    const list = await ok('GET', '/api/templates');
    assert.equal(list.length, 4);
    for (const doc of ['sale_bill', 'purchase', 'receipt']) {
      assert.equal(list.filter((x: { doc_type: string; is_default: number }) => x.doc_type === doc && x.is_default).length, 1, doc);
    }
    assert.ok(list.some((x: { paper: string }) => x.paper === 'thermal80'));
  });

  test('owner can create, edit, switch default and delete designs', async () => {
    const id = (await ok('POST', '/api/templates', { name: 'Gold A5', doc_type: 'sale_bill', paper: 'A5', config: { accent: '#b8860b', layout: 'modern' } })).id;
    let t = await ok('GET', `/api/templates/${id}`);
    assert.equal(t.config.accent, '#b8860b');
    assert.equal(t.config.show.logo, true, 'missing switches fall back to defaults');
    assert.equal(t.is_default, 0);
    await ok('PUT', `/api/templates/${id}`, { name: 'Gold A5', doc_type: 'sale_bill', mode: 'html', paper: 'A5', html: '<b>{{doc.no}}</b>', config: t.config });
    await ok('POST', `/api/templates/${id}/default`);
    const sales = (await ok('GET', '/api/templates?doc_type=sale_bill')).filter((x: { is_default: number }) => x.is_default);
    assert.deepEqual(sales.map((x: { id: number }) => x.id), [id]);
    t = await ok('GET', `/api/templates/${id}`);
    assert.equal(t.mode, 'html');
    await ok('DELETE', `/api/templates/${id}`);
    assert.equal((await ok('GET', '/api/templates?doc_type=sale_bill')).filter((x: { is_default: number }) => x.is_default).length, 1, 'a new default is picked');
  });

  test('bad colour and changing the document type are refused', async () => {
    assert.equal((await call('POST', '/api/templates', { name: 'x', doc_type: 'sale_bill', config: { accent: 'red' } })).status, 400);
    const r = (await ok('GET', '/api/templates?doc_type=receipt'))[0];
    assert.equal((await call('PUT', `/api/templates/${r.id}`, { name: 'x', doc_type: 'purchase' })).status, 400);
  });

  test('the last design of a document cannot be deleted', async () => {
    const receipts = await ok('GET', '/api/templates?doc_type=receipt');
    assert.equal(receipts.length, 1);
    assert.equal((await call('DELETE', `/api/templates/${receipts[0].id}`)).status, 400);
  });

  test('staff can print with designs but not change them', async () => {
    const id = (await ok('POST', '/api/users', { name: 'Printer', pin: '2222', role: 'staff' })).id;
    const staff = (await call('POST', '/api/auth/login', { user_id: id, pin: '2222' }, '')).cookie;
    assert.equal((await call('GET', '/api/templates', undefined, staff)).status, 200);
    assert.equal((await call('POST', '/api/templates', { name: 'x', doc_type: 'sale_bill' }, staff)).status, 403);
    const any = (await ok('GET', '/api/templates'))[0];
    assert.equal((await call('PUT', `/api/templates/${any.id}`, { name: 'x', doc_type: any.doc_type }, staff)).status, 403);
  });
});

describe('backup and restore', () => {
  test('restore brings back the saved data and keeps a safety copy', async () => {
    const { name } = await ok('POST', '/api/backups');
    const tmp = (await ok('POST', '/api/parties', { name: 'Added after backup' })).id;
    const r = await ok('POST', `/api/backups/${name}/restore`);
    assert.match(r.safety, /^before-restore-/);
    const names = (await ok('GET', '/api/parties')).map((p: { name: string }) => p.name);
    assert.ok(!names.includes('Added after backup'));
    assert.ok(tmp > 0);
    const list = await ok('GET', '/api/backups');
    assert.ok(list.some((b: { kind: string }) => b.kind === 'before-restore'));
  });

  test('a file that is not a backup is refused and nothing changes', async () => {
    const before = (await ok('GET', '/api/parties')).length;
    const r = await app.inject({ method: 'POST', url: '/api/restore', payload: Buffer.from('hello'), headers: { cookie: owner, 'content-type': 'application/octet-stream' } });
    assert.equal(r.statusCode, 400);
    assert.equal((await ok('GET', '/api/parties')).length, before);
  });

  test('backup names cannot reach outside the backup folder', async () => {
    assert.equal((await call('GET', '/api/backups/..%2F..%2Fbilling.db')).status, 404);
  });
});
