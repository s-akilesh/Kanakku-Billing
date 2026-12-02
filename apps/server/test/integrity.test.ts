/**
 * Whole-application stress test: drive every feature through the API (adds, edits, deletes, staff work,
 * backup/restore), then prove that every table still links up and every total agrees across screens.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanakku-integrity-'));
process.env.BILLING_DATA = dir;
const { buildApp } = await import('../src/app');
const dbModule = await import('../src/db');
const app = await buildApp({ serveWeb: false });

const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA');
let owner = '';
let staff = '';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
async function call(method: string, url: string, body?: unknown, cookie = owner, raw?: { data: Buffer; type: string }): Promise<{ status: number; body: Any; cookie: string }> {
  const r = await app.inject({
    method: method as 'GET', url, payload: raw ? raw.data : (body as object),
    headers: { ...(cookie ? { cookie } : {}), ...(raw ? { 'content-type': raw.type } : {}) },
  });
  const set = r.headers['set-cookie'];
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null, cookie: set ? String(set).split(';')[0] : '' };
}
const ok = async (method: string, url: string, body?: unknown, cookie = owner) => {
  const r = await call(method, url, body, cookie);
  assert.ok(r.status < 300, `${method} ${url} -> ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
};
const refused = async (method: string, url: string, body?: unknown, cookie = owner, status = 400) => {
  const r = await call(method, url, body, cookie);
  assert.equal(r.status, status, `${method} ${url} should be refused (${status}) but got ${r.status} ${JSON.stringify(r.body)}`);
};
/** Every integrity check must pass. */
async function clean(stage: string) {
  const res: { key: string; ok: boolean; samples: string[] }[] = await ok('GET', '/api/integrity');
  const bad = res.filter(r => !r.ok);
  assert.deepEqual(bad.map(b => `${b.key}: ${b.samples.join('; ')}`), [], `integrity problems after ${stage}`);
}
const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) * 100) / 100;

/** Totals that appear on different screens must agree with each other and with the raw records. */
async function crossCheck(stage: string) {
  const s = await ok('GET', '/api/summary');
  const dues = await ok('GET', '/api/dues');
  const pay = await ok('GET', '/api/payables');
  assert.equal(s.to_collect, sum(dues.map((d: Any) => d.pending)), `${stage}: dashboard To collect = To Collect page`);
  assert.equal(s.to_pay_farmers, sum(pay.map((d: Any) => d.pending)), `${stage}: dashboard To pay = We must pay page`);

  const bills = await ok('GET', '/api/bills');
  const purchases = await ok('GET', '/api/purchases');
  const entries = await ok('GET', '/api/entries?limit=2000');
  for (const b of bills) assert.equal(Math.round((b.paid + b.pending + (b.status === 'written_off' || b.written_off ? b.written_off : 0)) * 100) / 100, b.total, `${stage}: bill ${b.bill_no} paid + pending + written off = total`);
  for (const p of purchases) assert.equal(Math.round((p.paid + p.pending) * 100) / 100, p.total, `${stage}: purchase ${p.purchase_no} paid + pending = total`);

  // Report over all time vs raw records.
  const r = await ok('GET', `/api/reports?from=2000-01-01&to=${daysAgo(-1)}`);
  assert.equal(r.pl.sales, sum(bills.map((b: Any) => b.total)), `${stage}: report sales = all bills`);
  assert.equal(r.pl.bad_debt, sum(bills.map((b: Any) => b.written_off)), `${stage}: report bad debt = write-offs`);
  assert.equal(r.pl.expenses, sum(entries.filter((e: Any) => e.type === 'spent').map((e: Any) => e.amount)), `${stage}: report expenses = expense entries`);
  const legacyGoods = sum(entries.filter((e: Any) => e.type === 'given' && !e.returnable && e.category === 'goods' && e.against_type !== 'purchase').map((e: Any) => e.amount));
  assert.equal(r.pl.purchases, sum([...purchases.map((p: Any) => p.total), legacyGoods]), `${stage}: report purchases = purchase bills + direct goods payments`);

  // Each load's profit is its own parts.
  for (const l of await ok('GET', '/api/loads')) {
    const d = await ok('GET', `/api/loads/${l.id}`);
    assert.equal(d.profit, Math.round((d.sales - d.written_off - d.purchase - d.expenses - d.interest) * 100) / 100, `${stage}: load ${d.load_no} profit adds up`);
    assert.equal(d.sales, sum(d.bills.map((b: Any) => b.total)), `${stage}: load ${d.load_no} sales = its bills`);
  }

  // Cash + bank book over all time vs raw money movements.
  const book = await ok('GET', `/api/book?book=all&from=2000-01-01&to=${daysAgo(-1)}`);
  const real = entries.filter((e: Any) => e.mode !== 'adjust');
  const loans = await ok('GET', '/api/loans');
  const repaid = sum((await Promise.all(loans.map((l: Any) => ok('GET', `/api/loans/${l.id}`)))).flatMap((l: Any) => l.payments.map((p: Any) => p.amount)));
  const expected = sum([
    ...real.filter((e: Any) => e.type === 'received').map((e: Any) => e.amount),
    ...loans.map((l: Any) => l.principal),
  ]) - sum([...real.filter((e: Any) => e.type !== 'received').map((e: Any) => e.amount), repaid]);
  assert.equal(book.closing, Math.round(expected * 100) / 100, `${stage}: cash + bank closing = money in − money out`);
}

