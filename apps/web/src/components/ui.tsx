import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Grid2 as Grid, InputAdornment, TextField } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import {
  Alert, Avatar, Box, Button, Card, CardActionArea, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, IconButton, Snackbar, Stack, ToggleButton, ToggleButtonGroup, Typography, alpha,
} from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import InboxRounded from '@mui/icons-material/InboxRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import HourglassBottomRounded from '@mui/icons-material/HourglassBottomRounded';
import TimelapseRounded from '@mui/icons-material/TimelapseRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import { formatMoney, type PayInfo } from '@kanakku/shared';
import { tone, type Tone } from '../theme';

// ---------- Layout bits ----------
export function PageHeader({ title, subtitle, icon, actions, back }: {
  title: ReactNode; subtitle?: ReactNode; icon?: ReactNode; actions?: ReactNode; back?: boolean;
}) {
  const nav = useNavigate();
  return (
    <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 3, flexWrap: 'wrap', rowGap: 1.5 }} className="no-print">
      {back && <IconButton onClick={() => nav(-1)} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}><ArrowBackRounded /></IconButton>}
      {icon}
      <Box sx={{ flex: 1, minWidth: 180 }}>
        <Typography component="h1" sx={{ fontSize: { xs: 24, md: 30 }, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.2 }}>{title}</Typography>
        {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
      </Box>
      {actions && <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>{actions}</Stack>}
    </Stack>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 4, mb: 1.5 }}>
      <Typography variant="subtitle1" sx={{ fontSize: 17 }}>{children}</Typography>
      {action}
    </Stack>
  );
}

/** Coloured round icon badge. */
export function IconBadge({ color, children, size = 44 }: { color: string; children: ReactNode; size?: number }) {
  return (
    <Avatar sx={{ width: size, height: size, bgcolor: alpha(color, 0.12), color, '& svg': { fontSize: size * 0.55 } }}>{children}</Avatar>
  );
}

export function ActionCard({ to, icon, title, sub, color }: { to: string; icon: ReactNode; title: string; sub: string; color: string }) {
  return (
    <Card sx={{ height: '100%', transition: 'all .15s', '&:hover': { borderColor: alpha(color, 0.5), boxShadow: `0 6px 20px ${alpha(color, 0.12)}` } }}>
      <CardActionArea component={RouterLink} to={to} sx={{ p: 2.25, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: 2 }}>
        <IconBadge color={color} size={52}>{icon}</IconBadge>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontSize: 17, lineHeight: 1.3 }}>{title}</Typography>
          <Typography variant="body2" color="text.secondary" noWrap>{sub}</Typography>
        </Box>
      </CardActionArea>
    </Card>
  );
}

export function StatCard({ label, value, icon, color, to, hint }: {
  label: string; value: ReactNode; icon: ReactNode; color: string; to?: string; hint?: ReactNode;
}) {
  const body = (
    <Stack direction="row" spacing={1.75} alignItems="center" sx={{ p: 2 }}>
      <IconBadge color={color} size={40}>{icon}</IconBadge>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" color="text.secondary" noWrap>{label}</Typography>
        <Typography sx={{ fontSize: 21, fontWeight: 700, lineHeight: 1.25 }} noWrap>{value}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </Box>
    </Stack>
  );
  return <Card sx={{ height: '100%' }}>{to ? <CardActionArea component={RouterLink} to={to} sx={{ height: '100%' }}>{body}</CardActionArea> : body}</Card>;
}

export const Money = ({ value, color, sign, size }: { value?: number | null; color?: Tone | 'inherit'; sign?: '+' | '−'; size?: number }) => (
  <Box component="span" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: color && color !== 'inherit' ? tone[color] : 'inherit', fontSize: size }}>
    {sign ? sign + ' ' : ''}{formatMoney(value)}
  </Box>
);

/** paidLabel: show "Paid" instead of "Fully received" (for money we pay out). */
export function StatusChip({ info, paidLabel }: { info: PayInfo; paidLabel?: boolean }) {
  const { t } = useTranslation();
  if (!info.status) return null;
  if (info.overdue) return <Chip size="small" icon={<ScheduleRounded />} label={t('daysLate', { n: info.days_late })} sx={{ bgcolor: alpha(tone.late, 0.1), color: tone.late, '& .MuiChip-icon': { color: tone.late } }} />;
  const map = {
    pending: { c: tone.spent, i: <HourglassBottomRounded /> },
    partial: { c: tone.load, i: <TimelapseRounded /> },
    collected: { c: tone.received, i: <CheckCircleRounded /> },
    written_off: { c: '#6b7280', i: <BlockRounded /> },
  }[info.status];
  const label = paidLabel && info.status === 'collected' ? t('paid_out') : paidLabel && info.status === 'partial' ? t('partPaid') : t(info.status);
  return <Chip size="small" icon={map.i} label={label} sx={{ bgcolor: alpha(map.c, 0.1), color: map.c, '& .MuiChip-icon': { color: map.c } }} />;
}

