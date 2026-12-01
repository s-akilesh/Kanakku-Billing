import { useState, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, Chip, Divider, Grid2 as Grid, IconButton, InputAdornment, List, ListItemButton, MenuItem, Stack,
  TextField, Typography, alpha,
} from '@mui/material';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import PercentRounded from '@mui/icons-material/PercentRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import CallRounded from '@mui/icons-material/CallRounded';
import { LOAN_KINDS, PAY_MODES, RATE_PERIODS, computeLoan, formatDate, formatMoney, today, type Loan, type LoanDetail, type LoanKind, type RatePeriod } from '@kanakku/shared';
import { useLoan, useLoans, useLoads, useSave } from '../api';
import { ChoiceGroup, DetailRows, EmptyState, FieldLabel, IconBadge, Money, PageHeader, QueryState, SectionTitle, StatCard, useConfirm, useToast } from '../components/ui';
import { PartyPicker } from '../components/PartyPicker';
import { FileBox } from '../components/FileBox';
import { useLabels } from '../components/lists';
import { FormCard, SaveBar } from './Entries';
import { tone } from '../theme';

const LOAN_COLOR = '#0f5f8a';

export function LoanStatus({ l }: { l: Loan }) {
  const { t } = useLabels();
  const [c, label, icon] = l.status === 'closed' ? [tone.received, t('loanClosed'), <CheckCircleRounded />]
    : l.overdue ? [tone.late, t('late'), <ScheduleRounded />]
      : l.due_soon ? [tone.spent, t('dueSoon'), <ScheduleRounded />]
        : [tone.load, t('loanOpen'), <PercentRounded />];
  return <Chip size="small" icon={icon} label={label} sx={{ bgcolor: alpha(c, 0.1), color: c, '& .MuiChip-icon': { color: c } }} />;
}
const rateText = (l: Pick<Loan, 'interest_rate' | 'rate_period'>, t: (k: string) => string) =>
  l.interest_rate ? `${l.interest_rate}% / ${t('p_' + l.rate_period)}` : '0%';

export function LoanList({ loans }: { loans: Loan[] }) {
  const { t } = useLabels();
  if (!loans.length) return <EmptyState />;
  return (
    <Card><List disablePadding>{loans.map((l, i) => (
      <Box key={l.id}>{i > 0 && <Divider component="li" />}
        <ListItemButton component={RouterLink} to={`/loans/${l.id}`} sx={{ px: 2, py: 1.5, gap: 2, borderRadius: 0 }}>
          <IconBadge color={LOAN_COLOR} size={40}><AccountBalanceRounded /></IconBadge>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography fontWeight={600} noWrap>{l.party_name}</Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {t('k_' + l.kind)} · {formatMoney(l.principal)} @ {rateText(l, t)} · {formatDate(l.date)}
              {l.allocated == null && l.allocations.length ? ` · ${l.allocations.map(a => a.load_no).join(', ')}` : ''}
            </Typography>
            {l.allocated != null && (
              <Typography variant="body2" sx={{ color: LOAN_COLOR }}>
                {t('usedHere')}: <b>{formatMoney(l.allocated)}</b> · {t('interestShare')}: <b>{formatMoney(l.interest_share)}</b>
              </Typography>
            )}
          </Box>
          <Stack alignItems="flex-end" spacing={0.5}>
            <Money value={l.calc.total_due} color={l.status === 'closed' ? 'inherit' : 'given'} size={17} />
            <LoanStatus l={l} />
          </Stack>
        </ListItemButton>
      </Box>
    ))}</List></Card>
  );
}

