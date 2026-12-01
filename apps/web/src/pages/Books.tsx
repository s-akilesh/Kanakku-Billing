import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, Grid2 as Grid, IconButton, InputAdornment, Stack, Tab, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import MenuBookRounded from '@mui/icons-material/MenuBookRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import SouthWestRounded from '@mui/icons-material/SouthWestRounded';
import NorthEastRounded from '@mui/icons-material/NorthEastRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import { ALL_CATEGORIES, formatDate, formatMoney, today, type BookRow } from '@kanakku/shared';
import { useBook, useCashCounts, useSave } from '../api';
import { EmptyState, IconBadge, PageHeader, QueryState, SectionTitle, StatCard, useConfirm, useToast } from '../components/ui';
import { PeriodPicker, usePeriod } from '../components/period';
import { useLabels } from '../components/lists';
import { downloadCsv } from '../share';
import { tone } from '../theme';

/** Human text for a book line: translated category / loan label + person. */
export function useBookText() {
  const { t, cat } = useLabels();
  return (r: BookRow) => {
    const [k, no] = r.text.split(':');
    const what = r.kind === 'loan' ? t('loanTaken', { no }) : r.kind === 'loan_payment' ? t('loanRepaid', { no })
      : ALL_CATEGORIES.has(r.text) ? cat(r.text) : ['given', 'received', 'spent'].includes(k) ? t(k + 'Title') : r.text;
    return { what, who: r.party_name };
  };
}

