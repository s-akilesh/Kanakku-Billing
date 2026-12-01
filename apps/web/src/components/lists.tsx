import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Button, Card, Divider, List, ListItemButton, Stack, Typography } from '@mui/material';
import NorthEastRounded from '@mui/icons-material/NorthEastRounded';
import SouthWestRounded from '@mui/icons-material/SouthWestRounded';
import LocalGasStationRounded from '@mui/icons-material/LocalGasStationRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import CallRounded from '@mui/icons-material/CallRounded';
import LocalShippingRounded from '@mui/icons-material/LocalShippingRounded';
import AttachFileRounded from '@mui/icons-material/AttachFileRounded';
import ShoppingBasketRounded from '@mui/icons-material/ShoppingBasketRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { alpha } from '@mui/material';
import { useSettings } from '../api';
import { rs, waLink } from '../share';
import { ALL_CATEGORIES, formatDate, type DueItem, type Entry, type EntryType } from '@kanakku/shared';
import { tone } from '../theme';
import { EmptyState, IconBadge, Money, StatusChip } from './ui';

export const TYPE_ICON: Record<EntryType, ReactNode> = {
  given: <NorthEastRounded />, received: <SouthWestRounded />, spent: <LocalGasStationRounded />,
};
export const TYPE_TONE = { given: 'given', received: 'received', spent: 'spent' } as const;

export function useLabels() {
  const { t } = useTranslation();
  const cat = (c?: string | null) => (c ? t('c_' + c) : '');
  const dueLabel = (d: Pick<DueItem, 'kind' | 'label'>) =>
    d.kind === 'bill' ? `${t('billNo')} ${d.label}`
      : d.kind === 'purchase' ? `${t('purchaseNo')} ${d.label}`
        : d.label && ALL_CATEGORIES.has(d.label) ? cat(d.label) : d.label || t('givenTitle');
  return { t, cat, dueLabel };
}

/** A card normally; plain when the list sits inside a Panel. */
const Wrap = ({ bare, children }: { bare?: boolean; children: ReactNode }) => (bare ? <Box>{children}</Box> : <Card>{children}</Card>);

export function EntryList({ entries, bare }: { entries: Entry[]; bare?: boolean }) {
  const { t, cat } = useLabels();
  if (!entries.length) return <EmptyState bare={bare} />;
  return (
    <Wrap bare={bare}>
      <List disablePadding>
        {entries.map((e, i) => (
          <Box key={e.id}>
            {i > 0 && <Divider component="li" />}
            <ListItemButton component={RouterLink} to={`/entries/${e.id}`} sx={{ py: 1.5, px: 2, gap: 2, borderRadius: 0 }}>
              <IconBadge color={tone[TYPE_TONE[e.type]]} size={40}>{TYPE_ICON[e.type]}</IconBadge>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography fontWeight={600} noWrap>{e.party_name || cat(e.category) || t(e.type + 'Title')}</Typography>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ color: 'text.secondary', typography: 'body2', minWidth: 0 }}>
                  <span>{formatDate(e.date)}</span>
                  {(e.purpose || e.category) && <Typography variant="body2" noWrap>· {e.purpose || cat(e.category)}</Typography>}
                  {e.load_no && <Stack direction="row" alignItems="center" spacing={0.25}><LocalShippingRounded sx={{ fontSize: 15 }} /><span>{e.load_no}</span></Stack>}
                  {!!e.files && <Stack direction="row" alignItems="center"><AttachFileRounded sx={{ fontSize: 15 }} />{e.files}</Stack>}
                </Stack>
              </Box>
              <Stack alignItems="flex-end" spacing={0.5}>
                <Money value={e.amount} color={TYPE_TONE[e.type]} sign={e.type === 'received' ? '+' : '−'} size={17} />
                {e.type === 'given' && !!e.returnable && <StatusChip info={e} />}
              </Stack>
            </ListItemButton>
          </Box>
        ))}
      </List>
    </Wrap>
  );
}

export function DueList({ items, hideParty, bare }: { items: DueItem[]; hideParty?: boolean; bare?: boolean }) {
  const { t, dueLabel } = useLabels();
  const settings = useSettings();
  if (!items.length) return <EmptyState bare={bare} />;
  return (
    <Wrap bare={bare}>
      <List disablePadding>
        {items.map((d, i) => (
          <Box key={d.kind + d.id}>
            {i > 0 && <Divider component="li" />}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ px: 2, py: 1.75 }} alignItems={{ sm: 'center' }}>
              <Stack direction="row" spacing={2} alignItems="center" sx={{ flex: 1, minWidth: 0 }}>
                <IconBadge color={d.kind === 'bill' ? tone.bill : d.kind === 'purchase' ? tone.spent : tone.given} size={40}>
                  {d.kind === 'bill' ? <ReceiptLongRounded /> : d.kind === 'purchase' ? <ShoppingBasketRounded /> : <PaymentsRounded />}
                </IconBadge>
                <Box sx={{ minWidth: 0 }}>
                  <Typography fontWeight={600} component={RouterLink} to={`/${{ bill: 'bills', purchase: 'purchases', entry: 'entries' }[d.kind]}/${d.id}`} sx={{ color: 'inherit', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                    {hideParty ? dueLabel(d) : d.party_name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {!hideParty && `${dueLabel(d)} · `}{t('due')}: {d.due_date ? formatDate(d.due_date) : t('noDueDate')}
                  </Typography>
                  <Box sx={{ mt: 0.5 }}><StatusChip info={d} paidLabel={d.kind === 'purchase'} /></Box>
                </Box>
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end">
                <Money value={d.pending} color={d.kind === 'purchase' ? 'spent' : 'given'} size={18} />
                {!hideParty && d.party_phone && <Button size="small" variant="outlined" startIcon={<CallRounded />} href={`tel:${d.party_phone}`}>{t('call')}</Button>}
                {d.kind !== 'purchase' && (() => {
                  const href = waLink(d.party_phone, t('waReminder', {
                    name: d.party_name || '', shop: settings.data?.business_name || '', label: dueLabel(d), amount: rs(d.pending),
                    due: d.due_date ? t('dueOn', { d: formatDate(d.due_date) }) : '',
                  }));
                  return href && <Button size="small" variant="outlined" startIcon={<WhatsAppIcon />} href={href} target="_blank" rel="noreferrer"
                    sx={{ color: '#128c4a', borderColor: alpha('#128c4a', 0.5) }}>{t('remind')}</Button>;
                })()}
                {d.kind === 'purchase'
                  ? <Button size="small" variant="contained" color="warning" startIcon={<NorthEastRounded />} component={RouterLink}
                      to={`/new/given?party=${d.party_id}&against=purchase:${d.id}&amount=${d.pending}&returnable=0&cat=goods`}>{t('payNow')}</Button>
                  : <Button size="small" variant="contained" color="success" startIcon={<SouthWestRounded />} component={RouterLink}
                      to={`/new/received?party=${d.party_id}&against=${d.kind}:${d.id}&amount=${d.pending}`}>{t('collect')}</Button>}
              </Stack>
            </Stack>
          </Box>
        ))}
      </List>
    </Wrap>
  );
}
