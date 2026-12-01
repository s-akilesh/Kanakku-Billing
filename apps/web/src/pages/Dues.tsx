import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent, Stack, Tab, Tabs, Typography } from '@mui/material';
import AccountBalanceWalletRounded from '@mui/icons-material/AccountBalanceWalletRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import SouthWestRounded from '@mui/icons-material/SouthWestRounded';
import NorthEastRounded from '@mui/icons-material/NorthEastRounded';
import { useDues, usePayables } from '../api';
import { ChoiceGroup, IconBadge, Money, PageHeader, QueryState } from '../components/ui';
import { DueList, useLabels } from '../components/lists';
import { tone } from '../theme';

export function DuesPage() {
  const { t } = useLabels();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'pay' ? 'pay' : 'collect';
  const [late, setLate] = useState(sp.get('late') === '1' ? '1' : '');
  const dues = useDues({ late: late === '1' });
  const payables = usePayables({ late: late === '1' });
  const list = tab === 'pay' ? payables : dues;
  const pay = tab === 'pay';
  return (
    <>
      <PageHeader title={pay ? t('toPay') : t('toCollect')} icon={<IconBadge color={pay ? tone.spent : tone.dues} size={48}><AccountBalanceWalletRounded /></IconBadge>} />
      <Tabs value={tab} onChange={(_e, v) => setSp(v === 'pay' ? { tab: 'pay' } : {}, { replace: true })} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="collect" icon={<SouthWestRounded />} iconPosition="start" label={t('toCollect')} />
        <Tab value="pay" icon={<NorthEastRounded />} iconPosition="start" label={t('toPayFarmers')} />
      </Tabs>
      <ChoiceGroup value={late} onChange={setLate} options={[{ value: '', label: t('all') }, { value: '1', label: t('lateOnly'), icon: <ScheduleRounded fontSize="small" /> }]} />
      <QueryState q={list}>{() => (
        <Stack spacing={2} sx={{ mt: 2.5 }}>
          <Card sx={{ bgcolor: pay ? '#fffaf3' : '#fff7f6', borderColor: pay ? '#f5e1c4' : '#f6d6d2' }}>
            <CardContent>
              <Typography variant="body2" color="text.secondary">{pay ? t('toPayFarmers') : t('totalPending')}</Typography>
              <Money value={list.data!.reduce((s, d) => s + d.pending, 0)} color={pay ? 'spent' : 'given'} size={32} />
            </CardContent>
          </Card>
          <DueList items={list.data!} />
        </Stack>
      )}</QueryState>
    </>
  );
}
