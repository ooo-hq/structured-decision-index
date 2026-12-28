'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  BadgeCheck,
  BookmarkCheck,
  Check,
  ChevronDown,
  Crosshair,
  Gauge,
  GitCompareArrows,
  ListChecks,
  ListFilter,
  Lock,
  Replace,
  Scan,
  ShieldAlert,
  ShieldCheck,
  TextSelect,
  ToggleRight,
  type LucideIcon,
} from 'lucide-react';
import rawData from '@/public/structured-decisions.json';
import s from './benchmark.module.css';

type ScopeBadge = 'Sealed' | 'Held-out' | 'Unseen / OOD' | 'Replay' | 'Stress' | 'Pilot';
type RowRegime = 'off-the-shelf' | 'task-trained' | 'reference';
type RegimeFilter = 'all' | 'off-the-shelf' | 'task-trained';
type LatencyEnv = 'H200 local' | 'B300 local' | '4090 local' | 'Hosted API';
type SortKey = 'score' | 'secondary' | 'latencyMs';
type LayerId = 'primitives' | 'types' | 'research';

interface BenchmarkRow {
  model: string;
  setup: string;
  regime: RowRegime;
  score: number;
  secondary: number | null;
  latencyMs?: number | null;
  latencyEnv?: LatencyEnv | null;
  runs: number;
}

interface Dataset {
  id: string;
  track: string;
  tier: 'main' | 'ablation';
  name: string;
  scope: ScopeBadge;
  date: string;
  cases: number;
  metric: string;
  secondary: string;
  secondaryDenom?: number;
  latencyLabel?: string;
  description: string;
  notes: string;
  source: string;
  rows: BenchmarkRow[];
}

const data = rawData as Dataset[];

interface Track {
  label: string;
  slug: string;
  icon: LucideIcon;
  layer: LayerId;
}

interface TrackLayer {
  id: LayerId;
  heading: string;
  subtitle: string;
  tracks: Track[];
}

const trackLayers: TrackLayer[] = [
  {
    id: 'primitives',
    heading: 'Zils Primitives',
    subtitle: 'Recurring agent control jobs compiled onto Zils decision types.',
    tracks: [
      { label: 'Approve', slug: 'approve', icon: ShieldCheck, layer: 'primitives' },
      { label: 'Verify', slug: 'verify', icon: BadgeCheck, layer: 'primitives' },
      { label: 'Commit', slug: 'commit', icon: BookmarkCheck, layer: 'primitives' },
      { label: 'Supersession', slug: 'supersession', icon: Replace, layer: 'primitives' },
      { label: 'Clarify', slug: 'clarify', icon: ShieldAlert, layer: 'primitives' },
      { label: 'First Error', slug: 'first-error', icon: Crosshair, layer: 'primitives' },
      { label: 'Keep', slug: 'keep', icon: ListFilter, layer: 'primitives' },
    ],
  },
  {
    id: 'types',
    heading: 'Decision Types',
    subtitle: 'Low-level API formats — Choice (pick one), Noul (yes/no), Score (ordered scale) — that primitives build on.',
    tracks: [
      { label: 'Choice', slug: 'choice', icon: ListChecks, layer: 'types' },
      { label: 'Noul', slug: 'noul', icon: ToggleRight, layer: 'types' },
      { label: 'Score', slug: 'score', icon: Gauge, layer: 'types' },
    ],
  },
  {
    id: 'research',
    heading: 'Research tracks',
    subtitle: 'Exploratory benchmarks for argument binding and localization — outside the core Zils catalog.',
    tracks: [
      { label: 'Match', slug: 'match', icon: GitCompareArrows, layer: 'research' },
      { label: 'Span', slug: 'span', icon: TextSelect, layer: 'research' },
      { label: 'Box', slug: 'box', icon: Scan, layer: 'research' },
    ],
  },
];

const allTracks: Track[] = trackLayers.flatMap(g => g.tracks);
const defaultTrack: Track = trackLayers[0].tracks[0];
const primaryLayers = trackLayers.filter(l => l.id !== 'research');
const researchLayer = trackLayers.find(l => l.id === 'research')!;

const LOWER_IS_BETTER = new Set([
  'Brier loss',
  'Mean error (levels)',
  'False positive rate',
  'False triggers',
  'Escalation rate',
  'False binds',
  'Input tokens',
  'Memory tokens',
  'False links',
  'False saves',
  'Wrong edits',
  'Avg latency (ms)',
  'Median latency (ms)',
  'Median ms',
  'Avg ms',
]);

