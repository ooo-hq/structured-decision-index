'use client';

import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowDown, ArrowUp, ArrowUpDown, ArrowUpRight, BadgeCheck, BookmarkCheck, Check, ChevronDown, Columns2, Crosshair, GitCompareArrows, ListChecks, ListFilter, Replace, Scan, ShieldAlert, ShieldCheck, TextSelect } from 'lucide-react';
import data from '@/public/structured-decisions.json';
import s from './benchmark.module.css';

const trackGroups = [
  {
    heading: 'Zils Primitives',
    tracks: [
      { label: 'Commit', icon: BookmarkCheck },
      { label: 'Supersession', icon: Replace },
      { label: 'Clarify', icon: ShieldAlert },
      { label: 'Approve', icon: ShieldCheck },
      { label: 'Verify', icon: BadgeCheck },
      { label: 'First Error', icon: Crosshair },
      { label: 'Keep', icon: ListFilter },
    ],
  },
  {
    heading: 'Core decisions',
    tracks: [
      { label: 'Choice', icon: ListChecks },
      { label: 'Match', icon: GitCompareArrows },
      { label: 'Span', icon: TextSelect },
      { label: 'Box', icon: Scan },
    ],
  },
];

const defaultTrack = trackGroups[0].tracks[0];

type Metric = 'score' | 'secondary';
type Dataset = typeof data[number];

const lowerIsBetter = (metric: string) => ['Brier loss', 'False binds', 'Input tokens', 'Memory tokens', 'False links', 'False saves', 'Wrong edits', 'Avg latency (ms)', 'Median latency (ms)'].includes(metric);

function format(metric: string, value: number) {
  if (metric === 'Input tokens' || metric === 'Memory tokens') return value.toLocaleString('en-US');
  if (metric === 'Avg latency (ms)' || metric === 'Median latency (ms)') return value === 0 ? '—' : value.toLocaleString('en-US') + ' ms';
  if (metric === 'Brier loss') return value.toFixed(4);
  if (metric === 'Mean IoU') return value.toFixed(3);
  if (['Accuracy', 'QA accuracy', 'Exact step', 'All retained', 'Tests pass', 'Exact target', 'Correct notes'].includes(metric) || metric.endsWith('F1') || metric === 'Exact assignment') return (value * 100).toFixed(1) + '%';
  return String(value);
}

function DatasetPicker({
  options,
  value,
  onChange,
}: {
  options: Dataset[];
  value: string;
  onChange: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className={s.select} ref={rootRef}>
      <button
        type="button"
        className={s.selectTrigger}
        role="combobox"
        aria-label="Dataset"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen(v => !v)}
      >
        <span>{value}</span>
        <ChevronDown size={18} aria-hidden="true" className={open ? s.chevronOpen : undefined} />
      </button>
      {open && (
        <ul className={s.selectMenu} role="listbox" aria-label="Dataset options">
          {options.map(d => {
            const active = d.name === value;
            return (
              <li key={d.name} role="option" aria-selected={active}>
                <button
                  type="button"
                  className={active ? s.selectOptionActive : s.selectOption}
                  onClick={() => {
                    onChange(d.name);
                    setOpen(false);
                  }}
                >
                  <span className={s.selectCheck} aria-hidden="true">
                    {active && <Check size={14} />}
                  </span>
                  <span>{d.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Table({ dataset }: { dataset: Dataset }) {
  const [sort, setSort] = useState<{ key: Metric; ascending: boolean }>({ key: 'score', ascending: false });
  const lowerWins = lowerIsBetter(dataset[sort.key === 'score' ? 'metric' : 'secondary']);
  const ranked = [...dataset.rows].sort((a, b) => (a[sort.key] - b[sort.key]) * (lowerWins ? 1 : -1));
  const rows = sort.ascending === lowerWins ? ranked : [...ranked].reverse();
  const heading = (key: Metric, name: string) => {
    const active = sort.key === key;
    const Icon = !active ? ArrowUpDown : sort.ascending ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={active ? sort.ascending ? 'ascending' : 'descending' : 'none'}>
        <button type="button" onClick={() => setSort({ key, ascending: active ? !sort.ascending : lowerIsBetter(name) })}>
          {name} <Icon size={13} aria-hidden="true" />
        </button>
      </th>
    );
  };
  return (
    <table className={s.table}>
      <caption className="sr-only">{dataset.name} results, {dataset.scope}</caption>
      <thead><tr>
        <th scope="col">#</th><th scope="col">Model</th><th scope="col">Setup</th>
        {heading('score', dataset.metric)}{heading('secondary', dataset.secondary)}
        <th scope="col">Runs</th>
      </tr></thead>
      <tbody>{rows.map(row => {
        const rank = ranked.findIndex(other => other[sort.key] === row[sort.key]) + 1;
        const isTop = rank === 1;
        return (
          <tr key={row.model + row.method}>
            <td className={isTop ? s.rankTop : undefined}>{rank}</td>
            <th scope="row">{row.model}<span>{row.method}</span></th>
            <td>{row.method}</td>
            <td>
              <div className={s.score}>
                <div aria-hidden="true">
                  <i className={isTop ? s.barTop : undefined} style={{ width: row.score * 100 + '%' }} />
                </div>
                <b className={isTop ? s.valTop : undefined}>{format(dataset.metric, row.score)}</b>
              </div>
            </td>
            <td>{format(dataset.secondary, row.secondary)}</td>
            <td>{row.runs}</td>
          </tr>
        );
      })}</tbody>
    </table>
  );
}

export function Results() {
  const [track, setTrack] = useState(defaultTrack);
  const [name, setName] = useState('');
  const sets = data.filter(d => d.track === track.label);
  const selected = sets.find(d => d.name === name) ?? sets[0];
  return (
    <section className={s.results} aria-label="Results by task">
      <div className={s.trackGroups}>
        {trackGroups.map((group, gi) => (
          <div key={group.heading} className={s.tracks} role="group" aria-label={group.heading}>
            <span className={s.trackGroupLabel}>{group.heading}</span>
            {group.tracks.map(t => (
              <button key={t.label} type="button" aria-pressed={t.label === track.label} onClick={() => { setTrack(t); setName(''); }}>
                <t.icon size={16} aria-hidden="true" />{t.label}
              </button>
            ))}
            {gi === 0 && (
              <div className={s.stressLink}>
                <a href="/comparison"><Columns2 size={15} aria-hidden="true" /> Compare</a>
                <a href="/stress"><Activity size={15} aria-hidden="true" /> Stress test</a>
              </div>
            )}
          </div>
        ))}
      </div>
      {selected && (
        <>
          <div className={s.controls}>
            <div>
              {sets.length > 1 ? (
                <DatasetPicker options={sets} value={selected.name} onChange={setName} />
              ) : <h2>{selected.name}</h2>}
              <span className={s.scope}>{selected.scope}</span>
              {track.label === 'Supersession' && (
                <a className={s.playgroundPill} href="/supersession">
                  Try playground <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              )}
            </div>
            <span className={s.metaLine}>
              {selected.cases.toLocaleString('en-US')} cases · {new Date(selected.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
            </span>
          </div>
          <p className={s.desc} aria-live="polite">{selected.description}</p>
          <Table key={selected.name} dataset={selected} />
          <div className={s.notes}>
            <p>{selected.notes} {selected.secondary === 'Brier loss' && 'Higher accuracy and lower Brier loss are better.'}</p>
            <p className={s.sourceNote}>{selected.source}</p>
          </div>
        </>
      )}
    </section>
  );
}
