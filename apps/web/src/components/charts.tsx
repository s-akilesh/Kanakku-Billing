import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, Stack, Tooltip, Typography } from '@mui/material';
import { formatMoney } from '@kanakku/shared';

/** Validated categorical palette (light), used in this fixed order — never cycled. */
export const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
const GRID = '#e9eeeb';
const INK_2 = '#5f6b66';

/** ₹1.2L / ₹45k style for axis ticks. */
export function shortMoney(n: number) {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  if (a >= 1e7) return `${s}₹${+(a / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${s}₹${+(a / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${s}₹${+(a / 1e3).toFixed(1)}k`;
  return `${s}₹${Math.round(a)}`;
}

export type Part = { label: string; value: number; color: string };

const Swatch = ({ color }: { color: string }) => <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: color, flexShrink: 0 }} />;

/** Label · amount · share table that sits beside every chart (identity never by colour alone). */
export function LegendTable({ parts, total }: { parts: Part[]; total: number }) {
  return (
    <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td': { py: 1, fontSize: 14.5 } }}>
      <tbody>{parts.map(p => (
        <tr key={p.label}>
          <td style={{ width: 22 }}><Swatch color={p.color} /></td>
          <td><Typography fontSize={14.5}>{p.label}</Typography></td>
          <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{formatMoney(p.value)}</td>
          <td style={{ textAlign: 'right', width: 56, color: INK_2, fontVariantNumeric: 'tabular-nums' }}>{total ? Math.round((p.value / total) * 100) : 0}%</td>
        </tr>
      ))}</tbody>
    </Box>
  );
}

/** One horizontal bar split into parts (2 px gaps, rounded outer ends). Hover a part for its value. */
export function SegmentBar({ parts, height = 10 }: { parts: Part[]; height?: number }) {
  const shown = parts.filter(p => p.value > 0);
  const total = shown.reduce((s, p) => s + p.value, 0);
  if (!total) return <Box sx={{ height, borderRadius: 1, bgcolor: GRID }} />;
  return (
    <Stack direction="row" sx={{ gap: '2px', height, borderRadius: '4px', overflow: 'hidden' }}>
      {shown.map(p => (
        <Tooltip key={p.label} title={`${p.label}: ${formatMoney(p.value)} (${Math.round((p.value / total) * 100)}%)`} placement="top" arrow>
          <Box sx={{ flex: p.value, minWidth: 3, bgcolor: p.color, cursor: 'default', '&:hover': { filter: 'brightness(1.08)' } }} />
        </Tooltip>
      ))}
    </Stack>
  );
}

