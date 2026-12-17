import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHOICE_QUESTIONS, type QuestionId } from '../survey/questions';
import type { DateRange, Filters } from '../lib/types';
import { toISODate } from '../lib/format';
import { IconCalendar, IconChevronDown, IconFilter, IconX } from './Icons';

export const ALL_TIME: DateRange = { from: '', to: '', preset: 'all' };

const PRESETS = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'custom', label: 'Custom range' }
];

function presetRange(p: string): DateRange {
  const today = new Date();
  const back = (n: number) => { const d = new Date(today); d.setDate(d.getDate() - (n - 1)); return toISODate(d); };
  switch (p) {
    case 'today': return { from: toISODate(today), to: toISODate(today), preset: p };
    case '7d': return { from: back(7), to: toISODate(today), preset: p };
    case '30d': return { from: back(30), to: toISODate(today), preset: p };
    case '90d': return { from: back(90), to: toISODate(today), preset: p };
    default: return ALL_TIME;
  }
}

/** Keeps an open popover inside the viewport (shifts it left if it would overflow the right edge). */
function useKeepInView(open: boolean) {
  const popRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!open || !el || window.innerWidth <= 640) return;
    el.style.left = '0px';
    const r = el.getBoundingClientRect();
    const overflow = r.right - (window.innerWidth - 16);
    if (overflow > 0) el.style.left = `${-Math.min(overflow, r.left - 16)}px`;
  }, [open]);
  return popRef;
}

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return { open, setOpen, ref };
}

export function DateRangeFilter({ value, onChange }: { value: DateRange; onChange: (r: DateRange) => void }) {
  const { open, setOpen, ref } = usePopover();
  const popRef = useKeepInView(open);
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  useEffect(() => { setFrom(value.from); setTo(value.to); }, [value]);
  const label = value.preset === 'custom'
    ? `${value.from || '…'} → ${value.to || '…'}`
    : PRESETS.find((p) => p.value === value.preset)?.label || 'All time';
  return (
    <div className="popover-wrap" ref={ref}>
      <button className="filter-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog">
        <IconCalendar /> <span>{label}</span> <IconChevronDown size={14} />
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label="Date range" ref={popRef}>
          <div className="preset-list">
            {PRESETS.filter((p) => p.value !== 'custom').map((p) => (
              <button key={p.value} className={value.preset === p.value ? 'active' : ''} onClick={() => { onChange(presetRange(p.value)); setOpen(false); }}>{p.label}</button>
            ))}
          </div>
          <div className="custom-range">
            <span className="field-label">Custom range</span>
            <div className="range-inputs">
              <label><span className="sr-only">From</span><input type="date" className="input" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
              <span className="muted">to</span>
              <label><span className="sr-only">To</span><input type="date" className="input" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
            </div>
            <button className="btn btn-primary btn-sm" disabled={!from && !to} onClick={() => { onChange({ from, to, preset: 'custom' }); setOpen(false); }}>Apply</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function QuestionFilters({ value, onChange }: { value: Filters; onChange: (f: Filters) => void }) {
  const { open, setOpen, ref } = usePopover();
  const popRef = useKeepInView(open);
  const [active, setActive] = useState<QuestionId>('q1');
  const count = Object.values(value).reduce((n, v) => n + (v?.length ? 1 : 0), 0);
  const q = CHOICE_QUESTIONS.find((x) => x.id === active)!;
  const selected = value[active] || [];
  const toggle = (opt: string) => {
    const next = selected.includes(opt) ? selected.filter((o) => o !== opt) : [...selected, opt];
    onChange({ ...value, [active]: next });
  };
  return (
    <div className="popover-wrap" ref={ref}>
      <button className={`filter-btn ${count ? 'has-value' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog">
        <IconFilter /> <span>Filters{count ? ` · ${count}` : ''}</span>
      </button>
      {open && (
        <div className="popover popover-wide" role="dialog" aria-label="Filter by answer" ref={popRef}>
          <div className="filter-cols">
            <ul className="filter-questions" role="listbox" aria-label="Question">
              {CHOICE_QUESTIONS.map((x) => (
                <li key={x.id}>
                  <button className={x.id === active ? 'active' : ''} onClick={() => setActive(x.id)} role="option" aria-selected={x.id === active}>
                    <span className="qnum">Q{x.number}</span>
                    <span className="ellipsis">{x.text}</span>
                    {value[x.id]?.length ? <span className="dot" aria-label="filter active" /> : null}
                  </button>
                </li>
              ))}
            </ul>
            <div className="filter-options">
              <p className="filter-qtext">Q{q.number}. {q.text}</p>
              {q.options!.map((o) => (
                <label key={o} className="check-row">
                  <input type="checkbox" checked={selected.includes(o)} onChange={() => toggle(o)} />
                  <span>{o}</span>
                </label>
              ))}
              <p className="field-help">Shows responses matching any selected answer for this question. Filters on different questions combine.</p>
            </div>
          </div>
          <div className="popover-footer">
            <button className="btn btn-ghost btn-sm" onClick={() => onChange({})} disabled={!count}>Clear all</button>
            <button className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ActiveFilterChips({ value, onChange }: { value: Filters; onChange: (f: Filters) => void }) {
  const entries = Object.entries(value).filter(([, v]) => v && v.length) as [QuestionId, string[]][];
  if (!entries.length) return null;
  return (
    <div className="active-filters">
      {entries.map(([qid, opts]) => (
        <span key={qid} className="chip chip-accent">
          Q{qid.slice(1)}: {opts.join(', ')}
          <button aria-label={`Remove Q${qid.slice(1)} filter`} onClick={() => onChange({ ...value, [qid]: [] })}><IconX size={12} /></button>
        </span>
      ))}
    </div>
  );
}
