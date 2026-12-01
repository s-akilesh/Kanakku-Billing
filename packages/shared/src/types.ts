import type { EntryType, LoadStatus, PartyRole } from './constants';

export type PayStatus = 'pending' | 'partial' | 'collected';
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
  against_type: 'entry' | 'bill' | null;
  against_id: number | null;
  mode: string | null;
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
  notes: string | null;
  party_name: string;
  party_phone: string | null;
  party_place: string | null;
  load_no: string | null;
  load_goods: string | null;
  vehicle_no: string | null;
  receipts?: Receipt[];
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
  profit: number;
}

export interface LoadUpdate {
  id: number;
  load_id: number;
  date: string;
  status: LoadStatus | null;
  note: string | null;
  driver_name: string | null;
  driver_phone: string | null;
}

export interface LoadDetail extends Load {
  collected: number;
  expenses_by_category: Record<string, number>;
  entries: Entry[];
  bills: Bill[];
  updates: LoadUpdate[];
}

export interface DueItem extends Required<PayInfo> {
  kind: 'entry' | 'bill';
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
  dues: DueItem[];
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
  recent: Entry[];
}

export interface Attachment { id: number; file_name: string; mime: string; size: number; created_at: string }
