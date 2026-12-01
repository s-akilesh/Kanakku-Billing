export const ENTRY_TYPES = ['given', 'received', 'spent'] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export const PARTY_ROLES = ['farmer', 'buyer', 'driver', 'agent', 'lender', 'other'] as const;
export type PartyRole = (typeof PARTY_ROLES)[number];

export const LOAD_STATUSES = ['bought', 'quality', 'loaded', 'onway', 'delivered', 'closed'] as const;
export type LoadStatus = (typeof LOAD_STATUSES)[number];

export const GIVEN_CATEGORIES = ['goods', 'advance', 'loan', 'other'] as const;
export const SPENT_CATEGORIES = ['transport', 'driver', 'driver_change', 'loading', 'commission', 'toll', 'packing', 'other'] as const;
export const ALL_CATEGORIES = new Set<string>([...GIVEN_CATEGORIES, ...SPENT_CATEGORIES]);

export const PAY_MODES = ['cash', 'upi', 'bank', 'cheque'] as const;
/** Which book a payment mode lands in: cash goes to the cash box, everything else to the bank. */
export const bookOf = (mode: string | null | undefined): 'cash' | 'bank' => (!mode || mode === 'cash' ? 'cash' : 'bank');
export const MARKETS = ['Oddanchatram', 'Koyambedu', 'Mettupalayam', 'Ooty', 'Hosur', 'Bengaluru (KR Market)'];
export const UNITS = ['kg', 'ton', 'bag', 'box', 'crate', 'nos'] as const;
export const QUALITY_GRADES = ['A', 'B', 'C', 'Mixed'] as const;
export const VEGETABLES = ['Onion', 'Tomato', 'Potato', 'Cabbage', 'Carrot', 'Beans', 'Brinjal', 'Drumstick', 'Banana', 'Chilli', 'Beetroot', 'Cauliflower'];

/** Deductions taken from a farmer's purchase bill. */
export const PURCHASE_DEDUCTIONS = ['commission', 'coolie', 'weight_loss', 'other'] as const;
export const LOAN_KINDS = ['bank', 'private', 'partner'] as const;
export type LoanKind = (typeof LOAN_KINDS)[number];
export const RATE_PERIODS = ['month', 'year'] as const;
export type RatePeriod = (typeof RATE_PERIODS)[number];
export const LOSS_REASONS = ['price_drop', 'spoilage', 'rejection', 'transport', 'bad_debt', 'other'] as const;

// ---------- Print templates ----------
export const DOC_TYPES = ['sale_bill', 'purchase', 'receipt'] as const;
export type DocType = (typeof DOC_TYPES)[number];
export const PAPER_SIZES = ['A4', 'A5', 'thermal80'] as const;
export type PaperSize = (typeof PAPER_SIZES)[number];
export const LAYOUTS = ['classic', 'modern', 'compact'] as const;
export const PRINT_LANGS = ['en', 'ta', 'both'] as const;
export const FONT_SIZES = ['small', 'normal', 'large'] as const;
/** Parts of a printed document that easy mode can switch on/off. */
export const SHOW_KEYS = [
  'logo', 'address', 'phone', 'gstin', 'party_phone', 'party_place', 'load', 'due_date',
  'item_no', 'unit', 'words', 'paid_balance', 'notes', 'signature', 'footer',
] as const;
export type ShowKey = (typeof SHOW_KEYS)[number];

export interface SimpleConfig {
  layout: (typeof LAYOUTS)[number];
  language: (typeof PRINT_LANGS)[number];
  accent: string;
  font: (typeof FONT_SIZES)[number];
  /** Custom title, e.g. "TAX INVOICE"; empty = default for the document type. */
  title: string;
  header_note: string;
  /** Custom footer; empty = the bill footer from Settings. */
  footer: string;
  show: Record<ShowKey, boolean>;
}

export function defaultSimpleConfig(doc: DocType, paper: PaperSize = 'A4'): SimpleConfig {
  const show = Object.fromEntries(SHOW_KEYS.map(k => [k, true])) as Record<ShowKey, boolean>;
  if (paper === 'thermal80') { show.address = false; show.signature = false; show.item_no = false; }
  if (doc === 'receipt') { show.item_no = false; show.unit = false; show.load = false; show.due_date = false; }
  return { layout: paper === 'thermal80' ? 'compact' : 'classic', language: 'both', accent: '#0f6b4f', font: 'normal', title: '', header_note: '', footer: '', show };
}

export const ATTACHMENT_OWNERS = ['entry', 'load', 'bill', 'party', 'purchase', 'loan'] as const;
export type AttachmentOwner = (typeof ATTACHMENT_OWNERS)[number];

export const DEFAULT_SETTINGS = {
  business_name: 'My Vegetable Traders',
  address: '',
  phone: '',
  gstin: '',
  bill_prefix: 'B-',
  next_bill_no: '1',
  load_prefix: 'L-',
  next_load_no: '1',
  purchase_prefix: 'P-',
  next_purchase_no: '1',
  loan_prefix: 'LN-',
  next_loan_no: '1',
  // Cash / bank book: balances on the day the books start.
  opening_cash: '0',
  opening_bank: '0',
  books_from: '',
  logo_file: '',
  bill_footer: 'Thank you! / நன்றி!',
};
export type Settings = typeof DEFAULT_SETTINGS;
