import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tab, Tabs } from '@mui/material';
import AccountBalanceWalletRounded from '@mui/icons-material/AccountBalanceWalletRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import SouthWestRounded from '@mui/icons-material/SouthWestRounded';
import NorthEastRounded from '@mui/icons-material/NorthEastRounded';
import { useDues, usePayables } from '../api';
import { ChoiceGroup, PageHeader, Panel, QueryState, StatStrip } from '../components/ui';
import { formatMoney } from '@kanakku/shared';
import HourglassBottomRounded from '@mui/icons-material/HourglassBottomRounded';
import { DueList, useLabels } from '../components/lists';
import { tone } from '../theme';

export function DuesPage() {
  const { t } = useLabels();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'pay' ? 'pay' : 'collect';
  const [late, setLate] = useState(sp.get('late') === '1' ? '1' : '');
  const dues = useDues({ late: late === '1' });
  const payables = usePayables({ late: late === '1' });
  const allDues = useDues({});
  const allPay = usePayables({});
  const list = tab === 'pay' ? payables : dues;
  const pay = tab === 'pay';
  const all = (pay ? allPay.data : allDues.data) || [];
  const total = all.reduce((s, d) => s + d.pending, 0);
  const lateItems = all.filter(d => d.overdue);
  const oldest = lateItems.reduce((m, d) => Math.max(m, d.days_late), 0);
  return (
    <>
      <PageHeader title={pay ? t('toPay') : t('toCollect')} subtitle={pay ? t('toPaySub') : t('toCollectSub')} />
      <Tabs value={tab} onChange={(_e, v) => setSp(v === 'pay' ? { tab: 'pay' } : {}, { replace: true })} sx={{ mb: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="collect" icon={<SouthWestRounded />} iconPosition="start" label={t('toCollect')} />
        <Tab value="pay" icon={<NorthEastRounded />} iconPosition="start" label={t('toPayFarmers')} />
      </Tabs>
      <StatStrip items={[
        { label: pay ? t('toPayFarmers') : t('totalPending'), value: formatMoney(total), icon: <AccountBalanceWalletRounded />, color: pay ? tone.spent : tone.received, hint: t('itemsCount', { n: all.length }) },
        { label: t('overdue'), value: formatMoney(lateItems.reduce((s, d) => s + d.pending, 0)), icon: <ScheduleRounded />, color: tone.late, hint: t('itemsCount', { n: lateItems.length }) },
        { label: t('oldestLate'), value: oldest ? t('days', { n: oldest }) : '—', icon: <HourglassBottomRounded />, color: '#6b7280' },
      ]} />
      <Panel toolbar={<ChoiceGroup value={late} onChange={setLate} options={[{ value: '', label: t('all') }, { value: '1', label: t('lateOnly'), icon: <ScheduleRounded fontSize="small" /> }]} />}>
        <QueryState q={list}>{() => <DueList items={list.data!} bare />}</QueryState>
      </Panel>
    </>
  );
}
