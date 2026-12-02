import { z } from 'zod';
import {
  DOC_TYPES, ENTRY_TYPES, FONT_SIZES, LAYOUTS, LOAD_STATUSES, LOAN_KINDS, PAPER_SIZES, PARTY_ROLES, PRINT_LANGS, RATE_PERIODS,
} from './constants';

// Lenient input helpers: empty values become null, numbers may arrive as strings.
const blank = (v: unknown) => v == null || String(v).trim() === '';
export const optStr = z.preprocess(v => (blank(v) ? null : String(v).trim()), z.string().nullable());
export const optDate = z.preprocess(v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null), z.string().nullable());
export const optTime = z.preprocess(v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v ?? '').slice(0, 5)) ? String(v).slice(0, 5) : null), z.string().nullable());
export const optId = z.preprocess(v => (blank(v) || !Number.isInteger(Number(v)) ? null : Number(v)), z.number().int().nullable());
const money = (label: string) =>
  z.preprocess(v => (blank(v) ? null : Number(v)), z.number({ invalid_type_error: `${label} is not a valid number` })
    .finite(`${label} is not a valid number`).nonnegative(`${label} cannot be negative`).nullable())
    .transform(n => (n == null ? null : Math.round(n * 100) / 100));

export const partyInput = z.object({
  name: optStr.refine(v => !!v, 'Name is required'),
  phone: optStr.default(null),
  place: optStr.default(null),
  role: z.preprocess(v => ((PARTY_ROLES as readonly string[]).includes(String(v)) ? v : 'other'), z.enum(PARTY_ROLES)),
  notes: optStr.default(null),
});
export type PartyInput = z.input<typeof partyInput>;

export const entryInput = z.object({
  type: z.enum(ENTRY_TYPES),
  party_id: optId.default(null),
  load_id: optId.default(null),
  amount: money('Amount').refine(v => v != null && v > 0, 'Amount must be more than 0'),
  purpose: optStr.default(null),
  category: optStr.default(null),
  returnable: z.preprocess(v => (String(v) === '0' || v === false ? 0 : 1), z.number()).default(1),
  due_date: optDate.default(null),
  date: optDate.default(null),
  against: optStr.default(null),
  mode: optStr.default(null),
  notes: optStr.default(null),
}).refine(e => e.type === 'spent' || e.party_id != null, { message: 'Please select the person', path: ['party_id'] });
export type EntryInput = z.input<typeof entryInput>;

export const loadItemInput = z.object({
  id: optId.default(null),
  name: optStr,
  unit: optStr.default(null),
  quality: optStr.default(null),
  quality_notes: optStr.default(null),
  quantity: money('Quantity').default(null),
});
export type LoadItemInput = z.input<typeof loadItemInput>;

export const loadInput = z.object({
  /** Goods lines in the vehicle. Older callers may send only `goods` + `quantity`. */
  items: z.array(loadItemInput).default([]),
  goods: optStr.default(null),
  date: optDate.default(null),
  loaded_time: optTime.default(null),
  sent_date: optDate.default(null),
  sent_time: optTime.default(null),
  expected_date: optDate.default(null),
  received_date: optDate.default(null),
  /** Vehicle rent and driver pay: saved as expense entries linked to this load. */
  vehicle_rent: money('Vehicle rent').default(null),
  driver_pay: money('Driver payment').default(null),
  charge_mode: optStr.default(null),
  quantity: money('Quantity').default(null),
  unit: optStr.default(null),
  quality: optStr.default(null),
  quality_notes: optStr.default(null),
  from_place: optStr.default(null),
  to_place: optStr.default(null),
  vehicle_no: optStr.transform(v => v?.toUpperCase() ?? null).default(null),
  driver_name: optStr.default(null),
  driver_phone: optStr.default(null),
  notes: optStr.default(null),
}).transform(l => {
  let items = l.items.filter(i => i.name);
  if (!items.length && l.goods) items = [{ id: null, name: l.goods, unit: l.unit, quality: l.quality, quality_notes: l.quality_notes, quantity: l.quantity }];
  return { ...l, items };
}).refine(l => l.items.length > 0, { message: 'Please enter the goods (vegetable) name', path: ['items'] });
export type LoadInput = z.input<typeof loadInput>;

export const packageInput = z.object({
  name: optStr.default(null),
  weight: money('Weight').refine(v => v != null && v > 0, 'Weight must be more than 0'),
});
export const packagesInput = z.object({ packages: z.array(packageInput).min(1, 'Nothing to save').max(20000, 'At most 20,000 packages at a time') });
export type PackageInput = z.input<typeof packageInput>;

export const loadUpdateInput = z.object({
  status: z.preprocess(v => ((LOAD_STATUSES as readonly string[]).includes(String(v)) ? v : null), z.enum(LOAD_STATUSES).nullable()),
  date: optDate.default(null),
  note: optStr.default(null),
  driver_name: optStr.default(null),
  driver_phone: optStr.default(null),
  /** Pay for the new driver: saved as a "driver change" expense for the load. */
  amount: money('Amount').default(null),
  mode: optStr.default(null),
}).refine(u => u.status || u.note || u.driver_name || u.amount, 'Nothing to save');
export type LoadUpdateInput = z.input<typeof loadUpdateInput>;

