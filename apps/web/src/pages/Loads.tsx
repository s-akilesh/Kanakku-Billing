import { useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Autocomplete, Box, Button, Card, CardActionArea, CardContent, Checkbox, Divider, FormControlLabel, Grid2 as Grid, LinearProgress,
  List, ListItemButton, Stack, Step, StepLabel, Stepper, TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { Timeline, TimelineConnector, TimelineContent, TimelineDot, TimelineItem, TimelineSeparator, timelineItemClasses } from '@mui/lab';
import LocalShippingRounded from '@mui/icons-material/LocalShippingRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import LocalGasStationRounded from '@mui/icons-material/LocalGasStationRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import CallRounded from '@mui/icons-material/CallRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded';
import StickyNote2Rounded from '@mui/icons-material/StickyNote2Rounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import VerifiedRounded from '@mui/icons-material/VerifiedRounded';
import { LOAD_STATUSES, QUALITY_GRADES, UNITS, VEGETABLES, formatDate, today, type Load, type LoadDetail, type LoadStatus } from '@kanakku/shared';
import { useLoad, useLoads, useSave } from '../api';
import { ChoiceGroup, DetailRows, EmptyState, FieldLabel, IconBadge, Money, PageHeader, QueryState, SectionTitle, StatusChip, useConfirm, useToast } from '../components/ui';
import { FileBox, type FileBoxHandle } from '../components/FileBox';
import { EntryList, useLabels } from '../components/lists';
import { FormCard, SaveBar } from './Entries';
import { tone } from '../theme';

const stepIndex = (s: LoadStatus) => LOAD_STATUSES.indexOf(s);

function RouteText({ l }: { l: Pick<Load, 'from_place' | 'to_place'> }) {
  return (
    <Stack direction="row" spacing={0.75} alignItems="center">
      <span>{l.from_place || '—'}</span><ArrowForwardRounded sx={{ fontSize: 16, color: 'text.secondary' }} /><span>{l.to_place || '—'}</span>
    </Stack>
  );
}

function ProfitChip({ profit }: { profit: number }) {
  const { t } = useLabels();
  const up = profit >= 0;
  return (
    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: up ? tone.received : tone.given }}>
      {up ? <TrendingUpRounded fontSize="small" /> : <TrendingDownRounded fontSize="small" />}
      <Typography variant="body2" fontWeight={700}>{up ? t('profit') : t('loss')} ₹{Math.abs(profit).toLocaleString('en-IN')}</Typography>
    </Stack>
  );
}