/** Donut for parts of a whole; the centre shows the total. */
export function Donut({ parts, size = 200, center }: { parts: Part[]; size?: number; center?: ReactNode }) {
  const shown = parts.filter(p => p.value > 0);
  const total = shown.reduce((s, p) => s + p.value, 0);
  const R = 90, r = 60, C = 100;
  const [hover, setHover] = useState<number | null>(null);
  let a0 = -Math.PI / 2;
  const arcs = shown.map((p, i) => {
    const a1 = a0 + (p.value / total) * Math.PI * 2;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const pt = (rad: number, a: number) => `${C + rad * Math.cos(a)},${C + rad * Math.sin(a)}`;
    const d = shown.length === 1
      ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} L ${C - 0.01} ${C - r} A ${r} ${r} 0 1 0 ${C} ${C - r} Z`
      : `M ${pt(R, a0)} A ${R} ${R} 0 ${big} 1 ${pt(R, a1)} L ${pt(r, a1)} A ${r} ${r} 0 ${big} 0 ${pt(r, a0)} Z`;
    a0 = a1;
    return { d, p, i };
  });
  return (
    <Box sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg viewBox="0 0 200 200" width={size} height={size} role="img">
        {total ? arcs.map(({ d, p, i }) => (
          <Tooltip key={p.label} title={`${p.label}: ${formatMoney(p.value)} (${Math.round((p.value / total) * 100)}%)`} placement="top" arrow>
            <path d={d} fill={p.color} stroke="#fff" strokeWidth={2} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              style={{ cursor: 'default', opacity: hover == null || hover === i ? 1 : 0.55, transition: 'opacity .15s' }} />
          </Tooltip>
        )) : <circle cx={C} cy={C} r={(R + r) / 2} fill="none" stroke={GRID} strokeWidth={R - r} />}
      </svg>
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}>{center}</Box>
    </Box>
  );
}

/** Smooth monotone path (no overshoot below zero or above peaks). */
function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return '';
  const n = pts.length, dx: number[] = [], m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

export type LineSeries = { label: string; color: string; values: number[] };

/** Line chart with soft area, one ₹ axis, hover crosshair + tooltip, legend below. */
export function LineChart({ labels, series, height = 260 }: { labels: string[]; series: LineSeries[]; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const L = 56, Rp = 16, T = 12, B = 28;
  const max = Math.max(1, ...series.flatMap(s => s.values));
  const step = niceStep(max / 4);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const x = (i: number) => (labels.length === 1 ? (L + w - Rp) / 2 : L + (i / (labels.length - 1)) * (w - L - Rp));
  const y = (v: number) => T + (1 - v / top) * (height - T - B);
  const colW = labels.length > 1 ? (w - L - Rp) / (labels.length - 1) : w - L - Rp;

  return (
    <Box>
      <Box ref={box} sx={{ position: 'relative', width: '100%' }} onMouseLeave={() => setHover(null)}>
        <svg width={w} height={height} role="img" style={{ display: 'block', overflow: 'visible' }}>
          <defs>{series.map((s, i) => (
            <linearGradient key={i} id={`area${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.16} /><stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}</defs>
          {ticks.map(v => (
            <g key={v}>
              <line x1={L} x2={w - Rp} y1={y(v)} y2={y(v)} stroke={GRID} />
              <text x={L - 8} y={y(v)} dy="0.35em" textAnchor="end" fontSize={11} fill={INK_2}>{shortMoney(v)}</text>
            </g>
          ))}
          {labels.map((l, i) => <text key={l} x={x(i)} y={height - 8} textAnchor="middle" fontSize={11} fill={INK_2}>{l}</text>)}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={height - B} stroke="#b9c4bf" strokeDasharray="3 3" />}
          {series.map((s, si) => {
            const pts = s.values.map((v, i) => [x(i), y(v)] as [number, number]);
            const line = smoothPath(pts);
            return (
              <g key={s.label}>
                {pts.length > 1 && <path d={`${line} L${pts[pts.length - 1][0]},${y(0)} L${pts[0][0]},${y(0)} Z`} fill={`url(#area${si})`} />}
                {pts.length > 1 && <path d={line} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
                {pts.map(([px, py], i) => (
                  <circle key={i} cx={px} cy={py} r={hover === i ? 5 : 4} fill={s.color} stroke="#fff" strokeWidth={2} />
                ))}
              </g>
            );
          })}
          {labels.map((_, i) => (
            <rect key={i} x={x(i) - colW / 2} y={T} width={colW} height={height - T - B} fill="transparent" onMouseEnter={() => setHover(i)} />
          ))}
        </svg>
        {hover != null && (
          <Box sx={{
            position: 'absolute', top: 8, left: Math.min(Math.max(x(hover) + 12, 0), w - 190), pointerEvents: 'none', zIndex: 2,
            bgcolor: '#17201c', color: '#fff', borderRadius: 2, px: 1.5, py: 1, minWidth: 170, boxShadow: '0 6px 20px rgba(0,0,0,.18)',
          }}>
            <Typography fontSize={12.5} fontWeight={700} sx={{ mb: 0.5 }}>{labels[hover]}</Typography>
            {series.map(s => (
              <Stack key={s.label} direction="row" spacing={1} alignItems="center" sx={{ fontSize: 12.5 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: s.color }} />
                <Box sx={{ flex: 1 }}>{s.label}</Box><b>{formatMoney(s.values[hover])}</b>
              </Stack>
            ))}
          </Box>
        )}
      </Box>
      <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', rowGap: 1 }}>
        {series.map(s => (
          <Stack key={s.label} direction="row" spacing={1} alignItems="center" sx={{ px: 1.25, py: 0.5, border: 1, borderColor: 'divider', borderRadius: 2 }}>
            <Swatch color={s.color} /><Typography fontSize={13.5}>{s.label}</Typography>
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}

function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}
