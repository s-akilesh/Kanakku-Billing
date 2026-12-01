import { z } from 'zod';
import { ENTRY_TYPES, LOAD_STATUSES, PARTY_ROLES } from './constants';

// Lenient input helpers: empty values become null, numbers may arrive as strings.
const blank = (v: unknown) => v == null || String(v).trim() === '';
export const optStr = z.preprocess(v => (blank(v) ? null : String(v).trim()), z.string().nullable());
export const optDate = z.preprocess(v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null), z.string().nullable());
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

export const loadInput = z.object({
  goods: optStr.refine(v => !!v, 'Please enter the goods (vegetable) name'),
  date: optDate.default(null),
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
});
export type LoadInput = z.input<typeof loadInput>;

export const loadUpdateInput = z.object({
  status: z.preprocess(v => ((LOAD_STATUSES as readonly string[]).includes(String(v)) ? v : null), z.enum(LOAD_STATUSES).nullable()),
  date: optDate.default(null),
  note: optStr.default(null),
  driver_name: optStr.default(null),
  driver_phone: optStr.default(null),
}).refine(u => u.status || u.note || u.driver_name, 'Nothing to save');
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
