import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Box, Button, Card, CardContent, Divider, Grid2 as Grid, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import AssessmentRounded from '@mui/icons-material/AssessmentRounded';
import PrintRounded from '@mui/icons-material/PrintRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded';
import { formatDate, formatMoney, type AgeBuckets, type PL } from '@kanakku/shared';
import { useReport, useSettings } from '../api';
import { EmptyState, IconBadge, PageHeader, QueryState } from '../components/ui';
import { PeriodPicker, usePeriod } from '../components/period';
import { useLabels } from '../components/lists';
import { downloadCsv } from '../share';
import { tone } from '../theme';

type Col<T> = { label: string; get: (r: T) => string | number; show?: (r: T) => ReactNode; align?: 'right'; money?: boolean };

/** A titled table with an Excel (CSV) download of exactly what is shown. */
function ReportTable<T>({ title, cols, rows, file, note }: { title: string; cols: Col<T>[]; rows: T[]; file: string; note?: string }) {
  const { t } = useLabels();
  return (
    <Box sx={{ mt: 4, breakInside: 'avoid' }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Typography variant="subtitle1" sx={{ fontSize: 17 }}>{title}</Typography>
        {rows.length > 0 && <Button size="small" startIcon={<DownloadRounded />} className="no-print"
          onClick={() => downloadCsv(file, cols.map(c => c.label), rows.map(r => cols.map(c => c.get(r))))}>{t('exportExcel')}</Button>}
      </Stack>
      {note && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{note}</Typography>}
      {rows.length ? (
        <Card><TableContainer><Table size="small">
          <TableHead><TableRow>{cols.map(c => <TableCell key={c.label} align={c.align || (c.money ? 'right' : undefined)}>{c.label}</TableCell>)}</TableRow></TableHead>
          <TableBody>{rows.map((r, i) => (
            <TableRow key={i} hover>{cols.map(c => (
              <TableCell key={c.label} align={c.align || (c.money ? 'right' : undefined)} sx={{ whiteSpace: c.money ? 'nowrap' : undefined, fontVariantNumeric: 'tabular-nums' }}>
                {c.show ? c.show(r) : c.money ? formatMoney(Number(c.get(r))) : c.get(r)}
              </TableCell>))}
            </TableRow>
          ))}</TableBody>
        </Table></TableContainer></Card>
      ) : <EmptyState />}
    </Box>
  );
}

/** Profit (+) or loss (−) as a bar growing from a centre line; hover shows the value. */
function ProfitBar({ value, max }: { value: number; max: number }) {
  const w = max ? Math.min(50, (Math.abs(value) / max) * 50) : 0;
  const up = value >= 0;
  return (
    <Tooltip title={`${up ? '+' : '−'} ${formatMoney(Math.abs(value))}`} placement="top">
      <Box sx={{ position: 'relative', height: 14, minWidth: 120, cursor: 'default' }}>
        <Box sx={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: '1px', bgcolor: 'divider' }} />
        <Box sx={{
          position: 'absolute', top: 2, bottom: 2, width: `${w}%`, left: up ? '50%' : `${50 - w}%`,
          bgcolor: up ? tone.received : tone.given, borderRadius: up ? '0 4px 4px 0' : '4px 0 0 4px',
          printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact',
        }} />
      </Box>
    </Tooltip>
  );
}

