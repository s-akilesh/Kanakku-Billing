import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AppBar, Avatar, Badge, BottomNavigation, BottomNavigationAction, Box, Breadcrumbs, Button, Divider, Drawer, IconButton, List,
  ListItemButton, ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem, Paper, Stack, Toolbar, Tooltip, Typography,
  useMediaQuery, useTheme,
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
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import MenuBookRounded from '@mui/icons-material/MenuBookRounded';
import AssessmentRounded from '@mui/icons-material/AssessmentRounded';
import ShowChartRounded from '@mui/icons-material/ShowChartRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import ManageAccountsRounded from '@mui/icons-material/ManageAccountsRounded';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import DesignServicesRounded from '@mui/icons-material/DesignServicesRounded';
import MenuRounded from '@mui/icons-material/MenuRounded';
import MenuOpenRounded from '@mui/icons-material/MenuOpenRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import NotificationsNoneRounded from '@mui/icons-material/NotificationsNoneRounded';
import HomeRounded from '@mui/icons-material/HomeRounded';
import NavigateNextRounded from '@mui/icons-material/NavigateNextRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import LocalGasStationRounded from '@mui/icons-material/LocalGasStationRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import { formatMoney } from '@kanakku/shared';
import { useIsOwner, useMe, useSignOut } from '../auth';
import { SearchDialog, useSearchShortcut } from '../components/Search';
import { useDues, useLoans, usePayables } from '../api';
import { tone } from '../theme';

const DRAWER = 256;
const MINI = 76;
const TOPBAR = 64;
const NAV_BG = 'linear-gradient(180deg, #0f6b4f 0%, #0b5a42 55%, #0a4d39 100%)';
const ON_DARK = 'rgba(255,255,255,.82)';

