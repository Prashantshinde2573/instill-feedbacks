import { useState } from 'react';
import { useAdminData } from '../../lib/useAdminData';
import type { DateRange, Performance } from '../../lib/types';
import { formatDuration, formatNumber, formatPct } from '../../lib/format';
import { Card, CardHeader, EmptyState, ErrorState, PageHeader, Segmented, Skeleton, StatTile } from '../../components/ui';
import { ALL_TIME, DateRangeFilter } from '../../components/Filters';
import { FunnelTrend, SERIES } from '../../components/charts';
import { IconGauge } from '../../components/Icons';
import { useRefreshKey } from './AdminLayout';

const DEVICES = [
  { value: 'all', label: 'All devices' },
  { value: 'desktop', label: 'Desktop' },
  { value: 'tablet', label: 'Tablet' },
  { value: 'mobile', label: 'Mobile' }
];

export default function PerformancePage() {
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const [device, setDevice] = useState('all');
  const [series, setSeries] = useState<'all' | 'views' | 'starts' | 'submissions'>('all');
  const refreshKey = useRefreshKey();
  const { data, error, loading, reload } = useAdminData<Performance>('admin.performance', { from: range.from, to: range.to, device }, refreshKey);
  const L = loading && !data;
  const empty = data && !data.views && !data.starts && !data.submissions;

  return (
    <div className="page">
      <PageHeader title="Form performance" description="Key metrics that show how your form is doing." />
      <div className="toolbar">
        <DateRangeFilter value={range} onChange={setRange} />
        <label className="select-wrap">
          <span className="sr-only">Device</span>
          <select className="filter-select" value={device} onChange={(e) => setDevice(e.target.value)}>
            {DEVICES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </label>
      </div>
      {error && <ErrorState message={error} onRetry={reload} />}

      <h2 className="section-title">At a glance</h2>
      <div className="stat-grid">
        <StatTile label="Views" value={formatNumber(data?.views)} loading={L} />
        <StatTile label="Starts" value={formatNumber(data?.starts)} loading={L} />
        <StatTile label="Submissions" value={formatNumber(data?.submissions)} loading={L} />
        <StatTile label="Completion rate" value={formatPct(data?.completionRate)} loading={L} />
        <StatTile label="Time to complete" value={formatDuration(data?.avgDurationSec)} loading={L} hint={data?.medianDurationSec != null ? `Median ${formatDuration(data.medianDurationSec)}` : undefined} />
      </div>

      {empty ? (
        <Card><EmptyState icon={<IconGauge size={22} />} title="No form activity in this view" body="Views are recorded when someone opens the public survey; starts when they answer their first question." /></Card>
      ) : (
        <>
          <Card>
            <CardHeader
              title="Activity over time"
              subtitle="Views, starts and submissions per day"
              actions={<Segmented label="Series" value={series} onChange={setSeries} options={[
                { value: 'all', label: 'All' }, { value: 'views', label: 'Views' }, { value: 'starts', label: 'Starts' }, { value: 'submissions', label: 'Submissions' }
              ]} />}
            />
            {data ? <FunnelTrend data={data.series} height={300} keys={series === 'all' ? ['views', 'starts', 'submissions'] : [series]} /> : <Skeleton h={300} />}
          </Card>

          <div className="grid-1-1">
            <Card>
              <CardHeader title="Starts vs submissions" subtitle="How many people move through each stage" />
              {data ? (
                <div className="funnel">
                  {([
                    ['Views', data.views, SERIES.views, null],
                    ['Starts', data.starts, SERIES.starts, data.startRate],
                    ['Submissions', data.submissions, SERIES.submissions, data.completionRate]
                  ] as const).map(([label, value, color, rate]) => (
                    <div key={label} className="funnel-row">
                      <div className="funnel-top"><span><span className="swatch" style={{ background: color }} />{label}</span><strong>{formatNumber(value)}</strong></div>
                      <div className="funnel-track"><div className="funnel-fill" style={{ width: `${data.views ? (value / Math.max(data.views, data.starts, data.submissions)) * 100 : 0}%`, background: color }} /></div>
                      {rate != null && <span className="muted small">{formatPct(rate)} of previous stage</span>}
                    </div>
                  ))}
                </div>
              ) : <Skeleton h={200} />}
            </Card>
            <Card>
              <CardHeader title="Completion & drop-off" subtitle="Based on starts and successful submissions" />
              {data ? (
                <div className="rate-grid">
                  <div className="rate"><span className="rate-label">Completion rate</span><span className="rate-value">{formatPct(data.completionRate)}</span><span className="muted small">Submissions ÷ starts × 100</span></div>
                  <div className="rate"><span className="rate-label">Drop-off rate</span><span className="rate-value">{formatPct(data.dropOffRate)}</span><span className="muted small">(Starts − submissions) ÷ starts × 100</span></div>
                  <div className="rate"><span className="rate-label">Average duration</span><span className="rate-value">{formatDuration(data.avgDurationSec)}</span><span className="muted small">From {data.durationSamples} timed submissions</span></div>
                  <div className="rate"><span className="rate-label">Abandon signals</span><span className="rate-value">{formatNumber(data.abandonSignals)}</span><span className="muted small">Best-effort: started sessions that closed the page before submitting. Not every browser reports this.</span></div>
                </div>
              ) : <Skeleton h={200} />}
            </Card>
          </div>

          <Card>
            <CardHeader title="Device breakdown" subtitle="Detected from the respondent’s browser" />
            {data ? (data.devices.length ? (
              <div className="table-scroll">
                <table className="table compact">
                  <thead><tr><th>Device</th><th className="num">Views</th><th className="num">Starts</th><th className="num">Submissions</th><th className="num">Completion rate</th><th className="col-bar">Share of views</th></tr></thead>
                  <tbody>
                    {data.devices.map((d) => (
                      <tr key={d.device}>
                        <td className="cap">{d.device}</td>
                        <td className="num">{d.views}</td>
                        <td className="num">{d.starts}</td>
                        <td className="num">{d.submissions}</td>
                        <td className="num">{d.starts ? formatPct(Math.round((d.submissions / d.starts) * 1000) / 10) : '—'}</td>
                        <td className="col-bar"><div className="mini-track"><div className="mini-fill" style={{ width: `${data.views ? (d.views / data.views) * 100 : 0}%` }} /></div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState title="No device data yet" />) : <Skeleton h={140} />}
          </Card>
        </>
      )}
    </div>
  );
}
