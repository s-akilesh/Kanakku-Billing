import type { ReactNode } from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AppBar, Avatar, BottomNavigation, BottomNavigationAction, Box, Button, Drawer, IconButton, List, ListItemButton,
  ListItemIcon, ListItemText, Paper, Stack, Toolbar, Tooltip, Typography, useMediaQuery, useTheme, alpha,
} from '@mui/material';
import SpaceDashboardRounded from '@mui/icons-material/SpaceDashboardRounded';
import GroupRounded from '@mui/icons-material/GroupRounded';
import LocalShippingRounded from '@mui/icons-material/LocalShippingRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import AccountBalanceWalletRounded from '@mui/icons-material/AccountBalanceWalletRounded';
import ListAltRounded from '@mui/icons-material/ListAltRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import TranslateRounded from '@mui/icons-material/TranslateRounded';
import CurrencyRupeeRounded from '@mui/icons-material/CurrencyRupeeRounded';

const DRAWER = 252;
const NAV = [
  { to: '/', key: 'home', icon: <SpaceDashboardRounded /> },
  { to: '/dues', key: 'dues', icon: <AccountBalanceWalletRounded /> },
  { to: '/people', key: 'people', icon: <GroupRounded /> },
  { to: '/loads', key: 'loads', icon: <LocalShippingRounded /> },
  { to: '/bills', key: 'bills', icon: <ReceiptLongRounded /> },
  { to: '/entries', key: 'entries', icon: <ListAltRounded /> },
  { to: '/settings', key: 'settings', icon: <SettingsRounded /> },
];
const MOBILE_NAV = NAV.slice(0, 5);

const activeKey = (path: string) => {
  if (path === '/') return '/';
  const map: Record<string, string> = { new: '/entries', entries: '/entries', people: '/people', loads: '/loads', bills: '/bills', dues: '/dues', settings: '/settings' };
  return map[path.split('/')[1]] || '/';
};

function Brand({ compact }: { compact?: boolean }) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1.25} alignItems="center" component={RouterLink} to="/" sx={{ textDecoration: 'none', color: 'inherit' }}>
      <Avatar variant="rounded" sx={{ bgcolor: 'primary.main', width: 38, height: 38, borderRadius: 2.5 }}><CurrencyRupeeRounded /></Avatar>
      <Box>
        <Typography fontWeight={800} fontSize={18} lineHeight={1.1}>{t('appName')}</Typography>
        {!compact && <Typography variant="caption" color="text.secondary" lineHeight={1.1}>{t('appTagline')}</Typography>}
      </Box>
    </Stack>
  );
}

function LangToggle() {
  const { i18n } = useTranslation();
  const next = i18n.language === 'ta' ? 'en' : 'ta';
  return (
    <Button variant="outlined" color="inherit" startIcon={<TranslateRounded />} onClick={() => i18n.changeLanguage(next)}
      sx={{ borderColor: 'divider', bgcolor: 'background.paper', fontWeight: 700 }}>
      {next === 'en' ? 'English' : 'தமிழ்'}
    </Button>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const { pathname } = useLocation();
  const active = activeKey(pathname);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', '@media print': { display: 'block' } }}>
      {desktop && (
        <Drawer variant="permanent" className="no-print"
          sx={{ width: DRAWER, flexShrink: 0, '& .MuiDrawer-paper': { width: DRAWER, boxSizing: 'border-box', borderRight: 1, borderColor: 'divider', p: 2 } }}>
          <Box sx={{ px: 1, py: 1, mb: 2 }}><Brand /></Box>
          <List sx={{ display: 'grid', gap: 0.5 }}>
            {NAV.map(n => {
              const on = active === n.to;
              return (
                <ListItemButton key={n.to} component={RouterLink} to={n.to} selected={on}
                  sx={{ py: 1.1, '&.Mui-selected': { bgcolor: alpha(theme.palette.primary.main, 0.1), color: 'primary.main', '& .MuiListItemIcon-root': { color: 'primary.main' } } }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>{n.icon}</ListItemIcon>
                  <ListItemText primary={t(n.key)} primaryTypographyProps={{ fontWeight: on ? 700 : 500 }} />
                </ListItemButton>
              );
            })}
          </List>
          <Box sx={{ mt: 'auto', px: 1 }}><LangToggle /></Box>
        </Drawer>
      )}

      <Box sx={{ flex: 1, minWidth: 0 }}>
        {!desktop && (
          <AppBar position="sticky" color="inherit" elevation={0} className="no-print" sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,.92)', backdropFilter: 'blur(8px)' }}>
            <Toolbar sx={{ gap: 1 }}>
              <Box sx={{ flex: 1 }}><Brand compact /></Box>
              <LangToggle />
              <Tooltip title={t('entries')}><IconButton component={RouterLink} to="/entries"><ListAltRounded /></IconButton></Tooltip>
              <Tooltip title={t('settings')}><IconButton component={RouterLink} to="/settings"><SettingsRounded /></IconButton></Tooltip>
            </Toolbar>
          </AppBar>
        )}
        <Box component="main" sx={{ maxWidth: 1180, mx: 'auto', px: { xs: 2, sm: 3, md: 4 }, py: { xs: 2.5, md: 4 }, pb: { xs: 12, md: 6 }, '@media print': { p: 0, maxWidth: 'none' } }}>
          {children}
        </Box>
      </Box>

      {!desktop && (
        <Paper className="no-print" elevation={0} sx={{ position: 'fixed', bottom: 0, left: 0, right: 0, borderTop: 1, borderColor: 'divider', zIndex: 1100 }}>
          <BottomNavigation showLabels value={MOBILE_NAV.some(n => n.to === active) ? active : false} sx={{ height: 66 }}>
            {MOBILE_NAV.map(n => (
              <BottomNavigationAction key={n.to} value={n.to} label={t(n.key === 'dues' ? 'duesShort' : n.key)} icon={n.icon} component={RouterLink} to={n.to}
                sx={{ minWidth: 0, px: 0.25, '& .MuiBottomNavigationAction-label': { fontSize: '11px !important', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' } }} />
            ))}
          </BottomNavigation>
        </Paper>
      )}
    </Box>
  );
}
