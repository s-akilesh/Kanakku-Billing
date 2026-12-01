import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, Stack, Table,
  TableBody, TableCell, TableContainer, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import RestoreRounded from '@mui/icons-material/RestoreRounded';
import DesignServicesRounded from '@mui/icons-material/DesignServicesRounded';
import { Link as RouterLink } from 'react-router-dom';
import ImageRounded from '@mui/icons-material/ImageRounded';
import FactCheckRounded from '@mui/icons-material/FactCheckRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ErrorRounded from '@mui/icons-material/ErrorRounded';
import MenuBookRounded from '@mui/icons-material/MenuBookRounded';
import StorefrontRounded from '@mui/icons-material/StorefrontRounded';
import TranslateRounded from '@mui/icons-material/TranslateRounded';
import TagRounded from '@mui/icons-material/TagRounded';
import BackupRounded from '@mui/icons-material/BackupRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import { DEFAULT_SETTINGS, type Settings } from '@kanakku/shared';
import { api, uploadRaw, useBackups, useSave, useSettings } from '../api';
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
    const { logo_file: _logo, ...body } = f; // the logo is saved separately
    save.mutate({ path: '/settings', method: 'PUT', body }, { onSuccess: () => toast(t('saved')), onError: e => toast(e.message, 'error') });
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
        <LogoBox hasLogo={!!initial.logo_file} />
      </Section>
      <Section icon={<TagRounded />} title={t('billing')}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('billPrefix')} value={f.bill_prefix} onChange={set('bill_prefix')} />
          <TextField label={t('nextBillNo')} type="number" inputProps={{ min: 1 }} value={f.next_bill_no} onChange={set('next_bill_no')} />
        </Stack>
        <TextField label={t('billFooter')} value={f.bill_footer} onChange={set('bill_footer')} />
        <Box><Button variant="outlined" startIcon={<DesignServicesRounded />} component={RouterLink} to="/templates">{t('templates')}</Button></Box>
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
      <BackupsSection />
      <DataCheckSection />
    </Box>
  );
}

function LogoBox({ hasLogo }: { hasLogo: boolean }) {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();
  const [v, setV] = useState(0);
  const [gone, setGone] = useState(false);
  const del = useSave();
  const shown = (hasLogo && !gone) || v > 0;
  const upload = async (file?: File) => {
    if (!file) return;
    try { await uploadRaw('/settings/logo', file); setV(Date.now()); setGone(false); await qc.invalidateQueries({ queryKey: ['settings'] }); toast(t('saved')); }
    catch (e) { toast((e as Error).message, 'error'); }
  };
  return (
    <Stack direction="row" spacing={2} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
      {shown && <Box component="img" src={`/api/logo?v=${v}`} alt="" sx={{ height: 56, maxWidth: 160, objectFit: 'contain', border: 1, borderColor: 'divider', borderRadius: 2, p: 0.5 }} />}
      <Button component="label" variant="outlined" startIcon={<ImageRounded />}>{t('uploadLogo')}
        <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></Button>
      {shown && <Button color="error" onClick={() => del.mutate({ path: '/settings/logo', method: 'DELETE' }, { onSuccess: () => { setV(0); setGone(true); } })}>{t('removeLogo')}</Button>}
      <Typography variant="body2" color="text.secondary">{t('logoHelp')}</Typography>
    </Stack>
  );
}

