import { useState } from 'react';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { axisTicks } from '../charts';
import { formatValue, type GroupRow } from './aggregate';
import { hourLabel, WEEKDAY_NAMES, type Measure } from './query';

const FOCUS = 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary';
const tick = (value: number) => (value >= 1000 ? `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}K` : value.toLocaleString('en-US', { maximumFractionDigits: 1 }));

export interface ChartProps {
  rows: readonly GroupRow[];
  measure: Measure;
  unit: string;
  selected: string | null;
  onPick: (key: string) => void;
}

/** The value axis and dashed guides shared by the column and line charts. */
function Axis({ top, ticks }: { top: number; ticks: number[] }) {
  return (
    <>
      <div aria-hidden="true" className="relative w-9 shrink-0 self-stretch">
        {ticks.map((t) => (
          <span key={t} className="type-10 absolute right-1 translate-y-1/2 tabular-nums text-muted-foreground" style={{ bottom: `${(t / top) * 100}%` }}>
            {tick(t)}
          </span>
        ))}
      </div>
      {ticks.slice(1).map((t) => (
        <span key={t} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border" style={{ bottom: `${(t / top) * 100}%` }} />
      ))}
    </>
  );
}

/** One hover and click target per group, over the full height, with a tooltip. */
function Hit({ row, unit, measure, selected, onPick, index, count, children }: { row: GroupRow; unit: string; measure: Measure; selected: boolean; onPick: (key: string) => void; index: number; count: number; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${row.title}: ${formatValue(row.value, measure)} ${unit}, ${row.count} tickets. ${selected ? 'Selected. Click to clear.' : 'Click to select.'}`}
      onClick={() => onPick(row.key)}
      className={cn('group relative flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-end rounded-t-md transition-colors hover:bg-muted', selected && 'bg-muted', FOCUS)}
    >
      <span role="tooltip" className={cn('pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2 py-1 text-left text-xs font-medium text-popover-foreground shadow-xs group-hover:block group-focus-visible:block', index < count * 0.15 ? 'left-0' : index >= count * 0.85 && 'right-0')}>
        {row.title} · {formatValue(row.value, measure)} {unit}
        {row.series.map((s) => (
          <span key={s.key} className="block font-normal text-muted-foreground">
            {s.label}: {formatValue(s.value, measure)} ({s.count} tickets)
          </span>
        ))}
        <span className="block font-normal text-muted-foreground">{selected ? 'Click to clear the selection' : 'Click to narrow the other views'}</span>
      </span>
      {children}
    </button>
  );
}

function Labels({ rows }: { rows: readonly GroupRow[] }) {
  return (
    <div aria-hidden="true" className="ml-9 flex gap-0.5 pt-1.5">
      {rows.map((row) => (
        <span key={row.key} className="type-10 min-w-0 flex-1 whitespace-nowrap text-center text-muted-foreground">
          {row.label}
        </span>
      ))}
    </div>
  );
}

const dim = (selected: string | null, key: string) => selected !== null && selected !== key;

/** Vertical columns, one per group. With a selection the other columns turn quiet. */
export function Columns({ rows, measure, unit, selected, onPick }: ChartProps) {
  const ticks = axisTicks(Math.max(1, ...rows.map((r) => r.value ?? 0)));
  const top = ticks[ticks.length - 1];
  return (
    <div role="group" aria-label="Chart. Each column is a button." className="flex flex-col">
      <div className="relative flex h-64 items-end gap-0.5 border-b border-border-strong">
        <Axis top={top} ticks={ticks} />
        {rows.map((row, index) => (
          <Hit key={row.key} row={row} unit={unit} measure={measure} selected={selected === row.key} onPick={onPick} index={index} count={rows.length}>
            <span className={cn('block w-full max-w-10 rounded-t-[4px]', !row.value ? 'bg-border-strong' : dim(selected, row.key) ? 'bg-status-info-border' : 'bg-primary')} style={{ height: row.value ? `${(row.value / top) * 100}%` : 2 }} />
          </Hit>
        ))}
      </div>
      <Labels rows={rows} />
    </div>
  );
}

/** Columns split side by side by the comparison series. */
export function GroupedColumns({ rows, measure, unit, selected, onPick }: ChartProps) {
  const values = rows.flatMap((r) => r.series.map((s) => s.value ?? 0));
  const ticks = axisTicks(Math.max(1, ...values));
  const top = ticks[ticks.length - 1];
  return (
    <div role="group" aria-label="Chart with a comparison. Each group is a button." className="flex flex-col">
      <div className="relative flex h-64 items-end gap-1 border-b border-border-strong">
        <Axis top={top} ticks={ticks} />
        {rows.map((row, index) => (
          <Hit key={row.key} row={row} unit={unit} measure={measure} selected={selected === row.key} onPick={onPick} index={index} count={rows.length}>
            <span className="flex h-full w-full max-w-16 items-end justify-center gap-px">
              {row.series.map((s) => (
                <span key={s.key} className={cn('block min-w-0 flex-1 rounded-t-[3px]', dim(selected, row.key) ? 'bg-status-info-border' : s.swatch)} style={{ height: s.value ? `${(s.value / top) * 100}%` : 2 }} />
              ))}
            </span>
          </Hit>
        ))}
      </div>
      <Labels rows={rows} />
    </div>
  );
}

/** A line through the groups, for time. Every point is a button-wide column, so it is easy to hit. */
export function LineChart({ rows, measure, unit, selected, onPick }: ChartProps) {
  const ticks = axisTicks(Math.max(1, ...rows.map((r) => r.value ?? 0)));
  const top = ticks[ticks.length - 1];
  const x = (i: number) => ((i + 0.5) / rows.length) * 100;
  const y = (v: number | null) => 100 - ((v ?? 0) / top) * 100;
  const points = rows.map((r, i) => `${x(i)},${y(r.value)}`).join(' ');
  return (
    <div role="group" aria-label="Line chart. Each point is a button." className="flex flex-col">
      <div className="relative flex h-64 items-end border-b border-border-strong">
        <Axis top={top} ticks={ticks} />
        <div className="relative h-full flex-1">
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <polyline points={`${x(0)},100 ${points} ${x(rows.length - 1)},100`} className="fill-status-info-tint stroke-none" />
            <polyline points={points} vectorEffect="non-scaling-stroke" className="fill-none stroke-primary" strokeWidth={2} strokeLinejoin="round" />
          </svg>
          <div className="absolute inset-0 flex">
            {rows.map((row, index) => (
              <Hit key={row.key} row={row} unit={unit} measure={measure} selected={selected === row.key} onPick={onPick} index={index} count={rows.length}>
                <span
                  aria-hidden="true"
                  className={cn('absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-card', selected === row.key ? 'bg-foreground' : 'bg-primary')}
                  style={{ bottom: `${100 - y(row.value)}%` }}
                />
              </Hit>
            ))}
          </div>
        </div>
      </div>
      <Labels rows={rows} />
    </div>
  );
}

/** Ranked horizontal bars, for places and other long lists. Shows the top `limit`. */
export function RankedBars({ rows, measure, unit, selected, onPick, limit = 12 }: ChartProps & { limit?: number }) {
  const { isTablet } = useUiMode();
  const shown = rows.slice(0, limit);
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0), ...rows.flatMap((r) => r.series.map((s) => s.value ?? 0)));
  return (
    <div className="flex flex-col gap-1">
      <ul className="flex flex-col gap-0.5">
        {shown.map((row) => (
          <li key={row.key}>
            <button
              type="button"
              aria-pressed={selected === row.key}
              onClick={() => onPick(row.key)}
              className={cn('grid w-full grid-cols-[minmax(0,9rem)_minmax(0,1fr)_5rem] items-center gap-3 rounded-md px-2 text-left text-xs transition-colors hover:bg-muted', isTablet ? 'min-h-11' : 'min-h-8', selected === row.key && 'bg-muted', FOCUS)}
            >
              <span className="truncate font-medium text-foreground" title={row.title}>
                {row.label}
                {row.note && <span className="ml-1.5 font-normal text-muted-foreground">{row.note}</span>}
              </span>
              <span className="flex flex-col gap-0.5">
                {(row.series.length ? row.series : [{ key: 'v', value: row.value, swatch: 'bg-primary' }]).map((s) => (
                  <span key={s.key} className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <span className={cn('block h-full rounded-full', dim(selected, row.key) ? 'bg-status-info-border' : s.swatch)} style={{ width: `${((s.value ?? 0) / max) * 100}%` }} />
                  </span>
                ))}
              </span>
              <span className="text-right font-mono tabular-nums text-foreground">{row.series.length ? row.series.map((s) => formatValue(s.value, measure)).join(' / ') : formatValue(row.value, measure)}</span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length > limit && (
        <p className="px-2 text-xs text-muted-foreground">
          Top {limit} of {rows.length} by {unit}. The table below has them all.
        </p>
      )}
    </div>
  );
}

const STEPS = ['bg-muted', 'bg-status-info-tint', 'bg-status-info-border', 'bg-primary'] as const;
const stepOf = (value: number, max: number) => (!value || !max ? 0 : Math.min(3, 1 + Math.floor((value / max) * 2.999)));

/**
 * Weekday by hour. A cell, a weekday or an hour is a button that narrows the other views. The cell
 * under the pointer is read out in the line below, so the grid stays free of text.
 */
export function WeekHourHeatmap({ cells, measure, unit, weekday, hour, onPick }: { cells: number[][]; measure: Measure; unit: string; weekday: number | null; hour: number | null; onPick: (weekday: number | null, hour: number | null) => void }) {
  const max = Math.max(0, ...cells.flat());
  const [hover, setHover] = useState<[number, number] | null>(null);
  const active = (d: number, h: number) => (weekday === null || weekday === d) && (hour === null || hour === h);
  let peak: [number, number] = [0, 0];
  cells.forEach((row, d) => row.forEach((value, h) => value > cells[peak[0]][peak[1]] && (peak = [d, h])));
  const readout = hover ? `${WEEKDAY_NAMES[hover[0]]} ${hourLabel(hover[1])} · ${formatValue(cells[hover[0]][hover[1]], measure)} ${unit}` : weekday !== null || hour !== null ? 'Click the selected cell, day or hour again to clear it.' : 'Point at a cell to read it. Click to narrow the other views.';
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div role="grid" aria-label={`${unit} by day of week and hour`} className="grid grid-cols-[2.25rem_repeat(24,minmax(0,1fr))] gap-px" onMouseLeave={() => setHover(null)}>
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <button key={h} type="button" aria-pressed={hour === h && weekday === null} aria-label={`Hour ${hourLabel(h)}`} onClick={() => onPick(null, hour === h && weekday === null ? null : h)} className={cn('type-10 h-5 rounded-sm text-center tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground', hour === h && 'font-semibold text-foreground', FOCUS)}>
            {h % 3 === 0 ? String(h).padStart(2, '0') : ''}
          </button>
        ))}
        {cells.map((row, d) => (
          <div key={d} role="row" className="contents">
            <button type="button" aria-pressed={weekday === d && hour === null} onClick={() => onPick(weekday === d && hour === null ? null : d, null)} className={cn('h-6 rounded-sm pr-1 text-left text-xs text-muted-foreground hover:bg-muted hover:text-foreground', weekday === d && 'font-semibold text-foreground', FOCUS)}>
              {WEEKDAY_NAMES[d]}
            </button>
            {row.map((value, h) => (
              <button
                key={h}
                type="button"
                role="gridcell"
                aria-label={`${WEEKDAY_NAMES[d]} ${hourLabel(h)}: ${formatValue(value, measure)} ${unit}`}
                aria-selected={weekday === d && hour === h}
                onMouseEnter={() => setHover([d, h])}
                onFocus={() => setHover([d, h])}
                onClick={() => (weekday === d && hour === h ? onPick(null, null) : onPick(d, h))}
                className={cn('h-6 rounded-[3px] transition-[outline]', STEPS[stepOf(value, max)], !active(d, h) && 'bg-muted', weekday === d && hour === h && 'ring-2 ring-foreground', FOCUS)}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span aria-live="polite" className="min-h-4">{readout}</span>
        <span className="flex items-center gap-1" aria-hidden="true">
          Less
          {STEPS.map((step) => (
            <span key={step} className={cn('size-3 rounded-[3px] border border-border', step)} />
          ))}
          More
        </span>
      </div>
      {max > 0 && (
        <p className="mt-auto rounded-lg bg-muted p-3 text-xs text-foreground">
          Peak: <span className="font-semibold">{WEEKDAY_NAMES[peak[0]]} {hourLabel(peak[1])}</span>, {formatValue(max, measure)} {unit}. Rows are days, columns the hour the alarm started.
        </p>
      )}
    </div>
  );
}
