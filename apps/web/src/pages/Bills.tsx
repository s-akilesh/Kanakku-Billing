import { useCallback, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Autocomplete, Box, Button, Card, CardContent, IconButton, InputAdornment, MenuItem, Stack,
  TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import SouthWestRounded from '@mui/icons-material/SouthWestRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { rs, waLink } from '../share';
import UndoRounded from '@mui/icons-material/UndoRounded';
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { PAY_MODES, UNITS, VEGETABLES, formatDate, formatMoney, round2, today, type Bill, type Settings, type SimpleConfig } from '@kanakku/shared';
import { useBill, useBills, useLoads, useSave, useSettings } from '../api';
import { ChoiceGroup, FieldLabel, IconBadge, Money, PageHeader, Panel, PersonAvatar, QueryState, SearchBox, SectionTitle, StatStrip, StatusChip, useConfirm, useToast } from '../components/ui';
import { PartyPicker } from '../components/PartyPicker';
import { FileBox } from '../components/FileBox';
import { useLabels } from '../components/lists';
import { FormCard, SaveBar } from './Entries';
import { tone } from '../theme';
import { DataTable } from '../components/DataTable';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import { PrintDoc } from '../print/PrintDoc';
import { saleBillCtx } from '../print/engine';

export function BillsPage() {
  const { t } = useLabels();
  const [q, setQ] = useState('');
  const list = useBills(q);
  const rows = list.data || [];
  const sumOf = (f: (b: Bill) => number) => rows.reduce((s, b) => s + f(b), 0);
  return (
    <>
      <PageHeader title={t('bills')} subtitle={t('billsSub')} actions={<Button variant="contained" startIcon={<AddRounded />} component={RouterLink} to="/bills/new">{t('makeBill')}</Button>} />
      <StatStrip items={[
        { label: t('billedTotal'), value: formatMoney(sumOf(b => b.total)), icon: <ReceiptLongRounded />, color: tone.bill, hint: t('countOf', { n: rows.length }) },
        { label: t('paid'), value: formatMoney(sumOf(b => b.paid || 0)), icon: <SouthWestRounded />, color: tone.received },
        { label: t('remaining'), value: formatMoney(sumOf(b => b.pending || 0)), icon: <ScheduleRounded />, color: tone.given, to: '/dues' },
        { label: t('writtenOff'), value: formatMoney(sumOf(b => b.written_off || 0)), icon: <BlockRounded />, color: '#6b7280' },
      ]} />
      <Panel toolbar={<SearchBox value={q} onChange={setQ} />}>
        <QueryState q={list}>{() => (
          <DataTable rows={rows} rowKey={b => b.id} to={b => `/bills/${b.id}`}
            columns={[
              { label: t('billNo'), render: b => <b>{b.bill_no}</b>, nowrap: true },
              { label: t('date'), render: b => formatDate(b.date), nowrap: true },
              { label: t('buyer'), render: b => <Stack direction="row" spacing={1.25} alignItems="center"><PersonAvatar name={b.party_name} size={30} /><span>{b.party_name}</span></Stack> },
              { label: t('load'), render: b => b.load_no || '—', nowrap: true },
              { label: t('total'), render: b => <Money value={b.total} />, align: 'right' },
              { label: t('paid'), render: b => formatMoney(b.paid), align: 'right', nowrap: true },
              { label: t('balance'), render: b => <Money value={b.pending} color={b.pending ? 'given' : 'inherit'} />, align: 'right' },
              { label: t('status'), render: b => <StatusChip info={b} /> },
            ]}
            mobile={b => (
              <>
                <PersonAvatar name={b.party_name} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography fontWeight={600} noWrap>{b.party_name}</Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>{b.bill_no} · {formatDate(b.date)}{b.load_no ? ` · ${b.load_no}` : ''}</Typography>
                </Box>
                <Stack alignItems="flex-end" spacing={0.5}><Money value={b.total} size={17} /><StatusChip info={b} /></Stack>
              </>
            )} />
        )}</QueryState>
      </Panel>
    </>
  );
}

// ---------- Form ----------
type Item = { name: string; qty: string; unit: string; rate: string };
type Charge = { label: string; amount: string };

export function BillForm() {
  const { id } = useParams();
  const q = useBill(id);
  const loads = useLoads();
  if ((id && !q.data) || !loads.data) return <QueryState q={id ? q : loads}>{() => null}</QueryState>;
  return <BillFormInner key={id || 'new'} id={id} initial={q.data} loads={loads.data} />;
}

function BillFormInner({ id, initial, loads }: { id?: string; initial?: Bill; loads: { id: number; load_no: string; goods: string; quantity: number | null; unit: string | null; status: string }[] }) {
  const { t, cat } = useLabels();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const save = useSave();
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down('sm'));
  const startLoad = initial ? (initial.load_id ? String(initial.load_id) : '') : sp.get('load') || '';
  const fromLoad = loads.find(l => String(l.id) === startLoad);
  const [party, setParty] = useState<number | null>(initial?.party_id ?? (sp.get('party') ? Number(sp.get('party')) : null));
  const [f, setF] = useState({
    date: initial?.date || today(), due_date: initial?.due_date || '', load_id: startLoad,
    discount: initial?.discount ? String(initial.discount) : '', notes: initial?.notes || '', paid_now: '', mode: 'cash',
  });
  const [items, setItems] = useState<Item[]>(initial?.items.map(i => ({ name: i.name, qty: String(i.qty), unit: i.unit, rate: String(i.rate) }))
    || [{ name: fromLoad?.goods || '', qty: fromLoad?.quantity ? String(fromLoad.quantity) : '', unit: fromLoad?.unit || 'kg', rate: '' }]);
  const [charges, setCharges] = useState<Charge[]>(initial?.charges.map(c => ({ label: c.label, amount: String(c.amount) })) || []);
  const [tried, setTried] = useState(false);

  const lineAmt = (i: Item) => round2((Number(i.qty) || 0) * (Number(i.rate) || 0));
  const sub = items.reduce((s, i) => s + lineAmt(i), 0);
  const total = round2(sub + charges.reduce((s, c) => s + (Number(c.amount) || 0), 0) - (Number(f.discount) || 0));
  const setItem = (i: number, k: keyof Item, v: string) => setItems(a => a.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const setCharge = (i: number, k: keyof Charge, v: string) => setCharges(a => a.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (!party) return toast(t('choosePerson'), 'error');
    save.mutate({ path: id ? `/bills/${id}` : '/bills', method: id ? 'PUT' : 'POST', body: { ...f, party_id: party, items, charges } }, {
      onSuccess: r => { toast(t('saved')); nav(`/bills/${r.id}`, { replace: true }); },
      onError: e => toast(e.message, 'error'),
    });
  };

  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 980 }}>
      <PageHeader back title={id ? `${t('billNo')} ${initial?.bill_no}` : t('makeBill')} icon={<IconBadge color={tone.bill} size={48}><ReceiptLongRounded /></IconBadge>} />
      <FormCard>
        <Box><FieldLabel required>{t('buyer')}</FieldLabel><PartyPicker value={party} onChange={setParty} role="buyer" error={tried && !party} /></Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('date')} type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} InputLabelProps={{ shrink: true }} />
          <TextField label={t('due')} type="date" value={f.due_date} onChange={e => setF({ ...f, due_date: e.target.value })} InputLabelProps={{ shrink: true }} />
          <TextField select label={t('load')} value={f.load_id} onChange={e => setF({ ...f, load_id: e.target.value })}>
            <MenuItem value="">{t('noLoad')}</MenuItem>
            {loads.filter(l => l.status !== 'closed' || String(l.id) === f.load_id).map(l => <MenuItem key={l.id} value={String(l.id)}>{l.load_no} · {l.goods}</MenuItem>)}
          </TextField>
        </Stack>

        <Box>
          <FieldLabel>{t('items')}</FieldLabel>
          <Stack spacing={1.5}>
            {items.map((it, i) => (
              <Stack key={i} direction={narrow ? 'column' : 'row'} spacing={1.25} alignItems={narrow ? 'stretch' : 'center'}
                sx={narrow ? { p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2 } : undefined}>
                <Autocomplete freeSolo options={VEGETABLES} value={it.name} onInputChange={(_e, v) => setItem(i, 'name', v)} sx={{ flex: 3 }}
                  renderInput={p => <TextField {...p} size="small" label={t('item')} />} />
                <Stack direction="row" spacing={1.25} sx={{ flex: 4 }}>
                  <TextField size="small" label={t('qty')} type="number" value={it.qty} onChange={e => setItem(i, 'qty', e.target.value)} inputProps={{ min: 0, step: '0.01', inputMode: 'decimal' }} />
                  <TextField size="small" select label={t('unit')} value={it.unit} onChange={e => setItem(i, 'unit', e.target.value)} sx={{ minWidth: 90 }}>
                    {UNITS.map(u => <MenuItem key={u} value={u}>{u}</MenuItem>)}
                  </TextField>
                  <TextField size="small" label={t('rate')} type="number" value={it.rate} onChange={e => setItem(i, 'rate', e.target.value)} inputProps={{ min: 0, step: '0.01', inputMode: 'decimal' }}
                    InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
                </Stack>
                <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ minWidth: 150 }}>
                  <Typography fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>{formatMoney(lineAmt(it))}</Typography>
                  <IconButton onClick={() => setItems(a => a.filter((_, j) => j !== i))} disabled={items.length === 1}><DeleteOutlineRounded /></IconButton>
                </Stack>
              </Stack>
            ))}
          </Stack>
          <Button startIcon={<AddRounded />} onClick={() => setItems(a => [...a, { name: '', qty: '', unit: 'kg', rate: '' }])} sx={{ mt: 1 }}>{t('addItem')}</Button>
        </Box>

        <Box>
          <FieldLabel>{t('charges')}</FieldLabel>
          <Stack spacing={1.25}>
            {charges.map((c, i) => (
              <Stack key={i} direction="row" spacing={1.25} alignItems="center">
                <Autocomplete freeSolo options={['transport', 'loading', 'packing', 'commission'].map(cat)} value={c.label} onInputChange={(_e, v) => setCharge(i, 'label', v)} sx={{ flex: 2 }}
                  renderInput={p => <TextField {...p} size="small" label={t('chargeName')} />} />
                <TextField size="small" type="number" label={t('amount')} value={c.amount} onChange={e => setCharge(i, 'amount', e.target.value)} sx={{ flex: 1 }}
                  inputProps={{ min: 0, step: '0.01' }} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
                <IconButton onClick={() => setCharges(a => a.filter((_, j) => j !== i))}><CloseRounded /></IconButton>
              </Stack>
            ))}
          </Stack>
          <Button startIcon={<AddRounded />} onClick={() => setCharges(a => [...a, { label: '', amount: '' }])} sx={{ mt: 1 }}>{t('addCharge')}</Button>
        </Box>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
          <TextField label={t('discount')} type="number" value={f.discount} onChange={e => setF({ ...f, discount: e.target.value })} sx={{ maxWidth: { sm: 240 } }}
            inputProps={{ min: 0, step: '0.01' }} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
          <Box sx={{ textAlign: 'right' }}>
            <Typography variant="body2" color="text.secondary">{t('total')}</Typography>
            <Typography sx={{ fontSize: 32, fontWeight: 800, color: tone.bill, fontVariantNumeric: 'tabular-nums' }}>{formatMoney(total)}</Typography>
          </Box>
        </Stack>

        {!id && (
          <Card variant="outlined" sx={{ bgcolor: '#f6fbf8', borderColor: '#d4ebdf' }}><CardContent sx={{ display: 'grid', gap: 2 }}>
            <TextField label={t('paidNow')} type="number" value={f.paid_now} onChange={e => setF({ ...f, paid_now: e.target.value })} sx={{ maxWidth: { sm: 280 } }}
              inputProps={{ min: 0, step: '0.01' }} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
            <Box><FieldLabel>{t('mode')}</FieldLabel><ChoiceGroup value={f.mode} onChange={v => setF({ ...f, mode: v })} options={PAY_MODES.map(m => ({ value: m, label: t(m) }))} /></Box>
          </CardContent></Card>
        )}
        <TextField label={t('notes')} multiline minRows={2} value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} />
      </FormCard>
      <SaveBar saving={save.isPending} />
    </Box>
  );
}