export function LoadsPage() {
  const { t } = useLabels();
  const [active, setActive] = useState('1');
  const list = useLoads(active === '1');
  return (
    <>
      <PageHeader title={t('loads')} actions={<Button variant="contained" startIcon={<AddRounded />} component={RouterLink} to="/loads/new">{t('newLoad')}</Button>} />
      <ChoiceGroup value={active} onChange={setActive} options={[{ value: '1', label: t('active') }, { value: '', label: t('all') }]} />
      <QueryState q={list}>{() => list.data!.length ? (
        <Grid container spacing={2} sx={{ mt: 1 }}>
          {list.data!.map(l => {
            const pct = (stepIndex(l.status) / (LOAD_STATUSES.length - 1)) * 100;
            return (
              <Grid key={l.id} size={{ xs: 12, md: 6 }}>
                <Card sx={{ height: '100%' }}>
                  <CardActionArea component={RouterLink} to={`/loads/${l.id}`} sx={{ p: 2.25, height: '100%', display: 'block' }}>
                    <Stack direction="row" spacing={1.75} alignItems="center">
                      <IconBadge color={tone.load}><LocalShippingRounded /></IconBadge>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography fontWeight={700} noWrap>{l.goods}{l.quantity ? ` · ${l.quantity} ${l.unit || ''}` : ''}</Typography>
                        <Typography variant="body2" color="text.secondary">{l.load_no} · {formatDate(l.date)}</Typography>
                      </Box>
                      <Typography variant="caption" sx={{ px: 1.25, py: 0.5, borderRadius: 5, bgcolor: l.status === 'closed' ? '#eef1ef' : '#e6f0ff', color: l.status === 'closed' ? 'text.secondary' : tone.load, fontWeight: 700 }}>
                        {t('st_' + l.status)}
                      </Typography>
                    </Stack>
                    <Box sx={{ color: 'text.secondary', typography: 'body2', mt: 1.5 }}><RouteText l={l} /></Box>
                    <LinearProgress variant="determinate" value={pct} sx={{ my: 1.75, height: 6, borderRadius: 3 }} />
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ flexWrap: 'wrap', gap: 1 }}>
                      <Typography variant="body2" color="text.secondary">{t('sales')}: <b>₹{l.sales.toLocaleString('en-IN')}</b></Typography>
                      <ProfitChip profit={l.profit} />
                    </Stack>
                  </CardActionArea>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      ) : <Box sx={{ mt: 2 }}><EmptyState /></Box>}</QueryState>
    </>
  );
}

// ---------- Form ----------
export function LoadForm() {
  const { id } = useParams();
  const q = useLoad(id);
  if (id && !q.data) return <QueryState q={q}>{() => null}</QueryState>;
  return <LoadFormInner key={id || 'new'} id={id} initial={q.data} />;
}

function LoadFormInner({ id, initial }: { id?: string; initial?: LoadDetail }) {
  const { t } = useLabels();
  const nav = useNavigate();
  const toast = useToast();
  const save = useSave();
  const files = useRef<FileBoxHandle>(null);
  const s = (v: unknown) => (v == null ? '' : String(v));
  const [f, setF] = useState({
    goods: s(initial?.goods), quantity: s(initial?.quantity), unit: initial?.unit || 'kg', quality: s(initial?.quality),
    quality_notes: s(initial?.quality_notes), from_place: s(initial?.from_place), to_place: s(initial?.to_place),
    vehicle_no: s(initial?.vehicle_no), driver_name: s(initial?.driver_name), driver_phone: s(initial?.driver_phone),
    date: initial?.date || today(), notes: s(initial?.notes),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    save.mutate({ path: id ? `/loads/${id}` : '/loads', method: id ? 'PUT' : 'POST', body: f }, {
      onSuccess: async r => { await files.current?.uploadPending(r.id); toast(t('saved')); nav(`/loads/${r.id}`, { replace: true }); },
      onError: e => toast(e.message, 'error'),
    });
  };
  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 860 }}>
      <PageHeader back title={id ? `${initial?.load_no} · ${initial?.goods}` : t('newLoad')} icon={<IconBadge color={tone.load} size={48}><LocalShippingRounded /></IconBadge>} />
      <FormCard>
        <Autocomplete freeSolo options={VEGETABLES} value={f.goods} onInputChange={(_e, v) => setF(s2 => ({ ...s2, goods: v }))}
          renderInput={p => <TextField {...p} label={t('goods')} required />} />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'flex-start' }}>
          <TextField label={t('quantity')} type="number" value={f.quantity} onChange={set('quantity')} inputProps={{ min: 0, step: '0.01', inputMode: 'decimal' }} sx={{ maxWidth: { sm: 220 } }} />
          <Box><FieldLabel>{t('unit')}</FieldLabel><ChoiceGroup value={f.unit} onChange={v => setF({ ...f, unit: v })} options={UNITS.map(u => ({ value: u, label: u }))} /></Box>
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'flex-end' }}>
          <Box><FieldLabel>{t('quality')}</FieldLabel><ChoiceGroup value={f.quality} onChange={v => setF({ ...f, quality: v })} wrap={false}
            options={QUALITY_GRADES.map(g => ({ value: g, label: g, icon: g === 'A' ? <VerifiedRounded fontSize="small" /> : undefined }))} /></Box>
          <TextField label={t('qualityNotes')} value={f.quality_notes} onChange={set('quality_notes')} />
        </Stack>
        <Divider />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('from')} value={f.from_place} onChange={set('from_place')} />
          <TextField label={t('to')} value={f.to_place} onChange={set('to_place')} />
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('vehicle')} value={f.vehicle_no} onChange={set('vehicle_no')} inputProps={{ style: { textTransform: 'uppercase' } }} />
          <TextField label={t('driverName')} value={f.driver_name} onChange={set('driver_name')} />
          <TextField label={t('driverPhone')} inputMode="tel" value={f.driver_phone} onChange={set('driver_phone')} />
        </Stack>
        <TextField label={t('date')} type="date" value={f.date} onChange={set('date')} InputLabelProps={{ shrink: true }} sx={{ maxWidth: { sm: 260 } }} />
        <TextField label={t('notes')} multiline minRows={2} value={f.notes} onChange={set('notes')} />
        {!id && <Box><FieldLabel>{t('files')}</FieldLabel><FileBox ref={files} ownerType="load" /></Box>}
      </FormCard>
      <SaveBar saving={save.isPending} />
    </Box>
  );
}

