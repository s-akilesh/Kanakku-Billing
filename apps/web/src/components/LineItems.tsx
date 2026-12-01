import { Autocomplete, Box, Button, IconButton, InputAdornment, MenuItem, Stack, TextField, Typography, useMediaQuery, useTheme } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { UNITS, VEGETABLES, formatMoney, round2 } from '@kanakku/shared';
import { useTranslation } from 'react-i18next';

export type ItemRow = { name: string; qty: string; unit: string; rate: string };
export type ChargeRow = { label: string; amount: string };
export const lineAmount = (i: ItemRow) => round2((Number(i.qty) || 0) * (Number(i.rate) || 0));
export const itemsTotal = (items: ItemRow[]) => round2(items.reduce((s, i) => s + lineAmount(i), 0));
export const chargesTotal = (c: ChargeRow[]) => round2(c.reduce((s, x) => s + (Number(x.amount) || 0), 0));

/** Item / qty / unit / rate rows with a live amount per line. */
export function ItemRows({ items, onChange }: { items: ItemRow[]; onChange: (items: ItemRow[]) => void }) {
  const { t } = useTranslation();
  const narrow = useMediaQuery(useTheme().breakpoints.down('sm'));
  const set = (i: number, k: keyof ItemRow, v: string) => onChange(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <Box>
      <Stack spacing={1.5}>
        {items.map((it, i) => (
          <Stack key={i} direction={narrow ? 'column' : 'row'} spacing={1.25} alignItems={narrow ? 'stretch' : 'center'}
            sx={narrow ? { p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2 } : undefined}>
            <Autocomplete freeSolo options={VEGETABLES} value={it.name} onInputChange={(_e, v) => set(i, 'name', v)} sx={{ flex: 3 }}
              renderInput={p => <TextField {...p} size="small" label={t('item')} />} />
            <Stack direction="row" spacing={1.25} sx={{ flex: 4 }}>
              <TextField size="small" label={t('qty')} type="number" value={it.qty} onChange={e => set(i, 'qty', e.target.value)} inputProps={{ min: 0, step: '0.01', inputMode: 'decimal' }} />
              <TextField size="small" select label={t('unit')} value={it.unit} onChange={e => set(i, 'unit', e.target.value)} sx={{ minWidth: 90 }}>
                {UNITS.map(u => <MenuItem key={u} value={u}>{u}</MenuItem>)}
              </TextField>
              <TextField size="small" label={t('rate')} type="number" value={it.rate} onChange={e => set(i, 'rate', e.target.value)} inputProps={{ min: 0, step: '0.01', inputMode: 'decimal' }}
                InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
            </Stack>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ minWidth: 150 }}>
              <Typography fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>{formatMoney(lineAmount(it))}</Typography>
              <IconButton onClick={() => onChange(items.filter((_, j) => j !== i))} disabled={items.length === 1}><DeleteOutlineRounded /></IconButton>
            </Stack>
          </Stack>
        ))}
      </Stack>
      <Button startIcon={<AddRounded />} onClick={() => onChange([...items, { name: items[0]?.name || '', qty: '', unit: items[0]?.unit || 'kg', rate: '' }])} sx={{ mt: 1 }}>{t('addItem')}</Button>
    </Box>
  );
}

/** Label + amount rows (extra charges on a bill, deductions on a purchase). */
export function ChargeRows({ rows, onChange, presets, addLabel }: { rows: ChargeRow[]; onChange: (r: ChargeRow[]) => void; presets: string[]; addLabel: string }) {
  const { t } = useTranslation();
  const set = (i: number, k: keyof ChargeRow, v: string) => onChange(rows.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <Box>
      <Stack spacing={1.25}>
        {rows.map((c, i) => (
          <Stack key={i} direction="row" spacing={1.25} alignItems="center">
            <Autocomplete freeSolo options={presets} value={c.label} onInputChange={(_e, v) => set(i, 'label', v)} sx={{ flex: 2 }}
              renderInput={p => <TextField {...p} size="small" label={t('chargeName')} />} />
            <TextField size="small" type="number" label={t('amount')} value={c.amount} onChange={e => set(i, 'amount', e.target.value)} sx={{ flex: 1 }}
              inputProps={{ min: 0, step: '0.01' }} InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
            <IconButton onClick={() => onChange(rows.filter((_, j) => j !== i))}><CloseRounded /></IconButton>
          </Stack>
        ))}
      </Stack>
      <Button startIcon={<AddRounded />} onClick={() => onChange([...rows, { label: '', amount: '' }])} sx={{ mt: 1 }}>{addLabel}</Button>
    </Box>
  );
}