export const initials = (name?: string | null) =>
  (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('');
const AVATAR_COLORS = ['#0f6b4f', '#2563c9', '#7c4dce', '#c2410c', '#0e8a85', '#b4235a', '#4d7c0f'];
export function PersonAvatar({ name, size = 40 }: { name?: string | null; size?: number }) {
  const c = AVATAR_COLORS[[...(name || '')].reduce((s, ch) => s + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return <Avatar sx={{ width: size, height: size, bgcolor: alpha(c, 0.14), color: c, fontWeight: 700, fontSize: size * 0.38 }}>{initials(name)}</Avatar>;
}

export function EmptyState({ text, action, bare }: { text?: string; action?: ReactNode; bare?: boolean }) {
  const { t } = useTranslation();
  const body = (
    <>
      <InboxRounded sx={{ fontSize: 44, color: 'text.disabled' }} />
      <Typography color="text.secondary" sx={{ mt: 1 }}>{text || t('nothing')}</Typography>
      {action && <Box sx={{ mt: 2 }}>{action}</Box>}
    </>
  );
  return bare ? <Box sx={{ p: 5, textAlign: 'center' }}>{body}</Box> : <Card sx={{ p: 5, textAlign: 'center' }}>{body}</Card>;
}

// ---------- Enterprise blocks ----------
export type StripItem = { label: string; value: ReactNode; icon: ReactNode; color: string; hint?: ReactNode; to?: string };

/** Row of large, light headline figures in one card with soft dividers (dashboard style). */
export function StatStrip({ items, size = 32 }: { items: StripItem[]; size?: number }) {
  const md = Math.max(3, Math.floor(12 / items.length));
  return (
    <Card sx={{ mb: 3 }}>
      <Grid container sx={{ '& > div': { borderRight: { md: '1px solid #e3e8e5' }, borderBottom: { xs: '1px solid #e3e8e5', md: 'none' } }, '& > div:last-of-type': { borderRight: 'none', borderBottom: 'none' } }}>
        {items.map(it => {
          const inner = (
            <>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.75 }}>
                <Box sx={{ width: 28, height: 28, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: alpha(it.color, 0.12), color: it.color, '& svg': { fontSize: 16 } }}>{it.icon}</Box>
                <Typography fontSize={13.5} color="text.secondary" noWrap>{it.label}</Typography>
              </Stack>
              <Typography sx={{ fontSize: { xs: size * 0.8, md: size }, fontWeight: 300, letterSpacing: '-0.03em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }} noWrap>{it.value}</Typography>
              {it.hint && <Typography variant="caption" color="text.secondary" noWrap component="div">{it.hint}</Typography>}
            </>
          );
          return (
            <Grid key={it.label} size={{ xs: 12, sm: 6, md }}>
              {it.to
                ? <Box component={RouterLink} to={it.to} sx={{ display: 'block', p: { xs: 2, md: 2.25 }, color: 'inherit', textDecoration: 'none', '&:hover': { bgcolor: alpha(it.color, 0.05) } }}>{inner}</Box>
                : <Box sx={{ p: { xs: 2, md: 2.25 } }}>{inner}</Box>}
            </Grid>
          );
        })}
      </Grid>
    </Card>
  );
}

/** Compact search field for panel toolbars. */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { t } = useTranslation();
  return (
    <TextField size="small" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder || t('search')}
      sx={{ maxWidth: { md: 420 }, '& .MuiOutlinedInput-root': { bgcolor: '#fff' } }}
      InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> }} />
  );
}

/** One white panel: optional title row, a toolbar row for search / filters, then the content. */
export function Panel({ title, actions, toolbar, children }: { title?: ReactNode; actions?: ReactNode; toolbar?: ReactNode; children: ReactNode }) {
  return (
    <Card sx={{ overflow: 'visible' }}>
      {(title || actions) && (
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1.5} sx={{ px: { xs: 2, md: 2.5 }, pt: 2, pb: toolbar ? 1 : 2 }}>
          {title && <Typography fontWeight={700} fontSize={16}>{title}</Typography>}
          {actions}
        </Stack>
      )}
      {toolbar && (
        <Box sx={{ px: { xs: 2, md: 2.5 }, py: 1.75, borderBottom: '1px solid #e3e8e5', bgcolor: '#fafbfa', display: 'grid', gap: 1.5, borderTopLeftRadius: title ? 0 : 16, borderTopRightRadius: title ? 0 : 16 }}>
          {toolbar}
        </Box>
      )}
      {children}
    </Card>
  );
}

