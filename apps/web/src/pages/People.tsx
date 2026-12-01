import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Box, Button, Card, CardContent, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import CallRounded from '@mui/icons-material/CallRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import PlaceRounded from '@mui/icons-material/PlaceRounded';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import { LoanList } from './Loans';
import { PARTY_ROLES, formatDate, formatMoney, round2, type Party, type PartyRole } from '@kanakku/shared';
import { useParties, useParty, useSave } from '../api';
import { ChoiceGroup, EmptyState, FieldLabel, Money, PageHeader, Panel, PersonAvatar, QueryState, SearchBox, SectionTitle, StatStrip, useConfirm, useToast } from '../components/ui';
import { FileBox } from '../components/FileBox';
import { DueList, TYPE_ICON, useLabels } from '../components/lists';
import { FormCard, SaveBar } from './Entries';
import { tone } from '../theme';
import { DataTable } from '../components/DataTable';
import GroupRounded from '@mui/icons-material/GroupRounded';
import SouthWestRounded from '@mui/icons-material/SouthWestRounded';
import NorthEastRounded from '@mui/icons-material/NorthEastRounded';

function BalanceText({ balance }: { balance: number }) {
  const { t } = useLabels();
  if (!balance) return <Typography variant="body2" color="text.secondary">{t('settled')}</Typography>;
  return (
    <Box sx={{ textAlign: 'right' }}>
      <Money value={Math.abs(balance)} color={balance > 0 ? 'received' : 'given'} size={17} />
      <Typography variant="caption" color="text.secondary" display="block">{balance > 0 ? t('theyGive') : t('weGive')}</Typography>
    </Box>
  );
}

export function PeoplePage() {
  const { t } = useLabels();
  const list = useParties();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const all = list.data || [];
  const s = q.trim().toLowerCase();
  const rows = all.filter(p => (!role || p.role === role) &&
    (!s || p.name.toLowerCase().includes(s) || (p.phone || '').includes(s) || (p.place || '').toLowerCase().includes(s)));
  const owe = all.filter(p => p.balance > 0), weOwe = all.filter(p => p.balance < 0);
  return (
    <>
      <PageHeader title={t('people')} subtitle={t('peopleSub')} actions={<Button variant="contained" startIcon={<PersonAddAlt1Rounded />} component={RouterLink} to="/people/new">{t('addPerson')}</Button>} />
      <StatStrip items={[
        { label: t('people'), value: all.length, icon: <GroupRounded />, color: tone.load,
          hint: PARTY_ROLES.map(r => [r, all.filter(p => p.role === r).length] as const).filter(([, n]) => n).map(([r, n]) => `${n} ${t('r_' + r)}`).join(' · ') },
        { label: t('theyGive'), value: formatMoney(owe.reduce((x, p) => x + p.balance, 0)), icon: <SouthWestRounded />, color: tone.received, hint: t('peopleCount', { n: owe.length }) },
        { label: t('weGive'), value: formatMoney(weOwe.reduce((x, p) => x - p.balance, 0)), icon: <NorthEastRounded />, color: tone.given, hint: t('peopleCount', { n: weOwe.length }) },
      ]} />
      <Panel toolbar={<>
        <SearchBox value={q} onChange={setQ} />
        <ChoiceGroup value={role} onChange={setRole} options={[{ value: '', label: t('all') }, ...PARTY_ROLES.map(r => ({ value: r, label: t('r_' + r) }))]} />
      </>}>
        <QueryState q={list}>{() => (
          <DataTable rows={rows} rowKey={p => p.id} to={p => `/people/${p.id}`}
            columns={[
              { label: t('name'), render: p => <Stack direction="row" spacing={1.25} alignItems="center"><PersonAvatar name={p.name} size={32} /><b>{p.name}</b></Stack> },
              { label: t('role'), render: p => t('r_' + p.role), nowrap: true },
              { label: t('place'), render: p => p.place || '—' },
              { label: t('phone'), render: p => p.phone || '—', nowrap: true },
              { label: t('balance'), render: p => <BalanceText balance={p.balance} />, align: 'right' },
            ]}
            mobile={p => (
              <>
                <PersonAvatar name={p.name} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography fontWeight={600} noWrap>{p.name}</Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>{[t('r_' + p.role), p.place, p.phone].filter(Boolean).join(' · ')}</Typography>
                </Box>
                <BalanceText balance={p.balance} />
              </>
            )} />
        )}</QueryState>
      </Panel>
    </>
  );
}

