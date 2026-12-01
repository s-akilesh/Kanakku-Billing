import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Box, Button, Card, CardContent, Divider, InputAdornment, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import SouthWestRounded from '@mui/icons-material/SouthWestRounded';
import CallRounded from '@mui/icons-material/CallRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import {
  ENTRY_TYPES, GIVEN_CATEGORIES, PAY_MODES, SPENT_CATEGORIES, formatDate, formatMoney, today, type Entry, type EntryType, type Settings, type SimpleConfig,
} from '@kanakku/shared';
import { useDues, useEntries, useEntry, useLoads, usePayables, useSave, useSettings } from '../api';
import { PrintDoc } from '../print/PrintDoc';
import { receiptCtx } from '../print/engine';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import { ChoiceGroup, DetailRows, FieldLabel, IconBadge, Money, PageHeader, Panel, QueryState, SearchBox, SectionTitle, StatStrip, StatusChip, useConfirm, useToast } from '../components/ui';
import { PartyPicker } from '../components/PartyPicker';
import { FileBox, type FileBoxHandle } from '../components/FileBox';
import { TYPE_ICON, TYPE_TONE, useLabels } from '../components/lists';
import { tone } from '../theme';
import { DataTable } from '../components/DataTable';
import NorthEastRounded from '@mui/icons-material/NorthEastRounded';
import ListAltRounded from '@mui/icons-material/ListAltRounded';

/** Sticky bottom bar holding the Save / Cancel buttons. */
export function SaveBar({ saving, label }: { saving?: boolean; label?: string }) {
  const { t } = useLabels();
  const nav = useNavigate();
  return (
    <Paper elevation={0} className="no-print" sx={{
      position: 'sticky', bottom: { xs: 74, md: 16 }, mt: 3, p: 1.5, display: 'flex', gap: 1.5, justifyContent: 'flex-end',
      border: 1, borderColor: 'divider', boxShadow: '0 8px 24px rgba(0,0,0,.08)', zIndex: 5,
    }}>
      <Button size="large" startIcon={<CloseRounded />} onClick={() => nav(-1)}>{t('cancel')}</Button>
      <Button size="large" type="submit" variant="contained" startIcon={<CheckRounded />} disabled={saving} sx={{ minWidth: 160 }}>{label || t('save')}</Button>
    </Paper>
  );
}

export const FormCard = ({ children }: { children: ReactNode }) => (
  <Card><CardContent sx={{ p: { xs: 2, sm: 3 }, display: 'grid', gap: 2.75 }}>{children}</CardContent></Card>
);

// ---------- Form ----------
interface EntryState {
  party_id: number | null; amount: string; category: string; returnable: '1' | '0'; due_date: string; purpose: string;
  date: string; load_id: string; mode: string; notes: string; against: string;
}

export function EntryForm() {
  const { id, type: typeParam } = useParams();
  const [sp] = useSearchParams();
  const entry = useEntry(id);
  const loads = useLoads();
  if (id && !entry.data) return <QueryState q={entry}>{() => null}</QueryState>;
  const type = (entry.data?.type || typeParam) as EntryType;
  if (!ENTRY_TYPES.includes(type)) return null;
  const e = entry.data;
  const initial: EntryState = e ? {
    party_id: e.party_id, amount: String(e.amount), category: e.category || '', returnable: e.returnable ? '1' : '0',
    due_date: e.due_date || '', purpose: e.purpose || '', date: e.date, load_id: e.load_id ? String(e.load_id) : '',
    mode: e.mode || 'cash', notes: e.notes || '', against: e.against_type ? `${e.against_type}:${e.against_id}` : '',
  } : {
    party_id: sp.get('party') ? Number(sp.get('party')) : null, amount: sp.get('amount') || '', category: sp.get('cat') || '',
    returnable: sp.get('returnable') === '0' ? '0' : '1', due_date: '', purpose: '', date: today(), load_id: sp.get('load') || '',
    mode: 'cash', notes: '', against: sp.get('against') || '',
  };
  return <EntryFormInner key={id || type} type={type} id={id} initial={initial} loads={loads.data || []} againstLabel={e?.against_label} />;
}

