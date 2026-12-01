import { useCallback, useEffect, useState, type ReactNode } from 'react';
import MenuOpenRounded from '@mui/icons-material/MenuOpenRounded';
import { Divider, Menu, MenuItem } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import ManageAccountsRounded from '@mui/icons-material/ManageAccountsRounded';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import DesignServicesRounded from '@mui/icons-material/DesignServicesRounded';
import { useIsOwner, useMe, useSignOut } from '../auth';
import { SearchDialog, useSearchShortcut } from '../components/Search';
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
  ListItemIcon, ListItemText, Paper, Stack, Toolbar, Tooltip, Typography, useMediaQuery, useTheme,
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
const MINI = 76;
const NAV_BG = 'linear-gradient(180deg, #0f6b4f 0%, #0b5a42 55%, #0a4d39 100%)';
const ON_DARK = 'rgba(255,255,255,.82)';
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

function Brand({ compact, light, iconOnly }: { compact?: boolean; light?: boolean; iconOnly?: boolean }) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1.25} alignItems="center" component={RouterLink} to="/" sx={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
      <Avatar variant="rounded" sx={{ bgcolor: light ? '#fff' : 'primary.main', color: light ? 'primary.main' : '#fff', width: 38, height: 38, borderRadius: 2.5 }}>
        <CurrencyRupeeRounded />
      </Avatar>
      {!iconOnly && (
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={800} fontSize={18} lineHeight={1.1} noWrap>{t('appName')}</Typography>
          {!compact && <Typography variant="caption" lineHeight={1.1} noWrap sx={{ color: light ? 'rgba(255,255,255,.7)' : 'text.secondary', display: 'block' }}>{t('appTagline')}</Typography>}
        </Box>
      )}
    </Stack>
  );
}

function LangToggle({ light, iconOnly }: { light?: boolean; iconOnly?: boolean }) {
  const { i18n } = useTranslation();
  const next = i18n.language === 'ta' ? 'en' : 'ta';
  const label = next === 'en' ? 'English' : 'தமிழ்';
  if (iconOnly) return (
    <Tooltip title={label} placement="right"><IconButton onClick={() => i18n.changeLanguage(next)} sx={{ color: '#fff', bgcolor: 'rgba(255,255,255,.1)' }}><TranslateRounded /></IconButton></Tooltip>
  );
  return (
    <Button variant="outlined" color="inherit" startIcon={<TranslateRounded />} onClick={() => i18n.changeLanguage(next)}
      sx={light ? { borderColor: 'rgba(255,255,255,.35)', color: '#fff', fontWeight: 700, '&:hover': { borderColor: '#fff', bgcolor: 'rgba(255,255,255,.08)' } }
        : { borderColor: 'divider', bgcolor: 'background.paper', fontWeight: 700 }}>
      {label}
    </Button>
  );
}

function UserBox({ mini }: { mini?: boolean }) {
  const { t } = useTranslation();
  const me = useMe();
  const signOut = useSignOut();
  if (mini) return (
    <Stack alignItems="center" spacing={1} sx={{ mb: 1 }}>
      <Tooltip title={`${me.name} · ${t(me.role)}`} placement="right"><Avatar sx={{ width: 36, height: 36, bgcolor: '#fff', color: 'primary.main', fontWeight: 700, fontSize: 14 }}>
        {me.name.split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('')}</Avatar></Tooltip>
      <Tooltip title={t('signOut')} placement="right"><IconButton size="small" onClick={() => void signOut()} sx={{ color: ON_DARK }}><LogoutRounded fontSize="small" /></IconButton></Tooltip>
    </Stack>
  );
  return (
    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ px: 1, py: 1, mb: 1, borderRadius: 2, bgcolor: 'rgba(255,255,255,.1)' }}>
      <Avatar sx={{ width: 34, height: 34, bgcolor: '#fff', color: 'primary.main', fontWeight: 700, fontSize: 13 }}>
        {me.name.split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('')}</Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography fontWeight={700} noWrap>{me.name}</Typography>
        <Typography variant="caption" sx={{ color: 'rgba(255,255,255,.7)' }}>{t(me.role)}</Typography>
      </Box>
      <Tooltip title={t('signOut')}><IconButton size="small" onClick={() => void signOut()} sx={{ color: ON_DARK }}><LogoutRounded fontSize="small" /></IconButton></Tooltip>
    </Stack>
  );
}