export function PersonForm() {
  const { id } = useParams();
  const q = useParty(id);
  if (id && !q.data) return <QueryState q={q}>{() => null}</QueryState>;
  return <PersonFormInner key={id || 'new'} id={id} initial={q.data} />;
}

function PersonFormInner({ id, initial }: { id?: string; initial?: Party }) {
  const { t } = useLabels();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const save = useSave();
  const [f, setF] = useState({ name: initial?.name || '', phone: initial?.phone || '', place: initial?.place || '', role: (initial?.role || 'other') as PartyRole, notes: initial?.notes || '' });
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    save.mutate({ path: id ? `/parties/${id}` : '/parties', method: id ? 'PUT' : 'POST', body: f }, {
      onSuccess: r => { toast(t('saved')); nav(`/people/${r.id}`, { replace: true }); },
      onError: e => toast(e.message, 'error'),
    });
  };
  const remove = async () => {
    if (!(await confirm(t('confirmDelete')))) return;
    save.mutate({ path: `/parties/${id}`, method: 'DELETE' }, { onSuccess: () => { toast(t('deleted')); nav('/people', { replace: true }); }, onError: e => toast(e.message, 'error') });
  };
  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 780 }}>
      <PageHeader back title={id ? initial?.name : t('newPerson')} icon={<PersonAvatar name={f.name || '+'} size={48} />}
        actions={id && <Button color="error" variant="outlined" startIcon={<DeleteOutlineRounded />} onClick={remove}>{t('delete')}</Button>} />
      <FormCard>
        <TextField label={t('name')} required autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('phone')} inputMode="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} />
          <TextField label={t('place')} value={f.place} onChange={e => setF({ ...f, place: e.target.value })} />
        </Stack>
        <Box><FieldLabel>{t('role')}</FieldLabel><ChoiceGroup value={f.role} onChange={r => setF({ ...f, role: r })} options={PARTY_ROLES.map(r => ({ value: r, label: t('r_' + r) }))} /></Box>
        <TextField label={t('notes')} multiline minRows={2} value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} />
      </FormCard>
      <SaveBar saving={save.isPending} />
    </Box>
  );
}