function BackupsSection() {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();
  const list = useBackups();
  const save = useSave<unknown, { name?: string; ok?: boolean }>();
  const [restoring, setRestoring] = useState<{ name?: string; file?: File } | null>(null);
  const [busy, setBusy] = useState(false);
  const doRestore = async () => {
    if (!restoring) return;
    setBusy(true);
    try {
      if (restoring.file) await uploadRaw('/restore', restoring.file);
      else await api(`/backups/${restoring.name}/restore`, { method: 'POST' });
      toast(t('restored'));
      setRestoring(null);
      qc.clear();
      setTimeout(() => window.location.assign('/'), 800);
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };
  const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);
  return (
    <Section icon={<BackupRounded />} title={t('backups')}>
      <Typography color="text.secondary">{t('autoBackupHelp')}</Typography>
      <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        <Button variant="contained" startIcon={<BackupRounded />} disabled={save.isPending}
          onClick={() => save.mutate({ path: '/backups' }, { onSuccess: () => toast(t('saved')), onError: e => toast(e.message, 'error') })}>{t('backupNow')}</Button>
        <Button variant="outlined" startIcon={<DownloadRounded />} href="/api/backup">{t('backup')}</Button>
        <Button component="label" variant="outlined" color="warning" startIcon={<RestoreRounded />}>{t('restoreFile')}
          <input hidden type="file" accept=".db" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setRestoring({ file: f }); }} /></Button>
      </Stack>
      {!!list.data?.length && (
        <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}><Table size="small">
          <TableBody>{list.data.map(b => (
            <TableRow key={b.name} hover>
              <TableCell>{new Date(b.created).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</TableCell>
              <TableCell><Chip size="small" label={t('k_' + b.kind)} /></TableCell>
              <TableCell align="right" sx={{ color: 'text.secondary' }}>{size(b.size)}</TableCell>
              <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                <Tooltip title={t('backup')}><IconButton size="small" href={`/api/backups/${b.name}`}><DownloadRounded fontSize="small" /></IconButton></Tooltip>
                <Button size="small" color="warning" startIcon={<RestoreRounded />} onClick={() => setRestoring({ name: b.name })}>{t('restore')}</Button>
              </TableCell>
            </TableRow>
          ))}</TableBody>
        </Table></TableContainer>
      )}
      <Dialog open={!!restoring} onClose={() => !busy && setRestoring(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{t('restoreTitle')}</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 1 }}>{t('restoreHelp')}</Alert>
          <Typography variant="body2" color="text.secondary">{restoring?.file?.name || restoring?.name}</Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setRestoring(null)} disabled={busy}>{t('cancel')}</Button>
          <Button variant="contained" color="warning" startIcon={<RestoreRounded />} onClick={doRestore} disabled={busy}>{t('restore')}</Button>
        </DialogActions>
      </Dialog>
    </Section>
  );
}

type Check = { key: string; ok: boolean; problems: number; samples: string[] };

/** Runs the server's data check and shows each rule with a tick or the problems found. */
function DataCheckSection() {
  const { t } = useTranslation();
  const [res, setRes] = useState<Check[] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { setRes(await api<Check[]>('/integrity')); } finally { setBusy(false); }
  };
  const bad = res?.filter(r => !r.ok) || [];
  return (
    <Section icon={<FactCheckRounded />} title={t('checkData')}>
      <Typography color="text.secondary">{t('checkDataHelp')}</Typography>
      <Box><Button variant="outlined" startIcon={<FactCheckRounded />} onClick={run} disabled={busy}>{t('checkData')}</Button></Box>
      {res && (bad.length
        ? <Alert severity="warning">{t('checkProblems', { n: bad.reduce((s, b) => s + b.problems, 0) })}</Alert>
        : <Alert severity="success">{t('checkAllGood', { n: res.length })}</Alert>)}
      {res && (
        <Box sx={{ display: 'grid', gap: 0.75 }}>
          {res.map(r => (
            <Box key={r.key}>
              <Stack direction="row" spacing={1} alignItems="center">
                {r.ok ? <CheckCircleRounded fontSize="small" color="success" /> : <ErrorRounded fontSize="small" color="warning" />}
                <Typography fontSize={14.5}>{t('ck_' + r.key, { defaultValue: r.key })}</Typography>
                {!r.ok && <Chip size="small" color="warning" label={r.problems} />}
              </Stack>
              {r.samples.map((x, i) => <Typography key={i} variant="body2" color="text.secondary" sx={{ pl: 3.5 }}>• {x}</Typography>)}
            </Box>
          ))}
        </Box>
      )}
    </Section>
  );
}
