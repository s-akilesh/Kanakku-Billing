import type { DocType, EntryType, LoadStatus, LoanKind, PaperSize, PartyRole, RatePeriod, SimpleConfig } from './constants';

export interface PrintTemplate {
  id: number;
  name: string;
  doc_type: DocType;
  mode: 'simple' | 'html';
  paper: PaperSize;
  config: SimpleConfig;
  html: string;
  css: string;
  is_default: 0 | 1;
  updated_at: string;
}

export type PayStatus = 'pending' | 'partial' | 'collected' | 'written_off';
export interface PayInfo {
  paid?: number;
  pending?: number;
  status?: PayStatus;
  overdue?: boolean;
  days_late?: number;
}

export interface Party {
  id: number;
  name: string;
  phone: string | null;
  place: string | null;
  role: PartyRole;
  notes: string | null;
  created_at: string;
  balance: number;
}

export interface Entry extends PayInfo {
  id: number;
  date: string;
  type: EntryType;
  party_id: number | null;
  load_id: number | null;
  amount: number;
  purpose: string | null;
  category: string | null;
  returnable: 0 | 1;
  due_date: string | null;
  against_type: 'entry' | 'bill' | 'purchase' | null;
  against_id: number | null;
  mode: string | null;
  /** Set when the entry was made by another record, e.g. "purchase:3" or "load:5:vehicle". */
  link?: string | null;
  notes: string | null;
  party_name?: string | null;
  party_phone?: string | null;
  load_no?: string | null;
  load_goods?: string | null;
  files?: number;
  against_label?: string | null;
  receipts?: Receipt[];
}

export interface Receipt { id: number; date: string; amount: number; mode: string | null }

export interface BillItem { name: string; qty: number; unit: string; rate: number; amount: number }
export interface BillCharge { label: string; amount: number }

export interface Bill extends PayInfo {
  id: number;
  bill_no: string;
  date: string;
  party_id: number;
  load_id: number | null;
  due_date: string | null;
  items: BillItem[];
  charges: BillCharge[];
  discount: number;
  total: number;
  written_off: number;
  write_off_note: string | null;
  notes: string | null;
  party_name: string;
  party_phone: string | null;
  party_place: string | null;
  load_no: string | null;
  load_goods: string | null;
  vehicle_no: string | null;
  receipts?: Receipt[];
}

/** Farmer purchase bill (what we owe the farmer). */
export interface Purchase extends PayInfo {
  id: number;
  purchase_no: string;
  date: string;
  party_id: number;
  load_id: number | null;
  due_date: string | null;
  items: BillItem[];
  deductions: BillCharge[];
  gross: number;
  total: number;
  notes: string | null;
  party_name: string;
  party_phone: string | null;
  party_place: string | null;
  load_no: string | null;
  load_goods: string | null;
  payments?: Receipt[];
}

export interface Loan {
  id: number;
  loan_no: string;
  party_id: number;
  kind: LoanKind;
  principal: number;
  interest_rate: number;
  rate_period: RatePeriod;
  date: string;
  due_date: string | null;
  load_id: number | null;
  mode: string | null;
  notes: string | null;
  status: 'open' | 'closed';
  party_name: string;
  party_phone: string | null;
  load_no: string | null;
  load_goods: string | null;
  calc: LoanCalc;
  overdue: boolean;
  due_soon: boolean;
  /** Loads this loan paid for (amount used on each). */
  allocations: { load_id: number; load_no: string; goods: string; amount: number }[];
  /** When listed under a load: the part used for that load and its share of interest. */
  allocated?: number;
  interest_share?: number;
}
export interface LoanPayment { id: number; loan_id: number; date: string; amount: number; mode: string | null; notes: string | null }
export interface LoanDetail extends Loan { payments: LoanPayment[] }

export interface LoanCalc {
  principal_out: number;
  interest_due: number;
  total_due: number;
  interest_paid: number;
  principal_paid: number;
  interest_total: number;
  days: number;
}

export type Role = 'owner' | 'staff';
export interface SessionUser { id: number; name: string; role: Role }
export interface User extends SessionUser { active: number; created_at: string }
export interface AuthStatus { setup_needed: boolean; user: SessionUser | null; users: { id: number; name: string; role: Role }[] }
export interface Activity {
  id: number; at: string; user_id: number | null; user_name: string | null; action: string;
  entity: string | null; entity_id: number | null; path: string; detail: string | null;
}
export interface BackupFile { name: string; size: number; created: string; kind: string }
export interface SearchHit { kind: 'party' | 'bill' | 'purchase' | 'load' | 'entry' | 'loan'; id: number; title: string; sub: string; link: string }