export function PersonPage() {
  const { id } = useParams();
  const q = useParty(id);
  const { t, cat } = useLabels();
  return (
    <QueryState q={q}>{() => {
      const p = q.data!;
      // Ledger: returnable "given" and bills add; received subtracts; other payments shown for info.
      const rows = [
        ...p.entries.map(e => ({
          date: e.date, id: e.id, to: `/entries/${e.id}`, icon: TYPE_ICON[e.type], text: e.purpose || cat(e.category) || t(e.type + 'Title'),
          // Payments on a purchase bill count; other non-returnable payments are shown for information only.
          plus: e.type === 'given' && (e.returnable || e.against_type === 'purchase') ? e.amount : 0, minus: e.type === 'received' ? e.amount : 0,
          info: (e.type === 'given' && !e.returnable && e.against_type !== 'purchase') || e.type === 'spent' ? e.amount : 0,
        })),
        ...p.bills.map(b => ({ date: b.date, id: b.id, to: `/bills/${b.id}`, icon: <ReceiptLongRounded />, text: `${t('billNo')} ${b.bill_no}`, plus: b.total - (b.written_off || 0), minus: 0, info: 0 })),
        ...p.purchases.map(u => ({ date: u.date, id: u.id, to: `/purchases/${u.id}`, icon: <ShoppingBasketRounded />, text: `${t('purchaseNo')} ${u.purchase_no}`, plus: 0, minus: u.total, info: 0 })),
      ].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
      let bal = 0;
      const ledger = rows.map(r => ({ ...r, bal: (bal = round2(bal + r.plus - r.minus)) }));

      return (
        <>
          <PageHeader back title={p.name} subtitle={[t('r_' + p.role), p.place].filter(Boolean).join(' · ')} icon={<PersonAvatar name={p.name} size={52} />}
            actions={<>
              {p.phone && <Button variant="outlined" startIcon={<CallRounded />} href={`tel:${p.phone}`}>{p.phone}</Button>}
              <Button variant="outlined" startIcon={<EditRounded />} component={RouterLink} to={`/people/${p.id}/edit`}>{t('edit')}</Button>
            </>} />

          <Card>
            <CardContent sx={{ p: { xs: 2, sm: 3 }, display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center', justifyContent: 'space-between' }}>
              <Box>
                <Typography variant="body2" color="text.secondary">{t('balance')}</Typography>
                <Stack direction="row" spacing={1.5} alignItems="baseline">
                  <Money value={Math.abs(p.balance)} color={p.balance > 0 ? 'received' : p.balance < 0 ? 'given' : 'inherit'} size={34} />
                  <Typography color="text.secondary">{p.balance > 0 ? t('theyGive') : p.balance < 0 ? t('weGive') : t('settled')}</Typography>
                </Stack>
                {p.place && <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: 'text.secondary', mt: 0.5 }}><PlaceRounded fontSize="small" /><Typography variant="body2">{p.place}</Typography></Stack>}
              </Box>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                <Button variant="outlined" sx={{ color: tone.given, borderColor: tone.given }} startIcon={<PaymentsRounded />} component={RouterLink} to={`/new/given?party=${p.id}`}>{t('gave')}</Button>
                <Button variant="outlined" sx={{ color: tone.received, borderColor: tone.received }} startIcon={<SavingsRounded />} component={RouterLink} to={`/new/received?party=${p.id}`}>{t('got')}</Button>
                {p.role === 'farmer'
                  ? <Button variant="outlined" sx={{ color: tone.spent, borderColor: tone.spent }} startIcon={<ShoppingBasketRounded />} component={RouterLink} to={`/purchases/new?party=${p.id}`}>{t('buy')}</Button>
                  : <Button variant="outlined" sx={{ color: tone.bill, borderColor: tone.bill }} startIcon={<ReceiptLongRounded />} component={RouterLink} to={`/bills/new?party=${p.id}`}>{t('makeBill')}</Button>}
              </Stack>
            </CardContent>
          </Card>

          {p.dues.length > 0 && <><SectionTitle>{t('toCollect')}</SectionTitle><DueList items={p.dues} hideParty /></>}
          {p.payables.length > 0 && <><SectionTitle>{t('toPay')}</SectionTitle><DueList items={p.payables} hideParty /></>}
          {p.loans.length > 0 && <><SectionTitle>{t('loans')}</SectionTitle><LoanList loans={p.loans} /></>}

          <SectionTitle>{t('ledger')}</SectionTitle>
          {ledger.length ? (
            <Card><TableContainer><Table size="small">
              <TableHead><TableRow>
                <TableCell>{t('date')}</TableCell><TableCell>{t('detail')}</TableCell>
                <TableCell align="right">{t('plus')}</TableCell><TableCell align="right">{t('minus')}</TableCell><TableCell align="right">{t('balance')}</TableCell>
              </TableRow></TableHead>
              <TableBody>{ledger.map(r => (
                <TableRow key={r.to} hover>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(r.date)}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center" component={RouterLink} to={r.to} sx={{ color: 'inherit', textDecoration: 'none', '& svg': { fontSize: 18, color: 'text.secondary' } }}>
                      {r.icon}<span>{r.text}</span>{r.info > 0 && <Typography variant="caption" color="text.secondary">(₹{r.info.toLocaleString('en-IN')})</Typography>}
                    </Stack>
                  </TableCell>
                  <TableCell align="right">{r.plus ? <Money value={r.plus} color="given" /> : ''}</TableCell>
                  <TableCell align="right">{r.minus ? <Money value={r.minus} color="received" /> : ''}</TableCell>
                  <TableCell align="right"><Money value={r.bal} /></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table></TableContainer></Card>
          ) : <EmptyState />}

          <SectionTitle>{t('files')}</SectionTitle>
          <Card><CardContent><FileBox ownerType="party" ownerId={p.id} /></CardContent></Card>
        </>
      );
    }}</QueryState>
  );
}
