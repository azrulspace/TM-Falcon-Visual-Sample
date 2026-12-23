import { useState } from 'react';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { axisTicks } from '../charts';
import { formatValue, type Domain, type GroupRow, type TrendLine } from './aggregate';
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

/** Axis labels. A label with a second word ("Jan '26") puts it on a second line, so it never runs into its neighbour. */
function Labels({ rows }: { rows: ReadonlyArray<{ key: string; label: string }> }) {
  const twoLines = rows.some((row) => row.label.includes(' '));
  return (
    <div aria-hidden="true" className="ml-9 flex gap-0.5 pt-1.5">
      {rows.map((row) => {
        const [first, second] = row.label.split(' ');
        return (
          <span key={row.key} className="type-10 flex min-w-0 flex-1 flex-col items-center whitespace-nowrap text-muted-foreground">
            {first}
            {twoLines && <span className="font-semibold text-foreground">{second ?? '\u00a0'}</span>}
          </span>
        );
      })}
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
            <span className={cn('block w-full max-w-10 rounded-t-[4px]', !row.value ? 'bg-border-strong' : row.partial ? 'border border-b-0 border-dashed border-primary bg-status-info-tint' : dim(selected, row.key) ? 'bg-status-info-border' : 'bg-primary')} style={{ height: row.value ? `${(row.value / top) * 100}%` : 2 }} />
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

/** A line through the groups, for time. Every point is a button-wide column, so it is easy to hit. A partial last period is dashed and hollow. */
export function LineChart({ rows, measure, unit, selected, onPick }: ChartProps) {
  const ticks = axisTicks(Math.max(1, ...rows.map((r) => r.value ?? 0)));
  const top = ticks[ticks.length - 1];
  const x = (i: number) => ((i + 0.5) / rows.length) * 100;
  const y = (v: number | null) => 100 - ((v ?? 0) / top) * 100;
  const full = rows[rows.length - 1]?.partial ? rows.length - 1 : rows.length;
  const points = rows.slice(0, full).map((r, i) => `${x(i)},${y(r.value)}`).join(' ');
  return (
    <div role="group" aria-label="Line chart. Each point is a button." className="flex flex-col">
      <div className="relative flex h-64 items-end border-b border-border-strong">
        <Axis top={top} ticks={ticks} />
        <div className="relative h-full flex-1">
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {full > 0 && <polyline points={`${x(0)},100 ${points} ${x(full - 1)},100`} className="fill-status-info-tint stroke-none" />}
            <polyline points={points} vectorEffect="non-scaling-stroke" className="fill-none stroke-primary" strokeWidth={2} strokeLinejoin="round" />
            {full < rows.length && full > 0 && (
              <line x1={x(full - 1)} y1={y(rows[full - 1].value)} x2={x(full)} y2={y(rows[full].value)} vectorEffect="non-scaling-stroke" className="stroke-primary" strokeWidth={2} strokeDasharray="4 4" />
            )}
          </svg>
          <div className="absolute inset-0 flex">
            {rows.map((row, index) => (
              <Hit key={row.key} row={row} unit={unit} measure={measure} selected={selected === row.key} onPick={onPick} index={index} count={rows.length}>
                <span
                  aria-hidden="true"
                  className={cn('absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2', row.partial ? 'border-primary bg-card' : 'border-card', !row.partial && (selected === row.key ? 'bg-foreground' : 'bg-primary'))}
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

/**
 * Location over time: one line per top place. The legend entries are the buttons, so a place can be
 * selected (and the heatmap and table follow) without hunting for a thin line.
 */
export function TrendChart({ months, lines, measure, unit, selected, onPick }: { months: readonly Domain[]; lines: readonly TrendLine[]; measure: Measure; unit: string; selected: string | null; onPick: (key: string) => void }) {
  const { isTablet } = useUiMode();
  const [hover, setHover] = useState<number | null>(null);
  const ticks = axisTicks(Math.max(1, ...lines.flatMap((l) => l.points.map((p) => p ?? 0))));
  const top = ticks[ticks.length - 1];
  const x = (i: number) => ((i + 0.5) / months.length) * 100;
  const y = (v: number | null) => 100 - ((v ?? 0) / top) * 100;
  const partial = months[months.length - 1]?.partial;
  const full = partial ? months.length - 1 : months.length;
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Places in the chart. Each is a button." className="flex flex-wrap gap-1.5">
        {lines.map((line) => (
          <button
            key={line.key}
            type="button"
            aria-pressed={selected === line.key}
            onClick={() => onPick(line.key)}
            className={cn('inline-flex items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors', isTablet ? 'h-11' : 'h-7', selected === line.key ? 'border-ring bg-segment-active text-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground', FOCUS)}
          >
            <span aria-hidden="true" className={cn('h-0.5 w-3 rounded-full', line.swatch)} />
            {line.label}
          </button>
        ))}
      </div>
      <div className="flex flex-col">
        <div className="relative flex h-64 items-end border-b border-border-strong" onMouseLeave={() => setHover(null)}>
          <Axis top={top} ticks={ticks} />
          <div className="relative h-full flex-1">
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              {lines.map((line) => {
                const faded = selected !== null && selected !== line.key;
                const solid = line.points.slice(0, full).map((p, i) => `${x(i)},${y(p)}`).join(' ');
                return (
                  <g key={line.key} className={cn(line.stroke, faded && 'stroke-border-strong')}>
                    <polyline points={solid} vectorEffect="non-scaling-stroke" fill="none" strokeWidth={selected === line.key ? 3 : 2} strokeLinejoin="round" />
                    {partial && full > 0 && <line x1={x(full - 1)} y1={y(line.points[full - 1])} x2={x(full)} y2={y(line.points[full])} vectorEffect="non-scaling-stroke" strokeWidth={2} strokeDasharray="4 4" />}
                  </g>
                );
              })}
            </svg>
            <div className="absolute inset-0 flex">
              {months.map((month, i) => (
                <span key={month.key} onMouseEnter={() => setHover(i)} className={cn('h-full flex-1', hover === i && 'bg-muted')} />
              ))}
            </div>
          </div>
        </div>
        <Labels rows={months} />
      </div>
      <p aria-live="polite" className="min-h-4 text-xs text-muted-foreground">
        {hover === null
          ? `Point at a month to compare the places. ${partial ? `${months[months.length - 1].title} is dashed.` : ''}`
          : `${months[hover].title}: ${lines.map((l) => `${l.label} ${formatValue(l.points[hover], measure)}`).join(' · ')} ${unit}`}
      </p>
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

/** A value pinned over a cell: wider than the cell, so it can hold three or four digits. */
function CellLabel({ value, tone }: { value: string; tone: 'peak' | 'selected' }) {
  return (
    <span aria-hidden="true" className={cn('pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md border px-1.5 font-mono text-xs font-semibold tabular-nums shadow-xs', tone === 'peak' ? 'border-border bg-popover text-foreground' : 'border-ring bg-segment-active text-foreground')}>
      {value}
    </span>
  );
}

/**
 * Weekday by hour. A cell, a weekday or an hour is a button that narrows the other views. The margins
 * carry the totals (a figure per weekday, a bar per hour), the peak and the selected cell carry their
 * value, and the cell under the pointer is read out below, so the grid stays readable.
 */
export function WeekHourHeatmap({ cells, rowTotals, colTotals, measure, unit, weekday, hour, onPick }: { cells: number[][]; rowTotals: number[]; colTotals: number[]; measure: Measure; unit: string; weekday: number | null; hour: number | null; onPick: (weekday: number | null, hour: number | null) => void }) {
  const max = Math.max(0, ...cells.flat());
  const colMax = Math.max(1, ...colTotals);
  const [hover, setHover] = useState<[number, number] | null>(null);
  let peak: [number, number] = [0, 0];
  cells.forEach((row, d) => row.forEach((value, h) => value > cells[peak[0]][peak[1]] && (peak = [d, h])));
  const active = (d: number, h: number) => (weekday === null || weekday === d) && (hour === null || hour === h);
  const isPeak = (d: number, h: number) => max > 0 && peak[0] === d && peak[1] === h;
  const isCell = (d: number, h: number) => weekday === d && hour === h;
  const readout = hover ? `${WEEKDAY_NAMES[hover[0]]} ${hourLabel(hover[1])}: ${formatValue(cells[hover[0]][hover[1]], measure)} ${unit}` : weekday !== null || hour !== null ? 'Click the selected cell, day or hour again to clear it.' : 'Point at a cell to read it. Click a cell, day or hour to narrow the other views.';
  const total = measure === 'restore' ? 'Median' : 'Total';
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div role="grid" aria-label={`${unit} by day of week and hour`} className="grid grid-cols-[2.5rem_repeat(24,minmax(0,1fr))_3.5rem] gap-px pt-6" onMouseLeave={() => setHover(null)}>
        {cells.map((row, d) => (
          <div key={d} role="row" className="contents">
            <button type="button" aria-pressed={weekday === d && hour === null} onClick={() => onPick(weekday === d && hour === null ? null : d, null)} className={cn('h-7 rounded-sm pr-1 text-left text-xs text-muted-foreground hover:bg-muted hover:text-foreground', weekday === d && 'font-semibold text-foreground', FOCUS)}>
              {WEEKDAY_NAMES[d]}
            </button>
            {row.map((value, h) => (
              <button
                key={h}
                type="button"
                role="gridcell"
                aria-label={`${WEEKDAY_NAMES[d]} ${hourLabel(h)}: ${formatValue(value, measure)} ${unit}${isPeak(d, h) ? ', the peak' : ''}`}
                aria-selected={isCell(d, h)}
                onMouseEnter={() => setHover([d, h])}
                onFocus={() => setHover([d, h])}
                onClick={() => (isCell(d, h) ? onPick(null, null) : onPick(d, h))}
                className={cn('relative h-7 rounded-[3px]', active(d, h) ? STEPS[stepOf(value, max)] : 'bg-muted', isCell(d, h) ? 'ring-2 ring-foreground' : isPeak(d, h) && 'ring-1 ring-foreground', FOCUS)}
              >
                {isCell(d, h) ? <CellLabel value={formatValue(value, measure)} tone="selected" /> : isPeak(d, h) && weekday === null && hour === null && <CellLabel value={formatValue(value, measure)} tone="peak" />}
              </button>
            ))}
            <span className="flex h-7 items-center justify-end font-mono text-xs tabular-nums text-muted-foreground">{formatValue(rowTotals[d], measure)}</span>
          </div>
        ))}
        <span className="flex h-10 items-end text-xs text-muted-foreground" aria-hidden="true">{total}</span>
        {colTotals.map((value, h) => (
          <button
            key={h}
            type="button"
            aria-pressed={hour === h && weekday === null}
            aria-label={`${hourLabel(h)}, all days: ${formatValue(value, measure)} ${unit}`}
            onClick={() => onPick(null, hour === h && weekday === null ? null : h)}
            className={cn('group flex h-10 flex-col items-stretch justify-end rounded-sm hover:bg-muted', FOCUS)}
          >
            <span className={cn('block rounded-t-[2px]', hour === h ? 'bg-foreground' : 'bg-status-info-border group-hover:bg-primary')} style={{ height: `${Math.max(2, (value / colMax) * 100)}%` }} />
          </button>
        ))}
        <span />
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} aria-hidden="true" className={cn('text-center font-mono text-xs tabular-nums text-muted-foreground', h % 3 !== 0 && 'invisible', hour === h && 'font-semibold text-foreground')}>
            {String(h).padStart(2, '0')}
          </span>
        ))}
        <span />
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
          Peak: <span className="font-semibold">{WEEKDAY_NAMES[peak[0]]} {hourLabel(peak[1])}</span>, {formatValue(max, measure)} {unit}. Busiest day {WEEKDAY_NAMES[rowTotals.indexOf(Math.max(...rowTotals))]}, busiest hour {hourLabel(colTotals.indexOf(Math.max(...colTotals)))}.
        </p>
      )}
    </div>
  );
}
