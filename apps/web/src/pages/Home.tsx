import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Button, Grid2 as Grid, Typography } from '@mui/material';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import LocalGasStationRounded from '@mui/icons-material/LocalGasStationRounded';
import LocalShippingRounded from '@mui/icons-material/LocalShippingRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import AccountBalanceWalletRounded from '@mui/icons-material/AccountBalanceWalletRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import SouthWestRounded from '@mui/icons-material/SouthWestRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import { formatMoney } from '@kanakku/shared';
import { useSettings, useSummary } from '../api';
import { useIsOwner } from '../auth';
import { ActionCard, QueryState, SectionTitle, StatCard } from '../components/ui';
import { EntryList } from '../components/lists';
import { tone } from '../theme';

export function Home() {
  const { t, i18n } = useTranslation();
  const summary = useSummary();
  const settings = useSettings();
  const owner = useIsOwner();
  const now = new Date().toLocaleDateString(i18n.language === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  const actions = [
    { to: '/purchases/new', icon: <ShoppingBasketRounded />, title: t('buy'), sub: t('buySub'), color: tone.spent },
    { to: '/bills/new', icon: <ReceiptLongRounded />, title: t('makeBill'), sub: t('makeBillSub'), color: tone.bill },
    { to: '/new/given', icon: <PaymentsRounded />, title: t('gave'), sub: t('gaveSub'), color: tone.given },
    { to: '/new/received', icon: <SavingsRounded />, title: t('got'), sub: t('gotSub'), color: tone.received },
    { to: '/loads/new', icon: <LocalShippingRounded />, title: t('newLoad'), sub: t('newLoadSub'), color: tone.load },
    { to: '/new/spent', icon: <LocalGasStationRounded />, title: t('spent'), sub: t('spentSub'), color: '#b45309' },
    { to: '/loans/new', icon: <AccountBalanceRounded />, title: t('newLoan'), sub: t('loanSub'), color: '#0f5f8a', owner: true },
    { to: '/dues', icon: <AccountBalanceWalletRounded />, title: t('toCollect'), sub: t('toCollectSub'), color: tone.dues },
  ].filter(a => owner || !a.owner);

  return (
    <>
      <Box sx={{ mb: 3 }}>
        <Typography variant="body2" color="text.secondary">{now}</Typography>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: 26, md: 32 } }}>{settings.data?.business_name || t('appName')}</Typography>
      </Box>

      <Grid container spacing={2}>
        {actions.map(({ owner: _o, ...a }) => <Grid key={a.to} size={{ xs: 12, sm: 6, lg: 3 }}><ActionCard {...a} /></Grid>)}
      </Grid>

      <QueryState q={summary}>{() => {
        const s = summary.data!;
        return (
          <>
            <SectionTitle>{t('overview')}</SectionTitle>
            <Grid container spacing={2}>
              <Grid size={{ xs: 6, md: 4 }}><StatCard label={t('toCollect')} value={formatMoney(s.to_collect)} icon={<AccountBalanceWalletRounded />} color={tone.received} to="/dues" /></Grid>
              <Grid size={{ xs: 6, md: 4 }}><StatCard label={t('overdue')} value={formatMoney(s.overdue)} hint={`${s.overdue_count} ${t('dues')}`} icon={<ScheduleRounded />} color={tone.late} to="/dues?late=1" /></Grid>
              <Grid size={{ xs: 6, md: 4 }}><StatCard label={t('toPayFarmers')} value={formatMoney(s.to_pay_farmers)} icon={<ShoppingBasketRounded />} color={tone.spent} to="/dues?tab=pay" /></Grid>
              {owner && <><Grid size={{ xs: 6, md: 4 }}><StatCard label={t('loansDue')} value={formatMoney(s.loans_due)}
                hint={s.loans_late ? `${s.loans_late} ${t('dueSoon')} / ${t('late')}` : `${s.loans_open} ${t('loanOpen')}`} icon={<AccountBalanceRounded />} color="#0f5f8a" to="/loans" /></Grid>
              <Grid size={{ xs: 6, md: 4 }}><StatCard label={t('cashInHand')} value={formatMoney(s.cash_balance)} icon={<PaymentsRounded />} color={s.cash_balance < 0 ? tone.late : tone.received} to="/books" /></Grid>
              <Grid size={{ xs: 6, md: 4 }}><StatCard label={t('bankBalance')} value={formatMoney(s.bank_balance)} icon={<AccountBalanceRounded />} color={tone.load} to="/books" hint={`${s.active_loads} ${t('activeLoads')}`} /></Grid></>}
              {!owner && <Grid size={{ xs: 6, md: 4 }}><StatCard label={t('activeLoads')} value={s.active_loads} icon={<LocalShippingRounded />} color={tone.load} to="/loads" /></Grid>}
            </Grid>

            <SectionTitle>{t('thisMonth')}</SectionTitle>
            <Grid container spacing={2}>
              <Grid size={{ xs: 6, lg: 3 }}><StatCard label={t('purchases')} value={formatMoney(s.month_purchases)} icon={<ShoppingBasketRounded />} color={tone.spent} to="/purchases" /></Grid>
              <Grid size={{ xs: 6, lg: 3 }}><StatCard label={t('receivedTitle')} value={formatMoney(s.month_received)} icon={<SouthWestRounded />} color={tone.received} to="/entries?type=received" /></Grid>
              <Grid size={{ xs: 6, lg: 3 }}><StatCard label={t('spentTitle')} value={formatMoney(s.month_spent)} icon={<LocalGasStationRounded />} color="#b45309" to="/entries?type=spent" /></Grid>
              <Grid size={{ xs: 6, lg: 3 }}><StatCard label={t('sales')} value={formatMoney(s.month_sales)} icon={<TrendingUpRounded />} color={tone.bill} to="/bills" /></Grid>
            </Grid>

            <SectionTitle action={<Button component={RouterLink} to="/entries" endIcon={<ArrowForwardRounded />}>{t('seeAll')}</Button>}>{t('recent')}</SectionTitle>
            <EntryList entries={s.recent} />
          </>
        );
      }}</QueryState>
    </>
  );
}