function EntryFormInner({ type, id, initial, loads, againstLabel }: {
  type: EntryType; id?: string; initial: EntryState; loads: { id: number; load_no: string; goods: string; date: string; status: string }[]; againstLabel?: string | null;
}) {
  const { t, cat, dueLabel } = useLabels();
  const nav = useNavigate();
  const toast = useToast();
  const save = useSave();
  const files = useRef<FileBoxHandle>(null);
  const [f, setF] = useState(initial);
  const [tried, setTried] = useState(false);
  const set = <K extends keyof EntryState>(k: K, v: EntryState[K]) => setF(s => ({ ...s, [k]: v }));
  const dues = useDues({ party: type === 'received' ? f.party_id : null });
  const payables = usePayables({ party: type === 'given' ? f.party_id : null });
  const forPurchase = type === 'given' && f.against.startsWith('purchase:');
  const pickPurchase = (v: string) => {
    const d = payables.data?.find(x => `purchase:${x.id}` === v);
    setF(s => ({ ...s, against: v, ...(v ? { returnable: '0', category: 'goods' } : {}), amount: d && !s.amount ? String(d.pending) : s.amount }));
  };
  const color = tone[TYPE_TONE[type]];
  const cats = type === 'given' ? GIVEN_CATEGORIES : SPENT_CATEGORIES;
  const loadOpts = loads.filter(l => l.status !== 'closed' || String(l.id) === f.load_id);

  const pickCategory = (c: string) => {
    setF(s => ({ ...s, category: c, returnable: type === 'given' ? (c === 'goods' ? '0' : c === 'advance' || c === 'loan' ? '1' : s.returnable) : s.returnable }));
  };
  const pickAgainst = (v: string) => {
    const d = dues.data?.find(x => `${x.kind}:${x.id}` === v);
    setF(s => ({ ...s, against: v, amount: d && !s.amount ? String(d.pending) : s.amount }));
  };

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (type !== 'spent' && !f.party_id) return toast(t('choosePerson'), 'error');
    save.mutate({ path: id ? `/entries/${id}` : '/entries', method: id ? 'PUT' : 'POST', body: { ...f, type } }, {
      onSuccess: async r => { await files.current?.uploadPending(r.id); toast(t('saved')); nav(`/entries/${r.id}`, { replace: true }); },
      onError: e => toast(e.message, 'error'),
    });
  };

  const againstOpts = [{ value: '', label: t('general') },
    ...(dues.data || []).map(d => ({ value: `${d.kind}:${d.id}`, label: `${dueLabel(d)} · ${formatDate(d.date)} — ₹${d.pending.toLocaleString('en-IN')}`, icon: d.kind === 'bill' ? <ReceiptLongRounded fontSize="small" /> : <PaymentsRounded fontSize="small" /> }))];
  if (f.against && !againstOpts.some(o => o.value === f.against)) againstOpts.push({ value: f.against, label: againstLabel || f.against, icon: <ReceiptLongRounded fontSize="small" /> });

  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 780 }}>
      <PageHeader back title={t(type + 'Title')} icon={<IconBadge color={color} size={48}>{TYPE_ICON[type]}</IconBadge>} />
      <FormCard>
        <Box>
          <FieldLabel required={type !== 'spent'}>{t(type === 'given' ? 'whoGave' : type === 'received' ? 'whoGot' : 'whoSpent')}</FieldLabel>
          <PartyPicker value={f.party_id} onChange={v => setF(s => ({ ...s, party_id: v, against: '' }))} role={type === 'spent' ? 'driver' : undefined} error={tried && type !== 'spent' && !f.party_id} />
        </Box>

        <TextField label={t('amount')} required type="number" value={f.amount} onChange={e => set('amount', e.target.value)}
          inputProps={{ min: 0, step: '0.01', inputMode: 'decimal' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><Typography fontSize={26} fontWeight={700} color="text.secondary">₹</Typography></InputAdornment>,
            sx: { fontSize: 28, fontWeight: 700, '& input': { py: 1.75 } } }} />

        {type === 'received' && f.party_id && (
          <Box><FieldLabel>{t('against')}</FieldLabel><ChoiceGroup value={f.against} onChange={pickAgainst} options={againstOpts} color={color} /></Box>
        )}

        {type === 'given' && f.party_id && (!!payables.data?.length || forPurchase) && (
          <Box><FieldLabel>{t('whichPurchase')}</FieldLabel>
            <ChoiceGroup value={f.against} onChange={pickPurchase} color={tone.spent} options={[
              { value: '', label: t('noBill') },
              ...(payables.data || []).map(d => ({ value: `purchase:${d.id}`, label: `${d.label} · ${formatDate(d.date)} — ₹${d.pending.toLocaleString('en-IN')}`, icon: <ShoppingBasketRounded fontSize="small" /> })),
              ...(forPurchase && !payables.data?.some(d => `purchase:${d.id}` === f.against) ? [{ value: f.against, label: againstLabel || f.against }] : []),
            ]} /></Box>
        )}

        {type !== 'received' && !forPurchase && (
          <Box><FieldLabel>{t('category')}</FieldLabel>
            <ChoiceGroup value={f.category} onChange={pickCategory} options={cats.map(c => ({ value: c, label: cat(c) }))} color={color} /></Box>
        )}

        {type === 'given' && !forPurchase && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2.5} alignItems={{ sm: 'flex-end' }}>
            <Box><FieldLabel>{t('willReturn')}</FieldLabel>
              <ChoiceGroup value={f.returnable} onChange={v => set('returnable', v)} wrap={false}
                options={[{ value: '1', label: t('yes'), icon: <CheckRounded fontSize="small" /> }, { value: '0', label: t('no'), icon: <CloseRounded fontSize="small" /> }]} /></Box>
            {f.returnable === '1' && <TextField label={t('dueDate')} type="date" value={f.due_date} onChange={e => set('due_date', e.target.value)} InputLabelProps={{ shrink: true }} sx={{ maxWidth: { sm: 300 } }} />}
          </Stack>
        )}

        <TextField label={t('forWhat')} value={f.purpose} onChange={e => set('purpose', e.target.value)} />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('date')} type="date" required value={f.date} onChange={e => set('date', e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField select label={t('load')} value={f.load_id} onChange={e => set('load_id', e.target.value)}>
            <MenuItem value="">{t('noLoad')}</MenuItem>
            {loadOpts.map(l => <MenuItem key={l.id} value={String(l.id)}>{l.load_no} · {l.goods} · {formatDate(l.date)}</MenuItem>)}
          </TextField>
        </Stack>

        <Box><FieldLabel>{t('mode')}</FieldLabel><ChoiceGroup value={f.mode} onChange={v => set('mode', v)} options={PAY_MODES.map(m => ({ value: m, label: t(m) }))} /></Box>
        <TextField label={t('notes')} multiline minRows={2} value={f.notes} onChange={e => set('notes', e.target.value)} />
        <Box><FieldLabel>{t('files')}</FieldLabel><FileBox ref={files} ownerType="entry" ownerId={id ? Number(id) : null} /></Box>
      </FormCard>
      <SaveBar saving={save.isPending} />
    </Box>
  );
}

