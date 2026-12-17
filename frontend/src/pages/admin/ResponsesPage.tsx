import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../lib/auth';
import { useAdminData } from '../../lib/useAdminData';
import type { DateRange, Filters, ResponseRow, ResponsesPage as RP } from '../../lib/types';
import { QUESTIONS, type Question } from '../../survey/questions';
import { downloadText, formatDate, formatDuration, formatTime } from '../../lib/format';
import { Button, Chip, Drawer, EmptyState, ErrorState, PageHeader, Skeleton, Spinner } from '../../components/ui';
import { ActiveFilterChips, ALL_TIME, DateRangeFilter, QuestionFilters } from '../../components/Filters';
import { IconArrowDown, IconArrowUp, IconChevronLeft, IconChevronRight, IconChoice, IconCheckSquare, IconClock, IconDownload, IconInbox, IconSearch, IconText } from '../../components/Icons';
import { useRefreshKey } from './AdminLayout';

function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

const qIcon = (q: Question) => (q.type === 'text' ? <IconText size={14} /> : q.type === 'multi' ? <IconCheckSquare size={14} /> : <IconChoice size={14} />);

function AnswerCell({ q, value }: { q: Question; value: string | string[] }) {
  if (q.type === 'multi') {
    const arr = (value as string[]) || [];
    if (!arr.length) return <span className="muted">—</span>;
    return (
      <div className="chip-stack">
        {arr.slice(0, 3).map((v) => <Chip key={v} title={v}>{v}</Chip>)}
        {arr.length > 3 && <Chip tone="muted">+{arr.length - 3} more</Chip>}
      </div>
    );
  }
  if (q.type === 'text') return value ? <span className="text-cell" title={value as string}>{value as string}</span> : <span className="muted">—</span>;
  return value ? <Chip title={value as string}>{value as string}</Chip> : <span className="muted">—</span>;
}

export default function ResponsesPage() {
  const { request } = useAuth();
  const refreshKey = useRefreshKey();
  const [search, setSearch] = useState('');
  const [range, setRange] = useState<DateRange>(ALL_TIME);
  const [filters, setFilters] = useState<Filters>({});
  const [sortKey, setSortKey] = useState('submittedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const q = useDebounced(search.trim());

  const query = useMemo(() => ({ search: q, from: range.from, to: range.to, filters, sortKey, sortDir, page, pageSize }), [q, range, filters, sortKey, sortDir, page, pageSize]);
  useEffect(() => setPage(1), [q, range, filters, pageSize]);
  const { data, error, loading, reload } = useAdminData<RP>('admin.responses', query, refreshKey);

  const sortBy = (k: string) => {
    if (sortKey === k) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else { setSortKey(k); setSortDir(k === 'submittedAt' ? 'desc' : 'asc'); }
  };
  const SortIcon = ({ k }: { k: string }) => <span className="th-sort" aria-hidden>{sortKey === k ? (sortDir === 'asc' ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />) : null}</span>;

  const rows = data?.rows || [];
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () => {
    const s = new Set(selected);
    if (allOnPage) rows.forEach((r) => s.delete(r.id)); else rows.forEach((r) => s.add(r.id));
    setSelected(s);
  };
  const toggle = (id: string) => { const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); setSelected(s); };

  const doExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const res = await request<{ filename: string; csv: string }>('admin.export', { search: q, from: range.from, to: range.to, filters, ids: selected.size ? [...selected] : undefined }, { fresh: true });
      downloadText(res.filename, res.csv);
    } catch (e) {
      setExportError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const filtered = !!(q || range.from || range.to || Object.values(filters).some((v) => v?.length));

  return (
    <div className="page page-wide">
      <PageHeader
        title={`Responses${data ? ` [${data.totalAll}]` : ''}`}
        description="Every response includes the respondent’s name, work email and country. Handle these details with care."
      />

      <div className="toolbar">
        <label className="search">
          <IconSearch />
          <input type="search" placeholder="Search responses" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search responses" />
        </label>
        <DateRangeFilter value={range} onChange={setRange} />
        <QuestionFilters value={filters} onChange={setFilters} />
        <label className="select-wrap">
          <span className="sr-only">Country</span>
          <select className="filter-select" value={filters.country?.[0] || ''} onChange={(e) => setFilters({ ...filters, country: e.target.value ? [e.target.value] : [] })}>
            <option value="">All countries</option>
            {(data?.countries || []).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <div className="toolbar-spacer" />
        <Button onClick={doExport} loading={exporting} icon={<IconDownload size={15} />} disabled={!data || data.total === 0}>
          {selected.size ? `Export ${selected.size} selected` : filtered ? 'Export filtered CSV' : 'Export CSV'}
        </Button>
      </div>
      <ActiveFilterChips value={filters} onChange={setFilters} />
      {exportError && <ErrorState message={exportError} />}
      {error && <ErrorState message={error} onRetry={reload} />}

      <div className="table-card">
        <div className="table-meta">
          <span>{data ? (filtered ? `${data.total} of ${data.totalAll} responses match` : `${data.total} responses`) : 'Loading…'}</span>
          {selected.size > 0 && <span className="muted">· {selected.size} selected <button className="link-btn" onClick={() => setSelected(new Set())}>Clear</button></span>}
          {loading && data && <Spinner small />}
        </div>
        <div className="table-scroll" tabIndex={0} aria-label="Responses table">
          <table className="table responses-table">
            <thead>
              <tr>
                <th className="sticky-col col-check"><input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={toggleAll} /></th>
                <th className="sticky-col col-resp"><button className="th-btn" onClick={() => sortBy('name')}><span className="th-label">Respondent</span><SortIcon k="name" /></button></th>
                <th className="col-country"><button className="th-btn" onClick={() => sortBy('country')}><span className="th-label">Country</span><SortIcon k="country" /></button></th>
                <th className="col-time"><button className="th-btn" onClick={() => sortBy('submittedAt')}><span className="th-label"><IconClock size={14} /> Response time</span><SortIcon k="submittedAt" /></button></th>
                <th className="col-status">Submission status</th>
                {QUESTIONS.map((qq) => (
                  <th key={qq.id} className={qq.type === 'text' ? 'col-text' : 'col-q'}>
                    <button className="th-btn" onClick={() => sortBy(qq.id)} title={qq.text}>
                      <span className="th-icon">{qIcon(qq)}</span>
                      <span className="th-text"><b>Q{qq.number}</b> {qq.text}</span>
                      <SortIcon k={qq.id} />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!data && loading && Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}><td colSpan={19}><Skeleton h={20} /></td></tr>
              ))}
              {rows.map((r) => (
                <tr key={r.id} className={selected.has(r.id) ? 'selected' : ''} onClick={() => setOpenId(r.id)}>
                  <td className="sticky-col col-check" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.id}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} /></td>
                  <td className="sticky-col col-resp"><span className="respondent">{r.name || '—'}</span><span className="muted small ellipsis" title={r.email}>{r.email || r.id}</span></td>
                  <td>{r.country || <span className="muted">—</span>}</td>
                  <td className="nowrap">{formatDate(r.date)}<span className="muted small">{formatTime(r.time)}</span></td>
                  <td><Chip tone="success">Completed</Chip></td>
                  {QUESTIONS.map((qq) => <td key={qq.id}><AnswerCell q={qq} value={r.answers[qq.id]} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {data && !rows.length && (
            <EmptyState icon={<IconInbox size={22} />} title={filtered ? 'No responses match these filters' : 'No responses yet'} body={filtered ? 'Try widening the date range or clearing filters.' : 'Submitted responses will appear here automatically.'} />
          )}
        </div>
        {data && data.total > 0 && (
          <div className="pagination">
            <label className="muted small">Rows per page{' '}
              <select className="select-sm" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
                {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <span className="muted small">{(data.page - 1) * data.pageSize + 1}–{Math.min(data.page * data.pageSize, data.total)} of {data.total}</span>
            <div className="pager">
              <button className="icon-btn" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)} aria-label="Previous page"><IconChevronLeft /></button>
              <span className="small">Page {data.page} of {data.pages}</span>
              <button className="icon-btn" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)} aria-label="Next page"><IconChevronRight /></button>
            </div>
          </div>
        )}
      </div>

      <ResponseDrawer id={openId} onClose={() => setOpenId(null)} rows={rows} onNavigate={setOpenId} />
    </div>
  );
}

