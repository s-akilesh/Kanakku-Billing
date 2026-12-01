import { useCallback, useState, type ReactNode } from 'react';
import { Divider, Menu, MenuItem } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import ManageAccountsRounded from '@mui/icons-material/ManageAccountsRounded';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import DesignServicesRounded from '@mui/icons-material/DesignServicesRounded';
import { useIsOwner, useMe, useSignOut } from '../auth';
import { SearchDialog, useSearchShortcut } from '../components/Search';
import { PersonAvatar } from '../components/ui';
import MenuRounded from '@mui/icons-material/MenuRounded';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import MenuBookRounded from '@mui/icons-material/MenuBookRounded';
import AssessmentRounded from '@mui/icons-material/AssessmentRounded';
import ShowChartRounded from '@mui/icons-material/ShowChartRounded';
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
  { to: '/purchases', key: 'purchases', icon: <ShoppingBasketRounded /> },
  { to: '/bills', key: 'bills', icon: <ReceiptLongRounded /> },
  { to: '/loans', key: 'loans', icon: <AccountBalanceRounded />, owner: true },
  { to: '/books', key: 'books', icon: <MenuBookRounded />, owner: true },
  { to: '/reports', key: 'reports', icon: <AssessmentRounded />, owner: true },
  { to: '/rates', key: 'rates', icon: <ShowChartRounded /> },
  { to: '/entries', key: 'entries', icon: <ListAltRounded /> },
  { to: '/templates', key: 'templates', icon: <DesignServicesRounded />, owner: true },
  { to: '/users', key: 'users', icon: <ManageAccountsRounded />, owner: true },
  { to: '/activity', key: 'activity', icon: <HistoryRounded />, owner: true },
  { to: '/settings', key: 'settings', icon: <SettingsRounded />, owner: true },
];
const MOBILE_TABS = ['/', '/dues', '/people', '/loads', '/bills'];
const useNav = () => { const owner = useIsOwner(); return NAV.filter(n => owner || !n.owner); };

const activeKey = (path: string) => {
  if (path === '/') return '/';
  const seg = path.split('/')[1];
  return seg === 'new' ? '/entries' : NAV.find(n => n.to === '/' + seg)?.to || '/';
};

function MoreMenu() {
  const { t } = useTranslation();
  const me = useMe();
  const signOut = useSignOut();
  const more = useNav().filter(n => !MOBILE_TABS.includes(n.to));
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Tooltip title={t('more')}><IconButton onClick={e => setAnchor(e.currentTarget)}><MenuRounded /></IconButton></Tooltip>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {more.map(n => (
          <MenuItem key={n.to} component={RouterLink} to={n.to} onClick={() => setAnchor(null)} sx={{ py: 1.25, minWidth: 220 }}>
            <ListItemIcon>{n.icon}</ListItemIcon>{t(n.key)}
          </MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={() => { setAnchor(null); void signOut(); }} sx={{ py: 1.25 }}>
          <ListItemIcon><LogoutRounded /></ListItemIcon>{t('signOut')} · {me.name}
        </MenuItem>
      </Menu>
    </>
  );
}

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

function UserBox() {
  const { t } = useTranslation();
  const me = useMe();
  const signOut = useSignOut();
  return (
    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ px: 1, py: 1, mb: 1, borderRadius: 2, bgcolor: '#f6f8f7' }}>
      <PersonAvatar name={me.name} size={34} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography fontWeight={700} noWrap>{me.name}</Typography>
        <Typography variant="caption" color="text.secondary">{t(me.role)}</Typography>
      </Box>
      <Tooltip title={t('signOut')}><IconButton size="small" onClick={() => void signOut()}><LogoutRounded fontSize="small" /></IconButton></Tooltip>
    </Stack>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const nav = useNav();
  const [searching, setSearching] = useState(false);
  const openSearch = useCallback(() => setSearching(true), []);
  useSearchShortcut(openSearch);
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const { pathname } = useLocation();
  const active = activeKey(pathname);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', '@media print': { display: 'block' } }}>
      {desktop && (
        <Drawer variant="permanent" className="no-print"
          sx={{ width: DRAWER, flexShrink: 0, '& .MuiDrawer-paper': { width: DRAWER, boxSizing: 'border-box', borderRight: 1, borderColor: 'divider', p: 2 } }}>
          <Box sx={{ px: 1, py: 1, mb: 1.5 }}><Brand /></Box>
          <Button onClick={openSearch} startIcon={<SearchRounded />} color="inherit"
            sx={{ justifyContent: 'flex-start', mb: 1.5, border: 1, borderColor: 'divider', color: 'text.secondary', fontWeight: 500 }}>
            <Box component="span" sx={{ flex: 1, textAlign: 'left' }}>{t('searchShort')}</Box>
            <Box component="span" sx={{ fontSize: 12, px: 0.75, borderRadius: 1, bgcolor: '#eef1ef' }}>Ctrl K</Box>
          </Button>
          <List sx={{ display: 'grid', gap: 0.25, overflow: 'auto' }}>
            {nav.map(n => {
              const on = active === n.to;
              return (
                <ListItemButton key={n.to} component={RouterLink} to={n.to} selected={on}
                  sx={{ py: 0.9, '&.Mui-selected': { bgcolor: alpha(theme.palette.primary.main, 0.1), color: 'primary.main', '& .MuiListItemIcon-root': { color: 'primary.main' } } }}>
                  <ListItemIcon sx={{ minWidth: 40 }}>{n.icon}</ListItemIcon>
                  <ListItemText primary={t(n.key)} primaryTypographyProps={{ fontWeight: on ? 700 : 500 }} />
                </ListItemButton>
              );
            })}
          </List>
          <Box sx={{ mt: 'auto', pt: 1.5 }}><UserBox /><Box sx={{ px: 1 }}><LangToggle /></Box></Box>
        </Drawer>
      )}

      <Box sx={{ flex: 1, minWidth: 0 }}>
        {!desktop && (
          <AppBar position="sticky" color="inherit" elevation={0} className="no-print" sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,.92)', backdropFilter: 'blur(8px)' }}>
            <Toolbar sx={{ gap: 1 }}>
              <Box sx={{ flex: 1 }}><Brand compact /></Box>
              <IconButton onClick={openSearch}><SearchRounded /></IconButton>
              <LangToggle />
              <MoreMenu />
            </Toolbar>
          </AppBar>
        )}
        <Box component="main" sx={{ maxWidth: 1180, mx: 'auto', px: { xs: 2, sm: 3, md: 4 }, py: { xs: 2.5, md: 4 }, pb: { xs: 12, md: 6 }, '@media print': { p: 0, maxWidth: 'none' } }}>
          {children}
        </Box>
      </Box>

      {!desktop && (
        <Paper className="no-print" elevation={0} sx={{ position: 'fixed', bottom: 0, left: 0, right: 0, borderTop: 1, borderColor: 'divider', zIndex: 1100 }}>
          <BottomNavigation showLabels value={MOBILE_TABS.includes(active) ? active : false} sx={{ height: 66 }}>
            {nav.filter(n => MOBILE_TABS.includes(n.to)).map(n => (
              <BottomNavigationAction key={n.to} value={n.to} label={t(n.key === 'dues' ? 'duesShort' : n.key)} icon={n.icon} component={RouterLink} to={n.to}
                sx={{ minWidth: 0, px: 0.25, '& .MuiBottomNavigationAction-label': { fontSize: '11px !important', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' } }} />
            ))}
          </BottomNavigation>
        </Paper>
      )}
      <SearchDialog open={searching} onClose={() => setSearching(false)} />
    </Box>
  );
}
