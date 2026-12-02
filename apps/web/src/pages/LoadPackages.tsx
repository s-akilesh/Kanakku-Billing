import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, InputAdornment, LinearProgress,
  Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import ContentPasteRounded from '@mui/icons-material/ContentPasteRounded';
import KeyboardRounded from '@mui/icons-material/KeyboardRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { round2, type LoadItem, type LoadPackage } from '@kanakku/shared';
import { api } from '../api';
import { useIsOwner } from '../auth';
import { SearchBox, useConfirm, useToast } from '../components/ui';
import { useLabels } from '../components/lists';
import { tone } from '../theme';

const PAGE = 100;
type Page = { total: number; total_weight: number; matches: number; rows: LoadPackage[] };
type NewPkg = { name: string; weight: number };

export const fmtQty = (n: number | null | undefined) => (n == null ? '—' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: 3 }));

/** "Bag 9" → "Bag 10", "ON-009" → "ON-010", "Bag A" → "Bag A 2". */
export function nextName(prev: string) {
  const m = /^(.*?)(\d+)(\D*)$/.exec(prev);
  if (!m) return prev ? `${prev} 2` : '';
  const n = String(Number(m[2]) + 1).padStart(m[2].length, '0');
  return m[1] + n + m[3];
}

/**
 * Reads pasted text: one package per line (or split by "|"). The last number on a line is the weight,
 * anything before it is the name. "Bag 1 : 10.3kg", "10.3", "Onion 2<TAB>12.1" all work.
 */
