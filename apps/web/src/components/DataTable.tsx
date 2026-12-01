import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Divider, List, ListItemButton, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, useMediaQuery, useTheme,
} from '@mui/material';
import { EmptyState } from './ui';

export type Column<T> = { label: ReactNode; render: (row: T) => ReactNode; align?: 'right' | 'center'; width?: number | string; nowrap?: boolean };

/**
 * Desktop: a proper table with column headers and clickable rows.
 * Phone: the same rows as a simple list (`mobile` renders one row).
 */
export function DataTable<T>({ rows, columns, rowKey, to, mobile, footer }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string | number; to?: (r: T) => string; mobile: (r: T) => ReactNode; footer?: ReactNode;
}) {
  const nav = useNavigate();
  const wide = useMediaQuery(useTheme().breakpoints.up('md'));
  if (!rows.length) return <EmptyState bare />;

  if (!wide) return (
    <List disablePadding>
      {rows.map((r, i) => (
        <Box key={rowKey(r)}>
          {i > 0 && <Divider component="li" />}
          <ListItemButton onClick={to ? () => nav(to(r)) : undefined} sx={{ px: 2, py: 1.5, gap: 2, borderRadius: 0 }}>{mobile(r)}</ListItemButton>
        </Box>
      ))}
    </List>
  );

  return (
    <TableContainer>
      <Table size="small" sx={{ '& td, & th': { borderColor: '#edf1ef' } }}>
        <TableHead>
          <TableRow>
            {columns.map((c, i) => (
              <TableCell key={i} align={c.align} sx={{ width: c.width, py: 1.25, px: 2, bgcolor: '#fafbfa', color: 'text.secondary', fontSize: 12.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em', whiteSpace: 'nowrap' }}>
                {c.label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(r => (
            <TableRow key={rowKey(r)} hover onClick={to ? () => nav(to(r)) : undefined} sx={{ cursor: to ? 'pointer' : 'default', '&:last-of-type td': { borderBottom: 0 } }}>
              {columns.map((c, i) => (
                <TableCell key={i} align={c.align} sx={{ py: 1.4, px: 2, fontSize: 14.5, whiteSpace: c.nowrap ? 'nowrap' : undefined, fontVariantNumeric: 'tabular-nums' }}>{c.render(r)}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
        {footer}
      </Table>
    </TableContainer>
  );
}
