import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, List, ListItemButton, MenuItem,
  Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography, alpha,
} from '@mui/material';
import ManageAccountsRounded from '@mui/icons-material/ManageAccountsRounded';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import AdminPanelSettingsRounded from '@mui/icons-material/AdminPanelSettingsRounded';
import BadgeRounded from '@mui/icons-material/BadgeRounded';
import type { Activity, User } from '@kanakku/shared';
import { useActivity, useSave, useUsers } from '../api';
import { useMe } from '../auth';
import { ChoiceGroup, EmptyState, FieldLabel, IconBadge, PageHeader, PersonAvatar, QueryState, useToast } from '../components/ui';
import { PeriodPicker, usePeriod } from '../components/period';
import { useLabels } from '../components/lists';
import { tone } from '../theme';

function UserDialog({ user, onClose }: { user: User | 'new' | null; onClose: () => void }) {
  const { t } = useLabels();
  const toast = useToast();
  const save = useSave();
  const isNew = user === 'new';
  const u = isNew || !user ? null : user;
  const [f, setF] = useState({ name: u?.name || '', role: u?.role || 'staff', pin: '', active: u ? !!u.active : true });
  const [prev, setPrev] = useState<typeof user>(null);
  if (user !== prev) { setPrev(user); setF({ name: u?.name || '', role: u?.role || 'staff', pin: '', active: u ? !!u.active : true }); }
  const submit = () => save.mutate({ path: isNew ? '/users' : `/users/${u!.id}`, method: isNew ? 'POST' : 'PUT', body: f }, {
    onSuccess: () => { toast(t('saved')); onClose(); },
    onError: e => toast(e.message, 'error'),
  });
  return (
    <Dialog open={!!user} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{isNew ? t('addUser') : u?.name}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2.5, pt: '8px !important' }}>
        <TextField label={t('name')} required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        <Box>
          <FieldLabel>{t('role')}</FieldLabel>
          <ChoiceGroup value={f.role} onChange={r => setF({ ...f, role: r })} options={[
            { value: 'staff', label: t('staff'), icon: <BadgeRounded fontSize="small" /> },
            { value: 'owner', label: t('owner'), icon: <AdminPanelSettingsRounded fontSize="small" /> },
          ]} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{f.role === 'owner' ? t('roleOwnerHelp') : t('roleStaffHelp')}</Typography>
        </Box>
        <TextField label={isNew ? t('pin') : t('newPin')} required={isNew} type="password" helperText={t('pinHelp')} value={f.pin}
          onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })} inputProps={{ inputMode: 'numeric', autoComplete: 'new-password' }} />
        {!isNew && <FormControlLabel control={<Switch checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} />} label={t('activeUser')} />}
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}>
        <Button onClick={onClose}>{t('cancel')}</Button>
        <Button variant="contained" onClick={submit} disabled={save.isPending || !f.name.trim() || (isNew && f.pin.length < 4) || (!!f.pin && f.pin.length < 4)}>{t('save')}</Button>
      </DialogActions>
    </Dialog>
  );
}

export function UsersPage() {
  const { t } = useLabels();
  const me = useMe();
  const users = useUsers();
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  return (
    <>
      <PageHeader title={t('users')} icon={<IconBadge color={tone.load} size={48}><ManageAccountsRounded /></IconBadge>}
        actions={<>
          <Button variant="outlined" startIcon={<HistoryRounded />} component={RouterLink} to="/activity">{t('activity')}</Button>
          <Button variant="contained" startIcon={<PersonAddAlt1Rounded />} onClick={() => setEditing('new')}>{t('addUser')}</Button>
        </>} />
      <Alert severity="info" sx={{ mb: 2 }}>{t('roleStaffHelp')}</Alert>
      <QueryState q={users}>{() => (
        <Card><List disablePadding>{users.data!.map((u, i) => (
          <Box key={u.id}>{i > 0 && <Divider component="li" />}
            <ListItemButton onClick={() => setEditing(u)} sx={{ px: 2, py: 1.5, gap: 2, borderRadius: 0, opacity: u.active ? 1 : 0.55 }}>
              <PersonAvatar name={u.name} />
              <Box sx={{ flex: 1 }}>
                <Typography fontWeight={600}>{u.name}{u.id === me.id && <Typography component="span" color="text.secondary"> · {t('you')}</Typography>}</Typography>
                <Typography variant="body2" color="text.secondary">{u.active ? t(u.role) : t('disabled')}</Typography>
              </Box>
              <Chip size="small" icon={u.role === 'owner' ? <AdminPanelSettingsRounded /> : <BadgeRounded />} label={t(u.role)}
                sx={{ bgcolor: alpha(u.role === 'owner' ? tone.bill : tone.load, 0.1), color: u.role === 'owner' ? tone.bill : tone.load, '& .MuiChip-icon': { color: 'inherit' } }} />
            </ListItemButton>
          </Box>
        ))}</List></Card>
      )}</QueryState>
      <UserDialog user={editing} onClose={() => setEditing(null)} />
    </>
  );
}