// ---------- Printable bill ----------
export function BillView() {
  const { id } = useParams();
  const q = useBill(id);
  const settings = useSettings();
  const { t } = useLabels();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const del = useSave();
  const [wo, setWo] = useState<{ note: string } | null>(null);

  return (
    <QueryState q={q}>{() => {
      const b = q.data!;
      const s = settings.data;
      const remove = async () => {
        if (!(await confirm(t('confirmDelete')))) return;
        del.mutate({ path: `/bills/${b.id}`, method: 'DELETE' }, { onSuccess: () => { toast(t('deleted')); nav('/bills', { replace: true }); }, onError: e => toast(e.message, 'error') });
      };
      return (
        <>
          <PageHeader back title={`${t('billNo')} ${b.bill_no}`} subtitle={<Stack direction="row" spacing={1} alignItems="center" component="span"><span>{b.party_name}</span><StatusChip info={b} /></Stack>}
            icon={<IconBadge color={tone.bill} size={48}><ReceiptLongRounded /></IconBadge>}
            actions={<>
              {(() => {
                const href = waLink(b.party_phone, t('waBill', {
                  no: b.bill_no, shop: s?.business_name || '', date: formatDate(b.date), total: rs(b.total), paid: rs(b.paid), balance: rs(b.pending),
                }));
                return href && <Button variant="outlined" startIcon={<WhatsAppIcon />} href={href} target="_blank" rel="noreferrer"
                  sx={{ color: '#128c4a', borderColor: '#128c4a' }}>{t('shareBill')}</Button>;
              })()}
              {(b.pending || 0) > 0 && <Button variant="contained" color="success" startIcon={<SouthWestRounded />} component={RouterLink}
                to={`/new/received?party=${b.party_id}&against=bill:${b.id}&amount=${b.pending}`}>{t('collect')}</Button>}
              <Button variant="outlined" startIcon={<EditRounded />} component={RouterLink} to={`/bills/${b.id}/edit`}>{t('edit')}</Button>
              {(b.pending || 0) > 0 && <Button variant="outlined" color="inherit" startIcon={<BlockRounded />} onClick={() => setWo({ note: '' })}>{t('writeOff')}</Button>}
              {b.written_off > 0 && <Button variant="outlined" color="inherit" startIcon={<UndoRounded />}
                onClick={() => del.mutate({ path: `/bills/${b.id}/writeoff`, body: { amount: 0 } }, { onSuccess: () => toast(t('saved')) })}>{t('undoWriteOff')}</Button>}
              <Button variant="outlined" color="error" startIcon={<DeleteOutlineRounded />} onClick={remove}>{t('delete')}</Button>
            </>} />
          <Dialog open={!!wo} onClose={() => setWo(null)} fullWidth maxWidth="xs">
            <DialogTitle>{t('writeOffTitle')}</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2 }}>
              <Typography color="text.secondary">{t('writeOffHelp')}</Typography>
              <Money value={b.pending} color="given" size={28} />
              <TextField label={t('reason')} value={wo?.note || ''} onChange={e => setWo({ note: e.target.value })} />
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
              <Button onClick={() => setWo(null)}>{t('cancel')}</Button>
              <Button variant="contained" color="error" startIcon={<BlockRounded />}
                onClick={() => del.mutate({ path: `/bills/${b.id}/writeoff`, body: { note: wo?.note } }, { onSuccess: () => { toast(t('saved')); setWo(null); }, onError: e => toast(e.message, 'error') })}>{t('writeOff')}</Button>
            </DialogActions>
          </Dialog>

          <Box sx={{ maxWidth: 860, mx: 'auto' }}>
            {s && <BillPrint b={b} s={s} />}
          </Box>

          <Box className="no-print" sx={{ maxWidth: 860, mx: 'auto' }}>
            <SectionTitle>{t('files')}</SectionTitle>
            <Card><CardContent><FileBox ownerType="bill" ownerId={b.id} /></CardContent></Card>
          </Box>
        </>
      );
    }}</QueryState>
  );
}

/** The bill as it will print, using the chosen design. */
function BillPrint({ b, s }: { b: Bill; s: Settings }) {
  const build = useCallback((cfg: SimpleConfig) => saleBillCtx(b, s, cfg), [b, s]);
  return <Stack spacing={1.5}><PrintDoc docType="sale_bill" build={build} preview /></Stack>;
}