export function LoansPage() {
  const { t } = useLabels();
  const [open, setOpen] = useState('1');
  const list = useLoans(open === '1');
  return (
    <>
      <PageHeader title={t('loans')} icon={<IconBadge color={LOAN_COLOR} size={48}><AccountBalanceRounded /></IconBadge>}
        actions={<Button variant="contained" startIcon={<AddRounded />} component={RouterLink} to="/loans/new">{t('newLoan')}</Button>} />
      <ChoiceGroup value={open} onChange={setOpen} options={[{ value: '1', label: t('loanOpen') }, { value: '', label: t('all') }]} />
      <QueryState q={list}>{() => {
        const running = list.data!.filter(l => l.status === 'open');
        const sum = (f: (l: Loan) => number) => running.reduce((s, l) => s + f(l), 0);
        return (
          <>
            <Grid container spacing={2} sx={{ mt: 1, mb: 2.5 }}>
              <Grid size={{ xs: 6, md: 4 }}><StatCard label={t('outstanding')} value={formatMoney(sum(l => l.calc.principal_out))} icon={<SavingsRounded />} color={LOAN_COLOR} /></Grid>
              <Grid size={{ xs: 6, md: 4 }}><StatCard label={t('interestDue')} value={formatMoney(sum(l => l.calc.interest_due))} icon={<PercentRounded />} color={tone.spent} /></Grid>
              <Grid size={{ xs: 12, md: 4 }}><StatCard label={t('totalDue')} value={formatMoney(sum(l => l.calc.total_due))} icon={<PaymentsRounded />} color={tone.given} /></Grid>
            </Grid>
            <LoanList loans={list.data!} />
          </>
        );
      }}</QueryState>
    </>
  );
}

// ---------- Form ----------
export function LoanForm() {
  const { id } = useParams();
  const q = useLoan(id);
  const loads = useLoads();
  if ((id && !q.data) || !loads.data) return <QueryState q={id ? q : loads}>{() => null}</QueryState>;
  return <LoanFormInner key={id || 'new'} id={id} initial={q.data} loads={loads.data} />;
}

