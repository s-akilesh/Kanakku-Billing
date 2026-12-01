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
