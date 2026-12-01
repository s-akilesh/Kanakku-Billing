import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert, Avatar, Box, Button, Card, CardActionArea, CardContent, CircularProgress, Grid2 as Grid, IconButton, Stack, TextField, Typography,
} from '@mui/material';
import BackspaceRounded from '@mui/icons-material/BackspaceRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import CurrencyRupeeRounded from '@mui/icons-material/CurrencyRupeeRounded';
import TranslateRounded from '@mui/icons-material/TranslateRounded';
import type { SessionUser } from '@kanakku/shared';
import { api, useAuthStatus } from './api';
import { PersonAvatar } from './components/ui';

const MeCtx = createContext<SessionUser | null>(null);
/** The signed-in user (always set inside the app). */
export const useMe = () => useContext(MeCtx)!;
export const useIsOwner = () => useMe()?.role === 'owner';

export function useSignOut() {
  const qc = useQueryClient();
  return async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    // Drop everyone else's data but keep the sign-in query alive so the screen switches to sign-in.
    qc.removeQueries({ predicate: q => q.queryKey[0] !== 'auth' });
    await qc.refetchQueries({ queryKey: ['auth'] });
  };
}

/** Shows setup / sign-in until someone is signed in, then the app. */
export function AuthGate({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const status = useAuthStatus();
  useEffect(() => {
    const onOut = () => { qc.removeQueries({ predicate: q => q.queryKey[0] !== 'auth' }); qc.invalidateQueries({ queryKey: ['auth'] }); };
    window.addEventListener('kanakku:signed-out', onOut);
    return () => window.removeEventListener('kanakku:signed-out', onOut);
  }, [qc]);

  if (status.isLoading) return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;
  if (status.error || !status.data) return <Box sx={{ p: 4 }}><Alert severity="error">{(status.error as Error)?.message || 'Cannot reach the server'}</Alert></Box>;
  if (status.data.setup_needed) return <Shell><SetupCard /></Shell>;
  if (!status.data.user) return <Shell><LoginCard users={status.data.users} /></Shell>;
  return <MeCtx.Provider value={status.data.user}>{children}</MeCtx.Provider>;
}

function Shell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, background: 'linear-gradient(160deg, #e8f3ee 0%, #f4f6f5 60%)' }}>
      <Box sx={{ width: '100%', maxWidth: 440 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 3 }}>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Avatar variant="rounded" sx={{ bgcolor: 'primary.main', width: 44, height: 44, borderRadius: 3 }}><CurrencyRupeeRounded /></Avatar>
            <Box><Typography fontWeight={800} fontSize={22} lineHeight={1.1}>{t('appName')}</Typography>
              <Typography variant="body2" color="text.secondary">{t('appTagline')}</Typography></Box>
          </Stack>
          <Button variant="outlined" color="inherit" startIcon={<TranslateRounded />} sx={{ borderColor: 'divider', bgcolor: 'background.paper' }}
            onClick={() => i18n.changeLanguage(i18n.language === 'ta' ? 'en' : 'ta')}>{i18n.language === 'ta' ? 'English' : 'தமிழ்'}</Button>
        </Stack>
        <Card sx={{ boxShadow: '0 12px 40px rgba(15,107,79,.10)' }}><CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>{children}</CardContent></Card>
      </Box>
    </Box>
  );
}

