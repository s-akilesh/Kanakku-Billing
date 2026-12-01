import Handlebars from 'handlebars';
import {
  amountInWords, formatDate, formatMoney, round2, type Bill, type DocType, type Entry, type PaperSize, type PrintTemplate, type Purchase,
  type Settings, type SimpleConfig,
} from '@kanakku/shared';
import { label, labels, type LabelKey, type PrintLang } from './labels';
import { simpleTemplate } from './simple';

// ---------- Placeholders available to every template ----------
const hb = Handlebars.create();
hb.registerHelper('money', (n: unknown) => formatMoney(Number(n) || 0));
hb.registerHelper('num', (n: unknown) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 }));
hb.registerHelper('date', (d: unknown) => formatDate(typeof d === 'string' ? d : ''));
hb.registerHelper('words', (n: unknown) => amountInWords(Number(n) || 0));
hb.registerHelper('upper', (s: unknown) => String(s ?? '').toUpperCase());
hb.registerHelper('eq', (a: unknown, b: unknown) => a === b);
hb.registerHelper('gt', (a: unknown, b: unknown) => Number(a) > Number(b));

/** Documentation for the advanced editor. */
export const HELPERS = [
  ['{{money total}}', '₹56,400'], ['{{num qty}}', '2,000'], ['{{date doc.date}}', '01 Dec 2026'],
  ['{{words total}}', 'Rupees … Only'], ['{{#each items}}…{{/each}}', 'repeat each item'], ['{{#if paid}}…{{/if}}', 'show only when set'],
  ['{{upper party.name}}', 'CAPITAL LETTERS'], ['{{{raw}}}', 'no escaping (careful)'],
];

const compiled = new Map<string, HandlebarsTemplateDelegate>();
function compile(src: string) {
  let fn = compiled.get(src);
  if (!fn) {
    fn = hb.compile(src);
    if (compiled.size > 30) compiled.clear();
    compiled.set(src, fn);
  }
  return fn;
}

// ---------- Paper ----------
export const PAPER: Record<PaperSize, { size: string; width: string; margin: string; px: number }> = {
  A4: { size: 'A4', width: '210mm', margin: '12mm', px: 794 },
  A5: { size: 'A5', width: '148mm', margin: '8mm', px: 559 },
  thermal80: { size: '80mm auto', width: '80mm', margin: '3mm', px: 302 },
};

/** The app's own @font-face rules (Inter, Noto Sans Tamil) so the print frame uses the same fonts. */
function fontFaces() {
  const out: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const r of Array.from(rules)) if (r instanceof CSSFontFaceRule) out.push(r.cssText);
  }
  return out.join('\n');
}

function wrap(body: string, css: string, paper: PaperSize) {
  const p = PAPER[paper];
  return `<!doctype html><html><head><meta charset="utf-8"><base href="${location.origin}/">
<style>${fontFaces()}</style>
<style>
@page { size: ${p.size}; margin: ${p.margin}; }
html, body { margin: 0; background: #fff; color: #111; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: "Inter Variable", "Noto Sans Tamil", "Nirmala UI", "Latha", system-ui, sans-serif; }
.page { width: ${p.width}; box-sizing: border-box; padding: ${p.margin}; margin: 0 auto; }
@media print { .page { width: auto; padding: 0; } }
@media screen { html, body { overflow: hidden; } } /* the frame grows to fit, so no scrollbars eating the page width */
img { max-width: 100%; }
</style>
<style>${css}</style></head><body><div class="page">${body}</div></body></html>`;
}

type TemplateLike = Pick<PrintTemplate, 'mode' | 'paper' | 'config' | 'html' | 'css' | 'doc_type'>;

/** Fill a template with data: the page body and its CSS (no browser needed; used by tests too). */
export function renderBody(t: TemplateLike, ctx: PrintCtx): { body: string; css: string } {
  const src = t.mode === 'simple' ? simpleTemplate(t.doc_type, t.config, t.paper) : { html: t.html, css: t.css };
  return { body: compile(src.html)(ctx), css: src.css };
}