export function BooksPage() {
  const { t } = useLabels();
  const [book, setBook] = useState<'cash' | 'bank' | 'all'>('cash');
  const p = usePeriod('today');
  const q = useBook(book, p.from, p.to);
  const text = useBookText();

  const exportCsv = () => {
    const d = q.data!;
    downloadCsv(`${t('books')} ${d.from} ${d.to}`, [t('date'), t('detail'), t('name'), t('moneyIn'), t('moneyOut'), t('balance')], [
      ['', t('opening'), '', '', '', d.opening],
      ...d.rows.map(r => { const x = text(r); return [r.date, x.what, x.who, r.in || '', r.out || '', r.balance]; }),
      ['', t('closing'), '', d.money_in, d.money_out, d.closing],
    ]);
  };

  return (
    <>
      <PageHeader title={t('books')} icon={<IconBadge color={tone.received} size={48}><MenuBookRounded /></IconBadge>}
        actions={q.data && <Button variant="outlined" startIcon={<DownloadRounded />} onClick={exportCsv}>{t('exportExcel')}</Button>} />
      <Tabs value={book} onChange={(_e, v) => setBook(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="cash" icon={<PaymentsRounded />} iconPosition="start" label={t('cashBook')} />
        <Tab value="bank" icon={<AccountBalanceRounded />} iconPosition="start" label={t('bankBook')} />
        <Tab value="all" icon={<MenuBookRounded />} iconPosition="start" label={t('bothBooks')} />
      </Tabs>
      <PeriodPicker p={p} presets={['today', 'yesterday', 'thisWeek', 'thisMonth', 'lastMonth']} />

      <QueryState q={q}>{() => {
        const d = q.data!;
        return (
          <>
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label={t('opening')} value={formatMoney(d.opening)} icon={<FlagRounded />} color={tone.load} /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label={t('moneyIn')} value={formatMoney(d.money_in)} icon={<SouthWestRounded />} color={tone.received} /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label={t('moneyOut')} value={formatMoney(d.money_out)} icon={<NorthEastRounded />} color={tone.given} /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label={t('closing')} value={formatMoney(d.closing)} icon={<MenuBookRounded />} color={d.closing < 0 ? tone.late : tone.bill} /></Grid>
            </Grid>

            <SectionTitle>{t('entries')}</SectionTitle>
            {d.rows.length ? (
              <Card><TableContainer><Table size="small">
                <TableHead><TableRow>
                  <TableCell>{t('date')}</TableCell><TableCell>{t('detail')}</TableCell>
                  <TableCell align="right">{t('moneyIn')}</TableCell><TableCell align="right">{t('moneyOut')}</TableCell><TableCell align="right">{t('balance')}</TableCell>
                </TableRow></TableHead>
                <TableBody>
                  <TableRow><TableCell /><TableCell sx={{ color: 'text.secondary' }}>{t('opening')}</TableCell><TableCell /><TableCell />
                    <TableCell align="right" sx={{ fontWeight: 600 }}>{formatMoney(d.opening)}</TableCell></TableRow>
                  {d.rows.map(r => {
                    const x = text(r);
                    return (
                      <TableRow key={r.kind + r.id} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(r.date)}</TableCell>
                        <TableCell>
                          <Box component={RouterLink} to={r.link} sx={{ color: 'inherit', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                            <b>{x.who || x.what}</b>{x.who && <Typography component="span" variant="body2" color="text.secondary"> · {x.what}</Typography>}
                          </Box>
                          {book === 'all' && <Typography variant="caption" color="text.secondary" display="block">{t(r.book === 'cash' ? 'cashBook' : 'bankBook')}</Typography>}
                        </TableCell>
                        <TableCell align="right" sx={{ color: tone.received, fontWeight: 600 }}>{r.in ? formatMoney(r.in) : ''}</TableCell>
                        <TableCell align="right" sx={{ color: tone.given, fontWeight: 600 }}>{r.out ? formatMoney(r.out) : ''}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: r.balance < 0 ? tone.late : 'inherit' }}>{formatMoney(r.balance)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table></TableContainer></Card>
            ) : <EmptyState />}
          </>
        );
      }}</QueryState>

      {book === 'cash' && <CashCountBox />}
    </>
  );
}

function CashCountBox() {
  const { t } = useLabels();
  const toast = useToast();
  const confirm = useConfirm();
  const save = useSave<unknown, { id: number; expected: number; difference: number }>();
  const counts = useCashCounts();
  const [f, setF] = useState({ counted: '', date: today(), note: '' });
  const [last, setLast] = useState<{ expected: number; difference: number } | null>(null);
  const diffText = (d: number) => (Math.abs(d) < 0.5 ? t('matches') : `${d < 0 ? t('short') : t('extra')} ${formatMoney(Math.abs(d))}`);
  const diffColor = (d: number) => (Math.abs(d) < 0.5 ? tone.received : tone.late);

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    save.mutate({ path: '/cash-counts', body: f }, {
      onSuccess: r => { setLast(r); setF({ ...f, counted: '', note: '' }); toast(t('saved')); },
      onError: e => toast(e.message, 'error'),
    });
  };
  return (
    <>
      <SectionTitle>{t('countCash')}</SectionTitle>
      <Card><CardContent sx={{ display: 'grid', gap: 2 }}>
        <Typography color="text.secondary">{t('countHelp')}</Typography>
        <Box component="form" onSubmit={submit}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
            <TextField label={t('counted')} type="number" required value={f.counted} onChange={e => setF({ ...f, counted: e.target.value })} sx={{ maxWidth: { sm: 220 } }}
              inputProps={{ min: 0, step: '0.01' }} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
            <TextField label={t('date')} type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} InputLabelProps={{ shrink: true }} sx={{ maxWidth: { sm: 200 } }} />
            <TextField label={t('notes')} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} />
            <Button type="submit" variant="contained" size="large" startIcon={<CalculateRounded />} disabled={save.isPending} sx={{ flexShrink: 0 }}>{t('save')}</Button>
          </Stack>
        </Box>
        {last && (
          <Alert severity={Math.abs(last.difference) < 0.5 ? 'success' : 'warning'} icon={Math.abs(last.difference) < 0.5 ? <CheckCircleRounded /> : undefined}>
            {t('expected')}: <b>{formatMoney(last.expected)}</b> · {diffText(last.difference)}
          </Alert>
        )}
        {!!counts.data?.length && (
          <TableContainer><Table size="small">
            <TableHead><TableRow><TableCell>{t('date')}</TableCell><TableCell align="right">{t('counted')}</TableCell><TableCell align="right">{t('expected')}</TableCell>
              <TableCell align="right">{t('difference')}</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>{counts.data.map(c => (
              <TableRow key={c.id}>
                <TableCell>{formatDate(c.date)}{c.note && <Typography variant="caption" color="text.secondary" display="block">{c.note}</Typography>}</TableCell>
                <TableCell align="right">{formatMoney(c.counted)}</TableCell>
                <TableCell align="right">{formatMoney(c.expected)}</TableCell>
                <TableCell align="right" sx={{ color: diffColor(c.difference), fontWeight: 600 }}>{diffText(c.difference)}</TableCell>
                <TableCell padding="checkbox"><IconButton size="small" onClick={async () => { if (await confirm(t('confirmDelete'))) save.mutate({ path: `/cash-counts/${c.id}`, method: 'DELETE' }); }}>
                  <DeleteOutlineRounded fontSize="small" /></IconButton></TableCell>
              </TableRow>
            ))}</TableBody>
          </Table></TableContainer>
        )}
      </CardContent></Card>
    </>
  );
}