before(async () => {
  owner = (await call('POST', '/api/auth/setup', { name: 'Owner', pin: '1234' }, '')).cookie;
  const sid = (await ok('POST', '/api/users', { name: 'Staff', pin: '5678', role: 'staff' })).id;
  staff = (await call('POST', '/api/auth/login', { user_id: sid, pin: '5678' }, '')).cookie;
});
after(async () => {
  await app.close();
  dbModule.db.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe('whole application', () => {
  const id: Record<string, number> = {};

  test('people, loads and tracking', async () => {
    for (const [k, role] of [['f1', 'farmer'], ['f2', 'farmer'], ['b1', 'buyer'], ['b2', 'buyer'], ['drv', 'driver'], ['bank', 'lender'], ['spare', 'other']]) {
      id[k] = (await ok('POST', '/api/parties', { name: `P ${k}`, role, phone: '98765 4321' + k.length })).id;
    }
    await ok('PUT', `/api/parties/${id.f1}`, { name: 'Farmer One', role: 'farmer', place: 'Oddanchatram' });
    id.L1 = (await ok('POST', '/api/loads', { goods: 'Tomato', quantity: 1000, unit: 'kg', date: daysAgo(40) })).id;
    id.L2 = (await ok('POST', '/api/loads', { goods: 'Onion', quantity: 800, unit: 'kg', date: daysAgo(20) })).id;
    id.L3 = (await ok('POST', '/api/loads', { goods: 'Potato', date: daysAgo(5) })).id;
    await ok('POST', `/api/loads/${id.L1}/updates`, { status: 'onway', driver_name: 'New Driver', driver_phone: '9000000001' });
    await ok('PUT', `/api/loads/${id.L2}`, { goods: 'Onion', quantity: 900, unit: 'kg', vehicle_no: 'tn57 ab 1' });
    assert.equal((await ok('GET', `/api/loads/${id.L2}`)).vehicle_no, 'TN57 AB 1');
    await clean('people and loads');
  });

  test('farmer advance, purchases, payments', async () => {
    id.adv = (await ok('POST', '/api/entries', { type: 'given', party_id: id.f1, amount: 6000, category: 'advance', returnable: 1, date: daysAgo(45), due_date: daysAgo(30) })).id;
    id.P1 = (await ok('POST', '/api/purchases', { party_id: id.f1, load_id: id.L1, date: daysAgo(40), items: [{ name: 'Tomato', qty: 1000, unit: 'kg', rate: 18.5 }],
      deductions: [{ label: 'Commission', amount: 500 }], advance_adjust: 6000, paid_now: 5000 })).id;
    id.P2 = (await ok('POST', '/api/purchases', { party_id: id.f2, load_id: id.L2, date: daysAgo(20), items: [{ name: 'Onion', qty: 900, unit: 'kg', rate: 22 }] })).id;
    await ok('POST', '/api/entries', { type: 'given', party_id: id.f2, amount: 10000, against: `purchase:${id.P2}`, date: daysAgo(18) });
    await refused('POST', '/api/entries', { type: 'given', party_id: id.f1, amount: 10, against: `purchase:${id.P2}` }); // someone else's bill
    // Edit a purchase; it cannot be cut below what is already paid.
    await ok('PUT', `/api/purchases/${id.P2}`, { party_id: id.f2, load_id: id.L2, date: daysAgo(20), items: [{ name: 'Onion', qty: 900, unit: 'kg', rate: 21 }] });
    await refused('PUT', `/api/purchases/${id.P2}`, { party_id: id.f2, items: [{ name: 'Onion', qty: 10, rate: 1 }] });
    await refused('DELETE', `/api/purchases/${id.P2}`); // has a real payment
    // A purchase whose only "payment" is an advance adjustment can be deleted, and the advance comes back.
    const P3 = (await ok('POST', '/api/purchases', { party_id: id.f1, items: [{ name: 'Beans', qty: 10, rate: 100 }], advance_adjust: 0 })).id;
    await ok('DELETE', `/api/purchases/${P3}`);
    const p1 = await ok('GET', `/api/purchases/${id.P1}`);
    assert.equal(p1.total, 18000);
    assert.equal(p1.paid, 11000);
    assert.equal((await ok('GET', '/api/advances?party=' + id.f1)).length, 0, 'advance fully used');
    await clean('purchases');
    await crossCheck('purchases');
  });

  test('advance adjustment is undone when its purchase is deleted', async () => {
    const adv = (await ok('POST', '/api/entries', { type: 'given', party_id: id.f2, amount: 2000, category: 'advance', returnable: 1 })).id;
    const P = (await ok('POST', '/api/purchases', { party_id: id.f2, items: [{ name: 'Onion', qty: 100, rate: 30 }], advance_adjust: 2000 })).id;
    assert.equal((await ok('GET', '/api/advances?party=' + id.f2)).length, 0);
    await ok('DELETE', `/api/purchases/${P}`);
    const back = await ok('GET', '/api/advances?party=' + id.f2);
    assert.deepEqual(back.map((a: Any) => [a.id, a.pending]), [[adv, 2000]], 'advance pending again');
    await ok('DELETE', `/api/entries/${adv}`);
    await clean('undo adjustment');
  });

  test('expenses, including by staff', async () => {
    await ok('POST', '/api/entries', { type: 'spent', load_id: id.L1, amount: 7000, category: 'transport', date: daysAgo(39) });
    await ok('POST', '/api/entries', { type: 'spent', load_id: id.L1, amount: 1200, category: 'driver', party_id: id.drv, mode: 'upi', date: daysAgo(39) }, staff);
    await ok('POST', '/api/entries', { type: 'spent', load_id: id.L2, amount: 900, category: 'loading', date: daysAgo(19) });
    await refused('DELETE', `/api/parties/${id.drv}`, undefined, staff, 403);
    await refused('DELETE', `/api/parties/${id.drv}`); // has entries
    await ok('DELETE', `/api/parties/${id.spare}`); // nothing linked
    await clean('expenses');
  });

  test('sales bills, receipts, write-off', async () => {
    id.B1 = (await ok('POST', '/api/bills', { party_id: id.b1, load_id: id.L1, date: daysAgo(36), due_date: daysAgo(26),
      items: [{ name: 'Tomato', qty: 950, unit: 'kg', rate: 27.5 }], charges: [{ label: 'Packing', amount: 350 }], discount: 25, paid_now: 15000, mode: 'bank' })).id;
    id.B2 = (await ok('POST', '/api/bills', { party_id: id.b2, load_id: id.L2, date: daysAgo(15), items: [{ name: 'Onion', qty: 880, unit: 'kg', rate: 29 }] })).id;
    await ok('POST', '/api/entries', { type: 'received', party_id: id.b1, amount: 5000, against: `bill:${id.B1}`, mode: 'cash' });
    await ok('POST', '/api/entries', { type: 'received', party_id: id.b2, amount: 12000 }); // general receipt → oldest bill of that buyer
    assert.equal((await ok('GET', `/api/bills/${id.B2}`)).paid, 12000);
    await refused('POST', '/api/entries', { type: 'received', party_id: id.b1, amount: 1, against: 'bill:999' }); // bill does not exist
    await refused('POST', '/api/entries', { type: 'received', party_id: id.b1, amount: 1, against: `bill:${id.B2}` }); // another buyer's bill
    await refused('POST', '/api/entries', { type: 'received', party_id: id.b1, amount: 1, against: `entry:${id.adv}` }); // another person's advance
    await refused('PUT', `/api/bills/${id.B1}`, { party_id: id.b1, items: [{ name: 'Tomato', qty: 1, rate: 1 }] });
    await ok('PUT', `/api/bills/${id.B2}`, { party_id: id.b2, load_id: id.L2, date: daysAgo(15), items: [{ name: 'Onion', qty: 880, unit: 'kg', rate: 30 }] });
    // Write off, undo, write off again.
    const wo = await ok('POST', `/api/bills/${id.B2}/writeoff`, { note: 'Buyer closed shop' });
    assert.equal(wo.written_off, 26400 - 12000);
    await ok('POST', `/api/bills/${id.B2}/writeoff`, { amount: 0 });
    assert.equal((await ok('GET', `/api/bills/${id.B2}`)).written_off, 0);
    await ok('POST', `/api/bills/${id.B2}/writeoff`, { note: 'Buyer closed shop' });
    await refused('DELETE', `/api/bills/${id.B1}`); // has receipts
    const spare = (await ok('POST', '/api/bills', { party_id: id.b1, items: [{ name: 'x', qty: 1, rate: 1 }] })).id;
    await ok('DELETE', `/api/bills/${spare}`);
    await clean('bills');
    await crossCheck('bills');
  });

  test('loans across two loads, repayments, delete', async () => {
    id.N1 = (await ok('POST', '/api/loans', { party_id: id.bank, kind: 'bank', principal: 30000, interest_rate: 18, rate_period: 'year', date: daysAgo(40), mode: 'bank',
      loads: [{ load_id: id.L1, amount: 20000 }, { load_id: id.L2, amount: 10000 }] })).id;
    const r1 = (await ok('POST', `/api/loans/${id.N1}/payments`, { amount: 10000, date: daysAgo(10), mode: 'bank' })).id;
    const l1 = await ok('GET', `/api/loads/${id.L1}`), l2 = await ok('GET', `/api/loads/${id.L2}`);
    const loan = await ok('GET', `/api/loans/${id.N1}`);
    assert.equal(Math.round((l1.interest + l2.interest) * 100) / 100, loan.calc.interest_total, 'interest fully shared between the loads');
    assert.ok(Math.abs(l1.interest - 2 * l2.interest) < 0.02, 'shared 2:1 by amount');
    await ok('DELETE', `/api/loan-payments/${r1}`);
    assert.equal((await ok('GET', `/api/loans/${id.N1}`)).payments.length, 0);
    const N2 = (await ok('POST', '/api/loans', { party_id: id.bank, principal: 5000, loads: [{ load_id: id.L3, amount: 5000 }] })).id;
    const r2 = (await ok('POST', `/api/loans/${N2}/payments`, { amount: 5000 })).id;
    assert.equal((await ok('GET', `/api/loans/${N2}`)).status, 'closed');
    await refused('DELETE', `/api/loans/${N2}`);
    await ok('DELETE', `/api/loan-payments/${r2}`);
    await ok('DELETE', `/api/loans/${N2}`);
    await clean('loans');
    await crossCheck('loans');
  });

  test('files follow their records', async () => {
    const e = (await ok('POST', '/api/entries', { type: 'spent', amount: 100, category: 'toll' })).id;
    const up = await call('POST', `/api/attachments?owner_type=entry&owner_id=${e}&name=toll.png`, undefined, staff, { data: Buffer.from('png-bytes'), type: 'image/png' });
    assert.equal(up.status, 200);
    const stored = dbModule.db.prepare('SELECT stored_name FROM attachments WHERE id=?').get(up.body.id) as { stored_name: string };
    const file = path.join(dir, 'uploads', stored.stored_name);
    assert.ok(fs.existsSync(file));
    await ok('DELETE', `/api/entries/${e}`);
    assert.ok(!fs.existsSync(file), 'file removed with its entry');
    await clean('files');
  });

  test('a load with money records cannot be deleted until they are removed', async () => {
    const L = (await ok('POST', '/api/loads', { goods: 'Carrot' })).id;
    const e = (await ok('POST', '/api/entries', { type: 'spent', load_id: L, amount: 300, category: 'loading' })).id;
    const b = (await ok('POST', '/api/bills', { party_id: id.b1, load_id: L, items: [{ name: 'Carrot', qty: 10, rate: 40 }] })).id;
    const u = (await ok('POST', '/api/purchases', { party_id: id.f2, load_id: L, items: [{ name: 'Carrot', qty: 10, rate: 20 }] })).id;
    const n = (await ok('POST', '/api/loans', { party_id: id.bank, principal: 1000, load_id: L })).id;
    await ok('POST', `/api/loads/${L}/updates`, { status: 'loaded' });
    for (const url of [`/api/entries/${e}`, `/api/bills/${b}`, `/api/purchases/${u}`, `/api/loans/${n}`]) {
      await refused('DELETE', `/api/loads/${L}`);
      await ok('DELETE', url);
    }
    await ok('DELETE', `/api/loads/${L}`);
    assert.equal((await call('GET', `/api/loads/${L}`)).status, 404);
    await clean('delete load');
    await crossCheck('delete load');
  });

  test('mixed load: several goods, weighed packages, vehicle and driver charges', async () => {
    const t0 = daysAgo(3), t1 = daysAgo(1);
    const L = (await ok('POST', '/api/loads', {
      loaded_time: '09:30', sent_time: '18:45', sent_date: t0, expected_date: t1, vehicle_no: 'tn10 x 1', driver_name: 'Ravi', vehicle_rent: 6000, driver_pay: 1500, charge_mode: 'cash',
      items: [{ name: 'Onion', unit: 'kg', quality: 'A' }, { name: 'Tomato', unit: 'kg', quantity: 500 }, { name: 'Brinjal', unit: 'kg' }],
    }, staff)).id;
    let l = await ok('GET', `/api/loads/${L}`);
    assert.equal(l.goods, 'Onion, Tomato, Brinjal');
    assert.equal(l.vehicle_no, 'TN10 X 1');
    assert.deepEqual([l.sent_date, l.expected_date, l.loaded_time, l.sent_time], [t0, t1, '09:30', '18:45']);
    assert.deepEqual(l.charges, { vehicle_rent: 6000, driver_pay: 1500, mode: 'cash' });
    assert.equal(l.expenses, 7500, 'vehicle rent + driver pay counted as load expenses');
    const [onion, tomato, brinjal] = l.items;

    // 5,000 onion packages in one go, plus a few typed one by one.
    const many = Array.from({ length: 5000 }, (_, i) => ({ name: `ON-${i + 1}`, weight: 10 + (i % 5) / 10 }));
    let r = await ok('POST', `/api/load-items/${onion.id}/packages`, { packages: many }, staff);
    assert.equal(r.total, 5000);
    r = await ok('POST', `/api/load-items/${brinjal.id}/packages`, { packages: [{ name: 'Bag A', weight: 10.3 }, { weight: 12.1 }] }, staff);
    assert.equal(r.total_weight, 22.4);
    const page = await ok('GET', `/api/load-items/${brinjal.id}/packages`);
    assert.deepEqual(page.rows.map((p: Any) => p.name), ['Brinjal 2', 'Bag A'], 'newest first, default name for blanks');
    await refused('POST', `/api/load-items/${brinjal.id}/packages`, { packages: [{ name: 'x', weight: 0 }] });
    await ok('PUT', `/api/load-packages/${page.rows[0].id}`, { name: 'Bag B', weight: 12 }, staff);
    await refused('DELETE', `/api/load-packages/${page.rows[1].id}`, undefined, staff, 403);
    await ok('DELETE', `/api/load-packages/${page.rows[1].id}`);

    l = await ok('GET', `/api/loads/${L}`);
    const onionKg = Math.round(sum(many.map(p => p.weight)) * 1000) / 1000;
    assert.equal(l.items[0].quantity, onionKg);
    assert.equal(l.items[0].packages, 5000);
    assert.equal(l.items[2].quantity, 12);
    assert.equal(l.quantity, Math.round((onionKg + 500 + 12) * 100) / 100, 'load total = all goods lines');
    assert.equal((await ok('GET', `/api/load-items/${onion.id}/packages?q=ON-4999`)).matches, 1);
    assert.equal((await ok('GET', `/api/loads/${L}/packages`)).length, 5001);

    // Driver change with pay, then delivered sets the received date.
    const u = (await ok('POST', `/api/loads/${L}/updates`, { status: 'onway', driver_name: 'Selvam', amount: 800, mode: 'upi' }, staff)).id;
    await ok('POST', `/api/loads/${L}/updates`, { status: 'delivered', date: t1 }, staff);
    l = await ok('GET', `/api/loads/${L}`);
    assert.equal(l.expenses, 8300);
    assert.equal(l.received_date, t1);
    assert.equal(l.expenses_by_category.driver_change, 800);

    // Edit: rename a line, drop Tomato, change rent, remove driver pay.
    await ok('PUT', `/api/loads/${L}`, {
      vehicle_rent: 6500, driver_pay: '', charge_mode: 'bank', sent_date: t0, sent_time: '25:99',
      items: [{ id: onion.id, name: 'Big Onion', unit: 'kg' }, { id: brinjal.id, name: 'Brinjal', unit: 'kg' }],
    });
    l = await ok('GET', `/api/loads/${L}`);
    assert.equal(l.goods, 'Big Onion, Brinjal');
    assert.equal(l.sent_time, null, 'an impossible time is not saved');
    assert.equal(l.items[0].packages, 5000, 'packages kept when the line is renamed');
    assert.ok(!l.items.some((i: Any) => i.id === tomato.id));
    assert.deepEqual(l.charges, { vehicle_rent: 6500, driver_pay: null, mode: 'bank' });
    assert.equal(l.expenses, 7300);
    await refused('PUT', `/api/loads/${L}`, { items: [] });
    await clean('mixed load');
    await crossCheck('mixed load');

    // Removing the driver-change update removes its expense; clearing the load leaves nothing behind.
    await ok('DELETE', `/api/load-updates/${u}`);
    assert.equal((await ok('GET', `/api/loads/${L}`)).expenses, 6500);
    await refused('DELETE', `/api/loads/${L}`);
    await ok('PUT', `/api/loads/${L}`, { vehicle_rent: '', driver_pay: '', items: [{ id: onion.id, name: 'Big Onion' }] });
    await ok('DELETE', `/api/load-items/${onion.id}/packages`);
    assert.equal((await ok('GET', `/api/loads/${L}`)).items[0].quantity, null, 'weight cleared with its packages');
    await ok('DELETE', `/api/loads/${L}`);
    const left = dbModule.db.prepare('SELECT (SELECT COUNT(*) FROM load_items WHERE load_id=?) + (SELECT COUNT(*) FROM load_packages WHERE load_id=?) AS n').get(L, L) as { n: number };
    assert.equal(left.n, 0);
    await clean('mixed load deleted');
  });

  test('settle with partner shares, reopen, settle again', async () => {
    const before = await ok('GET', `/api/loads/${id.L1}`);
    await refused('POST', `/api/loads/${id.L1}/settle`, { shares: [{ name: 'A', percent: 70 }, { name: 'B', percent: 40 }] });
    if (before.profit < 0) await refused('POST', `/api/loads/${id.L1}/settle`, {});
    await ok('POST', `/api/loads/${id.L1}/settle`, { shares: [{ name: 'Owner', percent: 60 }, { name: 'Partner', percent: 40 }], loss_reason: 'price_drop' });
    const s = (await ok('GET', `/api/loads/${id.L1}`)).settlement;
    if (before.profit > 0) assert.equal(Math.round(sum(s.shares.map((x: Any) => x.amount)) * 100) / 100, before.profit);
    await ok('DELETE', `/api/loads/${id.L1}/settle`);
    assert.equal((await ok('GET', `/api/loads/${id.L1}`)).settlement, null);
    await clean('settle');
  });

  test('day book, cash count, rates, designs', async () => {
    await ok('PUT', '/api/settings', { opening_cash: '50000', opening_bank: '20000', books_from: daysAgo(60) });
    const cash = await ok('GET', `/api/book?book=cash&from=${daysAgo(60)}`);
    const bank = await ok('GET', `/api/book?book=bank&from=${daysAgo(60)}`);
    const both = await ok('GET', `/api/book?book=all&from=${daysAgo(60)}`);
    assert.equal(Math.round((cash.closing + bank.closing) * 100) / 100, both.closing, 'cash + bank = both');
    const cc = await ok('POST', '/api/cash-counts', { counted: cash.closing });
    assert.equal(cc.difference, 0);
    await ok('POST', '/api/rates', { item: 'Tomato', market: 'Koyambedu', rate: 26 });
    const t = (await ok('POST', '/api/templates', { name: 'Test', doc_type: 'sale_bill' })).id;
    await ok('DELETE', `/api/templates/${t}`);
    await ok('PUT', '/api/settings', { opening_cash: '0', opening_bank: '0', books_from: '' });
    await clean('books');
  });

  test('backup and restore keep everything linked', async () => {
    const { name } = await ok('POST', '/api/backups');
    const before = await ok('GET', '/api/integrity');
    await ok('POST', '/api/parties', { name: 'After backup' });
    await ok('POST', `/api/backups/${name}/restore`);
    assert.deepEqual(await ok('GET', '/api/integrity'), before);
    await clean('restore');
    await crossCheck('restore');
  });
});

describe('the checker finds real problems', () => {
  test('orphan payment, wrong bill total, double bill number', async () => {
    const db = dbModule.db;
    db.exec(`INSERT INTO entries(date, type, party_id, amount) VALUES('2026-01-01', 'given', 99999, 10)`);
    db.exec(`UPDATE bills SET total = total + 1 WHERE id = (SELECT MIN(id) FROM bills)`);
    db.exec(`INSERT INTO bills(bill_no, date, party_id, items, charges, total) SELECT bill_no, date, party_id, items, charges, total FROM bills WHERE id=(SELECT MIN(id) FROM bills)`);
    const res: { key: string; ok: boolean; problems: number }[] = await ok('GET', '/api/integrity');
    const bad = Object.fromEntries(res.filter(r => !r.ok).map(r => [r.key, r.problems]));
    assert.equal(bad.entry_party, 1);
    assert.ok(bad.bill_totals >= 1);
    assert.equal(bad.unique_numbers, 1);
    assert.equal((await call('GET', '/api/integrity', undefined, staff)).status, 403, 'owner only');
  });
});