type NavItem = { to: string; key: string; icon: JSX.Element; owner?: boolean };
const NAV: NavItem[] = [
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
/** Side menu sections, like any business system: what you look at, trade, money, people, insight, admin. */
const GROUPS: { key: string; items: string[] }[] = [
  { key: 'navOverview', items: ['/', '/dues'] },
  { key: 'navTrading', items: ['/loads', '/purchases', '/bills', '/rates'] },
  { key: 'navMoney', items: ['/loans', '/books', '/entries'] },
  { key: 'navContacts', items: ['/people'] },
  { key: 'navInsights', items: ['/reports'] },
  { key: 'navAdmin', items: ['/templates', '/users', '/activity', '/settings'] },
];
const MOBILE_TABS = ['/', '/dues', '/people', '/loads', '/bills'];
const useNav = () => { const owner = useIsOwner(); return NAV.filter(n => owner || !n.owner); };

const activeKey = (path: string) => {
  if (path === '/') return '/';
  const seg = path.split('/')[1];
  return seg === 'new' ? '/entries' : NAV.find(n => n.to === '/' + seg)?.to || '/';
};

const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('');

// ---------- Small shared pieces ----------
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

function LangToggle({ iconOnly }: { iconOnly?: boolean }) {
  const { i18n } = useTranslation();
  const next = i18n.language === 'ta' ? 'en' : 'ta';
  const label = next === 'en' ? 'English' : 'தமிழ்';
  if (iconOnly) return <Tooltip title={label}><IconButton onClick={() => i18n.changeLanguage(next)}><TranslateRounded /></IconButton></Tooltip>;
  return (
    <Button variant="outlined" color="inherit" startIcon={<TranslateRounded />} onClick={() => i18n.changeLanguage(next)}
      sx={{ borderColor: 'divider', bgcolor: 'background.paper', fontWeight: 700, whiteSpace: 'nowrap' }}>{label}</Button>
  );
}

// ---------- Top bar menus ----------
const NEW_ITEMS = [
  { to: '/purchases/new', key: 'buy', icon: <ShoppingBasketRounded />, color: tone.spent },
  { to: '/bills/new', key: 'makeBill', icon: <ReceiptLongRounded />, color: tone.bill },
  { to: '/new/given', key: 'gave', icon: <PaymentsRounded />, color: tone.given },
  { to: '/new/received', key: 'got', icon: <SavingsRounded />, color: tone.received },
  { to: '/new/spent', key: 'spent', icon: <LocalGasStationRounded />, color: '#b45309' },
  { to: '/loads/new', key: 'newLoad', icon: <LocalShippingRounded />, color: tone.load },
  { to: '/loans/new', key: 'newLoan', icon: <AccountBalanceRounded />, color: '#0f5f8a', owner: true },
];

function NewMenu() {
  const { t } = useTranslation();
  const owner = useIsOwner();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Button variant="contained" startIcon={<AddRounded />} endIcon={<KeyboardArrowDownRounded />} onClick={e => setAnchor(e.currentTarget)} sx={{ whiteSpace: 'nowrap' }}>
        {t('newMenu')}
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { mt: 1, minWidth: 240 } } }}>
        {NEW_ITEMS.filter(i => owner || !i.owner).map(i => (
          <MenuItem key={i.to} component={RouterLink} to={i.to} onClick={() => setAnchor(null)} sx={{ py: 1.1 }}>
            <ListItemIcon sx={{ color: i.color }}>{i.icon}</ListItemIcon>{t(i.key)}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

/** Things that need attention now: late money to collect, late farmer bills, loans due. */
function useAlerts() {
  const owner = useIsOwner();
  const dues = useDues({ late: true });
  const pay = usePayables({ late: true });
  const loans = useLoans(true);
  const items = [
    ...(dues.data || []).map(d => ({ key: `d${d.kind}${d.id}`, to: `/${d.kind === 'bill' ? 'bills' : 'entries'}/${d.id}`, tone: tone.late, kind: 'collect' as const, name: d.party_name || '', amount: d.pending, days: d.days_late })),
    ...(pay.data || []).map(d => ({ key: `p${d.id}`, to: `/purchases/${d.id}`, tone: tone.spent, kind: 'pay' as const, name: d.party_name || '', amount: d.pending, days: d.days_late })),
    ...(owner ? (loans.data || []).filter(l => l.overdue || l.due_soon).map(l => ({ key: `l${l.id}`, to: `/loans/${l.id}`, tone: '#0f5f8a', kind: 'loan' as const, name: l.party_name, amount: l.calc.total_due, days: 0 })) : []),
  ];
  return items.sort((a, b) => b.days - a.days);
}

function AlertsMenu() {
  const { t } = useTranslation();
  const alerts = useAlerts();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Tooltip title={t('notifications')}>
        <IconButton onClick={e => setAnchor(e.currentTarget)}>
          <Badge badgeContent={alerts.length} color="error" max={99}><NotificationsNoneRounded /></Badge>
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { mt: 1, width: 360, maxHeight: 460 } } }}>
        <Box sx={{ px: 2, py: 1.25 }}><Typography fontWeight={700}>{t('notifications')}</Typography></Box>
        <Divider />
        {!alerts.length && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ px: 2, py: 2, color: 'text.secondary' }}>
            <CheckCircleRounded sx={{ color: tone.received }} /><Typography>{t('noNotifications')}</Typography>
          </Stack>
        )}
        {alerts.slice(0, 30).map(a => (
          <MenuItem key={a.key} component={RouterLink} to={a.to} onClick={() => setAnchor(null)} sx={{ py: 1.25, gap: 1.5, alignItems: 'flex-start', whiteSpace: 'normal' }}>
            <Box sx={{ mt: 0.5, width: 8, height: 8, borderRadius: '50%', bgcolor: a.tone, flexShrink: 0 }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography fontWeight={600} noWrap>{a.name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {t(a.kind === 'collect' ? 'alertCollect' : a.kind === 'pay' ? 'alertPay' : 'alertLoan')}
                {a.days ? ` · ${t('daysLate', { n: a.days })}` : ''}
              </Typography>
            </Box>
            <Typography fontWeight={700} sx={{ color: a.tone, whiteSpace: 'nowrap' }}>{formatMoney(a.amount)}</Typography>
          </MenuItem>
        ))}
        {alerts.length > 0 && <Divider />}
        {alerts.length > 0 && (
          <Box sx={{ px: 1, py: 0.5, display: 'flex', justifyContent: 'flex-end' }}>
            <Button size="small" component={RouterLink} to="/dues?late=1" onClick={() => setAnchor(null)} startIcon={<ScheduleRounded />}>{t('dues')}</Button>
          </Box>
        )}
      </Menu>
    </>
  );
}

