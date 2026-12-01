import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, CircularProgress, Dialog, InputAdornment, List, ListItemButton, ListItemIcon, ListItemText, TextField, Typography } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import LocalShippingRounded from '@mui/icons-material/LocalShippingRounded';
import ListAltRounded from '@mui/icons-material/ListAltRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import type { SearchHit } from '@kanakku/shared';
import { useSearch } from '../api';

const ICON: Record<SearchHit['kind'], JSX.Element> = {
  party: <PersonRounded />, bill: <ReceiptLongRounded />, purchase: <ShoppingBasketRounded />,
  load: <LocalShippingRounded />, entry: <ListAltRounded />, loan: <AccountBalanceRounded />,
};

/** Search everything. Opens with the search button or Ctrl+K; arrow keys + Enter to pick. */
export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const res = useSearch(q);
  const hits = res.data || [];
  useEffect(() => { if (open) { setQ(''); setSel(0); } }, [open]);
  useEffect(() => setSel(0), [q]);
  const go = (h: SearchHit) => { onClose(); nav(h.link); };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" PaperProps={{ sx: { alignSelf: 'flex-start', mt: { xs: 2, sm: 10 } } }}>
      <Box sx={{ p: 2, pb: 1 }}>
        <TextField autoFocus fullWidth placeholder={t('searchAll')} value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, hits.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
            if (e.key === 'Enter' && hits[sel]) go(hits[sel]);
          }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded /></InputAdornment>,
            endAdornment: res.isFetching ? <CircularProgress size={18} /> : null }} />
      </Box>
      <List sx={{ maxHeight: 420, overflow: 'auto', px: 1, pb: 1 }}>
        {q.trim().length >= 2 && !res.isFetching && !hits.length && <Typography color="text.secondary" sx={{ p: 2 }}>{t('noResults')}</Typography>}
        {hits.map((h, i) => (
          <ListItemButton key={h.kind + h.id} selected={i === sel} onClick={() => go(h)} onMouseEnter={() => setSel(i)}>
            <ListItemIcon sx={{ minWidth: 40 }}>{ICON[h.kind]}</ListItemIcon>
            <ListItemText primary={h.title} secondary={`${t('s_' + h.kind)} · ${h.sub}`} primaryTypographyProps={{ fontWeight: 600, noWrap: true }} secondaryTypographyProps={{ noWrap: true }} />
          </ListItemButton>
        ))}
      </List>
    </Dialog>
  );
}

/** Ctrl+K / Cmd+K anywhere opens search. */
export function useSearchShortcut(open: () => void) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);
}
