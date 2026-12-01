/** Words printed on documents. Kept apart from screen text so a bill can print in both languages. */
const L = {
  bill: ['BILL', 'பில்'], purchaseSlip: ['PURCHASE SLIP', 'கொள்முதல் சீட்டு'], receipt: ['RECEIPT', 'ரசீது'], voucher: ['PAYMENT VOUCHER', 'பணம் கொடுத்த சீட்டு'],
  billNo: ['Bill No', 'பில் எண்'], purchaseNo: ['Purchase No', 'கொள்முதல் எண்'], receiptNo: ['Receipt No', 'ரசீது எண்'], voucherNo: ['Voucher No', 'சீட்டு எண்'],
  date: ['Date', 'தேதி'], due: ['Due date', 'கடைசி தேதி'], billTo: ['Bill to', 'பெறுநர்'], farmer: ['Farmer', 'விவசாயி'],
  receivedFrom: ['Received from', 'பெற்றது'], paidTo: ['Paid to', 'கொடுக்கப்பட்டது'],
  loadNo: ['Load No', 'லோடு எண்'], vehicle: ['Vehicle', 'வண்டி'], item: ['Item', 'பொருள்'], qty: ['Qty', 'அளவு'], rate: ['Rate', 'விலை'],
  amount: ['Amount', 'தொகை'], subTotal: ['Sub total', 'கூட்டுத்தொகை'], goodsValue: ['Goods value', 'சரக்கு மதிப்பு'], discount: ['Discount', 'தள்ளுபடி'],
  total: ['Total', 'மொத்தம்'], netPayable: ['Net payable', 'கொடுக்க வேண்டியது'], received: ['Received', 'வந்தது'], paid: ['Paid', 'கொடுத்தது'],
  balanceDue: ['Balance to pay', 'மீதி தர வேண்டியது'], stillToPay: ['Still to pay', 'இன்னும் தர வேண்டியது'], inWords: ['Amount in words', 'தொகை எழுத்தில்'],
  signature: ['Authorised signature', 'கையொப்பம்'], notes: ['Notes', 'குறிப்பு'], forWhat: ['For', 'எதற்காக'], mode: ['Paid by', 'செலுத்திய முறை'],
  against: ['Against', 'எதற்கு'], phone: ['Phone', 'போன்'],
  cash: ['Cash', 'ரொக்கம்'], upi: ['UPI', 'UPI'], bank: ['Bank', 'வங்கி'], cheque: ['Cheque', 'செக்'], adjust: ['Adjusted from advance', 'அட்வான்ஸில் கழித்தது'],
} as const;
export type LabelKey = keyof typeof L;
export type PrintLang = 'en' | 'ta' | 'both';

export function label(key: LabelKey, lang: PrintLang): string {
  const [en, ta] = L[key];
  return lang === 'en' ? en : lang === 'ta' ? ta : en === ta ? en : `${en} / ${ta}`;
}
export function labels(lang: PrintLang): Record<LabelKey, string> {
  return Object.fromEntries((Object.keys(L) as LabelKey[]).map(k => [k, label(k, lang)])) as Record<LabelKey, string>;
}
export const LABEL_KEYS = Object.keys(L) as LabelKey[];
