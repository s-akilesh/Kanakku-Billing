import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Autocomplete, Box, Button, Card, CardContent, Divider, IconButton, InputAdornment, List, ListItemButton, MenuItem, Stack, Table,
  TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import PrintRounded from '@mui/icons-material/PrintRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import SouthWestRounded from '@mui/icons-material/SouthWestRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { rs, waLink } from '../share';
import UndoRounded from '@mui/icons-material/UndoRounded';
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { PAY_MODES, UNITS, VEGETABLES, amountInWords, formatDate, formatMoney, round2, today, type Bill } from '@kanakku/shared';
import { useBill, useBills, useLoads, useSave, useSettings } from '../api';
import { ChoiceGroup, EmptyState, FieldLabel, IconBadge, Money, PageHeader, PersonAvatar, QueryState, SectionTitle, StatusChip, useConfirm, useToast } from '../components/ui';
import { PartyPicker } from '../components/PartyPicker';
import { FileBox } from '../components/FileBox';
import { useLabels } from '../components/lists';
import { FormCard, SaveBar } from './Entries';
import { tone } from '../theme';

export function BillsPage() {
  const { t } = useLabels();
  const [q, setQ] = useState('');
  const list = useBills(q);
  return (
    <>
      <PageHeader title={t('bills')} actions={<Button variant="contained" startIcon={<AddRounded />} component={RouterLink} to="/bills/new">{t('makeBill')}</Button>} />
      <TextField placeholder={t('search')} value={q} onChange={e => setQ(e.target.value)} sx={{ mb: 2.5 }}
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded /></InputAdornment> }} />
      <QueryState q={list}>{() => list.data!.length ? (
        <Card><List disablePadding>{list.data!.map((b, i) => (
          <Box key={b.id}>{i > 0 && <Divider component="li" />}
            <ListItemButton component={RouterLink} to={`/bills/${b.id}`} sx={{ px: 2, py: 1.5, gap: 2, borderRadius: 0 }}>
              <PersonAvatar name={b.party_name} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography fontWeight={600} noWrap>{b.party_name}</Typography>
                <Typography variant="body2" color="text.secondary" noWrap>{b.bill_no} · {formatDate(b.date)}{b.load_no ? ` · ${b.load_no}` : ''}</Typography>
              </Box>
              <Stack alignItems="flex-end" spacing={0.5}><Money value={b.total} size={17} /><StatusChip info={b} /></Stack>
            </ListItemButton>
          </Box>
        ))}</List></Card>
      ) : <EmptyState />}</QueryState>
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
      const sub = b.items.reduce((x, i) => x + i.amount, 0);
      const remove = async () => {
        if (!(await confirm(t('confirmDelete')))) return;
        del.mutate({ path: `/bills/${b.id}`, method: 'DELETE' }, { onSuccess: () => { toast(t('deleted')); nav('/bills', { replace: true }); }, onError: e => toast(e.message, 'error') });
      };
      const cell = { borderColor: '#d9dfdc', py: 1 };
      return (
        <>
          <PageHeader back title={`${t('billNo')} ${b.bill_no}`} subtitle={<Stack direction="row" spacing={1} alignItems="center" component="span"><span>{b.party_name}</span><StatusChip info={b} /></Stack>}
            icon={<IconBadge color={tone.bill} size={48}><ReceiptLongRounded /></IconBadge>}
            actions={<>
              <Button variant="contained" startIcon={<PrintRounded />} onClick={() => window.print()}>{t('print')}</Button>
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

          <Card sx={{ maxWidth: 860, mx: 'auto', '@media print': { border: 0, maxWidth: 'none' } }}>
            <Box sx={{ height: 8, bgcolor: 'primary.main', '@media print': { printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } }} />
            <CardContent sx={{ p: { xs: 2.5, sm: 5 }, '@media print': { p: 0, pt: 2 } }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={3}>
                <Stack direction="row" spacing={2} alignItems="center">
                  {s?.logo_file && <Box component="img" src="/api/logo" alt="" sx={{ height: 64, maxWidth: 140, objectFit: 'contain' }} />}
                  <Box>
                  <Typography variant="h5" fontWeight={800} color="primary.dark">{s?.business_name}</Typography>
                  {s?.address && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-line', mt: 0.5 }}>{s.address}</Typography>}
                  <Typography variant="body2" color="text.secondary">{[s?.phone, s?.gstin ? `GSTIN: ${s.gstin}` : ''].filter(Boolean).join('  ·  ')}</Typography>
                  </Box>
                </Stack>
                <Box sx={{ textAlign: { sm: 'right' } }}>
                  <Typography sx={{ fontSize: 13, letterSpacing: 2, fontWeight: 700, color: 'text.secondary' }}>{t('billTitle')}</Typography>
                  <Typography variant="h5" fontWeight={800}>{b.bill_no}</Typography>
                  <Typography variant="body2">{t('date')}: <b>{formatDate(b.date)}</b></Typography>
                  {b.due_date && <Typography variant="body2">{t('due')}: <b>{formatDate(b.due_date)}</b></Typography>}
                </Box>
              </Stack>

              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2} sx={{ my: 4, p: 2, bgcolor: '#f6f8f7', borderRadius: 2, '@media print': { printColorAdjust: 'exact' } }}>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>{t('billTo')}</Typography>
                  <Typography fontWeight={700} fontSize={17}>{b.party_name}</Typography>
                  <Typography variant="body2" color="text.secondary">{[b.party_place, b.party_phone].filter(Boolean).join(' · ')}</Typography>
                </Box>
                {b.load_no && (
                  <Box sx={{ textAlign: { sm: 'right' } }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>{t('loadNo')}</Typography>
                    <Typography fontWeight={600}>{b.load_no}</Typography>
                    {b.vehicle_no && <Typography variant="body2" color="text.secondary">{t('vehicle')}: {b.vehicle_no}</Typography>}
                  </Box>
                )}
              </Stack>

              <TableContainer>
                <Table size="small">
                  <TableHead><TableRow>
                    <TableCell sx={cell}>#</TableCell><TableCell sx={cell}>{t('item')}</TableCell>
                    <TableCell sx={cell} align="right">{t('qty')}</TableCell><TableCell sx={cell} align="right">{t('rate')}</TableCell><TableCell sx={cell} align="right">{t('amount')}</TableCell>
                  </TableRow></TableHead>
                  <TableBody>{b.items.map((i, n) => (
                    <TableRow key={n}>
                      <TableCell sx={cell}>{n + 1}</TableCell><TableCell sx={{ ...cell, fontWeight: 600 }}>{i.name}</TableCell>
                      <TableCell sx={cell} align="right">{i.qty} {i.unit}</TableCell><TableCell sx={cell} align="right">{formatMoney(i.rate)}</TableCell>
                      <TableCell sx={{ ...cell, fontWeight: 600 }} align="right">{formatMoney(i.amount)}</TableCell>
                    </TableRow>
                  ))}</TableBody>
                </Table>
              </TableContainer>

              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={3} sx={{ mt: 3 }}>
                <Box sx={{ maxWidth: 380 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>{t('inWords')}</Typography>
                  <Typography variant="body2" sx={{ fontStyle: 'italic' }}>{amountInWords(b.total)}</Typography>
                  {b.notes && <Typography variant="body2" sx={{ mt: 2 }}>{b.notes}</Typography>}
                </Box>
                <Box sx={{ minWidth: 280, display: 'grid', gap: 0.75 }}>
                  {[[t('subTotal'), formatMoney(sub)], ...b.charges.map(c => [c.label, formatMoney(c.amount)]), ...(b.discount ? [[t('discount'), '− ' + formatMoney(b.discount)]] : [])].map(([k, v], i) => (
                    <Stack key={i} direction="row" justifyContent="space-between"><Typography color="text.secondary">{k}</Typography><Typography>{v}</Typography></Stack>
                  ))}
                  <Divider />
                  <Stack direction="row" justifyContent="space-between" alignItems="baseline"><Typography fontWeight={700}>{t('total')}</Typography><Typography fontSize={24} fontWeight={800}>{formatMoney(b.total)}</Typography></Stack>
                  {(!!b.paid || b.written_off > 0) && <>
                    <Stack direction="row" justifyContent="space-between"><Typography color="text.secondary">{t('paid')}</Typography><Typography color={tone.received}>{formatMoney(b.paid)}</Typography></Stack>
                    {b.written_off > 0 && <Stack direction="row" justifyContent="space-between" className="no-print">
                      <Typography color="text.secondary">{t('writtenOff')}{b.write_off_note ? ` (${b.write_off_note})` : ''}</Typography><Typography color="text.secondary">{formatMoney(b.written_off)}</Typography></Stack>}
                    <Stack direction="row" justifyContent="space-between"><Typography fontWeight={700}>{t('balanceDue')}</Typography><Typography fontWeight={700} color={tone.given}>{formatMoney(b.pending)}</Typography></Stack>
                  </>}
                </Box>
              </Stack>

              <Stack direction="row" justifyContent="space-between" alignItems="flex-end" sx={{ mt: 8 }}>
                <Typography variant="body2" color="text.secondary">{s?.bill_footer}</Typography>
                <Box sx={{ textAlign: 'center' }}><Box sx={{ width: 200, borderTop: 1, borderColor: 'text.primary', mb: 0.5 }} /><Typography variant="body2">{t('signature')}</Typography></Box>
              </Stack>
            </CardContent>
          </Card>

          <Box className="no-print" sx={{ maxWidth: 860, mx: 'auto' }}>
            <SectionTitle>{t('files')}</SectionTitle>
            <Card><CardContent><FileBox ownerType="bill" ownerId={b.id} /></CardContent></Card>
          </Box>
        </>
      );
    }}</QueryState>
  );
}
