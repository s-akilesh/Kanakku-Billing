import { useCallback, useState, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, Divider, InputAdornment, List, ListItemButton, MenuItem, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import NorthEastRounded from '@mui/icons-material/NorthEastRounded';
import CallRounded from '@mui/icons-material/CallRounded';
import { PAY_MODES, PURCHASE_DEDUCTIONS, formatDate, formatMoney, round2, today, type Purchase, type Settings, type SimpleConfig } from '@kanakku/shared';
import { useAdvances, useLoads, usePurchase, usePurchases, useSave, useSettings } from '../api';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { rs, waLink } from '../share';
import { ChoiceGroup, DetailRows, FieldLabel, IconBadge, Money, PageHeader, Panel, PersonAvatar, QueryState, SearchBox, SectionTitle, StatStrip, StatusChip, useConfirm, useToast } from '../components/ui';
import { PartyPicker } from '../components/PartyPicker';
import { FileBox } from '../components/FileBox';
import { ChargeRows, ItemRows, chargesTotal, itemsTotal, type ChargeRow, type ItemRow } from '../components/LineItems';
import { useLabels } from '../components/lists';
import { FormCard, SaveBar } from './Entries';
import { tone } from '../theme';
import { DataTable } from '../components/DataTable';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import ScaleRounded from '@mui/icons-material/ScaleRounded';
import { PrintDoc } from '../print/PrintDoc';
import { purchaseCtx } from '../print/engine';

export function PurchasesPage() {
  const { t } = useLabels();
  const [q, setQ] = useState('');
  const list = usePurchases(q);
  const rows = list.data || [];
  const sumOf = (f: (p: Purchase) => number) => rows.reduce((s, p) => s + f(p), 0);
  const kg = rows.flatMap(p => p.items).reduce((s, i) => s + i.qty, 0);
  return (
    <>
      <PageHeader title={t('purchases')} subtitle={t('purchasesSub')}
        actions={<Button variant="contained" startIcon={<AddRounded />} component={RouterLink} to="/purchases/new">{t('buy')}</Button>} />
      <StatStrip items={[
        { label: t('purchasedTotal'), value: formatMoney(sumOf(p => p.total)), icon: <ShoppingBasketRounded />, color: tone.spent, hint: t('countOf', { n: rows.length }) },
        { label: t('paid_out'), value: formatMoney(sumOf(p => p.paid || 0)), icon: <NorthEastRounded />, color: tone.received },
        { label: t('stillToPay'), value: formatMoney(sumOf(p => p.pending || 0)), icon: <ScheduleRounded />, color: tone.given, to: '/dues?tab=pay' },
        { label: t('avgRate'), value: kg ? formatMoney(sumOf(p => p.total) / kg) : '—', icon: <ScaleRounded />, color: tone.load, hint: `${kg.toLocaleString('en-IN')} ${t('qty')}` },
      ]} />
      <Panel toolbar={<SearchBox value={q} onChange={setQ} />}>
        <QueryState q={list}>{() => (
          <DataTable rows={rows} rowKey={p => p.id} to={p => `/purchases/${p.id}`}
            columns={[
              { label: t('purchaseNo'), render: p => <b>{p.purchase_no}</b>, nowrap: true },
              { label: t('date'), render: p => formatDate(p.date), nowrap: true },
              { label: t('farmer'), render: p => <Stack direction="row" spacing={1.25} alignItems="center"><PersonAvatar name={p.party_name} size={30} /><span>{p.party_name}</span></Stack>, nowrap: true },
              { label: t('items'), render: p => <Typography fontSize={14} color="text.secondary" noWrap sx={{ maxWidth: 220 }} title={p.items.map(it => `${it.name} ${it.qty} ${it.unit} @ ₹${it.rate}`).join(', ')}>{p.items.map(it => `${it.name} · ${it.qty} ${it.unit} @ ₹${it.rate}`).join(', ')}</Typography> },
              { label: t('netPayable'), render: p => <Money value={p.total} />, align: 'right' },
              { label: t('paid_out'), render: p => formatMoney(p.paid), align: 'right', nowrap: true },
              { label: t('stillToPay'), render: p => <Money value={p.pending} color={p.pending ? 'spent' : 'inherit'} />, align: 'right' },
              { label: t('status'), render: p => <StatusChip info={p} paidLabel /> },
            ]}
            mobile={p => (
              <>
                <PersonAvatar name={p.party_name} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography fontWeight={600} noWrap>{p.party_name}</Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>{p.purchase_no} · {formatDate(p.date)} · {p.items.map(it => `${it.name} ${it.qty}${it.unit}`).join(', ')}</Typography>
                </Box>
                <Stack alignItems="flex-end" spacing={0.5}><Money value={p.total} color="spent" size={17} /><StatusChip info={p} paidLabel /></Stack>
              </>
            )} />
        )}</QueryState>
      </Panel>
    </>
  );
}

// ---------- Form ----------
export function PurchaseForm() {
  const { id } = useParams();
  const q = usePurchase(id);
  const loads = useLoads();
  if ((id && !q.data) || !loads.data) return <QueryState q={id ? q : loads}>{() => null}</QueryState>;
  return <PurchaseFormInner key={id || 'new'} id={id} initial={q.data} loads={loads.data} />;
}

function PurchaseFormInner({ id, initial, loads }: { id?: string; initial?: Purchase; loads: { id: number; load_no: string; goods: string; unit: string | null; status: string }[] }) {
  const { t } = useLabels();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const save = useSave();
  const startLoad = initial ? (initial.load_id ? String(initial.load_id) : '') : sp.get('load') || '';
  const fromLoad = loads.find(l => String(l.id) === startLoad);
  const [party, setParty] = useState<number | null>(initial?.party_id ?? (sp.get('party') ? Number(sp.get('party')) : null));
  const [f, setF] = useState({
    date: initial?.date || today(), due_date: initial?.due_date || '', load_id: startLoad, notes: initial?.notes || '',
    advance_adjust: '', paid_now: '', mode: 'cash',
  });
  const [items, setItems] = useState<ItemRow[]>(initial?.items.map(i => ({ name: i.name, qty: String(i.qty), unit: i.unit, rate: String(i.rate) }))
    || [{ name: fromLoad?.goods || '', qty: '', unit: fromLoad?.unit || 'kg', rate: '' }]);
  const [deductions, setDeductions] = useState<ChargeRow[]>(initial?.deductions.map(d => ({ label: d.label, amount: String(d.amount) })) || []);
  const [tried, setTried] = useState(false);
  const advances = useAdvances(id ? null : party);
  const advancePending = round2((advances.data || []).reduce((s, a) => s + a.pending, 0));

  const gross = itemsTotal(items);
  const net = round2(gross - chargesTotal(deductions));
  const adjust = Number(f.advance_adjust) || 0;
  const balance = round2(net - adjust - (Number(f.paid_now) || 0));

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (!party) return toast(t('choosePerson'), 'error');
    save.mutate({ path: id ? `/purchases/${id}` : '/purchases', method: id ? 'PUT' : 'POST', body: { ...f, party_id: party, items, deductions } }, {
      onSuccess: r => { toast(t('saved')); nav(`/purchases/${r.id}`, { replace: true }); },
      onError: e => toast(e.message, 'error'),
    });
  };

  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 980 }}>
      <PageHeader back title={id ? `${t('purchaseNo')} ${initial?.purchase_no}` : t('buy')} icon={<IconBadge color={tone.spent} size={48}><ShoppingBasketRounded /></IconBadge>} />
      <FormCard>
        <Box><FieldLabel required>{t('farmer')}</FieldLabel><PartyPicker value={party} onChange={setParty} role="farmer" error={tried && !party} /></Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('date')} type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} InputLabelProps={{ shrink: true }} />
          <TextField label={t('due')} type="date" value={f.due_date} onChange={e => setF({ ...f, due_date: e.target.value })} InputLabelProps={{ shrink: true }} />
          <TextField select label={t('load')} value={f.load_id} onChange={e => setF({ ...f, load_id: e.target.value })}>
            <MenuItem value="">{t('noLoad')}</MenuItem>
            {loads.filter(l => l.status !== 'closed' || String(l.id) === f.load_id).map(l => <MenuItem key={l.id} value={String(l.id)}>{l.load_no} · {l.goods}</MenuItem>)}
          </TextField>
        </Stack>
        <Box><FieldLabel>{t('items')}</FieldLabel><ItemRows items={items} onChange={setItems} /></Box>
        <Box><FieldLabel>{t('deductions')}</FieldLabel>
          <ChargeRows rows={deductions} onChange={setDeductions} presets={PURCHASE_DEDUCTIONS.map(d => t('d_' + d))} addLabel={t('addDeduction')} /></Box>

        <Stack direction="row" justifyContent="flex-end" spacing={4} sx={{ flexWrap: 'wrap' }}>
          <Box sx={{ textAlign: 'right' }}><Typography variant="body2" color="text.secondary">{t('goodsValue')}</Typography><Money value={gross} size={20} /></Box>
          <Box sx={{ textAlign: 'right' }}><Typography variant="body2" color="text.secondary">{t('netPayable')}</Typography>
            <Typography sx={{ fontSize: 32, fontWeight: 800, color: tone.spent, fontVariantNumeric: 'tabular-nums' }}>{formatMoney(net)}</Typography></Box>
        </Stack>

        {!id && (
          <Card variant="outlined" sx={{ bgcolor: '#fffaf3', borderColor: '#f5e1c4' }}><CardContent sx={{ display: 'grid', gap: 2 }}>
            {advancePending > 0 && (
              <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => setF({ ...f, advance_adjust: String(Math.min(advancePending, net)) })}>{t('adjustAdvance')}</Button>}>
                {t('advancePending')}: <b>{formatMoney(advancePending)}</b>
              </Alert>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {advancePending > 0 && <TextField label={t('adjustAdvance')} type="number" value={f.advance_adjust} onChange={e => setF({ ...f, advance_adjust: e.target.value })}
                inputProps={{ min: 0, max: advancePending, step: '0.01' }} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />}
              <TextField label={t('paidNowFarmer')} type="number" value={f.paid_now} onChange={e => setF({ ...f, paid_now: e.target.value })}
                inputProps={{ min: 0, step: '0.01' }} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
            </Stack>
            <Box><FieldLabel>{t('mode')}</FieldLabel><ChoiceGroup value={f.mode} onChange={v => setF({ ...f, mode: v })} options={PAY_MODES.map(m => ({ value: m, label: t(m) }))} /></Box>
            <Typography color={balance < 0 ? 'error' : 'text.secondary'}>{t('stillToPay')}: <b>{formatMoney(balance)}</b></Typography>
          </CardContent></Card>
        )}
        <TextField label={t('notes')} multiline minRows={2} value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} />
      </FormCard>
      <SaveBar saving={save.isPending} />
    </Box>
  );
}