/** Render a template with data into a complete HTML page (for the print frame). */
export function renderDocument(t: TemplateLike, ctx: PrintCtx): { page: string; error?: string } {
  try {
    const { body, css } = renderBody(t, ctx);
    return { page: wrap(body, css, t.paper) };
  } catch (e) {
    const msg = (e as Error).message.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]!));
    return { page: wrap(`<pre style="color:#b42323;white-space:pre-wrap;font:13px monospace">${msg}</pre>`, '', t.paper), error: (e as Error).message };
  }
}

// ---------- The data a template sees ----------
export interface PrintCtx {
  shop: { name: string; address: string; phone: string; gstin: string; logo: string; footer: string };
  doc: { kind: string; title: string; no: string; no_label: string; date: string; due_date: string | null };
  party: { label: string; name: string; place: string; phone: string };
  load: { no: string; goods: string; vehicle: string } | null;
  items: { n: number; name: string; qty: number; unit: string; rate: number; amount: number }[];
  adjustments: { label: string; amount: number; sign: string }[];
  subtotal: number; total: number; paid: number; balance: number; written_off: number;
  receipt: { amount: number; purpose: string; mode: string; against: string } | null;
  notes: string;
  custom: { footer: string; header_note: string };
  labels: Record<LabelKey | 'subtotal' | 'grand' | 'paidLabel' | 'balanceLabel', string>;
}

function base(s: Settings, cfg: SimpleConfig) {
  const lang = cfg.language as PrintLang;
  return {
    lang,
    shop: { name: s.business_name, address: s.address, phone: s.phone, gstin: s.gstin, logo: s.logo_file ? '/api/logo' : '', footer: s.bill_footer },
    custom: { footer: cfg.footer || s.bill_footer, header_note: cfg.header_note },
  };
}
const modeText = (m: string | null | undefined, lang: PrintLang) =>
  m && ['cash', 'upi', 'bank', 'cheque', 'adjust'].includes(m) ? label(m as LabelKey, lang) : m || label('cash', lang);

export function saleBillCtx(b: Bill, s: Settings, cfg: SimpleConfig): PrintCtx {
  const { lang, shop, custom } = base(s, cfg);
  const lb = labels(lang);
  const subtotal = round2(b.items.reduce((x, i) => x + i.amount, 0));
  return {
    shop, custom, notes: b.notes || '',
    doc: { kind: 'sale_bill', title: cfg.title || lb.bill, no: b.bill_no, no_label: lb.billNo, date: b.date, due_date: b.due_date },
    party: { label: lb.billTo, name: b.party_name, place: b.party_place || '', phone: b.party_phone || '' },
    load: b.load_no ? { no: b.load_no, goods: b.load_goods || '', vehicle: b.vehicle_no || '' } : null,
    items: b.items.map((i, n) => ({ n: n + 1, ...i })),
    adjustments: [...b.charges.map(c => ({ label: c.label, amount: c.amount, sign: '+' })), ...(b.discount ? [{ label: lb.discount, amount: b.discount, sign: '−' }] : [])],
    subtotal, total: b.total, paid: b.paid || 0, balance: b.pending ?? b.total, written_off: b.written_off || 0, receipt: null,
    labels: { ...lb, subtotal: lb.subTotal, grand: lb.total, paidLabel: lb.received, balanceLabel: lb.balanceDue },
  };
}

export function purchaseCtx(p: Purchase, s: Settings, cfg: SimpleConfig): PrintCtx {
  const { lang, shop, custom } = base(s, cfg);
  const lb = labels(lang);
  return {
    shop, custom, notes: p.notes || '',
    doc: { kind: 'purchase', title: cfg.title || lb.purchaseSlip, no: p.purchase_no, no_label: lb.purchaseNo, date: p.date, due_date: p.due_date },
    party: { label: lb.farmer, name: p.party_name, place: p.party_place || '', phone: p.party_phone || '' },
    load: p.load_no ? { no: p.load_no, goods: p.load_goods || '', vehicle: '' } : null,
    items: p.items.map((i, n) => ({ n: n + 1, ...i })),
    adjustments: p.deductions.map(d => ({ label: d.label, amount: d.amount, sign: '−' })),
    subtotal: p.gross, total: p.total, paid: p.paid || 0, balance: p.pending ?? p.total, written_off: 0, receipt: null,
    labels: { ...lb, subtotal: lb.goodsValue, grand: lb.netPayable, paidLabel: lb.paid, balanceLabel: lb.stillToPay },
  };
}

