import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Stack, TextField } from '@mui/material';
import { today } from '@kanakku/shared';
import { ChoiceGroup } from './ui';

const iso = (d: Date) => d.toLocaleDateString('en-CA');
const PRESETS = {
  today: () => [today(), today()],
  yesterday: () => { const d = new Date(Date.now() - 864e5); return [iso(d), iso(d)]; },
  thisWeek: () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [iso(d), today()]; },
  thisMonth: () => [today().slice(0, 8) + '01', today()],
  last3: () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth() - 2, 1)), today()]; },
  last6: () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth() - 5, 1)), today()]; },
  lastMonth: () => { const d = new Date(); const first = new Date(d.getFullYear(), d.getMonth() - 1, 1); const last = new Date(d.getFullYear(), d.getMonth(), 0); return [iso(first), iso(last)]; },
  thisYear: () => [today().slice(0, 4) + '-01-01', today()],
} as const;
export type Preset = keyof typeof PRESETS | 'custom';

/** Date range with quick choices (today, this month, …) and a custom from/to. */
export function usePeriod(initial: Preset = 'thisMonth') {
  const [preset, setPreset] = useState<Preset>(initial);
  const [custom, setCustom] = useState<[string, string]>(() => (initial === 'custom' ? [today(), today()] : PRESETS[initial]() as [string, string]));
  const [from, to] = preset === 'custom' ? custom : PRESETS[preset]();
  return { from, to, preset, setPreset, custom, setCustom };
}

export function PeriodPicker({ p, presets = ['today', 'thisWeek', 'thisMonth', 'lastMonth', 'thisYear'] }: {
  p: ReturnType<typeof usePeriod>; presets?: Exclude<Preset, 'custom'>[];
}) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} className="no-print">
      <ChoiceGroup value={p.preset} onChange={v => { if (v === 'custom') p.setCustom([p.from, p.to]); p.setPreset(v); }}
        options={[...presets.map(k => ({ value: k as Preset, label: t(k) })), { value: 'custom', label: t('custom') }]} />
      {p.preset === 'custom' && (
        <Stack direction="row" spacing={1.5} sx={{ maxWidth: 480 }}>
          <TextField size="small" type="date" label={t('fromDate')} value={p.custom[0]} onChange={e => p.setCustom([e.target.value, p.custom[1]])} InputLabelProps={{ shrink: true }} />
          <TextField size="small" type="date" label={t('toDate')} value={p.custom[1]} onChange={e => p.setCustom([p.custom[0], e.target.value])} InputLabelProps={{ shrink: true }} />
        </Stack>
      )}
    </Stack>
  );
}