/** Loading / error wrapper for queries. */
export function QueryState({ q, children }: { q: { isLoading: boolean; error: unknown }; children: () => ReactNode }) {
  const { t } = useTranslation();
  if (q.isLoading) return <Box sx={{ py: 8, display: 'flex', justifyContent: 'center' }}><CircularProgress /></Box>;
  if (q.error) return (
    <Alert severity="error" icon={<ErrorOutlineRounded />} action={<Button component={RouterLink} to="/">{t('goHome')}</Button>}>
      {t('errLoad')}: {(q.error as Error).message}
    </Alert>
  );
  return <>{children()}</>;
}

/** Big, easy-to-tap single choice (replaces tiny chips). */
export function ChoiceGroup<T extends string>({ value, onChange, options, wrap = true, color }: {
  value: T | null | undefined; onChange: (v: T) => void; options: { value: T; label: string; icon?: ReactNode }[]; wrap?: boolean; color?: string;
}) {
  return (
    <ToggleButtonGroup exclusive value={value ?? null} onChange={(_e, v) => v != null && onChange(v)}
      sx={{
        flexWrap: wrap ? 'wrap' : 'nowrap', gap: 1,
        '& .MuiToggleButtonGroup-grouped': { border: 1, borderColor: 'divider', borderRadius: '10px !important', m: 0 },
        ...(color ? { '& .Mui-selected': { color: `${color} !important`, bgcolor: `${alpha(color, 0.1)} !important`, borderColor: `${alpha(color, 0.5)} !important` } } : {}),
      }}>
      {options.map(o => <ToggleButton key={o.value} value={o.value} size="medium">{o.icon}{o.label}</ToggleButton>)}
    </ToggleButtonGroup>
  );
}

export const FieldLabel = ({ children, required }: { children: ReactNode; required?: boolean }) => (
  <Typography variant="subtitle2" sx={{ mb: 1, mt: 0.5 }}>{children}{required && <Box component="span" sx={{ color: 'error.main' }}> *</Box>}</Typography>
);

/** Label / value rows for detail pages. */
export function DetailRows({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '200px 1fr' }, columnGap: 2, rowGap: { xs: 0.25, sm: 1.25 } }}>
      {rows.map(([k, v], i) => [
        <Typography key={i + 'k'} variant="body2" color="text.secondary" sx={{ mt: { xs: i ? 1.25 : 0, sm: 0 } }}>{k}</Typography>,
        <Box key={i + 'v'} sx={{ fontWeight: 500 }}>{v}</Box>,
      ])}
    </Box>
  );
}

// ---------- Toast ----------
type ToastFn = (msg: string, severity?: 'success' | 'error') => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

// ---------- Confirm dialog ----------
const ConfirmCtx = createContext<(msg: string) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [toast, setToast] = useState<{ msg: string; severity: 'success' | 'error'; key: number } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const resolver = useRef<(v: boolean) => void>();
  const show = useCallback<ToastFn>((msg, severity = 'success') => setToast({ msg, severity, key: Date.now() }), []);
  const ask = useCallback((msg: string) => new Promise<boolean>(res => { resolver.current = res; setConfirm(msg); }), []);
  const close = (v: boolean) => { resolver.current?.(v); setConfirm(null); };
  return (
    <ToastCtx.Provider value={show}>
      <ConfirmCtx.Provider value={ask}>
        {children}
        <Snackbar key={toast?.key} open={!!toast} autoHideDuration={toast?.severity === 'error' ? 5000 : 2500}
          onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={{ mb: { xs: 8, md: 0 } }}>
          <Alert variant="filled" severity={toast?.severity} onClose={() => setToast(null)} sx={{ fontSize: 15 }}>{toast?.msg}</Alert>
        </Snackbar>
        <Dialog open={confirm != null} onClose={() => close(false)} maxWidth="xs" fullWidth>
          <DialogTitle>{t('confirmTitle')}</DialogTitle>
          <DialogContent><Typography>{confirm}</Typography></DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => close(false)}>{t('cancel')}</Button>
            <Button variant="contained" color="error" onClick={() => close(true)}>{t('delete')}</Button>
          </DialogActions>
        </Dialog>
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}