export type Book = 'cash' | 'bank';
export interface BookRow {
  date: string;
  kind: 'entry' | 'loan' | 'loan_payment';
  id: number;
  book: Book;
  text: string;
  party_name: string | null;
  in: number;
  out: number;
  balance: number;
  link: string;
}
export interface BookResult {
  book: Book | 'all';
  from: string;
  to: string;
  opening: number;
  money_in: number;
  money_out: number;
  closing: number;
  rows: BookRow[];
}
export interface CashCount { id: number; date: string; counted: number; expected: number; difference: number; note: string | null }

export interface PL { sales: number; bad_debt: number; purchases: number; expenses: number; interest: number; profit: number }
export interface ReportResult {
  from: string;
  to: string;
  pl: PL;
  months: (PL & { month: string })[];
  items: { item: string; bought_qty: number; cost: number; avg_buy: number; sold_qty: number; sales: number; avg_sell: number; margin: number }[];
  farmers: { party_id: number; name: string; bills: number; qty: number; amount: number; avg_rate: number; paid: number; pending: number }[];
  buyers: { party_id: number; name: string; bills: number; qty: number; amount: number; paid: number; pending: number; written_off: number }[];
  ageing: { receivable: AgeBuckets; payable: AgeBuckets };
  expense_by_category: { category: string; amount: number }[];
  counts: { bills: number; purchases: number; loads: number; buyers: number; farmers: number };
}
export interface AgeBuckets { d0_30: number; d31_60: number; d61_90: number; d90: number; total: number }

export interface Rate {
  id: number; date: string; item: string; market: string | null; min_rate: number | null; max_rate: number | null;
  rate: number; unit: string | null; notes: string | null;
}
export interface RateBoardRow { item: string; market: string | null; unit: string | null; latest: Rate; previous: Rate | null; change: number | null; history: { date: string; rate: number }[] }

export interface Settlement {
  settled_at: string;
  profit: number;
  shares: { name: string; percent: number; amount: number }[];
  loss_reason: string | null;
  loss_bearer: string | null;
  notes: string | null;
}

export interface Load {
  id: number;
  load_no: string;
  date: string;
  goods: string;
  quantity: number | null;
  unit: string | null;
  quality: string | null;
  quality_notes: string | null;
  from_place: string | null;
  to_place: string | null;
  vehicle_no: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  status: LoadStatus;
  notes: string | null;
  purchase: number;
  expenses: number;
  sales: number;
  written_off: number;
  interest: number;
  profit: number;
  settled_at: string | null;
  settlement: Settlement | null;
  sent_date: string | null;
  /** "HH:MM" (24-hour) */
  loaded_time: string | null;
  sent_time: string | null;
  expected_date: string | null;
  received_date: string | null;
}

/** One goods line in a vehicle; quantity is the sum of its packages when it has any. */
export interface LoadItem {
  id: number;
  load_id: number;
  name: string;
  unit: string;
  quality: string | null;
  quality_notes: string | null;
  quantity: number | null;
  packages: number;
}

export interface LoadPackage {
  id: number;
  item_id: number;
  seq: number;
  name: string | null;
  weight: number;
}

export interface LoadUpdate {
  id: number;
  load_id: number;
  date: string;
  status: LoadStatus | null;
  note: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  amount: number | null;
}

export interface LoadDetail extends Load {
  collected: number;
  paid_to_farmers: number;
  expenses_by_category: Record<string, number>;
  qty: { bought: number; sold: number; wastage: number; avg_buy: number; avg_sell: number; unit: string; loaded: number };
  entries: Entry[];
  bills: Bill[];
  purchases: Purchase[];
  loans: Loan[];
  updates: LoadUpdate[];
  items: LoadItem[];
  /** Vehicle rent / driver pay saved from the load form (linked expense entries). */
  charges: { vehicle_rent: number | null; driver_pay: number | null; mode: string | null };
}

export interface DueItem extends Required<PayInfo> {
  kind: 'entry' | 'bill' | 'purchase';
  written_off: number;
  id: number;
  party_id: number;
  date: string;
  due_date: string | null;
  amount: number;
  label: string | null;
  party_name?: string;
  party_phone?: string | null;
  party_place?: string | null;
}

export interface PartyDetail extends Party {
  entries: Entry[];
  bills: Bill[];
  purchases: Purchase[];
  loans: Loan[];
  dues: DueItem[];
  payables: DueItem[];
}

export interface Summary {
  to_collect: number;
  to_give: number;
  overdue: number;
  overdue_count: number;
  month_given: number;
  month_received: number;
  month_spent: number;
  month_sales: number;
  active_loads: number;
  to_pay_farmers: number;
  loans_due: number;
  loans_open: number;
  loans_late: number;
  month_purchases: number;
  cash_balance: number;
  bank_balance: number;
  recent: Entry[];
}

export interface Attachment { id: number; file_name: string; mime: string; size: number; created_at: string }
