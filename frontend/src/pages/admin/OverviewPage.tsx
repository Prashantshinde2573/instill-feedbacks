import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAdminData } from '../../lib/useAdminData';
import type { DateRange, Overview } from '../../lib/types';
import { formatDate, formatDuration, formatNumber, formatPct, formatTime, hourLabel } from '../../lib/format';
import { Card, CardHeader, Chip, EmptyState, ErrorState, PageHeader, Skeleton, StatTile } from '../../components/ui';
import { ALL_TIME, DateRangeFilter } from '../../components/Filters';
import { ColumnChart, DistributionHBars, FunnelTrend, ScoreRing } from '../../components/charts';
import { IconArrowRight, IconInbox, IconSpark } from '../../components/Icons';
import { useRefreshKey } from './AdminLayout';

const SAT_LABEL: Record<string, string> = {
  q9: 'Would continue using Instill',
  q10: 'Likely to recommend to other teams',
  q11: 'Very disappointed if Instill went away',
  q7: 'Comfortable with Instill in meetings',
  q8: 'Comfortable with privacy approach'
};
/** Same thresholds everywhere: ≥70 strong (green), ≥40 moderate (amber), otherwise low (red). */
const band = (v: number | null) => (v == null ? '' : v >= 70 ? 'good' : v >= 40 ? 'mid' : 'low');
const bandLabel = (v: number | null) => (v == null ? 'No answers yet' : v >= 70 ? 'Strong' : v >= 40 ? 'Moderate' : 'Low');

export default function OverviewPage() {
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const refreshKey = useRefreshKey();
  const { data, error, loading, reload } = useAdminData<Overview>('admin.overview', { from: range.from, to: range.to }, refreshKey);
  const t = data?.totals;
  const empty = !!data && data.totals.views === 0 && data.totals.submissions === 0;
  const headline = data?.satisfaction.find((s) => s.id === 'q9');
  const others = data?.satisfaction.filter((s) => s.id !== 'q9') || [];

  return (
    <div className="page">
      <PageHeader title="Overview" description="A live summary calculated from Google Sheets." actions={<DateRangeFilter value={range} onChange={setRange} />} />
      {error && <ErrorState message={error} onRetry={reload} />}

      <div className="stat-grid">
        <StatTile label="Total views" value={formatNumber(t?.views)} loading={loading && !data} hint="Unique per session / 30 min" />
        <StatTile label="Total starts" value={formatNumber(t?.starts)} loading={loading && !data} hint="Began answering" />
        <StatTile label="Total submissions" value={formatNumber(t?.submissions)} loading={loading && !data} hint="Saved to Google Sheets" />
        <StatTile label="Completion rate" value={formatPct(t?.completionRate)} loading={loading && !data} hint="Submissions ÷ starts" />
        <StatTile label="Avg. completion time" value={formatDuration(t?.avgDurationSec)} loading={loading && !data} hint="First answer → submit" />
      </div>

      {empty ? (
        <Card><EmptyState icon={<IconInbox size={22} />} title="No activity yet" body="Share the public survey link. Views, starts and submissions will appear here as soon as they are recorded in Google Sheets." /></Card>
      ) : (
        <>
          <Card className="card-glow">
            <CardHeader title="Overall satisfaction" subtitle="Share of respondents giving a favorable answer to each question" />
            {data ? (
              <div className="ring-wrap">
                <div style={{ display: 'grid', justifyItems: 'center', gap: 10 }}>
                  <ScoreRing value={headline?.pct ?? null} label="would continue" />
                  <span className="muted small">Q9 · {headline?.favorable ?? 0} of {headline?.answered ?? 0} respondents</span>
                </div>
                <div className="meters">
                  {others.map((s) => (
                    <div key={s.id} className="meter" title={`Favorable: ${s.positives.join(', ')}`}>
                      <div className="meter-top">
                        <span>{SAT_LABEL[s.id] || s.text}</span>
                        <strong className={band(s.pct)}>{formatPct(s.pct)}</strong>
                      </div>
                      <div className="meter-track"><div className={`meter-fill ${band(s.pct)}`} style={{ width: `${s.pct || 0}%` }} /></div>
                      <span className="meter-foot">{bandLabel(s.pct)} · Q{s.id.slice(1)} · {s.favorable} of {s.answered}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : <Skeleton h={220} />}
          </Card>

          <div className="grid-2-1">
            <Card>
              <CardHeader title="Submission trends" subtitle="Daily views, starts and submissions" />
              {data ? <FunnelTrend data={data.series} /> : <Skeleton h={280} />}
            </Card>
            <Card className="card-teal">
              <CardHeader title="Key survey insights" subtitle="Calculated from submitted responses" />
              {data && data.insights.length ? (
                <ul className="insights">
                  {data.insights.map((i) => (
                    <li key={i.text}><span className="insight-icon"><IconSpark size={14} /></span><span><Chip tone="muted">{i.question}</Chip> {i.text}</span></li>
                  ))}
                </ul>
              ) : data ? <EmptyState title="No responses yet" body="Insights appear once responses are submitted." /> : <Skeleton h={200} />}
            </Card>
          </div>

          <div className="grid-1-1">
            <Card>
              <CardHeader title="Response activity" subtitle="Submissions by hour of day (survey timezone)" />
              {data ? <ColumnChart data={data.hourly} xKey="hour" yKey="submissions" xFormatter={(h) => hourLabel(Number(h))} valueLabel="Submissions" /> : <Skeleton h={220} />}
            </Card>
            <Card>
              <CardHeader title="Respondents by country" subtitle="Share of submitted responses" />
              {data && data.countries.length ? (
                <DistributionHBars mode="count" data={data.countries.slice(0, 8).map((c) => ({ label: c.country, count: c.count, pct: c.pct }))} />
              ) : data ? <EmptyState title="No responses yet" /> : <Skeleton h={160} />}
              {data && data.countries.length > 8 && <p className="muted small note">Showing the top 8 of {data.countries.length} countries.</p>}
            </Card>
          </div>

          <div className="table-card">
            <div className="table-meta" style={{ justifyContent: 'space-between' }}>
              <span className="card-title">Recent submissions</span>
              <Link className="link-btn" to="/admin/responses">View all responses <IconArrowRight size={14} /></Link>
            </div>
            {data && data.recent.length ? (
              <div className="table-scroll">
                <table className="table compact">
                  <thead><tr><th>Respondent</th><th>Country</th><th>Submitted</th><th>Q1 · Review frequency</th><th>Q9 · Continue using</th><th>Q10 · Recommend</th><th>Time</th></tr></thead>
                  <tbody>
                    {data.recent.map((r) => (
                      <tr key={r.id}>
                        <td><span className="respondent">{r.name || '—'}</span><span className="muted small">{r.email}</span></td>
                        <td className="nowrap">{r.country || '—'}</td>
                        <td className="nowrap">{formatDate(r.date)}<span className="muted small">{formatTime(r.time)}</span></td>
                        <td><Chip>{r.answers.q1 as string}</Chip></td>
                        <td><Chip>{r.answers.q9 as string}</Chip></td>
                        <td><Chip>{r.answers.q10 as string}</Chip></td>
                        <td className="nowrap">{formatDuration(r.durationSec)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : data ? <EmptyState title="No submissions yet" /> : <div style={{ padding: 18 }}><Skeleton h={160} /></div>}
          </div>
        </>
      )}
    </div>
  );
}
