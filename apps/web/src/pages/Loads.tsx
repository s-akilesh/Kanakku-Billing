import { useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Autocomplete, Box, Button, Card, CardActionArea, CardContent, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  FormControlLabel, Grid2 as Grid, IconButton, InputAdornment, LinearProgress, List, ListItemButton, Stack, Step, StepLabel, Stepper, TextField,
  Typography, useMediaQuery, useTheme,
} from '@mui/material';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import LockOpenRounded from '@mui/icons-material/LockOpenRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { LoanList } from './Loans';
import { Timeline, TimelineConnector, TimelineContent, TimelineDot, TimelineItem, TimelineSeparator, timelineItemClasses } from '@mui/lab';
import LocalShippingRounded from '@mui/icons-material/LocalShippingRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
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
import { LOAD_STATUSES, LOSS_REASONS, QUALITY_GRADES, UNITS, VEGETABLES, formatDate, formatMoney, today, type Load, type LoadDetail, type LoadStatus } from '@kanakku/shared';
import { useLoad, useLoads, useSave } from '../api';
import { ChoiceGroup, DetailRows, EmptyState, FieldLabel, IconBadge, Money, PageHeader, QueryState, SectionTitle, StatStrip, StatusChip, useConfirm, useToast } from '../components/ui';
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
      <PageHeader title={t('loads')} subtitle={t('loadsSub')} actions={<Button variant="contained" startIcon={<AddRounded />} component={RouterLink} to="/loads/new">{t('newLoad')}</Button>} />
      {list.data && (() => {
        const ls = list.data;
        const profit = ls.reduce((s, l) => s + l.profit, 0);
        return <StatStrip items={[
          { label: active ? t('activeLoads') : t('loads'), value: ls.length, icon: <LocalShippingRounded />, color: tone.load },
          { label: t('sales'), value: formatMoney(ls.reduce((s, l) => s + l.sales, 0)), icon: <ReceiptLongRounded />, color: tone.bill },
          { label: t('purchase'), value: formatMoney(ls.reduce((s, l) => s + l.purchase, 0)), icon: <ShoppingBasketRounded />, color: tone.spent },
          { label: profit >= 0 ? t('profit') : t('loss'), value: formatMoney(Math.abs(profit)), icon: profit >= 0 ? <TrendingUpRounded /> : <TrendingDownRounded />, color: profit >= 0 ? tone.received : tone.given },
        ]} />;
      })()}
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
  const [settling, setSettling] = useState(false);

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
      const up = l.profit >= 0;
      const pl: [string, number, string, React.ReactNode?][] = [
        [t('sales'), l.sales, tone.bill, `${t('paid')}: ${formatMoney(l.collected)}`],
        ...(l.written_off ? [[t('badDebt'), -l.written_off, tone.late] as [string, number, string]] : []),
        [t('purchase'), -l.purchase, tone.given, l.purchases.length ? `${t('paid_out')}: ${formatMoney(l.paid_to_farmers)}` : undefined],
        [t('expenses'), -l.expenses, tone.spent, Object.keys(l.expenses_by_category).length ? Object.entries(l.expenses_by_category).map(([c, v]) => `${cat(c)} ${formatMoney(v)}`).join(' · ') : undefined],
        ...(l.interest || l.loans.length ? [[t('interest'), -l.interest, '#0f5f8a'] as [string, number, string]] : []),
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

          {l.settlement && <SettledBanner l={l} />}

          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid size={{ xs: 12, md: 7 }}>
              <Card sx={{ height: '100%' }}><CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                <Typography variant="subtitle1" sx={{ mb: 1.5 }}>{t('moneyOfLoad')}</Typography>
                <Stack spacing={1.25}>
                  {pl.map(([k, v, c, hint]) => (
                    <Stack key={k} direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
                      <Box><Typography>{k}</Typography>{hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}</Box>
                      <Typography sx={{ fontWeight: 700, color: c, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{v < 0 ? '− ' : '+ '}{formatMoney(Math.abs(v))}</Typography>
                    </Stack>
                  ))}
                  <Divider />
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ color: up ? tone.received : tone.given }}>
                      {up ? <TrendingUpRounded /> : <TrendingDownRounded />}<Typography fontWeight={800} fontSize={18}>{up ? t('netProfit') : t('netLoss')}</Typography>
                    </Stack>
                    <Typography sx={{ fontSize: 26, fontWeight: 800, color: up ? tone.received : tone.given }}>{formatMoney(Math.abs(l.profit))}</Typography>
                  </Stack>
                </Stack>
              </CardContent></Card>
            </Grid>
            <Grid size={{ xs: 12, md: 5 }}>
              <Card sx={{ height: '100%' }}><CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                <Typography variant="subtitle1" sx={{ mb: 1.5 }}>{t('quantityCheck')}</Typography>
                {l.qty.bought || l.qty.sold ? (
                  <Grid container spacing={1.5}>
                    {[[t('bought'), `${l.qty.bought} ${l.qty.unit}`], [t('sold'), `${l.qty.sold} ${l.qty.unit}`],
                      [t('wastage'), `${l.qty.wastage} ${l.qty.unit}`, l.qty.wastage > 0 ? tone.late : undefined],
                      [t('avgBuy'), l.qty.avg_buy ? `${formatMoney(l.qty.avg_buy)}/${l.qty.unit}` : '—'],
                      [t('avgSell'), l.qty.avg_sell ? `${formatMoney(l.qty.avg_sell)}/${l.qty.unit}` : '—'],
                      [t('profit') + ' / ' + l.qty.unit, l.qty.avg_buy && l.qty.avg_sell ? formatMoney(l.qty.avg_sell - l.qty.avg_buy) : '—'],
                    ].map(([k, v, c]) => (
                      <Grid key={k} size={6}><Typography variant="caption" color="text.secondary">{k}</Typography><Typography fontWeight={700} sx={{ color: c }}>{v}</Typography></Grid>
                    ))}
                  </Grid>
                ) : <Typography variant="body2" color="text.secondary">{t('nothing')}</Typography>}
              </CardContent></Card>
            </Grid>
          </Grid>

          <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap', rowGap: 1 }}>
            <Button variant="contained" sx={{ bgcolor: tone.spent }} startIcon={<ShoppingBasketRounded />} component={RouterLink} to={`/purchases/new?load=${l.id}`}>{t('buy')}</Button>
            <Button variant="contained" sx={{ bgcolor: tone.bill }} startIcon={<ReceiptLongRounded />} component={RouterLink} to={`/bills/new?load=${l.id}`}>{t('makeBill')}</Button>
            <Button variant="outlined" startIcon={<LocalGasStationRounded />} component={RouterLink} to={`/new/spent?load=${l.id}`}>{t('addExpense')}</Button>
            <Button variant="outlined" startIcon={<AccountBalanceRounded />} component={RouterLink} to={`/loans/new?load=${l.id}`}>{t('newLoan')}</Button>
            {!l.settlement && <Button variant="contained" color="primary" startIcon={<TaskAltRounded />} onClick={() => setSettling(true)}>{t('settle')}</Button>}
          </Stack>
          <SettleDialog open={settling} onClose={() => setSettling(false)} l={l} />

          <Grid container spacing={3} sx={{ mt: 1 }}>
            <Grid size={{ xs: 12, md: 7 }}>
              {l.purchases.length > 0 && <>
                <SectionTitle>{t('purchases')}</SectionTitle>
                <Card><List disablePadding>{l.purchases.map((p, i) => (
                  <Box key={p.id}>{i > 0 && <Divider component="li" />}
                    <ListItemButton component={RouterLink} to={`/purchases/${p.id}`} sx={{ px: 2, py: 1.5, gap: 2, borderRadius: 0 }}>
                      <IconBadge color={tone.spent} size={40}><ShoppingBasketRounded /></IconBadge>
                      <Box sx={{ flex: 1, minWidth: 0 }}><Typography fontWeight={600} noWrap>{p.purchase_no} · {p.party_name}</Typography>
                        <Typography variant="body2" color="text.secondary" noWrap>{p.items.map(it => `${it.qty} ${it.unit} @ ${formatMoney(it.rate)}`).join(', ')}</Typography></Box>
                      <Stack alignItems="flex-end" spacing={0.5}><Money value={p.total} color="spent" /><StatusChip info={p} paidLabel /></Stack>
                    </ListItemButton>
                  </Box>))}</List></Card>
              </>}
              {l.loans.length > 0 && <><SectionTitle>{t('loans')}</SectionTitle><LoanList loans={l.loans} /></>}
              <SectionTitle>{t('entries')}</SectionTitle>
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

// ---------- Settlement ----------
function SettleDialog({ open, onClose, l }: { open: boolean; onClose: () => void; l: LoadDetail }) {
  const { t } = useLabels();
  const toast = useToast();
  const save = useSave();
  const [shares, setShares] = useState<{ name: string; percent: string }[]>([]);
  const [reason, setReason] = useState('');
  const [bearer, setBearer] = useState('');
  const [notes, setNotes] = useState('');
  const up = l.profit >= 0;
  const buyersOwe = l.bills.reduce((s, b) => s + (b.pending || 0), 0);
  const oweFarmers = l.purchases.reduce((s, p) => s + (p.pending || 0), 0);
  const loanDue = l.loans.reduce((s, x) => s + x.calc.total_due, 0);
  const open_ = [[t('buyersStillOwe'), buyersOwe], [t('weStillOweFarmers'), oweFarmers], [t('loanStillDue'), loanDue]].filter(([, v]) => (v as number) > 0.005) as [string, number][];
  const pctTotal = shares.reduce((s, x) => s + (Number(x.percent) || 0), 0);

  const submit = () => save.mutate({ path: `/loads/${l.id}/settle`, body: { shares, loss_reason: reason, loss_bearer: bearer, notes } }, {
    onSuccess: () => { toast(t('loadSettled')); onClose(); },
    onError: e => toast(e.message, 'error'),
  });
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><TaskAltRounded color="primary" />{t('settleTitle')}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2.5 }}>
        <Typography color="text.secondary">{t('settleHelp')}</Typography>
        <Card variant="outlined" sx={{ bgcolor: up ? '#f3faf6' : '#fff6f5' }}><CardContent>
          <Typography variant="body2" color="text.secondary">{up ? t('netProfit') : t('netLoss')}</Typography>
          <Typography sx={{ fontSize: 30, fontWeight: 800, color: up ? tone.received : tone.given }}>{formatMoney(Math.abs(l.profit))}</Typography>
        </CardContent></Card>
        {open_.length > 0 && (
          <Alert severity="warning">
            <Typography fontWeight={700} sx={{ mb: 0.5 }}>{t('beforeSettle')}</Typography>
            {open_.map(([k, v]) => <div key={k}>{k}: <b>{formatMoney(v)}</b></div>)}
          </Alert>
        )}
        {up ? (
          <Box>
            <FieldLabel>{t('shares')}</FieldLabel>
            <Stack spacing={1.25}>
              {shares.map((s, i) => (
                <Stack key={i} direction="row" spacing={1.25} alignItems="center">
                  <TextField size="small" label={t('name')} value={s.name} onChange={e => setShares(a => a.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} sx={{ flex: 2 }} />
                  <TextField size="small" label={t('sharePercent')} type="number" value={s.percent} onChange={e => setShares(a => a.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))} sx={{ flex: 1 }}
                    InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }} />
                  <Typography sx={{ minWidth: 90, textAlign: 'right', fontWeight: 700 }}>{formatMoney((l.profit * (Number(s.percent) || 0)) / 100)}</Typography>
                  <IconButton onClick={() => setShares(a => a.filter((_, j) => j !== i))}><CloseRounded /></IconButton>
                </Stack>
              ))}
            </Stack>
            <Button startIcon={<AddRounded />} onClick={() => setShares(a => [...a, { name: '', percent: a.length ? '' : '50' }])} sx={{ mt: 1 }}>{t('addShare')}</Button>
            {pctTotal > 100 && <Typography color="error" variant="body2">{t('sharePercent')}: {pctTotal}%</Typography>}
          </Box>
        ) : (
          <>
            <Box><FieldLabel required>{t('lossReason')}</FieldLabel>
              <ChoiceGroup value={reason} onChange={setReason} color={tone.given} options={LOSS_REASONS.map(r => ({ value: r, label: t('lr_' + r) }))} /></Box>
            <TextField label={t('lossBearer')} value={bearer} onChange={e => setBearer(e.target.value)} />
          </>
        )}
        <TextField label={t('notes')} multiline minRows={2} value={notes} onChange={e => setNotes(e.target.value)} />
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}>
        <Button onClick={onClose}>{t('cancel')}</Button>
        <Button variant="contained" size="large" startIcon={<TaskAltRounded />} onClick={submit} disabled={save.isPending || (!up && !reason) || pctTotal > 100}>{t('settle')}</Button>
      </DialogActions>
    </Dialog>
  );
}

function SettledBanner({ l }: { l: LoadDetail }) {
  const { t } = useLabels();
  const save = useSave();
  const s = l.settlement!;
  const up = s.profit >= 0;
  return (
    <Alert severity={up ? 'success' : 'warning'} icon={<TaskAltRounded />} sx={{ mt: 2 }}
      action={<Button color="inherit" size="small" startIcon={<LockOpenRounded />} onClick={() => save.mutate({ path: `/loads/${l.id}/settle`, method: 'DELETE' })}>{t('reopen')}</Button>}>
      <Typography fontWeight={700}>{t('settledOn', { d: formatDate(s.settled_at) })} · {up ? t('netProfit') : t('netLoss')} {formatMoney(Math.abs(s.profit))}</Typography>
      {s.shares.length > 0 && <div>{s.shares.map(x => `${x.name} ${x.percent}% = ${formatMoney(x.amount)}`).join(' · ')}</div>}
      {s.loss_reason && <div>{t('reason')}: {t('lr_' + s.loss_reason)}{s.loss_bearer ? ` · ${t('borneBy')}: ${s.loss_bearer}` : ''}</div>}
      {s.notes && <div>{s.notes}</div>}
    </Alert>
  );
}