// ---------- Activity log ----------
const ENTITY_LINK: Record<string, string> = { entries: 'entries', parties: 'people', bills: 'bills', purchases: 'purchases', loads: 'loads', loans: 'loans' };
const ACTION_TONE: Record<string, string> = { create: tone.received, update: tone.load, delete: tone.late, login_failed: tone.late };

function ActivityRow({ a }: { a: Activity }) {
  const { t } = useLabels();
  const [open, setOpen] = useState(false);
  const c = ACTION_TONE[a.action] || '#6b7280';
  const link = a.entity && a.entity_id && a.action !== 'delete' && ENTITY_LINK[a.entity] ? `/${ENTITY_LINK[a.entity]}/${a.entity_id}` : null;
  const what = `${a.entity ? t('e_' + a.entity, { defaultValue: a.entity }) : ''}${a.entity_id ? ' #' + a.entity_id : ''}`;
  return (
    <>
      <TableRow hover onClick={() => a.detail && setOpen(!open)} sx={{ cursor: a.detail ? 'pointer' : 'default' }}>
        <TableCell sx={{ whiteSpace: 'nowrap' }}>{a.at.slice(0, 16).replace('T', ' ')}</TableCell>
        <TableCell>{a.user_name || '—'}</TableCell>
        <TableCell><Chip size="small" label={t('a_' + a.action, { defaultValue: a.action })} sx={{ bgcolor: alpha(c, 0.1), color: c }} /></TableCell>
        <TableCell>{link ? <RouterLink to={link} onClick={e => e.stopPropagation()}>{what}</RouterLink> : what}</TableCell>
      </TableRow>
      {open && a.detail && (
        <TableRow><TableCell colSpan={4} sx={{ bgcolor: '#f8faf9' }}>
          <Box component="pre" sx={{ m: 0, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{pretty(a.detail)}</Box>
        </TableCell></TableRow>
      )}
    </>
  );
}
const pretty = (s: string) => { try { return JSON.stringify(JSON.parse(s), null, 2); } catch { return s; } };

export function ActivityPage() {
  const { t } = useLabels();
  const users = useUsers();
  const [user, setUser] = useState('');
  const p = usePeriod('thisWeek');
  const q = useActivity({ user: user || undefined, from: p.from, to: p.to });
  return (
    <>
      <PageHeader back title={t('activity')} icon={<IconBadge color="#6b7280" size={48}><HistoryRounded /></IconBadge>} />
      <Stack spacing={2} sx={{ mb: 2 }}>
        <TextField select label={t('who')} value={user} onChange={e => setUser(e.target.value)} sx={{ maxWidth: 280 }}>
          <MenuItem value="">{t('allUsers')}</MenuItem>
          {users.data?.map(u => <MenuItem key={u.id} value={String(u.id)}>{u.name}</MenuItem>)}
        </TextField>
        <PeriodPicker p={p} presets={['today', 'thisWeek', 'thisMonth', 'lastMonth']} />
      </Stack>
      <QueryState q={q}>{() => q.data!.length ? (
        <Card><TableContainer><Table size="small">
          <TableHead><TableRow><TableCell>{t('when')}</TableCell><TableCell>{t('who')}</TableCell><TableCell>{t('what')}</TableCell><TableCell>{t('detail')}</TableCell></TableRow></TableHead>
          <TableBody>{q.data!.map(a => <ActivityRow key={a.id} a={a} />)}</TableBody>
        </Table></TableContainer></Card>
      ) : <EmptyState />}</QueryState>
    </>
  );
}
