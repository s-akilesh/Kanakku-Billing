import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Button, Card, CardContent, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import MenuBookRounded from '@mui/icons-material/MenuBookRounded';
import StorefrontRounded from '@mui/icons-material/StorefrontRounded';
import TranslateRounded from '@mui/icons-material/TranslateRounded';
import TagRounded from '@mui/icons-material/TagRounded';
import BackupRounded from '@mui/icons-material/BackupRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import { DEFAULT_SETTINGS, type Settings } from '@kanakku/shared';
import { useSave, useSettings } from '../api';
import { ChoiceGroup, IconBadge, PageHeader, QueryState, useToast } from '../components/ui';
import { tone } from '../theme';

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2.5 }}>
          <IconBadge color={tone.load} size={36}>{icon}</IconBadge>
          <Typography variant="subtitle1" fontSize={17}>{title}</Typography>
        </Stack>
        <Box sx={{ display: 'grid', gap: 2 }}>{children}</Box>
      </CardContent>
    </Card>
  );
}

export function SettingsPage() {
  const q = useSettings();
  return <QueryState q={q}>{() => <SettingsForm key="s" initial={q.data!} />}</QueryState>;
}

function SettingsForm({ initial }: { initial: Settings }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const save = useSave();
  const [f, setF] = useState({ ...DEFAULT_SETTINGS, ...initial });
  const set = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    save.mutate({ path: '/settings', method: 'PUT', body: f }, { onSuccess: () => toast(t('saved')), onError: e => toast(e.message, 'error') });
  };

  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 820, display: 'grid', gap: 2.5 }}>
      <PageHeader title={t('settings')} />
      <Section icon={<TranslateRounded />} title={t('language')}>
        <ChoiceGroup value={i18n.language} onChange={l => i18n.changeLanguage(l)} options={[{ value: 'ta', label: 'தமிழ்' }, { value: 'en', label: 'English' }]} />
      </Section>
      <Section icon={<StorefrontRounded />} title={t('business')}>
        <TextField label={t('businessName')} value={f.business_name} onChange={set('business_name')} />
        <TextField label={t('address')} multiline minRows={2} value={f.address} onChange={set('address')} />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('phone')} value={f.phone} onChange={set('phone')} />
          <TextField label={t('gstin')} value={f.gstin} onChange={set('gstin')} />
        </Stack>
      </Section>
      <Section icon={<TagRounded />} title={t('billing')}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('billPrefix')} value={f.bill_prefix} onChange={set('bill_prefix')} />
          <TextField label={t('nextBillNo')} type="number" inputProps={{ min: 1 }} value={f.next_bill_no} onChange={set('next_bill_no')} />
        </Stack>
        <TextField label={t('billFooter')} value={f.bill_footer} onChange={set('bill_footer')} />
      </Section>
      <Section icon={<MenuBookRounded />} title={t('books')}>
        <Typography color="text.secondary">{t('booksHelp')}</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('booksFrom')} type="date" value={f.books_from} onChange={set('books_from')} InputLabelProps={{ shrink: true }} />
          <TextField label={t('openingCash')} type="number" value={f.opening_cash} onChange={set('opening_cash')} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
          <TextField label={t('openingBank')} type="number" value={f.opening_bank} onChange={set('opening_bank')} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
        </Stack>
      </Section>
      <Box><Button type="submit" size="large" variant="contained" startIcon={<CheckRounded />} disabled={save.isPending}>{t('saveChanges')}</Button></Box>
      <Section icon={<BackupRounded />} title={t('backup')}>
        <Typography color="text.secondary">{t('backupHelp')}</Typography>
        <Box><Button variant="outlined" startIcon={<DownloadRounded />} href="/api/backup">{t('backup')}</Button></Box>
      </Section>
    </Box>
  );
}