function LoanFormInner({ id, initial, loads }: { id?: string; initial?: LoanDetail; loads: { id: number; load_no: string; goods: string; status: string }[] }) {
  const { t } = useLabels();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const save = useSave();
  const [party, setParty] = useState<number | null>(initial?.party_id ?? null);
  const [f, setF] = useState({
    kind: (initial?.kind || 'private') as LoanKind, principal: initial ? String(initial.principal) : '',
    interest_rate: initial ? String(initial.interest_rate) : '2', rate_period: (initial?.rate_period || 'month') as RatePeriod,
    mode: initial?.mode || 'cash',
    date: initial?.date || today(), due_date: initial?.due_date || '', notes: initial?.notes || '',
  });
  const [used, setUsed] = useState<{ load_id: string; amount: string }[]>(
    initial ? initial.allocations.map(a => ({ load_id: String(a.load_id), amount: String(a.amount) }))
      : sp.get('load') ? [{ load_id: sp.get('load')!, amount: '' }] : []);
  const usedTotal = used.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const [tried, setTried] = useState(false);
  const p = Number(f.principal) || 0, r = Number(f.interest_rate) || 0;
  const perMonth = f.rate_period === 'month' ? (p * r) / 100 : (p * r) / 100 / 12;

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (!party) return toast(t('choosePerson'), 'error');
    // A load row with no amount uses the rest of the loan.
    const rest = Math.max(0, p - used.filter(x => x.amount).reduce((s, x) => s + Number(x.amount), 0));
    const loads = used.filter(x => x.load_id).map(x => ({ load_id: x.load_id, amount: x.amount || String(rest) }));
    save.mutate({ path: id ? `/loans/${id}` : '/loans', method: id ? 'PUT' : 'POST', body: { ...f, party_id: party, loads } }, {
      onSuccess: res => { toast(t('saved')); nav(`/loans/${res.id}`, { replace: true }); },
      onError: e => toast(e.message, 'error'),
    });
  };
  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 820 }}>
      <PageHeader back title={id ? `${t('loan')} ${initial?.loan_no}` : t('newLoan')} icon={<IconBadge color={LOAN_COLOR} size={48}><AccountBalanceRounded /></IconBadge>} />
      <FormCard>
        <Box><FieldLabel>{t('loanKind')}</FieldLabel><ChoiceGroup value={f.kind} onChange={k => setF({ ...f, kind: k })} options={LOAN_KINDS.map(k => ({ value: k, label: t('k_' + k) }))} color={LOAN_COLOR} /></Box>
        <Box><FieldLabel required>{t('lender')}</FieldLabel><PartyPicker value={party} onChange={setParty} role="lender" error={tried && !party} /></Box>
        <TextField label={t('principal')} required type="number" value={f.principal} onChange={e => setF({ ...f, principal: e.target.value })}
          inputProps={{ min: 0, step: '0.01', inputMode: 'decimal' }}
          InputProps={{ startAdornment: <InputAdornment position="start"><Typography fontSize={24} fontWeight={700} color="text.secondary">₹</Typography></InputAdornment>, sx: { fontSize: 26, fontWeight: 700 } }} />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'flex-end' }}>
          <TextField label={t('interestRate')} type="number" value={f.interest_rate} onChange={e => setF({ ...f, interest_rate: e.target.value })}
            inputProps={{ min: 0, step: '0.01' }} InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }} sx={{ maxWidth: { sm: 200 } }} />
          <Box><FieldLabel>{t('per')}</FieldLabel><ChoiceGroup value={f.rate_period} onChange={v => setF({ ...f, rate_period: v })} wrap={false} options={RATE_PERIODS.map(x => ({ value: x, label: t('p_' + x) }))} /></Box>
        </Stack>
        {p > 0 && r > 0 && <Alert severity="info" icon={<PercentRounded />}>{t('interest')} ≈ <b>{formatMoney(perMonth)}</b> / {t('p_month')}. {t('interestHint')}</Alert>}
        <Box><FieldLabel>{t('loanMode')}</FieldLabel><ChoiceGroup value={f.mode} onChange={v => setF({ ...f, mode: v })} options={PAY_MODES.map(m => ({ value: m, label: t(m) }))} /></Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField label={t('date')} type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} InputLabelProps={{ shrink: true }} />
          <TextField label={t('due')} type="date" value={f.due_date} onChange={e => setF({ ...f, due_date: e.target.value })} InputLabelProps={{ shrink: true }} />
        </Stack>
        <Box>
          <FieldLabel>{t('loadsUsed')}</FieldLabel>
          <Stack spacing={1.25}>
            {used.map((x, i) => (
              <Stack key={i} direction="row" spacing={1.25} alignItems="center">
                <TextField select size="small" label={t('load')} value={x.load_id} sx={{ flex: 2 }}
                  onChange={e => setUsed(u => u.map((y, j) => (j === i ? { ...y, load_id: e.target.value } : y)))}>
                  {loads.filter(l => l.status !== 'closed' || used.some(y => y.load_id === String(l.id))).map(l => (
                    <MenuItem key={l.id} value={String(l.id)} disabled={used.some((y, j) => j !== i && y.load_id === String(l.id))}>{l.load_no} · {l.goods}</MenuItem>
                  ))}
                </TextField>
                <TextField size="small" type="number" label={t('amount')} value={x.amount} placeholder={p ? String(Math.max(0, p - usedTotal)) : ''} sx={{ flex: 1 }}
                  onChange={e => setUsed(u => u.map((y, j) => (j === i ? { ...y, amount: e.target.value } : y)))}
                  inputProps={{ min: 0, step: '0.01' }} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
                <IconButton onClick={() => setUsed(u => u.filter((_, j) => j !== i))}><CloseRounded /></IconButton>
              </Stack>
            ))}
          </Stack>
          <Button startIcon={<AddRounded />} onClick={() => setUsed(u => [...u, { load_id: '', amount: '' }])} sx={{ mt: 1 }}>{t('addLoad')}</Button>
          {usedTotal > p + 0.005 && <Typography color="error" variant="body2">{formatMoney(usedTotal)} &gt; {formatMoney(p)}</Typography>}
        </Box>
        <TextField label={t('notes')} multiline minRows={2} value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} />
      </FormCard>
      <SaveBar saving={save.isPending} />
    </Box>
  );
}