function AccountMenu() {
  const { t } = useTranslation();
  const me = useMe();
  const owner = useIsOwner();
  const signOut = useSignOut();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const go = (to: string, key: string, icon: JSX.Element) => (
    <MenuItem component={RouterLink} to={to} onClick={() => setAnchor(null)} sx={{ py: 1.1 }}><ListItemIcon>{icon}</ListItemIcon>{t(key)}</MenuItem>
  );
  return (
    <>
      <Button onClick={e => setAnchor(e.currentTarget)} color="inherit" endIcon={<KeyboardArrowDownRounded />} sx={{ pl: 0.75, pr: 1.25, gap: 0.5, borderRadius: 6 }}>
        <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: 13, fontWeight: 700 }}>{initialsOf(me.name)}</Avatar>
        <Box sx={{ textAlign: 'left', display: { md: 'none', lg: 'block' }, ml: 0.5 }}>
          <Typography fontWeight={700} fontSize={14} lineHeight={1.2} noWrap sx={{ maxWidth: 140 }}>{me.name}</Typography>
          <Typography variant="caption" color="text.secondary" lineHeight={1.1}>{t(me.role)}</Typography>
        </Box>
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { mt: 1, minWidth: 240 } } }}>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ px: 2, py: 1.5 }}>
          <Avatar sx={{ bgcolor: 'primary.main', fontWeight: 700 }}>{initialsOf(me.name)}</Avatar>
          <Box><Typography fontWeight={700}>{me.name}</Typography><Typography variant="body2" color="text.secondary">{t(me.role)}</Typography></Box>
        </Stack>
        <Divider />
        {owner && go('/settings', 'settings', <SettingsRounded />)}
        {owner && go('/users', 'users', <ManageAccountsRounded />)}
        {owner && go('/activity', 'activity', <HistoryRounded />)}
        {owner && <Divider />}
        <MenuItem onClick={() => { setAnchor(null); void signOut(); }} sx={{ py: 1.1, color: 'error.main' }}>
          <ListItemIcon sx={{ color: 'inherit' }}><LogoutRounded /></ListItemIcon>{t('signOut')}
        </MenuItem>
      </Menu>
    </>
  );
}

/** Home › Section › Page, worked out from the address. */
function PageTrail() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const parts = pathname.split('/').filter(Boolean);
  const crumbs: { label: string; to?: string }[] = [];
  if (parts[0] === 'new') {
    crumbs.push({ label: t('entries'), to: '/entries' }, { label: t(`${parts[1]}Title`, { defaultValue: t('bc_new') }) });
  } else if (parts.length) {
    const section = NAV.find(n => n.to === '/' + parts[0]);
    crumbs.push({ label: section ? t(section.key) : parts[0], to: parts.length > 1 ? '/' + parts[0] : undefined });
    if (parts[1] === 'new') crumbs.push({ label: t('bc_new') });
    else if (parts[1]) {
      crumbs.push({ label: t('bc_details'), to: parts[2] ? `/${parts[0]}/${parts[1]}` : undefined });
      if (parts[2] === 'edit') crumbs.push({ label: t('bc_edit') });
    }
  }
  return (
    <Breadcrumbs separator={<NavigateNextRounded fontSize="small" />} sx={{ minWidth: 0, '& ol': { flexWrap: 'nowrap' } }}>
      <Box component={RouterLink} to="/" sx={{ display: 'flex', alignItems: 'center', color: crumbs.length ? 'text.secondary' : 'text.primary', textDecoration: 'none', '&:hover': { color: 'primary.main' } }}>
        <HomeRounded fontSize="small" sx={{ mr: 0.5 }} />{!crumbs.length && <Typography fontWeight={700}>{t('home')}</Typography>}
      </Box>
      {crumbs.map((c, i) => c.to
        ? <Typography key={i} component={RouterLink} to={c.to} color="text.secondary" noWrap sx={{ textDecoration: 'none', '&:hover': { color: 'primary.main' } }}>{c.label}</Typography>
        : <Typography key={i} fontWeight={700} color="text.primary" noWrap>{c.label}</Typography>)}
    </Breadcrumbs>
  );
}