// ---------- Detail ----------
export function PurchaseView() {
  const { id } = useParams();
  const q = usePurchase(id);
  const settings = useSettings();
  const { t } = useLabels();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const del = useSave();

  return (
    <QueryState q={q}>{() => {
      const p = q.data!;
      const remove = async () => {
        if (!(await confirm(t('confirmDelete')))) return;
        del.mutate({ path: `/purchases/${p.id}`, method: 'DELETE' }, { onSuccess: () => { toast(t('deleted')); nav('/purchases', { replace: true }); }, onError: e => toast(e.message, 'error') });
      };
      const rows: [ReactNode, ReactNode][] = [
        [t('farmer'), <Stack direction="row" spacing={1} alignItems="center"><RouterLink to={`/people/${p.party_id}`}>{p.party_name}</RouterLink>
          {p.party_phone && <Button size="small" startIcon={<CallRounded />} href={`tel:${p.party_phone}`}>{p.party_phone}</Button>}</Stack>],
        [t('date'), formatDate(p.date)],
        [t('due'), p.due_date ? formatDate(p.due_date) : t('noDueDate')],
      ];
      if (p.load_no) rows.push([t('load'), <RouterLink to={`/loads/${p.load_id}`}>{p.load_no} · {p.load_goods}</RouterLink>]);
      if (p.notes) rows.push([t('notes'), p.notes]);
      const cell = { py: 1 };
      return (
        <Box sx={{ maxWidth: 900 }}>
          <PageHeader back title={`${t('purchaseNo')} ${p.purchase_no}`} subtitle={<Stack direction="row" spacing={1} alignItems="center" component="span"><span>{p.party_name}</span><StatusChip info={p} paidLabel /></Stack>}
            icon={<IconBadge color={tone.spent} size={48}><ShoppingBasketRounded /></IconBadge>}
            actions={<>
              {(p.pending || 0) > 0 && <Button variant="contained" color="warning" startIcon={<NorthEastRounded />} component={RouterLink}
                to={`/new/given?party=${p.party_id}&against=purchase:${p.id}&amount=${p.pending}&returnable=0&cat=goods${p.load_id ? `&load=${p.load_id}` : ''}`}>{t('payFarmer')}</Button>}
              {(() => {
                const href = waLink(p.party_phone, t('waPurchase', {
                  no: p.purchase_no, shop: settings.data?.business_name || '', date: formatDate(p.date),
                  items: [...p.items.map(i => `${i.name} ${i.qty} ${i.unit} x ${rs(i.rate)} = ${rs(i.amount)}`), ...p.deductions.map(d => `- ${d.label}: ${rs(d.amount)}`)].join('\n'),
                  total: rs(p.total), paid: rs(p.paid), balance: rs(p.pending),
                }));
                return href && <Button variant="outlined" startIcon={<WhatsAppIcon />} href={href} target="_blank" rel="noreferrer"
                  sx={{ color: '#128c4a', borderColor: '#128c4a' }}>{t('whatsapp')}</Button>;
              })()}
              {settings.data && <PurchasePrint p={p} s={settings.data} label={t('printSlip')} />}
              <Button variant="outlined" startIcon={<EditRounded />} component={RouterLink} to={`/purchases/${p.id}/edit`}>{t('edit')}</Button>
              <Button variant="outlined" color="error" startIcon={<DeleteOutlineRounded />} onClick={remove}>{t('delete')}</Button>
            </>} />

          <Card><CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack direction="row" spacing={4} sx={{ mb: 2.5, flexWrap: 'wrap', rowGap: 2 }}>
              <Box><Typography variant="body2" color="text.secondary">{t('netPayable')}</Typography><Money value={p.total} color="spent" size={30} /></Box>
              <Box><Typography variant="body2" color="text.secondary">{t('paymentsMade')}</Typography><Money value={p.paid} color="received" size={22} /></Box>
              <Box><Typography variant="body2" color="text.secondary">{t('stillToPay')}</Typography><Money value={p.pending} color="given" size={22} /></Box>
            </Stack>
            <Divider sx={{ mb: 2.5 }} />
            <DetailRows rows={rows} />
          </CardContent></Card>

          <SectionTitle>{t('items')}</SectionTitle>
          <Card><TableContainer><Table size="small">
            <TableHead><TableRow><TableCell>{t('item')}</TableCell><TableCell align="right">{t('qty')}</TableCell><TableCell align="right">{t('rate')}</TableCell><TableCell align="right">{t('amount')}</TableCell></TableRow></TableHead>
            <TableBody>
              {p.items.map((i, n) => <TableRow key={n}><TableCell sx={cell}>{i.name}</TableCell><TableCell sx={cell} align="right">{i.qty} {i.unit}</TableCell><TableCell sx={cell} align="right">{formatMoney(i.rate)}</TableCell><TableCell sx={cell} align="right">{formatMoney(i.amount)}</TableCell></TableRow>)}
              <TableRow><TableCell colSpan={3} sx={{ fontWeight: 600 }}>{t('goodsValue')}</TableCell><TableCell align="right" sx={{ fontWeight: 600 }}>{formatMoney(p.gross)}</TableCell></TableRow>
              {p.deductions.map((d, n) => <TableRow key={'d' + n}><TableCell colSpan={3} sx={{ color: 'text.secondary' }}>− {d.label}</TableCell><TableCell align="right" sx={{ color: 'text.secondary' }}>− {formatMoney(d.amount)}</TableCell></TableRow>)}
              <TableRow><TableCell colSpan={3} sx={{ fontWeight: 800 }}>{t('netPayable')}</TableCell><TableCell align="right" sx={{ fontWeight: 800 }}>{formatMoney(p.total)}</TableCell></TableRow>
            </TableBody>
          </Table></TableContainer></Card>

          {!!p.payments?.length && <>
            <SectionTitle>{t('paymentsMade')}</SectionTitle>
            <Card><List disablePadding>{p.payments.map((x, i) => (
              <Box key={x.id}>{i > 0 && <Divider component="li" />}
                <ListItemButton component={RouterLink} to={`/entries/${x.id}`} sx={{ px: 2, py: 1.25, borderRadius: 0 }}>
                  <Box sx={{ flex: 1 }}>{formatDate(x.date)} · {x.mode === 'adjust' ? t('adjustAdvance') : t(x.mode || 'cash')}</Box>
                  <Money value={x.amount} color="received" />
                </ListItemButton>
              </Box>))}</List></Card>
          </>}

          <SectionTitle>{t('files')}</SectionTitle>
          <Card><CardContent><FileBox ownerType="purchase" ownerId={p.id} /></CardContent></Card>
        </Box>
      );
    }}</QueryState>
  );
}

function PurchasePrint({ p, s, label }: { p: Purchase; s: Settings; label: string }) {
  const build = useCallback((cfg: SimpleConfig) => purchaseCtx(p, s, cfg), [p, s]);
  return <PrintDoc docType="purchase" build={build} label={label} />;
}