const lowerIsBetter = (metric: string) => LOWER_IS_BETTER.has(metric);

const PERCENT_METRICS = new Set([
  'Accuracy',
  'QA accuracy',
  'Grounded rate',
  'Escalation rate',
  'Exact step',
  'Exact set',
  'All retained',
  'Tests pass',
  'Exact target',
  'Correct notes',
  'Exact assignment',
  'False positive rate',
]);

const COUNT_METRICS = new Set([
  'Accuracy',
  'QA accuracy',
  'Grounded rate',
  'Exact step',
  'Exact set',
  'All retained',
  'Tests pass',
  'Exact target',
  'Correct notes',
  'Exact assignment',
]);

const SMALL_SPLIT_THRESHOLD = 150;

function formatSmallSplitCount(dataset: Dataset, row: BenchmarkRow): string | null {
  if (dataset.cases >= SMALL_SPLIT_THRESHOLD) return null;
  if (!COUNT_METRICS.has(dataset.metric) || row.runs !== 1) return null;
  if (row.regime === 'reference' && (row.model === 'Random step' || row.model === 'Uniform chance')) {
    return null;
  }
  const exact = row.score * dataset.cases;
  const rounded = Math.round(exact);
  if (Math.abs(exact - rounded) > 0.06) return null;
  return `${rounded}/${dataset.cases}`;
}

function renderLatencyValue(metric: string, value: number | null | undefined, env?: LatencyEnv | null) {
  if (value == null) return '—';
  const formatted = formatValue(metric, value);
  if (!env) return formatted;
  return (
    <span className={s.latencyCell}>
      <span>{formatted}</span>
      <span className={env === 'Hosted API' ? s.envApi : s.envLocal}>{env}</span>
    </span>
  );
}

function formatValue(metric: string, value: number | null | undefined) {
  if (value == null) return '—';
  if (metric === 'Input tokens' || metric === 'Memory tokens') return value.toLocaleString('en-US');
  if (
    metric === 'Avg latency (ms)' ||
    metric === 'Median latency (ms)' ||
    metric === 'Median ms' ||
    metric === 'Avg ms'
  ) {
    return value.toLocaleString('en-US') + ' ms';
  }
  if (metric === 'Brier loss') return value.toFixed(4);
  if (metric === 'Mean IoU' || metric === 'Mean error (levels)') return value.toFixed(3);
  if (PERCENT_METRICS.has(metric) || metric.endsWith('F1')) {
    return (value * 100).toFixed(1) + '%';
  }
  return value.toLocaleString('en-US');
}

function regimeLabel(regime: RowRegime) {
  if (regime === 'off-the-shelf') return 'Off-the-shelf';
  if (regime === 'task-trained') return 'Task-trained';
  return 'Reference';
}

function regimeClass(regime: RowRegime) {
  if (regime === 'off-the-shelf') return s.regimeOff;
  if (regime === 'task-trained') return s.regimeTrain;
  return s.regimeRef;
}

