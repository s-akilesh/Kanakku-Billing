/** Print designs: render real documents from easy-mode settings and from custom HTML. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, defaultSimpleConfig, type Bill, type Purchase } from '@kanakku/shared';
import { purchaseCtx, renderBody, saleBillCtx } from '../../web/src/print/engine';

const settings = { ...DEFAULT_SETTINGS, business_name: 'Sri Murugan Traders', gstin: '33ABCDE1234F1Z5' };
const bill: Bill = {
  id: 1, bill_no: 'B-23', date: '2026-12-01', party_id: 2, load_id: null, due_date: '2026-12-10',
  items: [{ name: 'Tomato', qty: 1200, unit: 'kg', rate: 28, amount: 33600 }], charges: [{ label: 'Packing', amount: 500 }],
  discount: 100, total: 34000, written_off: 0, write_off_note: null, notes: '', party_name: 'Ravi <script>alert(1)</script> Traders',
  party_phone: '98400 12345', party_place: 'Bengaluru', load_no: null, load_goods: null, vehicle_no: null, paid: 20000, pending: 14000, status: 'partial',
};
const sale = (over: Partial<ReturnType<typeof defaultSimpleConfig>> = {}, paper: 'A4' | 'thermal80' = 'A4') => {
  const config = { ...defaultSimpleConfig('sale_bill', paper), ...over };
  return renderBody({ mode: 'simple', paper, config, html: '', css: '', doc_type: 'sale_bill' }, saleBillCtx(bill, settings, config)).body;
};

test('easy design shows the bill numbers and amount in words', () => {
  const html = sale();
  for (const want of ['Sri Murugan Traders', 'B-23', '₹33,600', '₹34,000', '₹14,000', 'Packing', 'GSTIN 33ABCDE1234F1Z5', 'Rupees Thirty Four Thousand Only']) {
    assert.ok(html.includes(want), `missing ${want}`);
  }
});

test('customer text is escaped, never run', () => {
  const html = sale();
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('print language: Tamil, English or both', () => {
  assert.ok(sale({ language: 'ta' }).includes('மொத்தம்'));
  assert.ok(!sale({ language: 'en' }).includes('மொத்தம்'));
  assert.ok(sale({ language: 'both' }).includes('Total / மொத்தம்'));
});

test('switches hide parts of the page', () => {
  const show = { ...defaultSimpleConfig('sale_bill').show, gstin: false, words: false, paid_balance: false };
  const html = sale({ show });
  assert.ok(!html.includes('GSTIN'));
  assert.ok(!html.includes('Rupees'));
  assert.ok(!html.includes('₹14,000'));
});

test('custom title and footer are used, and template syntax in them is not run', () => {
  const html = sale({ title: 'TAX INVOICE', footer: 'Thanks {{shop.name}}' });
  assert.ok(html.includes('TAX INVOICE'));
  assert.ok(html.includes('Thanks {{shop.name}}'));
});

test('thermal roll prints items as lines, not a table', () => {
  const html = sale({}, 'thermal80');
  assert.ok(html.includes('class="titems"'));
  assert.ok(!html.includes('<table class="items"'));
});

test('purchase slip shows deductions and net payable', () => {
  const p: Purchase = {
    id: 3, purchase_no: 'P-3', date: '2026-12-01', party_id: 5, load_id: null, due_date: null,
    items: [{ name: 'Tomato', qty: 700, unit: 'kg', rate: 20, amount: 14000 }], deductions: [{ label: 'Coolie', amount: 500 }],
    gross: 14000, total: 13500, notes: '', party_name: 'Farmer B', party_phone: null, party_place: null, load_no: null, load_goods: null,
    paid: 5000, pending: 8500, status: 'partial',
  };
  const config = defaultSimpleConfig('purchase');
  const html = renderBody({ mode: 'simple', paper: 'A4', config, html: '', css: '', doc_type: 'purchase' }, purchaseCtx(p, settings, config)).body;
  for (const want of ['P-3', 'Coolie', '− ₹500', '₹13,500', '₹8,500', 'Net payable']) assert.ok(html.includes(want), `missing ${want}`);
});

test('advanced HTML designs use the same data and helpers', () => {
  const config = defaultSimpleConfig('sale_bill');
  const html = renderBody({ mode: 'html', paper: 'A4', config, doc_type: 'sale_bill', css: '',
    html: '<h1>{{upper shop.name}}</h1>{{#each items}}<p>{{name}} {{num qty}} = {{money amount}}</p>{{/each}}<b>{{words total}}</b>' },
  saleBillCtx(bill, settings, config)).body;
  assert.equal(html, '<h1>SRI MURUGAN TRADERS</h1><p>Tomato 1,200 = ₹33,600</p><b>Rupees Thirty Four Thousand Only</b>');
});