export function parsePackages(text: string): { rows: NewPkg[]; bad: string[] } {
  const rows: NewPkg[] = [], bad: string[] = [];
  for (const raw of text.split(/\r?\n|\|/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(.*?)[\s,;:=\t-]*(\d+(?:\.\d+)?)\s*(kg|kgs|g)?\s*$/i.exec(line);
    const w = m ? Number(m[2]) / (m[3]?.toLowerCase() === 'g' ? 1000 : 1) : NaN;
    if (!m || !(w > 0)) { bad.push(line); continue; }
    rows.push({ name: m[1].trim(), weight: round2(w * 1000) / 1000 });
  }
  return { rows, bad };
}

export function PackagesDialog({ item, open, onClose }: { item: LoadItem; open: boolean; onClose: () => void }) {
  const { t } = useLabels();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const owner = useIsOwner();
  const [tab, setTab] = useState<'type' | 'paste'>('type');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const key = ['packages', item.id, q, page];
  const list = useQuery({ queryKey: key, enabled: open, queryFn: () => api<Page>(`/load-items/${item.id}/packages?offset=${page * PAGE}&limit=${PAGE}&q=${encodeURIComponent(q)}`) });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['packages', item.id] }), qc.invalidateQueries({ queryKey: ['load'] }), qc.invalidateQueries({ queryKey: ['loads'] })]);

  // ---- Quick typing: Enter adds to a queue that is saved in the background, so typing never waits. ----
  const [name, setName] = useState('');
  const [weight, setWeight] = useState('');
  // The waiting list lives in a ref: only one save runs at a time, and nothing is sent twice or dropped.
  const waiting = useRef<NewPkg[]>([]);
  const flushing = useRef(false);
  const [queue, setQueue] = useState<NewPkg[]>([]); // what the screen shows as "saving…"
  const [busy, setBusy] = useState(false);
  const weightRef = useRef<HTMLInputElement>(null);
  const nameNow = useRef(name);
  nameNow.current = name;
  const total = list.data?.total ?? item.packages;
  useEffect(() => { if (open && !name) setName(`${item.name} ${total + 1}`); }, [open, total]); // eslint-disable-line react-hooks/exhaustive-deps

  const flush = async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      while (waiting.current.length) {
        const batch = waiting.current.slice();
        try {
          await api(`/load-items/${item.id}/packages`, { method: 'POST', body: { packages: batch } });
          waiting.current.splice(0, batch.length);
        } catch (e) {
          toast(`${(e as Error).message} (${t('notSavedYet', { n: waiting.current.length })})`, 'error');
          break; // keep them waiting; the next Enter tries again
        } finally { setQueue(waiting.current.slice()); }
      }
      await refresh();
    } finally { flushing.current = false; }
  };

  const addOne = (ev?: React.FormEvent) => {
    ev?.preventDefault();
    const w = Number(weightRef.current?.value ?? weight);
    if (!(w > 0)) { weightRef.current?.focus(); return; }
    const used = nameNow.current.trim();
    waiting.current.push({ name: used, weight: w });
    setQueue(waiting.current.slice());
    nameNow.current = nextName(used);
    setName(nameNow.current);
    setWeight('');
    weightRef.current?.focus();
    void flush();
  };

  // ---- Paste many ----
  const [text, setText] = useState('');
  const parsed = useMemo(() => parsePackages(text), [text]);
  const savePasted = async () => {
    if (!parsed.rows.length) return;
    setBusy(true);
    try {
      for (let i = 0; i < parsed.rows.length; i += 5000) {
        await api(`/load-items/${item.id}/packages`, { method: 'POST', body: { packages: parsed.rows.slice(i, i + 5000) } });
      }
      toast(t('packagesSaved', { n: parsed.rows.length.toLocaleString('en-IN') }));
      // Typing carries on from the last pasted name ("ON-200" → "ON-201").
      const last = parsed.rows[parsed.rows.length - 1].name;
      setName(last ? nextName(last) : `${item.name} ${total + parsed.rows.length + 1}`);
      setText(''); setTab('type'); await refresh();
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };

  // ---- Edit / delete rows ----
  const [edit, setEdit] = useState<{ id: number; name: string; weight: string } | null>(null);
  const saveEdit = async () => {
    if (!edit) return;
    try { await api(`/load-packages/${edit.id}`, { method: 'PUT', body: { name: edit.name, weight: edit.weight } }); setEdit(null); await refresh(); }
    catch (e) { toast((e as Error).message, 'error'); }
  };
  const remove = async (p: LoadPackage) => {
    if (!(await confirm(t('confirmDelete')))) return;
    await api(`/load-packages/${p.id}`, { method: 'DELETE' }); await refresh();
  };
  const clearAll = async () => {
    if (!(await confirm(t('clearPackagesConfirm', { n: total })))) return;
    await api(`/load-items/${item.id}/packages`, { method: 'DELETE' });
    setName(`${item.name} 1`); setPage(0);
    await refresh();
  };

  const d = list.data;
  const queuedKg = queue.reduce((s, p) => s + p.weight, 0);
  const pages = d ? Math.max(1, Math.ceil(d.matches / PAGE)) : 1;
  const unit = item.unit || 'kg';

  return (
    <Dialog open={open} onClose={onClose} fullScreen={phone} fullWidth maxWidth="md">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pr: 7 }}>
        <Inventory2Rounded sx={{ color: tone.load }} />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" noWrap>{item.name} · {t('packages')}</Typography>
          {item.quality && <Typography variant="caption" color="text.secondary">{t('quality')} {item.quality}</Typography>}
        </Box>
        <IconButton onClick={onClose} sx={{ position: 'absolute', right: 12, top: 12 }} aria-label={t('close')}><CloseRounded /></IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2, alignContent: 'start' }}>
        <Stack direction="row" spacing={1.5}>
          {[[t('packageCount'), ((d?.total ?? total) + queue.length).toLocaleString('en-IN')],
            [t('totalWeight'), `${fmtQty(round2((d?.total_weight ?? item.quantity ?? 0) + queuedKg))} ${unit}`]].map(([k, v]) => (
            <Card key={k} variant="outlined" sx={{ flex: 1, p: 1.75 }}>
              <Typography variant="caption" color="text.secondary">{k}</Typography>
              <Typography sx={{ fontSize: 24, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{v}</Typography>
            </Card>
          ))}
        </Stack>

        <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ minHeight: 40 }}>
          <Tab value="type" icon={<KeyboardRounded fontSize="small" />} iconPosition="start" label={t('typeOneByOne')} sx={{ minHeight: 40 }} />
          <Tab value="paste" icon={<ContentPasteRounded fontSize="small" />} iconPosition="start" label={t('pasteMany')} sx={{ minHeight: 40 }} />
        </Tabs>

        {tab === 'type' ? (
          <Box component="form" onSubmit={addOne}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'flex-start' }}>
              <TextField label={t('packageName')} value={name} onChange={e => setName(e.target.value)} sx={{ flex: 2 }} />
              <TextField label={t('weight')} type="number" value={weight} inputRef={weightRef} autoFocus onChange={e => setWeight(e.target.value)} sx={{ flex: 1 }}
                inputProps={{ min: 0, step: '0.001', inputMode: 'decimal' }} InputProps={{ endAdornment: <InputAdornment position="end">{unit}</InputAdornment> }} />
              <Button type="submit" variant="contained" size="large" startIcon={<AddRounded />} sx={{ height: 56 }}>{t('add')}</Button>
            </Stack>
            <Typography variant="caption" color="text.secondary">{t('typePackagesHelp')}</Typography>
            {(queue.length > 0 || busy) && <LinearProgress sx={{ mt: 1 }} />}
          </Box>
        ) : (
          <Box sx={{ display: 'grid', gap: 1.5 }}>
            <Typography variant="body2" color="text.secondary">{t('pasteHelp')}</Typography>
            <TextField multiline minRows={6} maxRows={14} value={text} onChange={e => setText(e.target.value)} placeholder={'Bag 1 : 10.3\nBag 2 : 12.1\n11.8'}
              inputProps={{ style: { fontFamily: 'ui-monospace, monospace' } }} />
            {text.trim() && (
              <Alert severity={parsed.bad.length ? 'warning' : 'info'}>
                {t('pasteFound', { n: parsed.rows.length.toLocaleString('en-IN'), w: fmtQty(round2(parsed.rows.reduce((s, p) => s + p.weight, 0))), u: unit })}
                {parsed.bad.length > 0 && <Box sx={{ mt: 0.5 }}>{t('pasteSkipped', { n: parsed.bad.length })}: {parsed.bad.slice(0, 3).join(' · ')}</Box>}
              </Alert>
            )}
            <Box><Button variant="contained" size="large" onClick={savePasted} disabled={busy || !parsed.rows.length} startIcon={<CheckRounded />}>
              {t('savePackages', { n: parsed.rows.length.toLocaleString('en-IN') })}</Button></Box>
            {busy && <LinearProgress />}
          </Box>
        )}

        <Divider />
        <Stack direction="row" spacing={1} alignItems="center">
          <Box sx={{ flex: 1 }}><SearchBox value={q} onChange={v => { setQ(v); setPage(0); }} placeholder={t('searchPackages')} /></Box>
          {owner && total > 0 && <Button color="error" onClick={clearAll} startIcon={<DeleteOutlineRounded />}>{t('clearAll')}</Button>}
        </Stack>

        {queue.length > 0 && <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
          {queue.slice(-8).map((p, i) => <Chip key={i} size="small" label={`${p.name || '…'} · ${p.weight}`} variant="outlined" />)}
        </Stack>}

        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead><TableRow>
              <TableCell sx={{ width: 64 }}>#</TableCell><TableCell>{t('packageName')}</TableCell>
              <TableCell align="right">{t('weight')} ({unit})</TableCell><TableCell sx={{ width: 96 }} />
            </TableRow></TableHead>
            <TableBody>
              {d?.rows.map(p => edit?.id === p.id ? (
                <TableRow key={p.id}>
                  <TableCell>{p.seq}</TableCell>
                  <TableCell><TextField size="small" value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} fullWidth /></TableCell>
                  <TableCell align="right"><TextField size="small" type="number" value={edit.weight} autoFocus onChange={e => setEdit({ ...edit, weight: e.target.value })}
                    onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEdit(null); }} inputProps={{ step: '0.001', style: { textAlign: 'right' } }} sx={{ maxWidth: 120 }} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <IconButton size="small" color="primary" onClick={saveEdit} aria-label={t('save')}><CheckRounded /></IconButton>
                    <IconButton size="small" onClick={() => setEdit(null)} aria-label={t('cancel')}><CloseRounded /></IconButton>
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={p.id} hover>
                  <TableCell sx={{ color: 'text.secondary' }}>{p.seq}</TableCell>
                  <TableCell>{p.name}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtQty(p.weight)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <IconButton size="small" onClick={() => setEdit({ id: p.id, name: p.name || '', weight: String(p.weight) })} aria-label={t('edit')}><EditRounded fontSize="small" /></IconButton>
                    {owner && <IconButton size="small" onClick={() => remove(p)} aria-label={t('delete')}><DeleteOutlineRounded fontSize="small" /></IconButton>}
                  </TableCell>
                </TableRow>
              ))}
              {d && !d.rows.length && <TableRow><TableCell colSpan={4} sx={{ color: 'text.secondary', textAlign: 'center', py: 3 }}>{t('nothing')}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Box>
        {d && d.matches > PAGE && (
          <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end">
            <Typography variant="body2" color="text.secondary">
              {(page * PAGE + 1).toLocaleString('en-IN')}–{Math.min((page + 1) * PAGE, d.matches).toLocaleString('en-IN')} / {d.matches.toLocaleString('en-IN')}
            </Typography>
            <IconButton disabled={page === 0} onClick={() => setPage(p => p - 1)} aria-label={t('previous')}><ChevronLeftRounded /></IconButton>
            <IconButton disabled={page >= pages - 1} onClick={() => setPage(p => p + 1)} aria-label={t('next')}><ChevronRightRounded /></IconButton>
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}><Button variant="contained" onClick={onClose} disabled={queue.length > 0}>{t('done')}</Button></DialogActions>
    </Dialog>
  );
}