function DatasetPicker({
  options,
  value,
  onChange,
}: {
  options: Dataset[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = options.find(d => d.id === value) ?? options[0];
  const mainOptions = options.filter(d => d.tier !== 'ablation');
  const ablationOptions = options.filter(d => d.tier === 'ablation');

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

  const renderOption = (d: Dataset) => {
    const active = d.id === current.id;
    return (
      <li key={d.id} role="option" aria-selected={active}>
        <button
          type="button"
          className={active ? s.selectOptionActive : s.selectOption}
          onClick={() => {
            onChange(d.id);
            setOpen(false);
          }}
        >
          <span className={s.selectCheck} aria-hidden="true">
            {active && <Check size={14} />}
          </span>
          <span className={s.selectOptionName}>{d.name}</span>
          <span className={s.selectOptionCases}>{d.cases.toLocaleString('en-US')}</span>
        </button>
      </li>
    );
  };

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
        <span>{current.name}</span>
        <ChevronDown size={18} aria-hidden="true" className={open ? s.chevronOpen : undefined} />
      </button>
      {open && (
        <ul className={s.selectMenu} role="listbox" aria-label="Dataset options">
          {mainOptions.map(renderOption)}
          {ablationOptions.length > 0 && (
            <>
              <li className={s.selectGroupLabel} role="presentation">
                Pilots &amp; ablations
              </li>
              {ablationOptions.map(renderOption)}
            </>
          )}
        </ul>
      )}
    </div>
  );
}

function getMetricValue(row: BenchmarkRow, key: SortKey): number | null {
  if (key === 'score') return row.score;
  if (key === 'secondary') return row.secondary;
  return row.latencyMs ?? null;
}

function compareRows(a: BenchmarkRow, b: BenchmarkRow, key: SortKey, ascending: boolean) {
  const av = getMetricValue(a, key);
  const bv = getMetricValue(b, key);
  if (av == null && bv == null) return 0;
  if (av == null) return 1;
  if (bv == null) return -1;
  return ascending ? av - bv : bv - av;
}

function Table({
  dataset,
  regimeFilter,
}: {
  dataset: Dataset;
  regimeFilter: RegimeFilter;
}) {
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({
    key: 'score',
    ascending: false,
  });

  const hasLatency = Boolean(dataset.latencyLabel) || dataset.rows.some(r => r.latencyMs != null);
  const latencyHeading = dataset.latencyLabel ?? 'Median ms';

  const activeMetricName =
    sort.key === 'score'
      ? dataset.metric
      : sort.key === 'secondary'
        ? dataset.secondary
        : latencyHeading;

  const lowerWins = lowerIsBetter(activeMetricName);

  const competing = dataset.rows.filter(
    r => r.regime !== 'reference' && (regimeFilter === 'all' || r.regime === regimeFilter),
  );
  const references = dataset.rows.filter(r => r.regime === 'reference');

  const ranked = [...competing].sort((a, b) => compareRows(a, b, sort.key, lowerWins));
  const displayRows = [...competing].sort((a, b) => compareRows(a, b, sort.key, sort.ascending));

  const heading = (key: SortKey, name: string) => {
    const active = sort.key === key;
    const Icon = !active ? ArrowUpDown : sort.ascending ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={active ? (sort.ascending ? 'ascending' : 'descending') : 'none'}>
        <button
          type="button"
          onClick={() =>
            setSort({ key, ascending: active ? !sort.ascending : lowerIsBetter(name) })
          }
        >
          {name} <Icon size={13} aria-hidden="true" />
        </button>
      </th>
    );
  };

  const secondaryIsLatency = dataset.secondary.toLowerCase().includes('latency');

  const renderSecondary = (value: number | null, env?: LatencyEnv | null) => {
    if (value == null) return '—';
    if (secondaryIsLatency) {
      return renderLatencyValue(dataset.secondary, value, env);
    }
    const formatted = formatValue(dataset.secondary, value);
    if (dataset.secondaryDenom != null) {
      return (
        <>
          {formatted}
          <span className={s.denom}> / {dataset.secondaryDenom.toLocaleString('en-US')}</span>
        </>
      );
    }
    return formatted;
  };

  const colCount = hasLatency ? 7 : 6;

  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
      <caption className="sr-only">
        {dataset.name} results, {dataset.scope}
      </caption>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Model</th>
          <th scope="col">Setup</th>
          {heading('score', dataset.metric)}
          {heading('secondary', dataset.secondary)}
          {hasLatency && heading('latencyMs', latencyHeading)}
          <th scope="col">Runs</th>
        </tr>
      </thead>
      <tbody>
        {displayRows.map(row => {
          const val = getMetricValue(row, sort.key);
          const rank =
            val == null
              ? null
              : ranked.findIndex(other => getMetricValue(other, sort.key) === val) + 1;
          const isTop = rank === 1;
          const highlightScore = isTop && sort.key === 'score';
          const highlightSecondary = isTop && sort.key === 'secondary';
          const highlightLatency = isTop && sort.key === 'latencyMs';
          const countLabel = formatSmallSplitCount(dataset, row);

          return (
            <tr key={`${row.model}::${row.setup}`}>
              <td className={isTop ? s.rankTop : undefined}>{rank ?? '—'}</td>
              <th scope="row">
                <div className={s.modelName}>{row.model}</div>
                <span className={s.mobileSetup}>
                  <em className={regimeClass(row.regime)}>{regimeLabel(row.regime)}</em>
                  {row.setup}
                </span>
              </th>
              <td>
                <div className={s.setupCell}>
                  <span className={regimeClass(row.regime)}>{regimeLabel(row.regime)}</span>
                  <span className={s.setupText} title={row.setup}>{row.setup}</span>
                </div>
              </td>
              <td>
                <div className={s.score}>
                  <div aria-hidden="true">
                    <i
                      className={highlightScore ? s.barTop : undefined}
                      style={{ width: row.score * 100 + '%' }}
                    />
                  </div>
                  <span className={s.scoreVal}>
                    <b className={highlightScore ? s.valTop : undefined}>
                      {formatValue(dataset.metric, row.score)}
                    </b>
                    {countLabel && <span className={s.scoreCount}>{countLabel}</span>}
                  </span>
                </div>
              </td>
              <td className={highlightSecondary ? s.valTop : undefined}>
                {renderSecondary(row.secondary, row.latencyEnv)}
              </td>
              {hasLatency && (
                <td className={highlightLatency ? s.valTop : undefined}>
                  {renderLatencyValue(latencyHeading, row.latencyMs, row.latencyEnv)}
                </td>
              )}
              <td>{row.runs}</td>
            </tr>
          );
        })}

        {references.length > 0 && (
          <>
            <tr className={s.refDivider}>
              <td colSpan={colCount}>Reference controls &amp; baselines (unranked)</td>
            </tr>
            {references.map(row => {
              const countLabel = formatSmallSplitCount(dataset, row);
              return (
                <tr key={`${row.model}::${row.setup}`} className={s.refRow}>
                  <td>—</td>
                  <th scope="row">
                    <div className={s.modelName}>{row.model}</div>
                    <span className={s.mobileSetup}>
                      <em className={s.regimeRef}>Reference</em>
                      {row.setup}
                    </span>
                  </th>
                  <td>
                    <div className={s.setupCell}>
                      <span className={s.regimeRef}>Reference</span>
                      <span className={s.setupText} title={row.setup}>{row.setup}</span>
                    </div>
                  </td>
                  <td>
                    <div className={s.score}>
                      <div aria-hidden="true">
                        <i className={s.barRef} style={{ width: row.score * 100 + '%' }} />
                      </div>
                      <span className={s.scoreVal}>
                        <b>{formatValue(dataset.metric, row.score)}</b>
                        {countLabel && <span className={s.scoreCount}>{countLabel}</span>}
                      </span>
                    </div>
                  </td>
                  <td>{renderSecondary(row.secondary, row.latencyEnv)}</td>
                  {hasLatency && <td>{renderLatencyValue(latencyHeading, row.latencyMs, row.latencyEnv)}</td>}
                  <td>{row.runs}</td>
                </tr>
              );
            })}
          </>
        )}
      </tbody>
      </table>
    </div>
  );
}