// ---------- Detail ----------
export function LoadView() {
  const { id } = useParams();
  const q = useLoad(id);
  const { t, cat } = useLabels();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const save = useSave();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'));
  const [u, setU] = useState({ status: '' as string, note: '', driverChanged: false, driver_name: '', driver_phone: '' });

  return (
    <QueryState q={q}>{() => {
      const l = q.data!;
      const idx = stepIndex(l.status);
      const nextStatus = LOAD_STATUSES[Math.min(idx + 1, LOAD_STATUSES.length - 1)];
      const status = u.status || (l.status === 'closed' ? 'note' : nextStatus);
      const addUpdate = (ev: React.FormEvent) => {
        ev.preventDefault();
        const body = { status: status === 'note' ? null : status, note: u.note, driver_name: u.driverChanged ? u.driver_name : '', driver_phone: u.driverChanged ? u.driver_phone : '' };
        save.mutate({ path: `/loads/${l.id}/updates`, body }, {
          onSuccess: () => { toast(t('saved')); setU({ status: '', note: '', driverChanged: false, driver_name: '', driver_phone: '' }); },
          onError: e => toast(e.message, 'error'),
        });
      };
      const remove = async () => {
        if (!(await confirm(t('confirmDelete')))) return;
        save.mutate({ path: `/loads/${l.id}`, method: 'DELETE' }, { onSuccess: () => { toast(t('deleted')); nav('/loads', { replace: true }); } });
      };
      const money = [
        { k: t('purchase'), v: l.purchase, c: tone.given, i: <PaymentsRounded /> },
        { k: t('expenses'), v: l.expenses, c: tone.spent, i: <LocalGasStationRounded /> },
        { k: t('sales'), v: l.sales, c: tone.bill, i: <ReceiptLongRounded />, hint: `${t('paid')}: ₹${l.collected.toLocaleString('en-IN')}` },
        { k: l.profit >= 0 ? t('profit') : t('loss'), v: Math.abs(l.profit), c: l.profit >= 0 ? tone.received : tone.given, i: l.profit >= 0 ? <TrendingUpRounded /> : <TrendingDownRounded /> },
      ];

      return (
        <>
          <PageHeader back title={`${l.goods}${l.quantity ? ` · ${l.quantity} ${l.unit || ''}` : ''}`} subtitle={`${l.load_no} · ${formatDate(l.date)}`}
            icon={<IconBadge color={tone.load} size={48}><LocalShippingRounded /></IconBadge>}
            actions={<>
              <Button variant="outlined" startIcon={<EditRounded />} component={RouterLink} to={`/loads/${l.id}/edit`}>{t('edit')}</Button>
              <Button variant="outlined" color="error" startIcon={<DeleteOutlineRounded />} onClick={remove}>{t('delete')}</Button>
            </>} />

          <Card><CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Stepper activeStep={idx} alternativeLabel={wide} orientation={wide ? 'horizontal' : 'vertical'}>
              {LOAD_STATUSES.map((s, i) => <Step key={s} completed={i < idx || l.status === 'closed'}><StepLabel>{t('st_' + s)}</StepLabel></Step>)}
            </Stepper>
          </CardContent></Card>

          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            {money.map(m => (
              <Grid key={m.k} size={{ xs: 6, lg: 3 }}>
                <Card sx={{ height: '100%' }}><CardContent>
                  <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}><IconBadge color={m.c} size={32}>{m.i}</IconBadge><Typography variant="body2" color="text.secondary">{m.k}</Typography></Stack>
                  <Typography sx={{ fontSize: 22, fontWeight: 700, color: m.c }}>₹{m.v.toLocaleString('en-IN')}</Typography>
                  {m.hint && <Typography variant="caption" color="text.secondary">{m.hint}</Typography>}
                </CardContent></Card>
              </Grid>
            ))}
          </Grid>
          {Object.keys(l.expenses_by_category).length > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              {Object.entries(l.expenses_by_category).map(([c, v]) => `${cat(c)}: ₹${v.toLocaleString('en-IN')}`).join('  ·  ')}
            </Typography>
          )}
          <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap', rowGap: 1 }}>
            <Button variant="contained" sx={{ bgcolor: tone.given }} startIcon={<PaymentsRounded />} component={RouterLink} to={`/new/given?load=${l.id}&returnable=0&cat=goods`}>{t('payGoods')}</Button>
            <Button variant="contained" sx={{ bgcolor: tone.spent }} startIcon={<LocalGasStationRounded />} component={RouterLink} to={`/new/spent?load=${l.id}`}>{t('addExpense')}</Button>
            <Button variant="contained" sx={{ bgcolor: tone.bill }} startIcon={<ReceiptLongRounded />} component={RouterLink} to={`/bills/new?load=${l.id}`}>{t('makeBill')}</Button>
          </Stack>

          <Grid container spacing={3} sx={{ mt: 1 }}>
            <Grid size={{ xs: 12, md: 7 }}>
              <SectionTitle>{t('moneyOfLoad')}</SectionTitle>
              <Stack spacing={2}>
                <EntryList entries={l.entries} />
                {l.bills.length > 0 && (
                  <Card><List disablePadding>{l.bills.map((b, i) => (
                    <Box key={b.id}>{i > 0 && <Divider component="li" />}
                      <ListItemButton component={RouterLink} to={`/bills/${b.id}`} sx={{ px: 2, py: 1.5, gap: 2, borderRadius: 0 }}>
                        <IconBadge color={tone.bill} size={40}><ReceiptLongRounded /></IconBadge>
                        <Box sx={{ flex: 1 }}><Typography fontWeight={600}>{b.bill_no} · {b.party_name}</Typography><Typography variant="body2" color="text.secondary">{formatDate(b.date)}</Typography></Box>
                        <Stack alignItems="flex-end" spacing={0.5}><Money value={b.total} color="bill" /><StatusChip info={b} /></Stack>
                      </ListItemButton>
                    </Box>))}</List></Card>
                )}
              </Stack>

              <SectionTitle>{t('loadDetails')}</SectionTitle>
              <Card><CardContent>
                <DetailRows rows={[
                  [t('route'), <RouteText l={l} />],
                  ...(l.quality ? [[t('quality'), `${l.quality}${l.quality_notes ? ' · ' + l.quality_notes : ''}`] as [string, string]] : []),
                  ...(l.vehicle_no ? [[t('vehicle'), l.vehicle_no] as [string, string]] : []),
                  ...(l.driver_name ? [[t('driverName'), <Stack direction="row" spacing={1} alignItems="center"><span>{l.driver_name}</span>
                    {l.driver_phone && <Button size="small" startIcon={<CallRounded />} href={`tel:${l.driver_phone}`}>{l.driver_phone}</Button>}</Stack>] as [string, React.ReactNode]] : []),
                  ...(l.notes ? [[t('notes'), l.notes] as [string, string]] : []),
                ]} />
              </CardContent></Card>

              <SectionTitle>{t('files')}</SectionTitle>
              <Card><CardContent><FileBox ownerType="load" ownerId={l.id} /></CardContent></Card>
            </Grid>

            <Grid size={{ xs: 12, md: 5 }}>
              <SectionTitle>{t('updates')}</SectionTitle>
              <Card><CardContent>
                <Box component="form" onSubmit={addUpdate} sx={{ display: 'grid', gap: 2 }}>
                  <Box><FieldLabel>{t('moveTo')}</FieldLabel>
                    <ChoiceGroup value={status} onChange={v => setU({ ...u, status: v })}
                      options={[...LOAD_STATUSES.map(s => ({ value: s, label: t('st_' + s) })), { value: 'note', label: t('notes'), icon: <StickyNote2Rounded fontSize="small" /> }]} /></Box>
                  <TextField label={t('notes')} size="small" value={u.note} onChange={e => setU({ ...u, note: e.target.value })} />
                  <FormControlLabel control={<Checkbox checked={u.driverChanged} onChange={e => setU({ ...u, driverChanged: e.target.checked })} />}
                    label={<Stack direction="row" spacing={0.75} alignItems="center"><SwapHorizRounded fontSize="small" /><span>{t('driverChanged')}</span></Stack>} />
                  {u.driverChanged && (
                    <Stack direction="row" spacing={1.5}>
                      <TextField size="small" label={t('driverName')} value={u.driver_name} onChange={e => setU({ ...u, driver_name: e.target.value })} />
                      <TextField size="small" label={t('driverPhone')} value={u.driver_phone} onChange={e => setU({ ...u, driver_phone: e.target.value })} />
                    </Stack>
                  )}
                  <Button type="submit" variant="contained" startIcon={<AddRounded />} disabled={save.isPending}>{t('addUpdate')}</Button>
                </Box>
                <Timeline sx={{ p: 0, mt: 2, mb: 0, [`& .${timelineItemClasses.root}:before`]: { flex: 0, padding: 0 } }}>
                  {[...l.updates].reverse().map((x, i, arr) => (
                    <TimelineItem key={x.id}>
                      <TimelineSeparator>
                        <TimelineDot sx={{ bgcolor: x.status ? 'primary.main' : 'grey.400', boxShadow: 'none' }} />
                        {i < arr.length - 1 && <TimelineConnector />}
                      </TimelineSeparator>
                      <TimelineContent sx={{ pb: 2 }}>
                        <Typography fontWeight={600}>{x.status ? t('st_' + x.status) : t('notes')}</Typography>
                        <Typography variant="caption" color="text.secondary">{formatDate(x.date)}</Typography>
                        {x.driver_name && <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.5 }}><PersonRounded fontSize="small" color="action" />
                          <Typography variant="body2">{t('newDriver')}: {x.driver_name} {x.driver_phone || ''}</Typography></Stack>}
                        {x.note && <Typography variant="body2" sx={{ mt: 0.5 }}>{x.note}</Typography>}
                      </TimelineContent>
                    </TimelineItem>
                  ))}
                </Timeline>
              </CardContent></Card>
            </Grid>
          </Grid>
        </>
      );
    }}</QueryState>
  );
}
