import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amountInWords, computeLoan, daysBetween } from '@kanakku/shared';

test('monthly interest uses a 30-day month', () => {
  const c = computeLoan({ principal: 40000, interest_rate: 2, rate_period: 'month', date: '2026-11-16' }, [], '2026-12-01');
  assert.equal(c.days, 15);
  assert.equal(c.interest_due, 400);
  assert.equal(c.total_due, 40400);
});

test('yearly interest uses 365 days', () => {
  const c = computeLoan({ principal: 10000, interest_rate: 12, rate_period: 'year', date: '2025-01-01' }, [], '2026-01-01');
  assert.equal(c.interest_due, 1200);
});

test('a repayment pays interest first, then principal', () => {
  const loan = { principal: 40000, interest_rate: 2, rate_period: 'month' as const, date: '2026-11-16' };
  const c = computeLoan(loan, [{ date: '2026-12-01', amount: 20000 }], '2026-12-01');
  assert.equal(c.interest_paid, 400);
  assert.equal(c.principal_paid, 19600);
  assert.equal(c.principal_out, 20400);
  assert.equal(c.interest_due, 0);
});

test('interest after a part repayment runs on the smaller principal', () => {
  const loan = { principal: 30000, interest_rate: 3, rate_period: 'month' as const, date: '2026-01-01' };
  // 10 days on 30000 = 300 interest; pay 10300 -> principal 20000; next 10 days on 20000 = 200.
  const c = computeLoan(loan, [{ date: '2026-01-11', amount: 10300 }], '2026-01-21');
  assert.equal(c.principal_out, 20000);
  assert.equal(c.interest_due, 200);
  assert.equal(c.interest_total, 500);
});

test('fully repaid loan stops growing', () => {
  const loan = { principal: 1000, interest_rate: 2, rate_period: 'month' as const, date: '2026-01-01' };
  const c = computeLoan(loan, [{ date: '2026-01-31', amount: 1020 }], '2026-06-01');
  assert.equal(c.total_due, 0);
});

test('daysBetween never goes negative', () => {
  assert.equal(daysBetween('2026-12-01', '2026-11-01'), 0);
  assert.equal(daysBetween('2026-02-27', '2026-03-01'), 2);
});

test('amount in words (Indian system)', () => {
  assert.equal(amountInWords(56400), 'Rupees Fifty Six Thousand Four Hundred Only');
  assert.equal(amountInWords(0), 'Rupees Zero Only');
  assert.equal(amountInWords(12345678.5), 'Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight and Fifty Paise Only');
  assert.equal(amountInWords(100000), 'Rupees One Lakh Only');
});