export const billItemInput = z.object({
  name: optStr.transform(v => v ?? ''),
  qty: money('Quantity').transform(v => v ?? 0),
  unit: optStr.transform(v => v ?? ''),
  rate: money('Rate').transform(v => v ?? 0),
});
export const billChargeInput = z.object({
  label: optStr.transform(v => v ?? ''),
  amount: money('Charge').transform(v => v ?? 0),
});
export const billInput = z.object({
  party_id: optId.refine(v => v != null, 'Please select the buyer'),
  load_id: optId.default(null),
  date: optDate.default(null),
  due_date: optDate.default(null),
  items: z.array(billItemInput).default([]),
  charges: z.array(billChargeInput).default([]),
  discount: money('Discount').transform(v => v ?? 0).default(0),
  notes: optStr.default(null),
  paid_now: money('Money received').transform(v => v ?? 0).default(0),
  mode: optStr.default(null),
});
export type BillInput = z.input<typeof billInput>;

/** Farmer purchase bill: items bought, deductions taken, advance adjusted, money paid now. */
export const purchaseInput = z.object({
  party_id: optId.refine(v => v != null, 'Please select the farmer'),
  load_id: optId.default(null),
  date: optDate.default(null),
  due_date: optDate.default(null),
  items: z.array(billItemInput).default([]),
  deductions: z.array(billChargeInput).default([]),
  notes: optStr.default(null),
  advance_adjust: money('Advance adjusted').transform(v => v ?? 0).default(0),
  paid_now: money('Money paid').transform(v => v ?? 0).default(0),
  mode: optStr.default(null),
});
export type PurchaseInput = z.input<typeof purchaseInput>;

export const loanInput = z.object({
  party_id: optId.refine(v => v != null, 'Please select the lender'),
  kind: z.preprocess(v => ((LOAN_KINDS as readonly string[]).includes(String(v)) ? v : 'private'), z.enum(LOAN_KINDS)),
  principal: money('Loan amount').refine(v => v != null && v > 0, 'Loan amount must be more than 0'),
  interest_rate: money('Interest rate').transform(v => v ?? 0).default(0),
  rate_period: z.preprocess(v => ((RATE_PERIODS as readonly string[]).includes(String(v)) ? v : 'month'), z.enum(RATE_PERIODS)),
  date: optDate.default(null),
  due_date: optDate.default(null),
  load_id: optId.default(null),
  /** Loads this money paid for, with how much went to each. */
  loads: z.array(z.object({ load_id: optId, amount: money('Amount for load').transform(v => v ?? 0) })).default([]),
  mode: optStr.default(null),
  notes: optStr.default(null),
});
export type LoanInput = z.input<typeof loanInput>;

export const cashCountInput = z.object({
  date: optDate.default(null),
  counted: money('Cash counted').refine(v => v != null, 'Enter the cash counted'),
  note: optStr.default(null),
});

export const rateInput = z.object({
  date: optDate.default(null),
  item: optStr.refine(v => !!v, 'Enter the vegetable'),
  market: optStr.default(null),
  min_rate: money('Min rate').default(null),
  max_rate: money('Max rate').default(null),
  rate: money('Rate').refine(v => v != null && v > 0, 'Enter the rate'),
  unit: optStr.default(null),
  notes: optStr.default(null),
});

const pin = z.preprocess(v => (v == null ? v : String(v).trim()), z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits'));
export const userInput = z.object({
  name: optStr.refine(v => !!v, 'Name is required'),
  pin,
  role: z.enum(['owner', 'staff']).default('staff'),
});
export const userUpdateInput = z.object({
  name: optStr.optional(),
  pin: pin.optional().or(z.literal('').transform(() => undefined)),
  role: z.enum(['owner', 'staff']).optional(),
  active: z.preprocess(v => (v == null ? undefined : v ? 1 : 0), z.number().optional()),
});

export const templateInput = z.object({
  name: optStr.refine(v => !!v, 'Name is required'),
  doc_type: z.enum(DOC_TYPES),
  mode: z.enum(['simple', 'html']).default('simple'),
  paper: z.enum(PAPER_SIZES).default('A4'),
  // Easy-mode settings; unknown keys are kept so newer options survive older clients.
  config: z.object({
    layout: z.enum(LAYOUTS).default('classic'),
    language: z.enum(PRINT_LANGS).default('both'),
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colour must look like #0f6b4f').default('#0f6b4f'),
    font: z.enum(FONT_SIZES).default('normal'),
    title: z.string().max(80).default(''),
    header_note: z.string().max(500).default(''),
    footer: z.string().max(500).default(''),
    show: z.record(z.boolean()).default({}),
  }).passthrough().default({}),
  html: z.string().max(200_000).default(''),
  css: z.string().max(100_000).default(''),
});
export type TemplateInput = z.input<typeof templateInput>;

export const loanPaymentInput = z.object({
  amount: money('Amount').refine(v => v != null && v > 0, 'Amount must be more than 0'),
  date: optDate.default(null),
  mode: optStr.default(null),
  notes: optStr.default(null),
});

export const writeOffInput = z.object({
  amount: money('Amount').default(null),
  note: optStr.default(null),
});

export const settleInput = z.object({
  shares: z.array(z.object({ name: optStr.transform(v => v ?? ''), percent: money('Share %').transform(v => v ?? 0) })).default([]),
  loss_reason: optStr.default(null),
  loss_bearer: optStr.default(null),
  notes: optStr.default(null),
});
export type SettleInput = z.input<typeof settleInput>;
