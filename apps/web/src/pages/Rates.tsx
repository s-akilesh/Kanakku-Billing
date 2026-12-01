import { useState } from 'react';
import {
  Autocomplete, Box, Button, Card, CardActionArea, CardContent, Chip, Grid2 as Grid, IconButton, InputAdornment, MenuItem, Stack, Table,
  TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography, alpha,
} from '@mui/material';
import ShowChartRounded from '@mui/icons-material/ShowChartRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import StorefrontRounded from '@mui/icons-material/StorefrontRounded';
import { MARKETS, UNITS, VEGETABLES, formatDate, formatMoney, today, type RateBoardRow } from '@kanakku/shared';
import { useRateBoard, useRates, useSave } from '../api';
import { EmptyState, FieldLabel, IconBadge, PageHeader, QueryState, SectionTitle, useConfirm, useToast } from '../components/ui';
import { useLabels } from '../components/lists';
import { tone } from '../theme';

const LINE = '#2563c9';

/** Small single-series trend line; hover a point to see its date and rate. */
function Sparkline({ points }: { points: { date: string; rate: number }[] }) {
  if (points.length < 2) return null;
  const W = 220, H = 56, P = 6;
  const min = Math.min(...points.map(p => p.rate)), max = Math.max(...points.map(p => p.rate));
  const x = (i: number) => P + (i / (points.length - 1)) * (W - 2 * P);
  const y = (v: number) => (max === min ? H / 2 : H - P - ((v - min) / (max - min)) * (H - 2 * P));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rate).toFixed(1)}`).join(' ');
  return (
    <Box component="svg" viewBox={`0 0 ${W} ${H}`} sx={{ width: '100%', height: H, display: 'block', overflow: 'visible' }} role="img">
      <path d={d} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <Tooltip key={i} title={`${formatDate(p.date)} · ${formatMoney(p.rate)}`} placement="top">
          <g style={{ cursor: 'default' }}>
            <circle cx={x(i)} cy={y(p.rate)} r={10} fill="transparent" />
            {i === points.length - 1 && <circle cx={x(i)} cy={y(p.rate)} r={4} fill={LINE} stroke="#fff" strokeWidth={2} />}
          </g>
        </Tooltip>
      ))}
    </Box>
  );
}

function ChangeChip({ r }: { r: RateBoardRow }) {
  const { t } = useLabels();
  if (r.change == null) return null;
  const c = r.change > 0 ? tone.received : r.change < 0 ? tone.given : '#6b7280';
  const icon = r.change > 0 ? <ArrowUpwardRounded /> : r.change < 0 ? <ArrowDownwardRounded /> : <RemoveRounded />;
  return <Chip size="small" icon={icon} label={r.change ? `${formatMoney(Math.abs(r.change))} ${t('since', { d: formatDate(r.previous!.date) })}` : t('noChange')}
    sx={{ bgcolor: alpha(c, 0.1), color: c, '& .MuiChip-icon': { color: c } }} />;
}

export function RatesPage() {
  const { t } = useLabels();
  const toast = useToast();
  const confirm = useConfirm();
  const save = useSave();
  const board = useRateBoard();
  const [item, setItem] = useState<string>('');
  const history = useRates(item || undefined);
  const [f, setF] = useState({ date: today(), item: '', market: '', min_rate: '', max_rate: '', rate: '', unit: 'kg' });

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    save.mutate({ path: '/rates', body: f }, {
      onSuccess: () => { toast(t('saved')); setF({ ...f, min_rate: '', max_rate: '', rate: '' }); },
      onError: e => toast(e.message, 'error'),
    });
  };

  return (
    <>
      <PageHeader title={t('rates')} subtitle={t('ratesSub')} icon={<IconBadge color={LINE} size={48}><ShowChartRounded /></IconBadge>} />

      <Card component="form" onSubmit={submit}><CardContent sx={{ display: 'grid', gap: 2 }}>
        <FieldLabel>{t('addRate')}</FieldLabel>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          <Autocomplete freeSolo options={VEGETABLES} value={f.item} onInputChange={(_e, v) => setF(s => ({ ...s, item: v }))} sx={{ flex: 2 }}
            renderInput={p => <TextField {...p} required label={t('item')} />} />
          <Autocomplete freeSolo options={MARKETS} value={f.market} onInputChange={(_e, v) => setF(s => ({ ...s, market: v }))} sx={{ flex: 2 }}
            renderInput={p => <TextField {...p} label={t('market')} InputProps={{ ...p.InputProps, startAdornment: <StorefrontRounded sx={{ ml: 0.5, mr: 0.5, color: 'text.secondary' }} /> }} />} />
          <TextField label={t('date')} type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} InputLabelProps={{ shrink: true }} sx={{ flex: 1.3 }} />
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          {(['min_rate', 'max_rate', 'rate'] as const).map(k => (
            <TextField key={k} label={t(k === 'min_rate' ? 'minRate' : k === 'max_rate' ? 'maxRate' : 'rate_')} type="number" required={k === 'rate'} value={f[k]}
              onChange={e => setF({ ...f, [k]: e.target.value })} inputProps={{ min: 0, step: '0.01' }}
              InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
          ))}
          <TextField select label={t('unit')} value={f.unit} onChange={e => setF({ ...f, unit: e.target.value })} sx={{ minWidth: 110 }}>
            {UNITS.map(u => <MenuItem key={u} value={u}>{u}</MenuItem>)}
          </TextField>
          <Button type="submit" variant="contained" size="large" startIcon={<AddRounded />} disabled={save.isPending} sx={{ flexShrink: 0 }}>{t('save')}</Button>
        </Stack>
      </CardContent></Card>

      <QueryState q={board}>{() => board.data!.length ? (
        <Grid container spacing={2} sx={{ mt: 1 }}>
          {board.data!.map(r => (
            <Grid key={r.item + r.market} size={{ xs: 12, sm: 6, lg: 4 }}>
              <Card sx={{ height: '100%', borderColor: item.toLowerCase() === r.item.toLowerCase() ? LINE : undefined }}>
                <CardActionArea onClick={() => setItem(item.toLowerCase() === r.item.toLowerCase() ? '' : r.item)} sx={{ p: 2, height: '100%', display: 'block' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                    <Box>
                      <Typography fontWeight={700} fontSize={17}>{r.item}</Typography>
                      <Typography variant="body2" color="text.secondary">{r.market || '—'} · {formatDate(r.latest.date)}</Typography>
                    </Box>
                    <Box sx={{ textAlign: 'right' }}>
                      <Typography sx={{ fontSize: 24, fontWeight: 800 }}>{formatMoney(r.latest.rate)}</Typography>
                      <Typography variant="caption" color="text.secondary">/ {r.unit || 'kg'}</Typography>
                    </Box>
                  </Stack>
                  {(r.latest.min_rate || r.latest.max_rate) && (
                    <Typography variant="body2" color="text.secondary">{t('minRate')} {formatMoney(r.latest.min_rate)} · {t('maxRate')} {formatMoney(r.latest.max_rate)}</Typography>
                  )}
                  <Box sx={{ my: 1 }}><ChangeChip r={r} /></Box>
                  <Sparkline points={r.history} />
                </CardActionArea>
              </Card>
            </Grid>
          ))}
        </Grid>
      ) : <Box sx={{ mt: 2 }}><EmptyState /></Box>}</QueryState>

      <SectionTitle action={item && <Button size="small" onClick={() => setItem('')}>{t('all')}</Button>}>{t('history')}{item ? ` · ${item}` : ''}</SectionTitle>
      <QueryState q={history}>{() => history.data!.length ? (
        <Card><TableContainer><Table size="small">
          <TableHead><TableRow><TableCell>{t('date')}</TableCell><TableCell>{t('item')}</TableCell><TableCell>{t('market')}</TableCell>
            <TableCell align="right">{t('minRate')}</TableCell><TableCell align="right">{t('maxRate')}</TableCell><TableCell align="right">{t('rate_')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>{history.data!.map(r => (
            <TableRow key={r.id} hover>
              <TableCell>{formatDate(r.date)}</TableCell><TableCell>{r.item}</TableCell><TableCell>{r.market || '—'}</TableCell>
              <TableCell align="right">{r.min_rate != null ? formatMoney(r.min_rate) : ''}</TableCell>
              <TableCell align="right">{r.max_rate != null ? formatMoney(r.max_rate) : ''}</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700 }}>{formatMoney(r.rate)} / {r.unit || 'kg'}</TableCell>
              <TableCell padding="checkbox"><IconButton size="small" onClick={async () => { if (await confirm(t('confirmDelete'))) save.mutate({ path: `/rates/${r.id}`, method: 'DELETE' }); }}>
                <DeleteOutlineRounded fontSize="small" /></IconButton></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table></TableContainer></Card>
      ) : <EmptyState />}</QueryState>
    </>
  );
}