export function Results() {
  const [track, setTrack] = useState<Track>(defaultTrack);
  const [datasetId, setDatasetId] = useState<string>('');
  const [regimeFilter, setRegimeFilter] = useState<RegimeFilter>('all');
  const hydratedRef = useRef(false);

  // Hydrate initial selection from URL query parameters (?track=...&dataset=...&regime=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramDataset = params.get('dataset');
    const paramTrack = params.get('track');
    const paramRegime = params.get('regime');

    if (paramDataset) {
      const match = data.find(d => d.id === paramDataset);
      if (match) {
        const matchedTrack = allTracks.find(t => t.label === match.track);
        if (matchedTrack) setTrack(matchedTrack);
        setDatasetId(match.id);
      }
    } else if (paramTrack) {
      const matchedTrack = allTracks.find(
        t => t.slug === paramTrack.toLowerCase() || t.label.toLowerCase() === paramTrack.toLowerCase(),
      );
      if (matchedTrack) {
        setTrack(matchedTrack);
        setDatasetId('');
      }
    }

    if (paramRegime === 'off-the-shelf' || paramRegime === 'task-trained') {
      setRegimeFilter(paramRegime);
    }

    hydratedRef.current = true;
  }, []);

  const sets = data.filter(d => d.track === track.label);
  const selected = sets.find(d => d.id === datasetId) ?? sets[0];

  const hasOffTheShelf = selected.rows.some(r => r.regime === 'off-the-shelf');
  const hasTaskTrained = selected.rows.some(r => r.regime === 'task-trained');
  const showRegimeFilter = hasOffTheShelf && hasTaskTrained;
  const effectiveRegime: RegimeFilter = showRegimeFilter ? regimeFilter : 'all';

  // Keep URL query parameters synchronized with the active view
  useEffect(() => {
    if (!hydratedRef.current || !selected) return;
    const params = new URLSearchParams(window.location.search);
    params.set('track', track.slug);
    params.set('dataset', selected.id);
    if (effectiveRegime !== 'all') {
      params.set('regime', effectiveRegime);
    } else {
      params.delete('regime');
    }
    const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [track.slug, selected, effectiveRegime]);

  const activeLayer = trackLayers.find(l => l.id === track.layer) ?? trackLayers[0];

  const selectLayer = (layer: TrackLayer) => {
    if (layer.id === activeLayer.id) return;
    setTrack(layer.tracks[0]);
    setDatasetId('');
    setRegimeFilter('all');
  };

  const secondaryLower = lowerIsBetter(selected.secondary);
  const hasLocalLatency = selected.rows.some(r => r.latencyEnv && r.latencyEnv !== 'Hosted API');
  const hasApiLatency = selected.rows.some(r => r.latencyEnv === 'Hosted API');
  const mixedLatencyEnvs = hasLocalLatency && hasApiLatency;

  return (
    <section className={s.results} aria-label="Results by task">
      <div className={s.layerHeader}>
        <div className={s.layerBar}>
          <div className={s.layerTabs} role="group" aria-label="Product layer">
            {primaryLayers.map(layer => (
              <button
                key={layer.id}
                type="button"
                aria-pressed={layer.id === activeLayer.id}
                onClick={() => selectLayer(layer)}
              >
                <span>{layer.heading}</span>
                <span className={s.layerCount}>{layer.tracks.length}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className={s.researchToggle}
            aria-pressed={activeLayer.id === 'research'}
            onClick={() => selectLayer(researchLayer)}
          >
            <span>{researchLayer.heading}</span>
            <span className={s.researchMeta}>Match · Span · Box</span>
          </button>
        </div>
        <p className={s.layerLead} aria-live="polite">
          {activeLayer.subtitle}
        </p>
      </div>

      <div className={s.tracks} role="group" aria-label={activeLayer.heading}>
        {activeLayer.tracks.map(t => {
          const count = data.filter(d => d.track === t.label).length;
          return (
            <button
              key={t.label}
              type="button"
              aria-pressed={t.label === track.label}
              onClick={() => {
                setTrack(t);
                setDatasetId('');
                setRegimeFilter('all');
              }}
            >
              <t.icon size={16} aria-hidden="true" />
              <span>{t.label}</span>
              <span className={s.trackCount}>{count}</span>
            </button>
          );
        })}
      </div>

      {selected && (
        <>
          <div className={s.controls}>
            <div>
              {sets.length > 1 ? (
                <DatasetPicker
                  options={sets}
                  value={selected.id}
                  onChange={id => {
                    setDatasetId(id);
                    setRegimeFilter('all');
                  }}
                />
              ) : (
                <h2>{selected.name}</h2>
              )}
              <span className={selected.scope === 'Sealed' ? `${s.scope} ${s.scopeSealed}` : s.scope}>
                {selected.scope === 'Sealed' && <Lock size={11} aria-hidden="true" />}
                {selected.scope}
              </span>
              {selected.tier === 'ablation' && <span className={s.ablationBadge}>Pilot / ablation</span>}
              {track.label === 'Supersession' && (
                <a className={s.playgroundPill} href="/supersession">
                  Try playground <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              )}
            </div>
            <span className={s.metaLine}>
              {selected.cases.toLocaleString('en-US')} cases ·{' '}
              {new Date(selected.date).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                timeZone: 'UTC',
              })}
            </span>
          </div>

          <div className={s.subHeader}>
            <p className={s.desc} aria-live="polite">
              {selected.description}
            </p>
            {showRegimeFilter && (
              <div className={s.regimeFilter} role="group" aria-label="Filter by training regime">
                {(
                  [
                    ['all', 'All'],
                    ['off-the-shelf', 'Off-the-shelf'],
                    ['task-trained', 'Task-trained'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={effectiveRegime === value}
                    onClick={() => setRegimeFilter(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <Table key={selected.id} dataset={selected} regimeFilter={effectiveRegime} />

          <div className={s.notes}>
            <p>
              {selected.notes}{' '}
              {secondaryLower && `Lower ${selected.secondary.toLowerCase()} is better. `}
              {mixedLatencyEnvs &&
                'Latency badges distinguish in-process GPU timings from Hosted API wall times.'}
            </p>
            <p className={s.sourceNote}>{selected.source}</p>
          </div>
        </>
      )}
    </section>
  );
}
