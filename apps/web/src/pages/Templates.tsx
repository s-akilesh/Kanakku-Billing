import { useMemo, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardActionArea, CardContent, Checkbox, Chip, FormControlLabel, Grid2 as Grid, InputAdornment, Stack, Tab, Tabs,
  TextField, Tooltip, Typography, alpha,
} from '@mui/material';
import DesignServicesRounded from '@mui/icons-material/DesignServicesRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import StarOutlineRounded from '@mui/icons-material/StarOutlineRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import PrintRounded from '@mui/icons-material/PrintRounded';
import CodeRounded from '@mui/icons-material/CodeRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import RequestQuoteRounded from '@mui/icons-material/RequestQuoteRounded';
import {
  DOC_TYPES, FONT_SIZES, LAYOUTS, PAPER_SIZES, PRINT_LANGS, SHOW_KEYS, defaultSimpleConfig, type Bill, type DocType, type Entry, type PaperSize,
  type PrintTemplate, type Purchase, type Settings, type SimpleConfig,
} from '@kanakku/shared';
import { api, useSave, useSettings, useTemplate, useTemplates } from '../api';
import { ChoiceGroup, EmptyState, FieldLabel, IconBadge, PageHeader, QueryState, SectionTitle, useConfirm, useToast } from '../components/ui';
import { useLabels } from '../components/lists';
import { HELPERS, PAPER, placeholderList, purchaseCtx, receiptCtx, renderDocument, saleBillCtx, sampleCtx } from '../print/engine';
import { simpleTemplate } from '../print/simple';
import { PrintFrame, type PrintFrameHandle } from '../print/PrintFrame';
import { tone } from '../theme';

const DOC_ICON: Record<DocType, JSX.Element> = { sale_bill: <ReceiptLongRounded />, purchase: <ShoppingBasketRounded />, receipt: <RequestQuoteRounded /> };
const SWATCHES = ['#0f6b4f', '#2563c9', '#7c4dce', '#c2410c', '#b4235a', '#111111'];