/** Big number pad: easy to tap, no keyboard needed. Typing on a keyboard also works. */
function PinPad({ value, onChange, onDone, disabled }: { value: string; onChange: (v: string) => void; onDone: (pin: string) => void; disabled?: boolean }) {
  // Keep the latest PIN in a ref so fast typing (several keys before React re-renders) never drops digits.
  const cur = useRef(value);
  cur.current = value;
  useEffect(() => {
    const set = (v: string) => { cur.current = v; onChange(v); };
    const key = (e: KeyboardEvent) => {
      if (disabled) return;
      const v = cur.current;
      if (/^\d$/.test(e.key) && v.length < 6) set(v + e.key);
      else if (e.key === 'Backspace') set(v.slice(0, -1));
      else if (e.key === 'Enter' && v.length >= 4) onDone(v);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onChange, onDone, disabled]);
  const press = (d: string) => value.length < 6 && onChange(value + d);
  return (
    <Box>
      <Stack direction="row" spacing={1.5} justifyContent="center" sx={{ my: 2.5 }}>
        {Array.from({ length: Math.max(4, value.length) }).map((_, i) => (
          <Box key={i} sx={{ width: 16, height: 16, borderRadius: '50%', border: 2, borderColor: 'primary.main', bgcolor: i < value.length ? 'primary.main' : 'transparent' }} />
        ))}
      </Stack>
      <Grid container spacing={1.25}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
          <Grid key={d} size={4}><Button fullWidth variant="outlined" disabled={disabled} onClick={() => press(d)} sx={{ height: 60, fontSize: 24, fontWeight: 700, borderColor: 'divider', color: 'text.primary' }}>{d}</Button></Grid>
        ))}
        <Grid size={4}><IconButton disabled={disabled} onClick={() => onChange(value.slice(0, -1))} sx={{ width: '100%', height: 60, borderRadius: 2.5 }}><BackspaceRounded /></IconButton></Grid>
        <Grid size={4}><Button fullWidth variant="outlined" disabled={disabled} onClick={() => press('0')} sx={{ height: 60, fontSize: 24, fontWeight: 700, borderColor: 'divider', color: 'text.primary' }}>0</Button></Grid>
        <Grid size={4}><Button fullWidth variant="contained" disabled={disabled || value.length < 4} onClick={() => onDone(value)} sx={{ height: 60, fontSize: 18 }}>OK</Button></Grid>
      </Grid>
    </Box>
  );
}

function LoginCard({ users }: { users: { id: number; name: string; role: string }[] }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [user, setUser] = useState<{ id: number; name: string } | null>(users.length === 1 ? users[0] : null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (code = pin) => {
    if (!user || busy) return;
    setBusy(true); setError('');
    try { await api('/auth/login', { method: 'POST', body: { user_id: user.id, pin: code } }); await qc.invalidateQueries({ queryKey: ['auth'] }); }
    catch (e) { setError((e as Error).message); setPin(''); }
    finally { setBusy(false); }
  };

  if (!user) return (
    <>
      <Typography variant="h6" sx={{ mb: 2 }}>{t('whoAreYou')}</Typography>
      <Grid container spacing={1.5}>
        {users.map(u => (
          <Grid key={u.id} size={6}>
            <Card variant="outlined"><CardActionArea onClick={() => setUser(u)} sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <PersonAvatar name={u.name} size={52} />
              <Typography fontWeight={700} noWrap sx={{ maxWidth: '100%' }}>{u.name}</Typography>
              <Typography variant="caption" color="text.secondary">{t(u.role)}</Typography>
            </CardActionArea></Card>
          </Grid>
        ))}
      </Grid>
    </>
  );
  return (
    <>
      <Stack direction="row" spacing={1.5} alignItems="center">
        {users.length > 1 && <IconButton onClick={() => { setUser(null); setPin(''); setError(''); }}><ArrowBackRounded /></IconButton>}
        <PersonAvatar name={user.name} size={44} />
        <Box><Typography fontWeight={700} fontSize={18}>{user.name}</Typography>
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: 'text.secondary' }}><LockRounded sx={{ fontSize: 16 }} /><Typography variant="body2">{t('enterPin')}</Typography></Stack></Box>
      </Stack>
      {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      <PinPad value={pin} onChange={setPin} onDone={submit} disabled={busy} />
    </>
  );
}

function SetupCard() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [f, setF] = useState({ name: '', pin: '', pin2: '' });
  const [error, setError] = useState('');
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (f.pin !== f.pin2) return setError(t('pinsDiffer'));
    try { await api('/auth/setup', { method: 'POST', body: { name: f.name, pin: f.pin } }); await qc.invalidateQueries({ queryKey: ['auth'] }); }
    catch (e) { setError((e as Error).message); }
  };
  return (
    <Box component="form" onSubmit={submit} sx={{ display: 'grid', gap: 2 }}>
      <Typography variant="h6">{t('welcome')}</Typography>
      <Typography color="text.secondary">{t('setupHelp')}</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <TextField label={t('yourName')} required autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
      <TextField label={t('pin')} required type="password" helperText={t('pinHelp')} value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
        inputProps={{ inputMode: 'numeric', autoComplete: 'new-password' }} />
      <TextField label={t('confirmPin')} required type="password" value={f.pin2} onChange={e => setF({ ...f, pin2: e.target.value.replace(/\D/g, '').slice(0, 6) })}
        inputProps={{ inputMode: 'numeric', autoComplete: 'new-password' }} />
      <Button type="submit" variant="contained" size="large" disabled={!f.name.trim() || f.pin.length < 4}>{t('createOwner')}</Button>
    </Box>
  );
}
