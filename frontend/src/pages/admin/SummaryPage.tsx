import { useMemo, useState } from 'react';
import { useAdminData } from '../../lib/useAdminData';
import type { ChoiceSummary, DateRange, Filters, QuestionSummary, Summary, TextSummary } from '../../lib/types';
import { formatDate, formatTime } from '../../lib/format';
import { Card, EmptyState, ErrorState, PageHeader, Segmented, Skeleton } from '../../components/ui';
import { ActiveFilterChips, ALL_TIME, DateRangeFilter, QuestionFilters } from '../../components/Filters';
import { DistributionBars, DistributionHBars, TrendHeatmap } from '../../components/charts';
import { IconChart, IconCheckSquare, IconChoice, IconHBar, IconList, IconSearch, IconTable, IconText } from '../../components/Icons';
import { QUESTIONS } from '../../survey/questions';
import { useRefreshKey } from './AdminLayout';

type Mode = 'count' | 'pct';

export default function SummaryPage() {
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const [filters, setFilters] = useState<Filters>({});
  const [mode, setMode] = useState<Mode>('count');
  const refreshKey = useRefreshKey();
  const { data, error, loading, reload } = useAdminData<Summary>('admin.summary', { from: range.from, to: range.to, filters }, refreshKey);

  const jump = (id: string) => document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="page">
      <PageHeader title="Response summary" description="Question-by-question results. Percentages are based on the respondents who answered each question." />
      <div className="toolbar sticky-toolbar">
        <label className="jump">
          <IconList size={15} />
          <select aria-label="Jump to question" onChange={(e) => jump(e.target.value)} defaultValue="">
            <option value="" disabled>Jump to question…</option>
            {QUESTIONS.map((q) => <option key={q.id} value={q.id}>Q{q.number}. {q.text.slice(0, 70)}{q.text.length > 70 ? '…' : ''}</option>)}
          </select>
        </label>
        <Segmented label="Value display" value={mode} onChange={setMode} options={[{ value: 'count', label: '#', title: 'Show counts' }, { value: 'pct', label: '%', title: 'Show percentages' }]} />
        <DateRangeFilter value={range} onChange={setRange} />
        <QuestionFilters value={filters} onChange={setFilters} />
        {data && <span className="muted small toolbar-note">{data.totalResponses} responses in view</span>}
      </div>
      <ActiveFilterChips value={filters} onChange={setFilters} />
      {error && <ErrorState message={error} onRetry={reload} />}

      {!data && loading && QUESTIONS.slice(0, 3).map((q) => <Card key={q.id}><Skeleton h={28} w="70%" /><div style={{ height: 16 }} /><Skeleton h={260} /></Card>)}
      {data && data.totalResponses === 0 && (
        <Card><EmptyState icon={<IconChart size={22} />} title="No responses in this view" body="Once responses are submitted (or when you widen the filters), each question’s results appear here." /></Card>
      )}
      {data && data.totalResponses > 0 && data.questions.map((q, i) => <QuestionCard key={q.id} q={q} n={i + 1} mode={mode} />)}
    </div>
  );
}

function QuestionCard({ q, n, mode }: { q: QuestionSummary; n: number; mode: Mode }) {
  const icon = q.type === 'text' ? <IconText size={14} /> : q.type === 'multi' ? <IconCheckSquare size={14} /> : <IconChoice size={14} />;
  return (
    <section className="card q-card" id={`card-${q.id}`} aria-labelledby={`title-${q.id}`}>
      <header className="q-card-head">
        <span className="q-type">{icon}<b>{n}</b></span>
        <div>
          <h2 id={`title-${q.id}`} className="q-card-title">{q.text}</h2>
          <p className="muted">
            {q.answered} out of {q.total} {q.total === 1 ? 'person' : 'people'} answered this question.
            {q.type === 'multi' && <> {' '}{(q as ChoiceSummary).selections} total selections across {q.answered} respondents.</>}
          </p>
        </div>
      </header>
      {q.type === 'text' ? <TextBody q={q as TextSummary} /> : <ChoiceBody q={q as ChoiceSummary} mode={mode} />}
    </section>
  );
}

