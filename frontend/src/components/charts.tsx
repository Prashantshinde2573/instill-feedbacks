import {
  Bar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import type { ReactNode } from 'react';
import { formatShortDate } from '../lib/format';

/** Validated categorical palette (Instill blue first). Fixed order — never cycled. */
export const SERIES = { views: '#2961F6', starts: '#F47230', submissions: '#00B894' } as const;
export const SERIES_LABEL: Record<string, string> = { views: 'Views', starts: 'Starts', submissions: 'Submissions' };
const AXIS = { stroke: '#8C8A87', fontSize: 12, fontFamily: 'Inter Tight, sans-serif' };
const GRID = '#ECEAE7';

function TooltipBox({ title, rows }: { title: ReactNode; rows: { color?: string; label: string; value: ReactNode }[] }) {
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="chart-tooltip-row">
          {r.color && <span className="swatch" style={{ background: r.color }} />}
          <span className="chart-tooltip-label">{r.label}</span>
          <span className="chart-tooltip-value">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export interface DistPoint { label: string; count: number; pct: number }

/** Wraps long category labels onto up to 3 lines under a vertical bar. */
function WrappedTick({ x, y, payload, width, visibleTicksCount }: { x?: number; y?: number; payload?: { value: string }; width?: number; visibleTicksCount?: number }) {
  const words = String(payload?.value || '').split(' ');
  const lines: string[] = [];
  let cur = '';
  const band = (width || 600) / Math.max(1, visibleTicksCount || 1);
  const maxChars = Math.max(6, Math.floor((band - 8) / 6.6));
  words.forEach((w) => {
    if ((cur + ' ' + w).trim().length > maxChars) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  });
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 3);
  if (lines.length > 3) shown[2] = shown[2].replace(/.{0,2}$/, '…');
  return (
    <g transform={`translate(${x},${y})`}>
      <title>{payload?.value}</title>
      {shown.map((l, i) => (
        <text key={i} x={0} y={14 + i * 15} textAnchor="middle" fill="#55524F" fontSize={12} fontFamily="Inter Tight, sans-serif">{l}</text>
      ))}
    </g>
  );
}

/** Vertical bars — one series, so no legend; value labels on top (selective, one per bar). */
export function DistributionBars({ data, mode, height = 300 }: { data: DistPoint[]; mode: 'count' | 'pct'; height?: number }) {
  const key = mode === 'count' ? 'count' : 'pct';
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 22, right: 8, left: -12, bottom: 0 }} barCategoryGap="18%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" interval={0} height={56} tickLine={false} axisLine={{ stroke: '#D9D6D2' }} tick={(p) => <WrappedTick {...p} />} />
        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} domain={mode === 'pct' ? [0, 100] : [0, 'auto']} tickFormatter={(v) => (mode === 'pct' ? `${v}%` : v)} />
        <Tooltip cursor={{ fill: 'rgba(41,97,246,0.06)' }} content={({ active, payload }) => active && payload?.length ? (
          <TooltipBox title={(payload[0].payload as DistPoint).label} rows={[
            { color: SERIES.views, label: 'Responses', value: (payload[0].payload as DistPoint).count },
            { label: 'Share', value: `${(payload[0].payload as DistPoint).pct}%` }
          ]} />) : null} />
        <Bar dataKey={key} fill={SERIES.views} radius={[4, 4, 0, 0]} maxBarSize={72} minPointSize={2} isAnimationActive={false}>
          <LabelList dataKey={key} position="top" formatter={(v: number) => (mode === 'pct' ? `${v}%` : v)} className="bar-label" />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Horizontal bars — used for long answer labels (e.g. Q3). */