/** Open / folded side menu, remembered between visits. Ctrl+B toggles it. */
function useNavFolded() {
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem('nav-folded') === '1'; } catch { return false; } });
  const toggle = useCallback(() => setFolded(v => {
    try { localStorage.setItem('nav-folded', v ? '0' : '1'); } catch { /* private mode */ }
    return !v;
  }), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); toggle(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [toggle]);
  return [folded, toggle] as const;
}

function SideNav({ nav, active, openSearch }: { nav: ReturnType<typeof useNav>; active: string; openSearch: () => void }) {
  const { t } = useTranslation();
  const [folded, toggle] = useNavFolded();
  const width = folded ? MINI : DRAWER;
  const item = {
    color: ON_DARK, borderRadius: 2.5, minHeight: 44, position: 'relative' as const,
    '& .MuiListItemIcon-root': { color: 'inherit' },
    '&:hover': { bgcolor: 'rgba(255,255,255,.08)', color: '#fff' },
    '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'rgba(255,255,255,.18)', color: '#fff' },
    '&.Mui-selected::before': { content: '""', position: 'absolute', left: -12, top: 10, bottom: 10, width: 4, borderRadius: 2, bgcolor: '#fff' },
  };
  return (
    <Drawer variant="permanent" className="no-print"
      sx={{
        width, flexShrink: 0, transition: 'width .2s ease',
        '& .MuiDrawer-paper': {
          width, boxSizing: 'border-box', border: 0, px: folded ? 1.25 : 1.5, py: 2, overflowX: 'hidden', transition: 'width .2s ease, padding .2s ease',
          background: NAV_BG, color: '#fff',
        },
      }}>
      <Stack direction={folded ? 'column' : 'row'} alignItems="center" spacing={1} sx={{ px: folded ? 0 : 1, mb: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}><Brand light iconOnly={folded} /></Box>
        <Tooltip title={`${folded ? t('showMenu') : t('hideMenu')} (Ctrl+B)`} placement="right">
          <IconButton onClick={toggle} sx={{ color: ON_DARK, '&:hover': { color: '#fff', bgcolor: 'rgba(255,255,255,.1)' } }}>
            {folded ? <MenuRounded /> : <MenuOpenRounded />}
          </IconButton>
        </Tooltip>
      </Stack>

      {folded ? (
        <Tooltip title={`${t('searchShort')} (Ctrl+K)`} placement="right">
          <IconButton onClick={openSearch} sx={{ alignSelf: 'center', mb: 1.5, color: '#fff', bgcolor: 'rgba(255,255,255,.12)', '&:hover': { bgcolor: 'rgba(255,255,255,.2)' } }}><SearchRounded /></IconButton>
        </Tooltip>
      ) : (
        <Button onClick={openSearch} startIcon={<SearchRounded />}
          sx={{ justifyContent: 'flex-start', mb: 1.5, mx: 0.5, color: ON_DARK, fontWeight: 500, bgcolor: 'rgba(255,255,255,.12)', '&:hover': { bgcolor: 'rgba(255,255,255,.18)' } }}>
          <Box component="span" sx={{ flex: 1, textAlign: 'left' }}>{t('searchShort')}</Box>
          <Box component="span" sx={{ fontSize: 12, px: 0.75, borderRadius: 1, bgcolor: 'rgba(255,255,255,.15)' }}>Ctrl K</Box>
        </Button>
      )}

      <List sx={{
        display: 'grid', gap: 0.25, overflowY: 'auto', overflowX: 'hidden', mx: -0.5, px: 1.5,
        scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,.3) transparent',
      }}>
        {nav.map(n => {
          const on = active === n.to;
          const link = (
            <ListItemButton key={n.to} component={RouterLink} to={n.to} selected={on}
              sx={{ ...item, py: 0.75, justifyContent: folded ? 'center' : 'flex-start', px: folded ? 0 : 1.5 }}>
              <ListItemIcon sx={{ minWidth: folded ? 0 : 38 }}>{n.icon}</ListItemIcon>
              {!folded && <ListItemText primary={t(n.key)} primaryTypographyProps={{ fontWeight: on ? 700 : 500, noWrap: true }} />}
            </ListItemButton>
          );
          return folded ? <Tooltip key={n.to} title={t(n.key)} placement="right">{link}</Tooltip> : link;
        })}
      </List>

      <Box sx={{ mt: 'auto', pt: 1.5 }}>
        <UserBox mini={folded} />
        <Box sx={{ px: folded ? 0 : 1, display: 'flex', justifyContent: folded ? 'center' : 'flex-start' }}>
          <LangToggle light iconOnly={folded} />
        </Box>
      </Box>
    </Drawer>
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
      {desktop && <SideNav nav={nav} active={active} openSearch={openSearch} />}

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