function TopBar({ openSearch }: { openSearch: () => void }) {
  const { t } = useTranslation();
  return (
    <AppBar position="sticky" color="inherit" elevation={0} className="no-print"
      sx={{ height: TOPBAR, justifyContent: 'center', borderBottom: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,.94)', backdropFilter: 'blur(8px)' }}>
      <Toolbar sx={{ gap: 1.5, px: { md: 3 }, minHeight: `${TOPBAR}px !important` }}>
        <Box sx={{ flex: 1, minWidth: 0 }}><PageTrail /></Box>
        <Button onClick={openSearch} color="inherit" startIcon={<SearchRounded />}
          sx={{ width: { md: 220, lg: 300 }, justifyContent: 'flex-start', color: 'text.secondary', fontWeight: 400, border: 1, borderColor: 'divider', bgcolor: '#f6f8f7', '&:hover': { bgcolor: '#eef2f0' } }}>
          <Box component="span" sx={{ flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t('searchAll')}</Box>
          <Box component="span" sx={{ fontSize: 12, px: 0.75, borderRadius: 1, bgcolor: '#e6ebe8', ml: 1 }}>Ctrl K</Box>
        </Button>
        <NewMenu />
        <AlertsMenu />
        <LangToggle iconOnly />
        <Divider orientation="vertical" flexItem sx={{ my: 1.5 }} />
        <AccountMenu />
      </Toolbar>
    </AppBar>
  );
}

// ---------- Side menu ----------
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

function SideNav({ nav, active }: { nav: NavItem[]; active: string }) {
  const { t } = useTranslation();
  const [folded, toggle] = useNavFolded();
  const width = folded ? MINI : DRAWER;
  const allowed = new Set(nav.map(n => n.to));
  const item = {
    color: ON_DARK, borderRadius: 2.5, minHeight: 42, position: 'relative' as const,
    '& .MuiListItemIcon-root': { color: 'inherit' },
    '&:hover': { bgcolor: 'rgba(255,255,255,.08)', color: '#fff' },
    '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'rgba(255,255,255,.18)', color: '#fff' },
    '&.Mui-selected::before': { content: '""', position: 'absolute', left: -12, top: 10, bottom: 10, width: 4, borderRadius: 2, bgcolor: '#fff' },
  };
  return (
    <Drawer variant="permanent" className="no-print"
      sx={{
        width, flexShrink: 0, transition: 'width .2s ease',
        '& .MuiDrawer-paper': { width, boxSizing: 'border-box', border: 0, overflowX: 'hidden', transition: 'width .2s ease', background: NAV_BG, color: '#fff' },
      }}>
      <Box sx={{ height: TOPBAR, display: 'flex', alignItems: 'center', justifyContent: folded ? 'center' : 'flex-start', px: folded ? 0 : 2.5, borderBottom: '1px solid rgba(255,255,255,.12)', flexShrink: 0 }}>
        <Brand light iconOnly={folded} />
      </Box>

      <List sx={{
        flex: 1, overflowY: 'auto', overflowX: 'hidden', px: folded ? 1.25 : 1.5, pt: 1,
        scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,.3) transparent',
      }}>
        {GROUPS.map((g, gi) => {
          const items = g.items.filter(to => allowed.has(to)).map(to => nav.find(n => n.to === to)!);
          if (!items.length) return null;
          return (
            <Fragment key={g.key}>
              {folded
                ? gi > 0 && <Divider sx={{ my: 1, borderColor: 'rgba(255,255,255,.14)' }} />
                : <ListSubheader disableSticky sx={{ bgcolor: 'transparent', color: 'rgba(255,255,255,.55)', fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', lineHeight: '28px', mt: gi ? 1 : 0, px: 1.5 }}>
                    {t(g.key)}
                  </ListSubheader>}
              {items.map(n => {
                const on = active === n.to;
                const link = (
                  <ListItemButton key={n.to} component={RouterLink} to={n.to} selected={on}
                    sx={{ ...item, py: 0.6, mb: 0.25, justifyContent: folded ? 'center' : 'flex-start', px: folded ? 0 : 1.5 }}>
                    <ListItemIcon sx={{ minWidth: folded ? 0 : 38 }}>{n.icon}</ListItemIcon>
                    {!folded && <ListItemText primary={t(n.key)} primaryTypographyProps={{ fontWeight: on ? 700 : 500, fontSize: 14.5, noWrap: true }} />}
                  </ListItemButton>
                );
                return folded ? <Tooltip key={n.to} title={t(n.key)} placement="right">{link}</Tooltip> : link;
              })}
            </Fragment>
          );
        })}
      </List>

      <Box sx={{ borderTop: '1px solid rgba(255,255,255,.12)', p: 1.25, display: 'flex', alignItems: 'center', justifyContent: folded ? 'center' : 'space-between' }}>
        {!folded && <Typography variant="caption" sx={{ color: 'rgba(255,255,255,.55)', pl: 1 }}>{t('appName')} · v{__APP_VERSION__}</Typography>}
        <Tooltip title={`${folded ? t('showMenu') : t('hideMenu')} (Ctrl+B)`} placement="right">
          <IconButton onClick={toggle} sx={{ color: ON_DARK, '&:hover': { color: '#fff', bgcolor: 'rgba(255,255,255,.1)' } }}>
            {folded ? <MenuRounded /> : <MenuOpenRounded />}
          </IconButton>
        </Tooltip>
      </Box>
    </Drawer>
  );
}

// ---------- Phone ----------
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

// ---------- Shell ----------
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
      {desktop && <SideNav nav={nav} active={active} />}

      <Box sx={{ flex: 1, minWidth: 0 }}>
        {desktop ? <TopBar openSearch={openSearch} /> : (
          <AppBar position="sticky" color="inherit" elevation={0} className="no-print" sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'rgba(255,255,255,.92)', backdropFilter: 'blur(8px)' }}>
            <Toolbar sx={{ gap: 0.5 }}>
              <Box sx={{ flex: 1 }}><Brand compact /></Box>
              <IconButton onClick={openSearch}><SearchRounded /></IconButton>
              <AlertsMenu />
              <LangToggle iconOnly />
              <MoreMenu />
            </Toolbar>
          </AppBar>
        )}
        <Box component="main" sx={{ maxWidth: 1440, mx: 'auto', px: { xs: 2, sm: 3, md: 4 }, py: { xs: 2.5, md: 3.5 }, pb: { xs: 12, md: 6 }, '@media print': { p: 0, maxWidth: 'none' } }}>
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
