import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Button, Card, CardContent, Divider, Grid2 as Grid, Skeleton, Stack, Typography, alpha } from '@mui/material';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import LocalGasStationRounded from '@mui/icons-material/LocalGasStationRounded';
import LocalShippingRounded from '@mui/icons-material/LocalShippingRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import AccountBalanceWalletRounded from '@mui/icons-material/AccountBalanceWalletRounded';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import { formatMoney } from '@kanakku/shared';
import { useReport, useSettings, useSummary } from '../api';
import { useIsOwner, useMe } from '../auth';
import { ChoiceGroup, QueryState, SectionTitle } from '../components/ui';
import { EntryList, useLabels } from '../components/lists';
import { usePeriod } from '../components/period';
import { Donut, LegendTable, LineChart, SERIES, SegmentBar, type Part } from '../components/charts';
import { tone } from '../theme';

/** Big, light number in the reference style: "₹42,400  to collect". */
function BigFigure({ value, label, color, size = 44 }: { value: ReactNode; label: ReactNode; color?: string; size?: number }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: { xs: size * 0.72, md: size }, fontWeight: 300, letterSpacing: '-0.03em', lineHeight: 1.05, color: color || 'text.primary', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </Typography>
      <Typography color="text.secondary" sx={{ mt: 0.5, fontSize: 14 }}>{label}</Typography>
    </Box>
  );
}

function HeadlineStat({ icon, label, value, color, to, hint }: { icon: ReactNode; label: string; value: string | number; color: string; to: string; hint?: string }) {
  return (
    <Box component={RouterLink} to={to} sx={{ display: 'block', color: 'inherit', textDecoration: 'none', p: { xs: 2, md: 2.5 }, transition: 'background .15s', '&:hover': { bgcolor: alpha(color, 0.05) } }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <Box sx={{ width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: alpha(color, 0.12), color, '& svg': { fontSize: 17 } }}>{icon}</Box>
        <Typography fontSize={14} color="text.secondary" noWrap>{label}</Typography>
        <ArrowOutwardRounded sx={{ fontSize: 16, color: 'text.disabled', ml: 'auto !important' }} />
      </Stack>
      <Typography sx={{ fontSize: { xs: 28, md: 36, lg: 40 }, fontWeight: 300, letterSpacing: '-0.03em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }} noWrap>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Box>
  );
}

const QUICK = [
  { to: '/purchases/new', key: 'buy', icon: <ShoppingBasketRounded />, color: tone.spent },
  { to: '/bills/new', key: 'makeBill', icon: <ReceiptLongRounded />, color: tone.bill },
  { to: '/new/given', key: 'gave', icon: <PaymentsRounded />, color: tone.given },
  { to: '/new/received', key: 'got', icon: <SavingsRounded />, color: tone.received },
  { to: '/new/spent', key: 'spent', icon: <LocalGasStationRounded />, color: '#b45309' },
  { to: '/loads/new', key: 'newLoad', icon: <LocalShippingRounded />, color: tone.load },
  { to: '/loans/new', key: 'newLoan', icon: <AccountBalanceRounded />, color: '#0f5f8a', owner: true },
];

export function Home() {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const owner = useIsOwner();
  const summary = useSummary();
  const settings = useSettings();
  const now = new Date().toLocaleDateString(i18n.language === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      <Box sx={{ mb: 3 }}>
        <Typography color="text.secondary" fontSize={14}>{now}</Typography>
        <Typography component="h1" sx={{ fontSize: { xs: 28, md: 40 }, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.15 }}>
          {t('welcomeName', { name: me.name.split(' ')[0] })}
        </Typography>
        <Typography color="text.secondary">{settings.data?.business_name}</Typography>
      </Box>

      <QueryState q={summary}>{() => {
        const s = summary.data!;
        return (
          <Card sx={{ mb: 3 }}>
            <Grid container sx={{ '& > div': { borderRight: { md: '1px solid #e3e8e5' }, borderBottom: { xs: '1px solid #e3e8e5', md: 'none' } }, '& > div:last-of-type': { borderRight: 'none', borderBottom: 'none' } }}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><HeadlineStat icon={<AccountBalanceWalletRounded />} label={t('toCollect')} value={formatMoney(s.to_collect)} color={tone.received} to="/dues" /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><HeadlineStat icon={<ScheduleRounded />} label={t('overdue')} value={formatMoney(s.overdue)} hint={t('lateCount', { n: s.overdue_count })} color={tone.late} to="/dues?late=1" /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><HeadlineStat icon={<ShoppingBasketRounded />} label={t('toPayFarmers')} value={formatMoney(s.to_pay_farmers)} color={tone.spent} to="/dues?tab=pay" /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>{owner
                ? <HeadlineStat icon={<PaymentsRounded />} label={t('cashInHand')} value={formatMoney(s.cash_balance)} hint={`${t('bankBalance')}: ${formatMoney(s.bank_balance)}`} color={tone.load} to="/books" />
                : <HeadlineStat icon={<LocalShippingRounded />} label={t('activeLoads')} value={s.active_loads} color={tone.load} to="/loads" />}</Grid>
            </Grid>
          </Card>
        );
      }}</QueryState>

      <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: '.08em' }}>{t('quickEntry')}</Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1.25, mt: 1, mb: 3.5 }}>
        {QUICK.filter(q => owner || !q.owner).map(q => (
          <Button key={q.to} component={RouterLink} to={q.to} startIcon={q.icon} size="large"
            sx={{ borderRadius: 99, px: 2.25, bgcolor: 'background.paper', color: 'text.primary', border: 1, borderColor: 'divider', '& .MuiButton-startIcon': { color: q.color },
              '&:hover': { borderColor: q.color, bgcolor: alpha(q.color, 0.05) } }}>
            {t(q.key)}
          </Button>
        ))}
      </Stack>

      {owner && <BusinessOverview />}

      <QueryState q={summary}>{() => (
        <>
          <SectionTitle action={<Button component={RouterLink} to="/entries" endIcon={<ArrowForwardRounded />}>{t('seeAll')}</Button>}>{t('recent')}</SectionTitle>
          <EntryList entries={summary.data!.recent} />
        </>
      )}</QueryState>
    </>
  );
}