export function DistributionHBars({ data, mode }: { data: DistPoint[]; mode: 'count' | 'pct' }) {
  const max = Math.max(1, ...data.map((d) => (mode === 'count' ? d.count : d.pct)));
  return (
    <div className="hbars" role="list">
      {data.map((d) => {
        const v = mode === 'count' ? d.count : d.pct;
        return (
          <div key={d.label} className="hbar-row" role="listitem" title={`${d.label}: ${d.count} (${d.pct}%)`}>
            <span className="hbar-label">{d.label}</span>
            <div className="hbar-track">
              <div className="hbar-fill" style={{ width: `${(v / (mode === 'pct' ? 100 : max)) * 100}%` }} />
            </div>
            <span className="hbar-value">{mode === 'count' ? d.count : `${d.pct}%`}<small>{mode === 'count' ? `${d.pct}%` : d.count}</small></span>
          </div>
        );
      })}
    </div>
  );
}

/** Views / starts / submissions over time: three series, legend + tooltip. */
export function FunnelTrend({ data, height = 280, keys = ['views', 'starts', 'submissions'] }: { data: { date: string; views: number; starts: number; submissions: number }[]; height?: number; keys?: ('views' | 'starts' | 'submissions')[] }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={{ stroke: '#D9D6D2' }} tickFormatter={formatShortDate} minTickGap={24} />
        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ stroke: '#B9B6B2', strokeDasharray: '3 3' }} content={({ active, payload, label }) => active && payload?.length ? (
          <TooltipBox title={formatShortDate(String(label))} rows={payload.map((p) => ({ color: String(p.color), label: SERIES_LABEL[String(p.dataKey)], value: p.value as number }))} />
        ) : null} />
        {keys.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} formatter={(v) => <span style={{ color: '#3A3836' }}>{SERIES_LABEL[v]}</span>} />}
        {keys.map((k) => (
          <Line key={k} type="monotone" dataKey={k} stroke={SERIES[k]} strokeWidth={2} dot={data.length <= 31 ? { r: 3, strokeWidth: 2, fill: '#fff' } : false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Single-series column chart (e.g. submissions by hour). */
export function ColumnChart({ data, xKey, yKey, xFormatter, height = 220, valueLabel }: { data: Record<string, number | string>[]; xKey: string; yKey: string; xFormatter?: (v: number | string) => string; height?: number; valueLabel: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={{ stroke: '#D9D6D2' }} tickFormatter={xFormatter} interval="preserveStartEnd" minTickGap={8} />
        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ fill: 'rgba(41,97,246,0.06)' }} content={({ active, payload, label }) => active && payload?.length ? (
          <TooltipBox title={xFormatter ? xFormatter(label as string) : String(label)} rows={[{ color: SERIES.views, label: valueLabel, value: payload[0].value as number }]} />
        ) : null} />
        <Bar dataKey={yKey} fill={SERIES.views} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Option × date grid with single-hue sequential intensity (scales to any number of options). */
export function TrendHeatmap({ options, trend, mode }: { options: string[]; trend: { date: string; counts: Record<string, number> }[]; mode: 'count' | 'pct' }) {
  if (!trend.length) return null;
  const totals = trend.map((t) => Object.values(t.counts).reduce((a, b) => a + b, 0));
  const val = (ti: number, o: string) => {
    const c = trend[ti].counts[o] || 0;
    return mode === 'count' ? c : totals[ti] ? Math.round((c / totals[ti]) * 1000) / 10 : 0;
  };
  let max = 0;
  trend.forEach((_, ti) => options.forEach((o) => { max = Math.max(max, val(ti, o)); }));
  return (
    <div className="heatmap-wrap">
      <table className="heatmap">
        <thead>
          <tr><th scope="col" className="heat-corner">Answer</th>{trend.map((t) => <th key={t.date} scope="col">{formatShortDate(t.date)}</th>)}</tr>
        </thead>
        <tbody>
          {options.map((o) => (
            <tr key={o}>
              <th scope="row" title={o}>{o}</th>
              {trend.map((t, ti) => {
                const v = val(ti, o);
                const a = max ? v / max : 0;
                return (
                  <td key={t.date} style={{ background: v ? `rgba(41,97,246,${0.08 + a * 0.82})` : undefined, color: a > 0.55 ? '#fff' : undefined }} title={`${o} · ${formatShortDate(t.date)}: ${trend[ti].counts[o] || 0}`}>
                    {v ? (mode === 'count' ? v : `${v}%`) : <span className="muted">·</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