function PLCard({ pl }: { pl: PL }) {
  const { t } = useLabels();
  const up = pl.profit >= 0;
  const lines: [string, number, string][] = [
    [t('sales'), pl.sales, tone.bill], [t('badDebt'), -pl.bad_debt, tone.late], [t('purchases'), -pl.purchases, tone.given],
    [t('expenses'), -pl.expenses, tone.spent], [t('interestPeriod'), -pl.interest, '#0f5f8a'],
  ];
  return (
    <Card><CardContent sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography variant="subtitle1" sx={{ mb: 1.5 }}>{t('profitLoss')}</Typography>
      <Stack spacing={1.25}>
        {lines.filter(([, v], i) => i === 0 || v).map(([k, v, c]) => (
          <Stack key={k} direction="row" justifyContent="space-between">
            <Typography>{k}</Typography>
            <Typography sx={{ fontWeight: 700, color: c, fontVariantNumeric: 'tabular-nums' }}>{v < 0 ? '− ' : '+ '}{formatMoney(Math.abs(v))}</Typography>
          </Stack>
        ))}
        <Divider />
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Stack direction="row" spacing={1} alignItems="center" sx={{ color: up ? tone.received : tone.given }}>
            {up ? <TrendingUpRounded /> : <TrendingDownRounded />}<Typography fontWeight={800} fontSize={18}>{up ? t('netProfit') : t('netLoss')}</Typography>
          </Stack>
          <Typography sx={{ fontSize: 28, fontWeight: 800, color: up ? tone.received : tone.given }}>{formatMoney(Math.abs(pl.profit))}</Typography>
        </Stack>
      </Stack>
    </CardContent></Card>
  );
}

function AgeingCard({ title, b, color }: { title: string; b: AgeBuckets; color: string }) {
  const { t } = useLabels();
  const rows: [string, number][] = [[t('a0_30'), b.d0_30], [t('a31_60'), b.d31_60], [t('a61_90'), b.d61_90], [t('a90'), b.d90]];
  return (
    <Card sx={{ height: '100%' }}><CardContent>
      <Stack direction="row" justifyContent="space-between" sx={{ mb: 1.5 }}><Typography fontWeight={700}>{title}</Typography><Typography fontWeight={800} sx={{ color }}>{formatMoney(b.total)}</Typography></Stack>
      <Stack spacing={1}>{rows.map(([k, v], i) => (
        <Box key={k}>
          <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="text.secondary">{k}</Typography>
            <Typography variant="body2" fontWeight={600} sx={{ color: i >= 2 && v ? tone.late : 'inherit' }}>{formatMoney(v)}</Typography></Stack>
          <Box sx={{ height: 6, borderRadius: 3, bgcolor: '#eef1ef', mt: 0.5 }}>
            <Box sx={{ height: '100%', borderRadius: 3, width: `${b.total ? (v / b.total) * 100 : 0}%`, bgcolor: color, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }} />
          </Box>
        </Box>
      ))}</Stack>
    </CardContent></Card>
  );
}