function ResponseDrawer({ id, onClose, rows, onNavigate }: { id: string | null; onClose: () => void; rows: ResponseRow[]; onNavigate: (id: string) => void }) {
  const { data, error, loading } = useAdminData<ResponseRow>('admin.response', { id: id || '' }, 0, !!id);
  const idx = rows.findIndex((r) => r.id === id);
  const r = id && data?.id === id ? data : null;
  return (
    <Drawer
      open={!!id}
      onClose={onClose}
      title={<><span className="muted small">Response</span><strong className="mono">{id}</strong></>}
      footer={
        <div className="drawer-nav">
          <Button size="sm" disabled={idx <= 0} onClick={() => onNavigate(rows[idx - 1].id)} icon={<IconChevronLeft size={14} />}>Newer</Button>
          <span className="muted small">{idx >= 0 ? `${idx + 1} of ${rows.length} on this page` : ''}</span>
          <Button size="sm" disabled={idx < 0 || idx >= rows.length - 1} onClick={() => onNavigate(rows[idx + 1].id)}>Older <IconChevronRight size={14} /></Button>
        </div>
      }
    >
      {error && id && <ErrorState message={error} />}
      {loading && !r && <div className="drawer-loading"><Spinner /></div>}
      {r && (
        <>
          <dl className="meta-grid">
            <div><dt>Name</dt><dd>{r.name || '—'}</dd></div>
            <div><dt>Email</dt><dd className="break">{r.email ? <a href={`mailto:${r.email}`}>{r.email}</a> : '—'}</dd></div>
            <div><dt>Country</dt><dd>{r.country || '—'}</dd></div>
            <div><dt>Submitted</dt><dd>{formatDate(r.date)} · {formatTime(r.time)}</dd></div>
            <div><dt>Status</dt><dd><Chip tone="success">Completed</Chip></dd></div>
            <div><dt>Completion time</dt><dd>{formatDuration(r.durationSec)}</dd></div>
            <div><dt>Device</dt><dd className="cap">{r.device || 'unknown'}</dd></div>
          </dl>
          <ol className="answer-list">
            {QUESTIONS.map((qq) => {
              const v = r.answers[qq.id];
              return (
                <li key={qq.id}>
                  <p className="answer-q"><span className="qbadge sm">{qq.number}</span>{qq.text}</p>
                  {qq.type === 'multi' ? (
                    (v as string[]).length ? <div className="chip-wrap">{(v as string[]).map((x) => <Chip key={x}>{x}</Chip>)}</div> : <span className="muted">No answer</span>
                  ) : qq.type === 'text' ? (
                    v ? <blockquote className="answer-text">{v as string}</blockquote> : <span className="muted">No answer</span>
                  ) : (v ? <Chip>{v as string}</Chip> : <span className="muted">No answer</span>)}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Drawer>
  );
}
