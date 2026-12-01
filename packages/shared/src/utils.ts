export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** Local date as YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString('en-CA');

export const formatMoney = (n: number | null | undefined) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const formatDate = (d: string | null | undefined) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

export const daysBetween = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 864e5));

/**
 * Simple interest, accrued daily on the principal still owed.
 * Each repayment pays accrued interest first, then principal.
 * Monthly rates use a 30-day month; yearly rates use 365 days.
 */
export function computeLoan(
  loan: { principal: number; interest_rate: number; rate_period: 'month' | 'year'; date: string },
  payments: { date: string; amount: number }[],
  asOf: string = today(),
) {
  const daily = loan.interest_rate / 100 / (loan.rate_period === 'month' ? 30 : 365);
  let out = loan.principal, accrued = 0, interestPaid = 0, principalPaid = 0, last = loan.date;
  for (const p of [...payments].sort((a, b) => a.date.localeCompare(b.date))) {
    accrued += out * daily * daysBetween(last, p.date);
    if (p.date > last) last = p.date;
    const toInterest = Math.min(p.amount, accrued);
    accrued -= toInterest; interestPaid += toInterest;
    const toPrincipal = Math.min(p.amount - toInterest, out);
    out -= toPrincipal; principalPaid += toPrincipal;
  }
  if (out > 0.005 && asOf > last) accrued += out * daily * daysBetween(last, asOf);
  return {
    principal_out: round2(out), interest_due: round2(accrued), total_due: round2(out + accrued),
    interest_paid: round2(interestPaid), principal_paid: round2(principalPaid),
    interest_total: round2(interestPaid + accrued), days: daysBetween(loan.date, asOf),
  };
}

/** Indian-system amount in words, e.g. "Rupees Fifty Six Thousand Four Hundred Only". */
export function amountInWords(n: number): string {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''));
  const three = (x: number) => [x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' : '', x % 100 ? two(x % 100) : ''].filter(Boolean).join(' ');
  const words = (x: number): string => {
    if (!x) return '';
    const parts: string[] = [];
    const cr = Math.floor(x / 1e7); x %= 1e7;
    const lk = Math.floor(x / 1e5); x %= 1e5;
    const th = Math.floor(x / 1e3); x %= 1e3;
    if (cr) parts.push(words(cr) + ' Crore');
    if (lk) parts.push(two(lk) + ' Lakh');
    if (th) parts.push(two(th) + ' Thousand');
    if (x) parts.push(three(x));
    return parts.join(' ');
  };
  const rupees = Math.floor(n);
  const paise = Math.round((n - rupees) * 100);
  return `Rupees ${words(rupees) || 'Zero'}${paise ? ' and ' + two(paise) + ' Paise' : ''} Only`;
}