// ---------- List ----------
export function TemplatesPage() {
  const { t } = useLabels();
  const nav = useNavigate();
  const toast = useToast();
  const list = useTemplates();
  const create = async (doc: DocType) => {
    try {
      const r = await api<{ id: number }>('/templates', { method: 'POST', body: { name: t('newDesign'), doc_type: doc, paper: 'A4', config: defaultSimpleConfig(doc) } });
      nav(`/templates/${r.id}`);
    } catch (e) { toast((e as Error).message, 'error'); }
  };
  return (
    <>
      <PageHeader title={t('templates')} subtitle={t('templatesSub')} icon={<IconBadge color={tone.bill} size={48}><DesignServicesRounded /></IconBadge>} />
      <QueryState q={list}>{() => (
        <Stack spacing={1}>
          {DOC_TYPES.map(doc => {
            const items = list.data!.filter(x => x.doc_type === doc);
            return (
              <Box key={doc}>
                <SectionTitle action={<Button startIcon={<AddRounded />} onClick={() => create(doc)}>{t('newDesign')}</Button>}>
                  <Stack direction="row" spacing={1} alignItems="center" component="span">{DOC_ICON[doc]}<span>{t('doc_' + doc)}</span></Stack>
                </SectionTitle>
                {items.length ? (
                  <Grid container spacing={2}>{items.map(x => (
                    <Grid key={x.id} size={{ xs: 12, sm: 6, md: 4 }}>
                      <Card sx={{ height: '100%', borderColor: x.is_default ? alpha(tone.bill, 0.5) : undefined }}>
                        <CardActionArea component={RouterLink} to={`/templates/${x.id}`} sx={{ p: 2, height: '100%' }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                            <Typography fontWeight={700}>{x.name}</Typography>
                            {x.is_default ? <Chip size="small" icon={<StarRounded />} label={t('isDefault')} sx={{ bgcolor: alpha(tone.bill, 0.1), color: tone.bill, '& .MuiChip-icon': { color: tone.bill } }} /> : null}
                          </Stack>
                          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                            <Chip size="small" label={t('paper_' + x.paper)} />
                            <Chip size="small" icon={x.mode === 'html' ? <CodeRounded /> : <TuneRounded />} label={x.mode === 'html' ? t('advancedMode') : t('easyMode')} variant="outlined" />
                          </Stack>
                        </CardActionArea>
                      </Card>
                    </Grid>
                  ))}</Grid>
                ) : <EmptyState />}
              </Box>
            );
          })}
        </Stack>
      )}</QueryState>
    </>
  );
}

// ---------- Editor ----------
export function TemplateEditor() {
  const { id } = useParams();
  const q = useTemplate(id);
  const settings = useSettings();
  if (!q.data || !settings.data) return <QueryState q={q.data ? settings : q}>{() => null}</QueryState>;
  return <EditorInner key={q.data.id + q.data.updated_at} initial={q.data} settings={settings.data} />;
}

type Draft = Pick<PrintTemplate, 'name' | 'paper' | 'mode' | 'config' | 'html' | 'css'>;

/** The newest real document of this type, for previewing with real data. */
function useLatestDoc(doc: DocType, enabled: boolean) {
  return useQuery({
    queryKey: ['latest-doc', doc], enabled, staleTime: 30_000,
    queryFn: async () => {
      if (doc === 'sale_bill') return (await api<Bill[]>('/bills'))[0] ?? null;
      if (doc === 'purchase') return (await api<Purchase[]>('/purchases'))[0] ?? null;
      const list = await api<Entry[]>('/entries?type=received&limit=1');
      return list[0] ? await api<Entry>('/entries/' + list[0].id) : null;
    },
  });
}

function EditorInner({ initial, settings }: { initial: PrintTemplate; settings: Settings }) {
  const { t, cat } = useLabels();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const save = useSave();
  const frame = useRef<PrintFrameHandle>(null);
  const doc = initial.doc_type;
  const [d, setD] = useState<Draft>({ name: initial.name, paper: initial.paper, mode: initial.mode, config: initial.config, html: initial.html, css: initial.css });
  const [codeTab, setCodeTab] = useState<'html' | 'css'>('html');
  const [real, setReal] = useState(false);
  const latest = useLatestDoc(doc, real);
  const dirty = JSON.stringify(d) !== JSON.stringify({ name: initial.name, paper: initial.paper, mode: initial.mode, config: initial.config, html: initial.html, css: initial.css });

  const cfg = d.config;
  const setCfg = (patch: Partial<SimpleConfig>) => setD(x => ({ ...x, config: { ...x.config, ...patch } }));
  const setPaper = (paper: PaperSize) => setD(x => ({ ...x, paper }));

  const ctx = useMemo(() => {
    const r = real ? latest.data : null;
    if (r && doc === 'sale_bill') return saleBillCtx(r as Bill, settings, cfg);
    if (r && doc === 'purchase') return purchaseCtx(r as Purchase, settings, cfg);
    if (r && doc === 'receipt') return receiptCtx(r as Entry, settings, cfg, cat);
    return sampleCtx(doc, settings, cfg);
  }, [real, latest.data, doc, settings, cfg, cat]);
  const rendered = useMemo(() => renderDocument({ ...d, doc_type: doc }, ctx), [d, doc, ctx]);

  const body = () => ({ ...d, doc_type: doc });
  const onSave = () => save.mutate({ path: `/templates/${initial.id}`, method: 'PUT', body: body() }, {
    onSuccess: () => toast(t('saved')), onError: e => toast(e.message, 'error'),
  });
  const onDefault = () => save.mutate({ path: `/templates/${initial.id}/default` }, { onSuccess: () => toast(t('saved')) });
  const onDuplicate = () => save.mutate({ path: '/templates', body: { ...body(), name: t('copyName', { name: d.name }) } }, {
    onSuccess: r => { toast(t('saved')); nav(`/templates/${r.id}`); }, onError: e => toast(e.message, 'error'),
  });
  const onDelete = async () => {
    if (!(await confirm(t('confirmDelete')))) return;
    save.mutate({ path: `/templates/${initial.id}`, method: 'DELETE' }, { onSuccess: () => { toast(t('deleted')); nav('/templates', { replace: true }); }, onError: e => toast(e.message, 'error') });
  };
  const toAdvanced = () => {
    const src = simpleTemplate(doc, cfg, d.paper);
    setD(x => ({ ...x, mode: 'html', html: src.html, css: src.css }));
  };
  const code = codeTab === 'html' ? d.html : d.css;
  const setCode = (v: string) => setD(x => (codeTab === 'html' ? { ...x, html: v } : { ...x, css: v }));

  return (
    <>
      <PageHeader back title={d.name || t('templates')} subtitle={`${t('doc_' + doc)}${dirty ? ' · ' + t('unsaved') : ''}`}
        icon={<IconBadge color={tone.bill} size={48}>{DOC_ICON[doc]}</IconBadge>}
        actions={<>
          <Button variant="contained" startIcon={<CheckRounded />} onClick={onSave} disabled={save.isPending || !dirty}>{t('save')}</Button>
          {initial.is_default
            ? <Chip icon={<StarRounded />} label={t('isDefault')} sx={{ alignSelf: 'center', bgcolor: alpha(tone.bill, 0.1), color: tone.bill, '& .MuiChip-icon': { color: tone.bill } }} />
            : <Button variant="outlined" startIcon={<StarOutlineRounded />} onClick={onDefault}>{t('setDefault')}</Button>}
          <Button variant="outlined" startIcon={<ContentCopyRounded />} onClick={onDuplicate}>{t('duplicate')}</Button>
          <Button variant="outlined" color="error" startIcon={<DeleteOutlineRounded />} onClick={onDelete}>{t('delete')}</Button>
        </>} />

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card><CardContent sx={{ display: 'grid', gap: 2.5, p: { xs: 2, sm: 3 } }}>
            <TextField label={t('name')} value={d.name} onChange={e => setD({ ...d, name: e.target.value })} />
            <Box><FieldLabel>{t('paper')}</FieldLabel>
              <ChoiceGroup value={d.paper} onChange={setPaper} options={PAPER_SIZES.map(p => ({ value: p, label: t('paper_' + p) }))} /></Box>
            <Box><FieldLabel>{t('printLanguage')}</FieldLabel>
              <ChoiceGroup value={cfg.language} onChange={v => setCfg({ language: v })} options={PRINT_LANGS.map(l => ({ value: l, label: t('pl_' + l) }))} /></Box>
            <TextField label={t('docTitle')} value={cfg.title} onChange={e => setCfg({ title: e.target.value })} />
            <Tabs value={d.mode} onChange={(_e, v) => setD({ ...d, mode: v })} sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tab value="simple" icon={<TuneRounded />} iconPosition="start" label={t('easyMode')} />
              <Tab value="html" icon={<CodeRounded />} iconPosition="start" label={t('advancedMode')} />
            </Tabs>

            {d.mode === 'simple' ? (
              <>
                <Box><FieldLabel>{t('layout')}</FieldLabel>
                  <ChoiceGroup value={cfg.layout} onChange={v => setCfg({ layout: v })} options={LAYOUTS.map(l => ({ value: l, label: t('l_' + l) }))} /></Box>
                <Box><FieldLabel>{t('accentColor')}</FieldLabel>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                    {SWATCHES.map(c => (
                      <Tooltip key={c} title={c}><Box component="button" type="button" onClick={() => setCfg({ accent: c })}
                        sx={{ width: 30, height: 30, borderRadius: '50%', bgcolor: c, cursor: 'pointer', border: cfg.accent.toLowerCase() === c ? '3px solid #fff' : '2px solid #fff', outline: cfg.accent.toLowerCase() === c ? `2px solid ${c}` : 'none' }} /></Tooltip>
                    ))}
                    <TextField size="small" value={cfg.accent} onChange={e => setCfg({ accent: e.target.value })} sx={{ width: 130 }}
                      InputProps={{ startAdornment: <InputAdornment position="start"><input type="color" value={/^#[0-9a-f]{6}$/i.test(cfg.accent) ? cfg.accent : '#0f6b4f'}
                        onChange={e => setCfg({ accent: e.target.value })} style={{ width: 22, height: 22, border: 0, padding: 0, background: 'none' }} /></InputAdornment> }} />
                  </Stack></Box>
                <Box><FieldLabel>{t('fontSize')}</FieldLabel>
                  <ChoiceGroup value={cfg.font} onChange={v => setCfg({ font: v })} options={FONT_SIZES.map(f => ({ value: f, label: t('f_' + f) }))} /></Box>
                <Box><FieldLabel>{t('showParts')}</FieldLabel>
                  <Grid container>{SHOW_KEYS.filter(k => doc !== 'receipt' || !['item_no', 'unit', 'paid_balance', 'due_date'].includes(k)).map(k => (
                    <Grid key={k} size={6}>
                      <FormControlLabel control={<Checkbox size="small" checked={!!cfg.show[k]} onChange={e => setCfg({ show: { ...cfg.show, [k]: e.target.checked } })} />} label={t('sh_' + k)} />
                    </Grid>
                  ))}</Grid></Box>
                <TextField label={t('headerNote')} multiline minRows={2} value={cfg.header_note} onChange={e => setCfg({ header_note: e.target.value })} />
                <TextField label={t('footerText')} placeholder={settings.bill_footer} multiline minRows={2} value={cfg.footer} onChange={e => setCfg({ footer: e.target.value })} />
              </>
            ) : (
              <>
                <Alert severity="info">{t('advancedHelp')}</Alert>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Tabs value={codeTab} onChange={(_e, v) => setCodeTab(v)} sx={{ minHeight: 36, '& .MuiTab-root': { minHeight: 36 } }}>
                    <Tab value="html" label="HTML" /><Tab value="css" label="CSS" />
                  </Tabs>
                  <Box sx={{ flex: 1 }} />
                  <Button size="small" onClick={toAdvanced}>{t('startFromEasy')}</Button>
                </Stack>
                <TextField multiline minRows={18} maxRows={36} value={code} onChange={e => setCode(e.target.value)} spellCheck={false}
                  inputProps={{ style: { fontFamily: 'Consolas, "Cascadia Mono", monospace', fontSize: 13, lineHeight: 1.5 } }} />
                {rendered.error && <Alert severity="error" sx={{ whiteSpace: 'pre-wrap' }}>{rendered.error}</Alert>}
                <Box>
                  <FieldLabel>{t('placeholders')}</FieldLabel>
                  <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                    {placeholderList(doc).map(p => <Chip key={p} size="small" label={p.includes(' ') ? p : `{{${p}}}`} variant="outlined" sx={{ fontFamily: 'monospace' }}
                      onClick={() => { if (!p.includes(' ')) void navigator.clipboard?.writeText(`{{${p}}}`).then(() => toast(`{{${p}}}`)); }} />)}
                  </Stack>
                  <Box component="table" sx={{ mt: 1.5, fontSize: 13, '& td': { pr: 2, py: 0.25 }, '& td:first-of-type': { fontFamily: 'monospace' } }}>
                    <tbody>{HELPERS.map(([k, v]) => <tr key={k}><td>{k}</td><td style={{ color: '#5f6b66' }}>{v}</td></tr>)}</tbody>
                  </Box>
                </Box>
              </>
            )}
          </CardContent></Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 7 }}>
          <Box sx={{ position: { lg: 'sticky' }, top: 16 }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5, flexWrap: 'wrap', rowGap: 1 }}>
              <Typography variant="subtitle2">{t('previewWith')}</Typography>
              <ChoiceGroup value={real ? 'real' : 'sample'} onChange={v => setReal(v === 'real')} wrap={false}
                options={[{ value: 'sample', label: t('sampleData') }, { value: 'real', label: t('latestReal') }]} />
              <Box sx={{ flex: 1 }} />
              <Button variant="outlined" startIcon={<PrintRounded />} onClick={() => frame.current?.print()}>{t('testPrint')}</Button>
            </Stack>
            {real && !latest.isLoading && !latest.data && <Alert severity="info" sx={{ mb: 1.5 }}>{t('nothing')}</Alert>}
            <Card sx={{ p: { xs: 1, sm: 2 }, bgcolor: '#eef1ef' }}>
              <Box sx={{ boxShadow: '0 4px 16px rgba(0,0,0,.12)', bgcolor: '#fff', mx: 'auto', maxWidth: PAPER[d.paper].px }}>
                <PrintFrame ref={frame} page={rendered.page} pageWidthPx={PAPER[d.paper].px} fitWidth />
              </Box>
            </Card>
          </Box>
        </Grid>
      </Grid>
    </>
  );
}