function ChoiceBody({ q, mode }: { q: ChoiceSummary; mode: Mode }) {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const long = narrow || q.type === 'multi' || q.options.some((o) => o.label.length > 26) || q.options.length > 6;
  const [tab, setTab] = useState<'overview' | 'trends'>('overview');
  const [view, setView] = useState<'vbar' | 'hbar' | 'table'>(long ? 'hbar' : 'vbar');
  const data = q.options.map((o) => ({ label: o.label, count: o.count, pct: o.pct }));
  if (!q.answered) return <EmptyState title="No answers yet" />;
  return (
    <>
      <div className="q-card-controls">
        <Segmented label="Summary view" value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Overview' }, { value: 'trends', label: 'Trends' }]} />
        {tab === 'overview' && (
          <Segmented label="Chart type" value={view} onChange={setView} options={[
            { value: 'table', label: <IconTable size={15} />, title: 'Table' },
            { value: 'hbar', label: <IconHBar size={15} />, title: 'Horizontal bars' },
            { value: 'vbar', label: <IconChart size={15} />, title: 'Vertical bars' }
          ]} />
        )}
      </div>
      {tab === 'trends' ? (
        <>
          <p className="muted small">{mode === 'pct' ? 'Share of that day’s answers' : 'Answers per day'} for each option. Darker cells mean more responses.</p>
          <TrendHeatmap options={q.options.map((o) => o.label)} trend={q.trend} mode={mode} />
        </>
      ) : view === 'vbar' ? (
        <DistributionBars data={data} mode={mode} />
      ) : view === 'hbar' ? (
        <DistributionHBars data={data} mode={mode} />
      ) : (
        <div className="table-scroll">
          <table className="table compact">
            <thead><tr><th>Answer</th><th className="num">Responses</th><th className="num">{q.type === 'multi' ? '% of respondents' : '% of answers'}</th>{q.type === 'multi' && <th className="num">% of selections</th>}</tr></thead>
            <tbody>
              {q.options.map((o) => (
                <tr key={o.label}><td>{o.label}</td><td className="num">{o.count}</td><td className="num">{o.pct}%</td>{q.type === 'multi' && <td className="num">{o.shareOfSelections}%</td>}</tr>
              ))}
            </tbody>
            <tfoot><tr><td>{q.type === 'multi' ? 'Respondents / selections' : 'Answered'}</td><td className="num">{q.type === 'multi' ? `${q.answered} / ${q.selections}` : q.answered}</td><td /> {q.type === 'multi' && <td />}</tr></tfoot>
          </table>
        </div>
      )}
      {q.type === 'multi' && tab === 'overview' && <p className="muted small note">Multi-select: each option’s percentage is the share of the {q.answered} respondents who selected it, so totals can exceed 100%.</p>}
    </>
  );
}

function TextBody({ q }: { q: TextSummary }) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(5);
  const items = useMemo(() => {
    const s = search.trim().toLowerCase();
    return s ? q.responses.filter((r) => r.text.toLowerCase().includes(s)) : q.responses;
  }, [q.responses, search]);
  if (!q.responses.length) return <EmptyState title="No written answers" body="This question is optional; blank answers are not counted." />;
  return (
    <div className="text-responses">
      <label className="search search-sm">
        <IconSearch size={14} />
        <input type="search" placeholder="Search written answers" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <ul>
        {items.slice(0, limit).map((r) => (
          <li key={r.id}>
            <p>{r.text}</p>
            <span className="muted small">{formatDate(r.date)} · {formatTime(r.time)} · <span className="mono">{r.id}</span></span>
          </li>
        ))}
      </ul>
      {!items.length && <p className="muted small">No answers match “{search}”.</p>}
      {items.length > limit && <button className="link-btn" onClick={() => setLimit(limit + 10)}>Show more ({items.length - limit} remaining)</button>}
    </div>
  );
}