export function ReportsPage() {
  const { t } = useLabels();
  const p = usePeriod('thisMonth');
  const q = useReport(p.from, p.to);
  const settings = useSettings();
  const monthName = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

  return (
    <>
      <PageHeader title={t('reports')} icon={<IconBadge color={tone.bill} size={48}><AssessmentRounded /></IconBadge>}
        actions={<Button variant="contained" startIcon={<PrintRounded />} onClick={() => window.print()}>{t('printPdf')}</Button>} />
      <PeriodPicker p={p} />
      <QueryState q={q}>{() => {
        const r = q.data!;
        // Only months where something happened.
        const months = r.months.filter(m => m.sales || m.purchases || m.expenses || m.interest || m.bad_debt);
        const max = Math.max(1, ...months.map(m => Math.abs(m.profit)));
        return (
          <Box sx={{ mt: 2.5 }}>
            <Box sx={{ display: 'none', '@media print': { display: 'block', mb: 2 } }}>
              <Typography variant="h5" fontWeight={800}>{settings.data?.business_name} — {t('reports')}</Typography>
              <Typography color="text.secondary">{formatDate(r.from)} – {formatDate(r.to)}</Typography>
            </Box>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 6 }}><PLCard pl={r.pl} /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><AgeingCard title={t('receivable')} b={r.ageing.receivable} color={tone.received} /></Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}><AgeingCard title={t('payable')} b={r.ageing.payable} color={tone.spent} /></Grid>
            </Grid>

            {r.months.length > 1 && months.length > 0 && (
              <ReportTable title={t('byMonth')} file={`${t('byMonth')} ${r.from} ${r.to}`} rows={months} cols={[
                { label: t('month'), get: m => monthName(m.month) },
                { label: t('sales'), get: m => m.sales, money: true },
                { label: t('purchases'), get: m => m.purchases, money: true },
                { label: t('expenses'), get: m => m.expenses, money: true },
                { label: t('interest'), get: m => m.interest, money: true },
                { label: t('badDebt'), get: m => m.bad_debt, money: true },
                { label: t('profit'), get: m => m.profit, money: true, show: m => <Box component="span" sx={{ fontWeight: 700, color: m.profit >= 0 ? tone.received : tone.given }}>{m.profit < 0 ? '− ' : ''}{formatMoney(Math.abs(m.profit))}</Box> },
                { label: '', get: () => '', show: m => <ProfitBar value={m.profit} max={max} /> },
              ]} />
            )}

            <ReportTable title={t('byItem')} note={t('marginHelp')} file={`${t('byItem')} ${r.from} ${r.to}`} rows={r.items} cols={[
              { label: t('item'), get: x => x.item, show: x => <b>{x.item}</b> },
              { label: t('boughtQty'), get: x => x.bought_qty, align: 'right' },
              { label: t('cost'), get: x => x.cost, money: true },
              { label: t('avgBuy'), get: x => x.avg_buy, money: true },
              { label: t('soldQty'), get: x => x.sold_qty, align: 'right' },
              { label: t('sales'), get: x => x.sales, money: true },
              { label: t('avgSell'), get: x => x.avg_sell, money: true },
              { label: t('margin'), get: x => x.margin, money: true, show: x => <Box component="span" sx={{ fontWeight: 700, color: x.margin >= 0 ? tone.received : tone.given }}>{x.margin < 0 ? '− ' : ''}{formatMoney(Math.abs(x.margin))}</Box> },
            ]} />

            <ReportTable title={t('farmerSummary')} file={`${t('farmerSummary')} ${r.from} ${r.to}`} rows={r.farmers} cols={[
              { label: t('farmer'), get: x => x.name, show: x => <RouterLink to={`/people/${x.party_id}`}>{x.name}</RouterLink> },
              { label: t('billsCount'), get: x => x.bills, align: 'right' },
              { label: t('qty'), get: x => x.qty, align: 'right' },
              { label: t('amount'), get: x => x.amount, money: true },
              { label: t('avgRate'), get: x => x.avg_rate, money: true },
              { label: t('paid_out'), get: x => x.paid, money: true },
              { label: t('stillToPay'), get: x => x.pending, money: true, show: x => <Box component="span" sx={{ color: x.pending ? tone.spent : 'inherit', fontWeight: 600 }}>{formatMoney(x.pending)}</Box> },
            ]} />

            <ReportTable title={t('buyerSummary')} file={`${t('buyerSummary')} ${r.from} ${r.to}`} rows={r.buyers} cols={[
              { label: t('buyer'), get: x => x.name, show: x => <RouterLink to={`/people/${x.party_id}`}>{x.name}</RouterLink> },
              { label: t('billsCount'), get: x => x.bills, align: 'right' },
              { label: t('qty'), get: x => x.qty, align: 'right' },
              { label: t('amount'), get: x => x.amount, money: true },
              { label: t('paid'), get: x => x.paid, money: true },
              { label: t('writtenOff'), get: x => x.written_off, money: true },
              { label: t('remaining'), get: x => x.pending, money: true, show: x => <Box component="span" sx={{ color: x.pending ? tone.given : 'inherit', fontWeight: 600 }}>{formatMoney(x.pending)}</Box> },
            ]} />
          </Box>
        );
      }}</QueryState>
    </>
  );
}