// ---------- Detail ----------
export function LoanView() {
  const { id } = useParams();
  const q = useLoan(id);
  const { t } = useLabels();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const save = useSave();
  const [pay, setPay] = useState({ amount: '', date: today(), mode: 'cash' });

  return (
    <QueryState q={q}>{() => {
      const l = q.data!;
      const c = l.calc;
      // Preview how a repayment would be split between interest and principal.
      const amt = Number(pay.amount) || 0;
      const after = amt > 0 ? computeLoan(l, [...l.payments, { date: pay.date, amount: amt }], pay.date) : null;
      const before = amt > 0 ? computeLoan(l, l.payments, pay.date) : null;
      const remove = async () => {
        if (!(await confirm(t('confirmDelete')))) return;
        save.mutate({ path: `/loans/${l.id}`, method: 'DELETE' }, { onSuccess: () => { toast(t('deleted')); nav('/loans', { replace: true }); } });
      };
      const addPayment = (ev: React.FormEvent) => {
        ev.preventDefault();
        save.mutate({ path: `/loans/${l.id}/payments`, body: pay }, {
          onSuccess: () => { toast(t('saved')); setPay({ amount: '', date: today(), mode: 'cash' }); },
          onError: e => toast(e.message, 'error'),
        });
      };
      const removePayment = async (pid: number) => {
        if (!(await confirm(t('confirmDelete')))) return;
        save.mutate({ path: `/loan-payments/${pid}`, method: 'DELETE' });
      };
      const rows: [ReactNode, ReactNode][] = [
        [t('lender'), <Stack direction="row" spacing={1} alignItems="center"><RouterLink to={`/people/${l.party_id}`}>{l.party_name}</RouterLink>
          {l.party_phone && <Button size="small" startIcon={<CallRounded />} href={`tel:${l.party_phone}`}>{l.party_phone}</Button>}</Stack>],
        [t('loanKind'), t('k_' + l.kind)],
        [t('principal'), formatMoney(l.principal)],
        [t('interestRate'), rateText(l, t)],
        [t('date'), `${formatDate(l.date)} · ${t('days', { n: c.days })}`],
        [t('due'), l.due_date ? formatDate(l.due_date) : t('noDueDate')],
      ];
      rows.push([t('loadsUsed'), l.allocations.length ? (
        <Stack spacing={0.5}>{l.allocations.map(a => (
          <Box key={a.load_id}><RouterLink to={`/loads/${a.load_id}`}>{a.load_no} · {a.goods}</RouterLink>
            <Typography component="span" variant="body2" color="text.secondary"> — {formatMoney(a.amount)} · {t('interestShare')} {formatMoney(l.principal ? (c.interest_total * a.amount) / l.principal : 0)}</Typography></Box>
        ))}</Stack>
      ) : <Typography color="text.secondary">{t('notAllocated')}</Typography>]);
      if (l.notes) rows.push([t('notes'), l.notes]);

      return (
        <Box sx={{ maxWidth: 980 }}>
          <PageHeader back title={`${t('loan')} ${l.loan_no}`} subtitle={<Stack direction="row" spacing={1} alignItems="center" component="span"><span>{l.party_name}</span><LoanStatus l={l} /></Stack>}
            icon={<IconBadge color={LOAN_COLOR} size={48}><AccountBalanceRounded /></IconBadge>}
            actions={<>
              <Button variant="outlined" startIcon={<EditRounded />} component={RouterLink} to={`/loans/${l.id}/edit`}>{t('edit')}</Button>
              <Button variant="outlined" color="error" startIcon={<DeleteOutlineRounded />} onClick={remove}>{t('delete')}</Button>
            </>} />

          <Grid container spacing={2}>
            <Grid size={{ xs: 6, md: 3 }}><StatCard label={t('outstanding')} value={formatMoney(c.principal_out)} icon={<SavingsRounded />} color={LOAN_COLOR} /></Grid>
            <Grid size={{ xs: 6, md: 3 }}><StatCard label={t('interestDue')} value={formatMoney(c.interest_due)} icon={<PercentRounded />} color={tone.spent} /></Grid>
            <Grid size={{ xs: 6, md: 3 }}><StatCard label={t('interest')} value={formatMoney(c.interest_total)} hint={`${t('paid_out')}: ${formatMoney(c.interest_paid)}`} icon={<PercentRounded />} color={tone.bill} /></Grid>
            <Grid size={{ xs: 6, md: 3 }}><StatCard label={t('totalDue')} value={formatMoney(c.total_due)} icon={<PaymentsRounded />} color={tone.given} /></Grid>
          </Grid>

          <Grid container spacing={3} sx={{ mt: 0.5 }}>
            <Grid size={{ xs: 12, md: 7 }}>
              <SectionTitle>{t('details')}</SectionTitle>
              <Card><CardContent><DetailRows rows={rows} /></CardContent></Card>
              <SectionTitle>{t('files')}</SectionTitle>
              <Card><CardContent><FileBox ownerType="loan" ownerId={l.id} /></CardContent></Card>
            </Grid>
            <Grid size={{ xs: 12, md: 5 }}>
              <SectionTitle>{t('repayments')}</SectionTitle>
              <Card><CardContent>
                {l.status === 'open' && (
                  <Box component="form" onSubmit={addPayment} sx={{ display: 'grid', gap: 2, mb: 2 }}>
                    <Stack direction="row" spacing={1.5}>
                      <TextField size="small" label={t('amount')} type="number" required value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })}
                        inputProps={{ min: 0, step: '0.01' }} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
                      <TextField size="small" label={t('date')} type="date" value={pay.date} onChange={e => setPay({ ...pay, date: e.target.value })} InputLabelProps={{ shrink: true }} />
                    </Stack>
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                      <Button size="small" variant="outlined" onClick={() => setPay({ ...pay, amount: String(c.interest_due) })} disabled={!c.interest_due}>{t('interestDue')}</Button>
                      <Button size="small" variant="outlined" onClick={() => setPay({ ...pay, amount: String(c.total_due) })}>{t('totalDue')}</Button>
                    </Stack>
                    <ChoiceGroup value={pay.mode} onChange={v => setPay({ ...pay, mode: v })} options={PAY_MODES.map(m => ({ value: m, label: t(m) }))} />
                    {after && before && (
                      <Typography variant="body2" color="text.secondary">
                        {t('interest')}: <b>{formatMoney(before.interest_due - after.interest_due)}</b> · {t('principal')}: <b>{formatMoney(before.principal_out - after.principal_out)}</b> · {t('totalDue')}: <b>{formatMoney(after.total_due)}</b>
                      </Typography>
                    )}
                    <Button type="submit" variant="contained" startIcon={<AddRounded />} disabled={save.isPending}>{t('repay')}</Button>
                  </Box>
                )}
                {l.payments.length ? (
                  <List disablePadding>{[...l.payments].reverse().map((p, i) => (
                    <Box key={p.id}>{i > 0 && <Divider component="li" />}
                      <Stack direction="row" alignItems="center" spacing={1} sx={{ py: 1 }}>
                        <Box sx={{ flex: 1 }}><Typography fontWeight={600}>{formatDate(p.date)}</Typography><Typography variant="caption" color="text.secondary">{t(p.mode || 'cash')}</Typography></Box>
                        <Money value={p.amount} color="received" />
                        <IconButton size="small" onClick={() => removePayment(p.id)}><DeleteOutlineRounded fontSize="small" /></IconButton>
                      </Stack>
                    </Box>
                  ))}</List>
                ) : <Typography color="text.secondary">{t('nothing')}</Typography>}
              </CardContent></Card>
            </Grid>
          </Grid>
        </Box>
      );
    }}</QueryState>
  );
}