// ---------- Detail ----------
export function EntryView() {
  const { id } = useParams();
  const q = useEntry(id);
  const { t, cat } = useLabels();
  const settings = useSettings();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const del = useSave();

  return (
    <QueryState q={q}>{() => {
      const e = q.data as Entry;
      const due = e.type === 'given' && !!e.returnable;
      const remove = async () => {
        if (!(await confirm(t('confirmDelete')))) return;
        del.mutate({ path: `/entries/${e.id}`, method: 'DELETE' }, { onSuccess: () => { toast(t('deleted')); nav(-1); }, onError: er => toast(er.message, 'error') });
      };
      const rows: [ReactNode, ReactNode][] = [];
      if (e.party_name) rows.push([t('name'), <Stack direction="row" spacing={1} alignItems="center">
        <RouterLink to={`/people/${e.party_id}`}>{e.party_name}</RouterLink>
        {e.party_phone && <Button size="small" startIcon={<CallRounded />} href={`tel:${e.party_phone}`}>{e.party_phone}</Button>}</Stack>]);
      rows.push([t('date'), formatDate(e.date)]);
      if (e.category) rows.push([t('category'), cat(e.category)]);
      if (e.purpose) rows.push([t('forWhat'), e.purpose]);
      if (e.load_no) rows.push([t('load'), <RouterLink to={`/loads/${e.load_id}`}>{e.load_no} · {e.load_goods}</RouterLink>]);
      if (e.mode && e.mode !== 'adjust') rows.push([t('mode'), t(e.mode)]);
      if (e.type === 'given') rows.push([t('willReturn'), e.returnable ? t('yes') : t('no')]);
      if (due) rows.push([t('due'), e.due_date ? formatDate(e.due_date) : t('noDueDate')]);
      if (e.against_type) rows.push([e.against_type === 'purchase' ? t('whichPurchase') : t('against'),
        <RouterLink to={`/${{ bill: 'bills', purchase: 'purchases', entry: 'entries' }[e.against_type]}/${e.against_id}`}>{e.against_label}</RouterLink>]);
      if (e.mode === 'adjust') rows.push([t('mode'), t('adjustAdvance')]);
      if (e.notes) rows.push([t('notes'), e.notes]);

      return (
        <Box sx={{ maxWidth: 860 }}>
          <PageHeader back title={t(e.type + 'Title')} icon={<IconBadge color={tone[TYPE_TONE[e.type]]} size={48}>{TYPE_ICON[e.type]}</IconBadge>}
            actions={<>
              {settings.data && e.party_id && <ReceiptPrint e={e} s={settings.data} label={t('printReceipt')} />}
              <Button variant="outlined" startIcon={<EditRounded />} component={RouterLink} to={`/entries/${e.id}/edit`}>{t('edit')}</Button>
              <Button variant="outlined" color="error" startIcon={<DeleteOutlineRounded />} onClick={remove}>{t('delete')}</Button>
            </>} />
          <Card>
            <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
              <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2.5, flexWrap: 'wrap' }}>
                <Money value={e.amount} color={TYPE_TONE[e.type]} size={36} />
                {due && <StatusChip info={e} />}
              </Stack>
              {due && (
                <Stack direction="row" spacing={4} sx={{ mb: 2.5 }}>
                  <Box><Typography variant="body2" color="text.secondary">{t('paidSoFar')}</Typography><Money value={e.paid} color="received" size={20} /></Box>
                  <Box><Typography variant="body2" color="text.secondary">{t('remaining')}</Typography><Money value={e.pending} color="given" size={20} /></Box>
                </Stack>
              )}
              <Divider sx={{ mb: 2.5 }} />
              <DetailRows rows={rows} />
              {due && (e.pending || 0) > 0 && (
                <Button size="large" variant="contained" color="success" startIcon={<SouthWestRounded />} sx={{ mt: 3 }} component={RouterLink}
                  to={`/new/received?party=${e.party_id}&against=entry:${e.id}&amount=${e.pending}`}>{t('collect')}</Button>
              )}
            </CardContent>
          </Card>
          <SectionTitle>{t('files')}</SectionTitle>
          <Card><CardContent><FileBox ownerType="entry" ownerId={e.id} /></CardContent></Card>
        </Box>
      );
    }}</QueryState>
  );
}

