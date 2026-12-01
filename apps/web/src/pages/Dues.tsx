import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import AccountBalanceWalletRounded from '@mui/icons-material/AccountBalanceWalletRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import { useDues } from '../api';
import { ChoiceGroup, IconBadge, Money, PageHeader, QueryState } from '../components/ui';
import { DueList, useLabels } from '../components/lists';
import { tone } from '../theme';

export function DuesPage() {
  const { t } = useLabels();
  const [sp] = useSearchParams();
  const [late, setLate] = useState(sp.get('late') === '1' ? '1' : '');
  const list = useDues({ late: late === '1' });
  return (
    <>
      <PageHeader title={t('toCollect')} icon={<IconBadge color={tone.dues} size={48}><AccountBalanceWalletRounded /></IconBadge>} />
      <ChoiceGroup value={late} onChange={setLate} options={[{ value: '', label: t('all') }, { value: '1', label: t('lateOnly'), icon: <ScheduleRounded fontSize="small" /> }]} />
      <QueryState q={list}>{() => (
        <Stack spacing={2} sx={{ mt: 2.5 }}>
          <Card sx={{ bgcolor: '#fff7f6', borderColor: '#f6d6d2' }}>
            <CardContent>
              <Typography variant="body2" color="text.secondary">{t('totalPending')}</Typography>
              <Money value={list.data!.reduce((s, d) => s + d.pending, 0)} color="given" size={32} />
            </CardContent>
          </Card>
          <DueList items={list.data!} />
        </Stack>
      )}</QueryState>
    </>
  );
}
