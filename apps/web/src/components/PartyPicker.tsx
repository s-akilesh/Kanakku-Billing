import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography, createFilterOptions,
} from '@mui/material';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { PARTY_ROLES, type Party, type PartyRole } from '@kanakku/shared';
import { useParties, useSave } from '../api';
import { ChoiceGroup, PersonAvatar, useToast } from './ui';

type Opt = Party | { id: -1; name: string; isNew: true };
const filter = createFilterOptions<Opt>({ stringify: o => `${o.name} ${'phone' in o ? o.phone ?? '' : ''} ${'place' in o ? o.place ?? '' : ''}` });

/** Search people by name / phone / place, or add a new person on the spot. */
export function PartyPicker({ value, onChange, role, label, error }: {
  value: number | null; onChange: (id: number | null) => void; role?: PartyRole; label?: string; error?: boolean;
}) {
  const { t } = useTranslation();
  const parties = useParties();
  const [adding, setAdding] = useState<string | null>(null);
  const options: Opt[] = [...(parties.data || [])].sort((a, b) => (role ? Number(b.role === role) - Number(a.role === role) : 0));
  const selected = parties.data?.find(p => p.id === value) || null;

  return (
    <>
      <Autocomplete<Opt>
        value={selected}
        options={options}
        loading={parties.isLoading}
        openOnFocus
        autoHighlight
        getOptionLabel={o => o.name}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        filterOptions={(opts, state) => {
          const res = filter(opts, state);
          const q = state.inputValue.trim();
          if (q && !opts.some(o => o.name.toLowerCase() === q.toLowerCase())) res.push({ id: -1, name: q, isNew: true });
          return res;
        }}
        onChange={(_e, v) => {
          if (v && 'isNew' in v) setAdding(v.name);
          else onChange(v ? v.id : null);
        }}
        renderOption={(props, o) => {
          const { key, ...rest } = props as typeof props & { key: string };
          return (
            <Box component="li" key={key} {...rest} sx={{ display: 'flex', gap: 1.5, py: '10px !important' }}>
              {'isNew' in o
                ? <><PersonAddAlt1Rounded color="primary" /><Typography color="primary" fontWeight={600}>{t('addAsNew', { name: o.name })}</Typography></>
                : <><PersonAvatar name={o.name} size={34} /><Box>
                    <Typography fontWeight={600}>{o.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{[t('r_' + o.role), o.place, o.phone].filter(Boolean).join(' · ')}</Typography>
                  </Box></>}
            </Box>
          );
        }}
        renderInput={params => (
          <TextField {...params} label={label} placeholder={t('search')} error={error}
            InputProps={{ ...params.InputProps, startAdornment: selected ? <Box sx={{ ml: 0.5, mr: 1 }}><PersonAvatar name={selected.name} size={30} /></Box> : <SearchRounded sx={{ ml: 0.5, mr: 1, color: 'text.secondary' }} /> }} />
        )}
      />
      <Button size="small" startIcon={<PersonAddAlt1Rounded />} onClick={() => setAdding('')} sx={{ mt: 1 }}>{t('newPerson')}</Button>
      <NewPersonDialog open={adding != null} initialName={adding || ''} role={role} onClose={() => setAdding(null)}
        onCreated={p => { setAdding(null); onChange(p.id); }} />
    </>
  );
}

export function NewPersonDialog({ open, initialName, role, onClose, onCreated }: {
  open: boolean; initialName: string; role?: PartyRole; onClose: () => void; onCreated: (p: Party) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const save = useSave<unknown, Party>();
  const [f, setF] = useState({ name: '', phone: '', place: '', role: role || 'other' as PartyRole });
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) { setPrevOpen(open); if (open) setF({ name: initialName, phone: '', place: '', role: role || 'other' }); }

  const submit = () => save.mutate({ path: '/parties', body: f }, {
    onSuccess: p => { toast(t('saved')); onCreated(p); },
    onError: e => toast(e.message, 'error'),
  });
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><PersonAddAlt1Rounded color="primary" />{t('newPerson')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField autoFocus label={t('name')} required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label={t('phone')} inputMode="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} />
            <TextField label={t('place')} value={f.place} onChange={e => setF({ ...f, place: e.target.value })} />
          </Stack>
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('role')}</Typography>
            <ChoiceGroup value={f.role} onChange={r => setF({ ...f, role: r })} options={PARTY_ROLES.map(r => ({ value: r, label: t('r_' + r) }))} />
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}>
        <Button onClick={onClose}>{t('cancel')}</Button>
        <Button variant="contained" size="large" onClick={submit} disabled={!f.name.trim() || save.isPending}>{t('save')}</Button>
      </DialogActions>
    </Dialog>
  );
}
