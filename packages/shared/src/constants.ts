export const ENTRY_TYPES = ['given', 'received', 'spent'] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export const PARTY_ROLES = ['farmer', 'buyer', 'driver', 'agent', 'other'] as const;
export type PartyRole = (typeof PARTY_ROLES)[number];

export const LOAD_STATUSES = ['bought', 'quality', 'loaded', 'onway', 'delivered', 'closed'] as const;
export type LoadStatus = (typeof LOAD_STATUSES)[number];

export const GIVEN_CATEGORIES = ['goods', 'advance', 'loan', 'other'] as const;
export const SPENT_CATEGORIES = ['transport', 'driver', 'driver_change', 'loading', 'commission', 'toll', 'packing', 'other'] as const;
export const ALL_CATEGORIES = new Set<string>([...GIVEN_CATEGORIES, ...SPENT_CATEGORIES]);

export const PAY_MODES = ['cash', 'upi', 'bank', 'cheque'] as const;
export const UNITS = ['kg', 'ton', 'bag', 'box', 'crate', 'nos'] as const;
export const QUALITY_GRADES = ['A', 'B', 'C', 'Mixed'] as const;
export const VEGETABLES = ['Onion', 'Tomato', 'Potato', 'Cabbage', 'Carrot', 'Beans', 'Brinjal', 'Drumstick', 'Banana', 'Chilli', 'Beetroot', 'Cauliflower'];

export const ATTACHMENT_OWNERS = ['entry', 'load', 'bill', 'party'] as const;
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
  bill_footer: 'Thank you! / நன்றி!',
};
export type Settings = typeof DEFAULT_SETTINGS;