/** Owner's panel: money flow, where expenses go, sales vs purchases, other figures. */
function BusinessOverview() {
  const { t, cat } = useLabels();
  const p = usePeriod('last6');
  const q = useReport(p.from, p.to);
  return (
    <Card sx={{ mb: 3 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} spacing={1.5} sx={{ px: { xs: 2, md: 3.5 }, pt: 2.5, pb: 2 }}>
        <Box>
          <Typography variant="h6">{t('businessOverview')}</Typography>
          <Typography variant="body2" color="text.secondary">{t('moneyFlowHelp')}</Typography>
        </Box>
        <ChoiceGroup value={p.preset} onChange={v => p.setPreset(v)} wrap={false}
          options={(['thisMonth', 'last3', 'last6', 'thisYear'] as const).map(k => ({ value: k, label: t(k) }))} />
      </Stack>
      <Divider />
      {q.isLoading || !q.data ? (
        <CardContent sx={{ p: 3.5 }}><Skeleton variant="rounded" height={260} /></CardContent>
      ) : (() => {
        const r = q.data;
        const pl = r.pl;
        const flow: Part[] = [
          { label: t('purchase'), value: pl.purchases, color: SERIES[0] },
          { label: t('expenses'), value: pl.expenses, color: SERIES[1] },
          { label: t('profit'), value: Math.max(0, pl.profit), color: SERIES[2] },
          { label: t('interest'), value: pl.interest, color: SERIES[3] },
          { label: t('badDebt'), value: pl.bad_debt, color: SERIES[4] },
        ].filter(x => x.value > 0);
        const flowTotal = flow.reduce((s, x) => s + x.value, 0);
        const expenses: Part[] = r.expense_by_category.slice(0, 7).map((e, i) => ({ label: cat(e.category), value: e.amount, color: SERIES[i] }));
        const rest = r.expense_by_category.slice(7).reduce((s, e) => s + e.amount, 0);
        if (rest) expenses.push({ label: t('c_other'), value: rest, color: SERIES[7] });
        const expTotal = expenses.reduce((s, x) => s + x.value, 0);
        const months = r.months;
        const mLabel = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short' });
        const best = [...r.items].sort((a, b) => b.margin - a.margin)[0];
        const up = pl.profit >= 0;
        return (
          <>
            <Grid container>
              <Grid size={{ xs: 12, md: 7 }} sx={{ p: { xs: 2, md: 3.5 }, borderRight: { md: 1 }, borderColor: { md: 'divider' } }}>
                <Typography fontWeight={700} sx={{ mb: 2 }}>{t('moneyFlow')}</Typography>
                <Stack direction="row" spacing={5} sx={{ mb: 2.5, flexWrap: 'wrap', rowGap: 2 }}>
                  <BigFigure value={formatMoney(pl.sales)} label={t('totalSales')} />
                  <BigFigure value={formatMoney(Math.abs(pl.profit))} label={up ? t('netProfitLabel') : t('netLossLabel')} color={up ? tone.received : tone.given} />
                </Stack>
                <SegmentBar parts={flow} />
                <Box sx={{ mt: 1.5 }}>{flow.length ? <LegendTable parts={flow} total={flowTotal} /> : <Typography color="text.secondary">{t('nothing')}</Typography>}</Box>
              </Grid>
              <Grid size={{ xs: 12, md: 5 }} sx={{ p: { xs: 2, md: 3.5 }, borderTop: { xs: 1, md: 0 }, borderColor: 'divider' }}>
                <Typography fontWeight={700} sx={{ mb: 2 }}>{t('whereExpenses')}</Typography>
                {expTotal ? (
                  <Stack direction={{ xs: 'column', sm: 'row', md: 'column', xl: 'row' }} spacing={3} alignItems="center">
                    <Donut parts={expenses} size={180} center={<Box><Typography fontWeight={700} fontSize={18}>{formatMoney(expTotal)}</Typography>
                      <Typography variant="caption" color="text.secondary">{t('totalExpenses')}</Typography></Box>} />
                    <Box sx={{ flex: 1, width: '100%' }}><LegendTable parts={expenses} total={expTotal} /></Box>
                  </Stack>
                ) : <Typography color="text.secondary">{t('nothing')}</Typography>}
              </Grid>
            </Grid>
            <Divider />
            <Box sx={{ p: { xs: 2, md: 3.5 } }}>
              <Typography fontWeight={700} sx={{ mb: 2 }}>{t('salesVsPurchases')}</Typography>
              <Stack direction="row" spacing={5} sx={{ mb: 2, flexWrap: 'wrap', rowGap: 2 }}>
                <BigFigure value={formatMoney(pl.sales)} label={t('totalSales')} size={36} />
                <BigFigure value={formatMoney(pl.purchases)} label={t('totalPurchases')} size={36} />
              </Stack>
              <LineChart labels={months.map(m => mLabel(m.month))} series={[
                { label: t('sales'), color: SERIES[0], values: months.map(m => m.sales) },
                { label: t('purchases'), color: SERIES[1], values: months.map(m => m.purchases) },
              ]} />
            </Box>
            <Divider />
            <Box sx={{ p: { xs: 2, md: 3.5 } }}>
              <Typography fontWeight={700} sx={{ mb: 2.5 }}>{t('otherData')}</Typography>
              <Grid container spacing={3}>
                <Grid size={{ xs: 6, md: 2 }}><BigFigure value={r.counts.bills} label={t('billsMade')} size={40} /></Grid>
                <Grid size={{ xs: 6, md: 2 }}><BigFigure value={r.counts.purchases} label={t('purchasesMade')} size={40} /></Grid>
                <Grid size={{ xs: 6, md: 2 }}><BigFigure value={r.counts.loads} label={t('loadsCount')} size={40} /></Grid>
                <Grid size={{ xs: 6, md: 2 }}><BigFigure value={r.counts.buyers} label={t('buyersCount')} size={40} /></Grid>
                <Grid size={{ xs: 6, md: 2 }}><BigFigure value={r.counts.farmers} label={t('farmersCount')} size={40} /></Grid>
                <Grid size={{ xs: 6, md: 2 }}><BigFigure value={best ? best.item : '—'} label={best ? `${t('bestItem')} · ${formatMoney(best.margin)}` : t('bestItem')} size={32} /></Grid>
              </Grid>
            </Box>
          </>
        );
      })()}
    </Card>
  );
}