/** Money received → receipt; money given / spent → payment voucher. */
export function receiptCtx(e: Entry, s: Settings, cfg: SimpleConfig, categoryText = (c: string) => c): PrintCtx {
  const { lang, shop, custom } = base(s, cfg);
  const lb = labels(lang);
  const isIn = e.type === 'received';
  return {
    shop, custom, notes: e.notes || '',
    doc: { kind: isIn ? 'receipt' : 'voucher', title: cfg.title || (isIn ? lb.receipt : lb.voucher), no: String(e.id), no_label: isIn ? lb.receiptNo : lb.voucherNo, date: e.date, due_date: null },
    party: { label: isIn ? lb.receivedFrom : lb.paidTo, name: e.party_name || '', place: '', phone: e.party_phone || '' },
    load: e.load_no ? { no: e.load_no, goods: e.load_goods || '', vehicle: '' } : null,
    items: [], adjustments: [], subtotal: e.amount, total: e.amount, paid: 0, balance: 0, written_off: 0,
    receipt: { amount: e.amount, purpose: e.purpose || (e.category ? categoryText(e.category) : ''), mode: modeText(e.mode, lang), against: e.against_label || '' },
    labels: { ...lb, subtotal: lb.subTotal, grand: lb.total, paidLabel: lb.paid, balanceLabel: lb.balanceDue },
  };
}

// ---------- Sample data for the designer preview ----------
const SAMPLE_ITEMS = [{ name: 'Tomato', qty: 1200, unit: 'kg', rate: 28, amount: 33600 }, { name: 'Onion', qty: 500, unit: 'kg', rate: 24, amount: 12000 }];
export function sampleCtx(doc: DocType, s: Settings, cfg: SimpleConfig): PrintCtx {
  const today = new Date().toLocaleDateString('en-CA');
  if (doc === 'purchase') {
    return purchaseCtx({
      id: 1, purchase_no: 'P-12', date: today, party_id: 1, load_id: 1, due_date: null, items: SAMPLE_ITEMS,
      deductions: [{ label: 'Commission', amount: 900 }, { label: 'Coolie', amount: 400 }], gross: 45600, total: 44300, notes: '',
      party_name: 'முருகன் (Murugan)', party_phone: '98765 43210', party_place: 'Oddanchatram', load_no: 'L-0007', load_goods: 'Tomato',
      paid: 20000, pending: 24300, status: 'partial',
    }, s, cfg);
  }
  if (doc === 'receipt') {
    return receiptCtx({
      id: 41, date: today, type: 'received', party_id: 2, load_id: null, amount: 25000, purpose: 'Part payment', category: null, returnable: 0,
      due_date: null, against_type: 'bill', against_id: 3, mode: 'upi', notes: '', party_name: 'Ravi Traders', party_phone: '98400 12345', against_label: 'B-23',
    }, s, cfg);
  }
  return saleBillCtx({
    id: 1, bill_no: 'B-23', date: today, party_id: 2, load_id: 1, due_date: null, items: SAMPLE_ITEMS, charges: [{ label: 'Packing', amount: 500 }],
    discount: 100, total: 46000, written_off: 0, write_off_note: null, notes: '', party_name: 'Ravi Traders', party_phone: '98400 12345',
    party_place: 'Bengaluru', load_no: 'L-0007', load_goods: 'Tomato', vehicle_no: 'TN57AB1234', paid: 20000, pending: 26000, status: 'partial',
  }, s, cfg);
}

/** Placeholders a template can use, for the advanced editor's help panel. */
export function placeholderList(doc: DocType) {
  const common = ['shop.name', 'shop.address', 'shop.phone', 'shop.gstin', 'shop.logo', 'doc.title', 'doc.no', 'doc.no_label', 'doc.date', 'doc.due_date',
    'party.label', 'party.name', 'party.place', 'party.phone', 'load.no', 'load.vehicle', 'notes', 'custom.footer', 'custom.header_note', 'labels.total'];
  if (doc === 'receipt') return [...common, 'receipt.amount', 'receipt.purpose', 'receipt.mode', 'receipt.against'];
  return [...common, 'items (n, name, qty, unit, rate, amount)', 'adjustments (label, sign, amount)', 'subtotal', 'total', 'paid', 'balance', 'labels.subtotal', 'labels.grand'];
}