// ---------- List ----------
export function EntriesPage() {
  const { t, cat } = useLabels();
  const [sp] = useSearchParams();
  const [type, setType] = useState(sp.get('type') || '');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const list = useEntries({ type, q, from, to });
  const rows = list.data || [];
  const moneyIn = rows.filter(e => e.type === 'received').reduce((s, e) => s + e.amount, 0);
  const moneyOut = rows.filter(e => e.type !== 'received').reduce((s, e) => s + e.amount, 0);
  return (
    <>
      <PageHeader title={t('entries')} subtitle={t('entriesSub')} />
      <StatStrip items={[
        { label: t('moneyIn'), value: formatMoney(moneyIn), icon: <SouthWestRounded />, color: tone.received },
        { label: t('moneyOut'), value: formatMoney(moneyOut), icon: <NorthEastRounded />, color: tone.given },
        { label: t('entries'), value: rows.length, icon: <ListAltRounded />, color: tone.load },
      ]} />
      <Panel toolbar={<>
        <ChoiceGroup value={type} onChange={setType} options={[
          { value: '', label: t('typeAll') },
          ...ENTRY_TYPES.map(x => ({ value: x, label: t(x + 'Title'), icon: TYPE_ICON[x] })),
        ]} />
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          <Box sx={{ flex: 2, display: 'grid' }}><SearchBox value={q} onChange={setQ} /></Box>
          <TextField size="small" label={t('fromDate')} type="date" value={from} onChange={e => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ flex: 1, bgcolor: '#fff' }} />
          <TextField size="small" label={t('toDate')} type="date" value={to} onChange={e => setTo(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ flex: 1, bgcolor: '#fff' }} />
        </Stack>
      </>}>
        <QueryState q={list}>{() => (
          <DataTable rows={rows} rowKey={e => e.id} to={e => `/entries/${e.id}`}
            columns={[
              { label: t('date'), render: e => formatDate(e.date), nowrap: true },
              { label: t('category'), render: e => <Stack direction="row" spacing={1} alignItems="center"><IconBadge color={tone[TYPE_TONE[e.type]]} size={28}>{TYPE_ICON[e.type]}</IconBadge><span>{t(e.type + 'Title')}</span></Stack>, nowrap: true },
              { label: t('name'), render: e => e.party_name || '—' },
              { label: t('forWhat'), render: e => <Typography fontSize={14} color="text.secondary">{e.purpose || cat(e.category) || '—'}</Typography> },
              { label: t('load'), render: e => e.load_no || '—', nowrap: true },
              { label: t('mode'), render: e => (e.mode ? t(e.mode === 'adjust' ? 'adjustAdvance' : e.mode) : '—'), nowrap: true },
              { label: t('amount'), render: e => <Money value={e.amount} color={TYPE_TONE[e.type]} sign={e.type === 'received' ? '+' : '−'} />, align: 'right' },
            ]}
            mobile={e => (
              <>
                <IconBadge color={tone[TYPE_TONE[e.type]]} size={40}>{TYPE_ICON[e.type]}</IconBadge>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography fontWeight={600} noWrap>{e.party_name || cat(e.category) || t(e.type + 'Title')}</Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>{formatDate(e.date)}{e.purpose ? ` · ${e.purpose}` : ''}</Typography>
                </Box>
                <Money value={e.amount} color={TYPE_TONE[e.type]} sign={e.type === 'received' ? '+' : '−'} size={17} />
              </>
            )} />
        )}</QueryState>
      </Panel>
    </>
  );
}

function ReceiptPrint({ e, s, label }: { e: Entry; s: Settings; label: string }) {
  const { cat } = useLabels();
  const build = useCallback((cfg: SimpleConfig) => receiptCtx(e, s, cfg, cat), [e, s, cat]);
  return <PrintDoc docType="receipt" build={build} label={label} />;
}
