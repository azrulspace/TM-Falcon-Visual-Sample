import { useState } from 'react';
import { useUiMode } from '@/hooks/useUiMode';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { axisTicks } from '../charts';
import { formatValue, HEAT_MIN_TICKETS, type Domain, type GroupRow, type TrendLine } from './aggregate';
import { BLOCK_HOURS, blockLabel, WEEKDAY_NAMES, type Measure } from './query';

const FOCUS = 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary';
const tick = (value: number) => (value >= 1000 ? `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}K` : value.toLocaleString('en-US', { maximumFractionDigits: 1 }));

export interface ChartProps {
  rows: readonly GroupRow[];
  measure: Measure;
  unit: string;
  selected: string | null;
  onPick: (key: string) => void;
}

/** The look of the app's tooltip (`ui/tooltip`), for chart tips placed by hand. */
const TIP = 'pointer-events-none absolute z-10 w-max max-w-xs rounded-md bg-foreground px-3 py-1.5 text-xs text-background';

/** One layout for every chart tooltip: a title, compact value rows, and what a click does. */
function TipBody({ title, rows, hint }: { title: string; rows: ReadonlyArray<{ key: string; label: string; value: string; swatch?: string }>; hint?: string }) {
  return (
    <span className="flex flex-col gap-0.5 text-left">
      <span className="font-semibold">{title}</span>
      {rows.map((row) => (
        <span key={row.key} className="flex items-center gap-2">
          {row.swatch && <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', row.swatch)} />}
          <span className="flex-1">{row.label}</span>
          <span className="pl-3 font-mono font-semibold tabular-nums">{row.value}</span>
        </span>
      ))}
      {hint && <span className="pt-0.5">{hint}</span>}
    </span>
  );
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
function Hit({ row, unit, measure, selected, onPick, index, count, guide = false, children }: { row: GroupRow; unit: string; measure: Measure; selected: boolean; onPick: (key: string) => void; index: number; count: number; /** Over a line: a thin guide instead of a filled column, so the line stays visible. */ guide?: boolean; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${row.title}: ${formatValue(row.value, measure)} ${unit}, ${row.count} tickets. ${selected ? 'Selected. Click to clear.' : 'Click to select.'}`}
      onClick={() => onPick(row.key)}
      className={cn('group relative flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-end rounded-t-md transition-colors', !guide && 'hover:bg-muted', !guide && selected && 'bg-muted', FOCUS)}
    >
      {guide && <span aria-hidden="true" className={cn('pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 border-l border-dashed', selected ? 'border-foreground' : 'border-transparent group-hover:border-border-strong')} />}
      <span role="tooltip" className={cn(TIP, 'bottom-full mb-1 hidden group-hover:block group-focus-visible:block', index < count * 0.15 ? 'left-0' : index >= count * 0.85 && 'right-0')}>
        <TipBody
          title={row.title}
          rows={row.series.length ? row.series.map((s) => ({ key: s.key, label: s.label, value: formatValue(s.value, measure), swatch: s.swatch })) : [{ key: 'v', label: unit[0].toUpperCase() + unit.slice(1), value: formatValue(row.value, measure) }]}
          hint={selected ? 'Click to clear' : 'Click to narrow the other views'}
        />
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

const ADDITIVE: readonly Measure[] = ['count', 'repeat', 'impact'];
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
                <span key={s.key} className={cn('block min-w-0 flex-1 rounded-t-[3px]', dim(selected, row.key) ? 'bg-status-info-border' : s.swatch)} style={{ height: s.value === null ? 0 : s.value ? `${(s.value / top) * 100}%` : 2 }} />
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
            {/* The area reads as an amount, so it is drawn only for measures that add up (not a median or a rate). */}
            {full > 0 && ADDITIVE.includes(measure) && <polyline points={`${x(0)},100 ${points} ${x(full - 1)},100`} className="fill-status-info-tint stroke-none" />}
            <polyline points={points} vectorEffect="non-scaling-stroke" className="fill-none stroke-primary" strokeWidth={2} strokeLinejoin="round" />
            {full < rows.length && full > 0 && (
              <line x1={x(full - 1)} y1={y(rows[full - 1].value)} x2={x(full)} y2={y(rows[full].value)} vectorEffect="non-scaling-stroke" className="stroke-primary" strokeWidth={2} strokeDasharray="4 4" />
            )}
          </svg>
          <div className="absolute inset-0 flex">
            {rows.map((row, index) => (
              <Hit guide key={row.key} row={row} unit={unit} measure={measure} selected={selected === row.key} onPick={onPick} index={index} count={rows.length}>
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
export function TrendChart({ months, lines, measure, unit, selected, onPick, hint }: { months: readonly Domain[]; lines: readonly TrendLine[]; measure: Measure; unit: string; selected: string | null; onPick: (key: string) => void; /** Replaces the default help line under the chart. */ hint?: string }) {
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
        {/* Keyboard: focus the plot, then the arrow keys move between months, as the pointer does. */}
        <div
          role="group"
          tabIndex={0}
          aria-label="Values by month. Use the left and right arrow keys to read each month."
          className={cn('relative flex h-64 items-end border-b border-border-strong', FOCUS)}
          onMouseLeave={() => setHover(null)}
          onFocus={() => setHover((h) => h ?? months.length - 1)}
          onBlur={() => setHover(null)}
          onKeyDown={(event) => {
            const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
            if (!step) return;
            event.preventDefault();
            setHover((h) => Math.min(months.length - 1, Math.max(0, (h ?? months.length - 1) + step)));
          }}
        >
          <Axis top={top} ticks={ticks} />
          <div className="relative h-full flex-1">
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              {lines.map((line) => {
                const faded = selected !== null && selected !== line.key;
                // A month without a value is a gap in the line, never a drop to zero.
                const runs: string[][] = [[]];
                line.points.slice(0, full).forEach((p, i) => (p === null ? runs.push([]) : runs[runs.length - 1].push(`${x(i)},${y(p)}`)));
                return (
                  <g key={line.key} className={cn(line.stroke, faded && 'stroke-border-strong')}>
                    {runs.filter((run) => run.length).map((run) => (
                      <polyline key={run[0]} points={run.join(' ')} vectorEffect="non-scaling-stroke" fill="none" strokeWidth={selected === line.key ? 3 : 2} strokeLinejoin="round" />
                    ))}
                    {partial && full > 0 && line.points[full - 1] !== null && line.points[full] !== null && <line x1={x(full - 1)} y1={y(line.points[full - 1])} x2={x(full)} y2={y(line.points[full])} vectorEffect="non-scaling-stroke" strokeWidth={2} strokeDasharray="4 4" />}
                  </g>
                );
              })}
            </svg>
            {hover !== null && (
              <>
                {/* A guide and a dot on every line at the month, then the values, largest first. */}
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 border-l border-dashed border-border-strong" style={{ left: `${x(hover)}%` }} />
                {lines.map((line) =>
                  line.points[hover] === null ? null : (
                    <span key={line.key} aria-hidden="true" className={cn('pointer-events-none absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-card', line.swatch)} style={{ left: `${x(hover)}%`, bottom: `${100 - y(line.points[hover])}%` }} />
                  ),
                )}
                <span role="tooltip" className={cn(TIP, 'top-0', hover < months.length / 2 ? 'ml-3' : '-ml-3 -translate-x-full')} style={{ left: `${x(hover)}%` }}>
                  <TipBody
                    title={`${months[hover].title}${months[hover].partial ? ', partial' : ''} · ${unit}`}
                    rows={[...lines].sort((a, b) => (b.points[hover] ?? -1) - (a.points[hover] ?? -1)).map((line) => ({ key: line.key, label: line.label, value: formatValue(line.points[hover], measure), swatch: line.swatch }))}
                  />
                </span>
              </>
            )}
            <span className="sr-only" role="status">
              {hover === null ? '' : `${months[hover].title}: ${[...lines].sort((a, b) => (b.points[hover] ?? -1) - (a.points[hover] ?? -1)).map((line) => `${line.label} ${formatValue(line.points[hover], measure)}`).join(', ')}`}
            </span>
            <div className="absolute inset-0 flex">
              {months.map((month, i) => (
                <span key={month.key} onMouseEnter={() => setHover(i)} className="h-full flex-1" />
              ))}
            </div>
          </div>
        </div>
        <Labels rows={months} />
      </div>
      <p className="text-xs text-muted-foreground">
        {hint ?? 'Point at a month, or focus the chart and use the arrow keys, to compare the places. Select a place above to narrow the other views.'}{partial ? ` ${months[months.length - 1].title} is dashed.` : ''}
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
                  <span key={s.key} className="h-2.5 overflow-hidden rounded-full bg-border">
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
/** Text on each step, so the number stays readable on the darkest fill. */
const STEP_TEXT = ['text-muted-foreground', 'text-foreground', 'text-foreground', 'font-semibold text-primary-foreground'] as const;
const stepOf = (value: number, max: number) => (!value || !max ? 0 : Math.min(3, 1 + Math.floor((value / max) * 2.999)));
const BLOCKS = Array.from({ length: 24 / BLOCK_HOURS }, (_, b) => b * BLOCK_HOURS);

/**
 * Day of week by 3-hour block, with the value in every cell and the totals of each day and block.
 * A cell, a day or a block is a button: it selects that part and narrows the other views.
 */
export function WeekHourHeatmap({ cells, counts, rowTotals, colTotals, total, measure, unit, weekday, hour, onPick, scaleMax = null, scaleNote }: { cells: number[][]; counts: number[][]; rowTotals: number[]; colTotals: number[]; total: number; measure: Measure; unit: string; weekday: number | null; hour: number | null; onPick: (weekday: number | null, hour: number | null) => void; /** Shade against this instead of the busiest cell shown, so views compared side by side share one scale. */ scaleMax?: number | null; /** Says the shades are shared, beside the key. */ scaleNote?: string }) {
  const { isTablet } = useUiMode();
  const max = Math.max(0, ...cells.flat());
  const shadeMax = scaleMax ?? max;
  let peak: [number, number] = [0, 0];
  cells.forEach((row, d) => row.forEach((value, b) => value > cells[peak[0]][peak[1]] && (peak = [d, b])));
  const slow = measure === 'restore';
  // Hours go in the description, so a cell holds only the number and fits.
  const num = (value: number) => (slow ? value.toFixed(1) : formatValue(value, measure));
  const show = (value: number) => (slow && !value ? EMPTY_VALUE : num(value));
  const block = hour === null ? null : hour / BLOCK_HOURS;
  const inRow = (d: number) => weekday === d;
  const inCol = (b: number) => block === b;
  const isCell = (d: number, b: number) => inRow(d) && inCol(b);
  const dimmed = (d: number, b: number) => (weekday !== null && !inRow(d)) || (block !== null && !inCol(b));
  const head = cn('flex items-center justify-center rounded-md font-mono text-xs tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground', FOCUS);
  const size = isTablet ? 'h-11' : 'h-8';
  // Three different questions, each named: one cell, a whole day, a whole block. They need not agree.
  const word = slow ? 'Slowest' : 'Busiest';
  const topDay = rowTotals.indexOf(Math.max(...rowTotals));
  const topBlock = colTotals.indexOf(Math.max(...colTotals));
  const valueOf = (v: number) => (slow ? `median ${formatValue(v, measure)}` : `${formatValue(v, measure)} ${unit}`);
  const summary = [
    [`${word} cell`, `${WEEKDAY_NAMES[peak[0]]} ${blockLabel(BLOCKS[peak[1]])}`, valueOf(max)],
    [`${word} day`, `${WEEKDAY_NAMES[topDay]}, all blocks`, valueOf(rowTotals[topDay])],
    [`${word} block`, `${blockLabel(BLOCKS[topBlock])}, all days`, valueOf(colTotals[topBlock])],
  ] as const;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div role="grid" aria-label={`${unit} by day of week and 3-hour block`} className="grid grid-cols-[2.75rem_repeat(8,minmax(0,1fr))_3.75rem] gap-1">
        <div role="row" className="contents">
          <span />
          {BLOCKS.map((start, b) => (
            <button key={start} type="button" role="columnheader" aria-pressed={inCol(b) && weekday === null} aria-label={`${blockLabel(start)}, every day: ${formatValue(colTotals[b], measure)} ${unit}`} onClick={() => onPick(null, inCol(b) && weekday === null ? null : start)} className={cn(head, 'h-7', inCol(b) && 'bg-segment-active font-semibold text-foreground')}>
              {String(start).padStart(2, '0')}
            </button>
          ))}
          <span role="columnheader" className="flex h-7 items-center justify-end pr-1 text-xs text-muted-foreground">{slow ? 'Median' : 'All'}</span>
        </div>
        {cells.map((row, d) => (
          <div key={d} role="row" className="contents">
            <button type="button" role="rowheader" aria-pressed={inRow(d) && block === null} aria-label={`${WEEKDAY_NAMES[d]}, all day: ${formatValue(rowTotals[d], measure)} ${unit}`} onClick={() => onPick(inRow(d) && block === null ? null : d, null)} className={cn(head, size, 'justify-start pl-1 font-sans', inRow(d) && 'bg-segment-active font-semibold text-foreground')}>
              {WEEKDAY_NAMES[d]}
            </button>
            {row.map((value, b) => {
              const step = stepOf(value, shadeMax);
              const isPeak = max > 0 && peak[0] === d && peak[1] === b && weekday === null && hour === null;
              return (
                <Tooltip key={b}>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        role="gridcell"
                        aria-label={`${WEEKDAY_NAMES[d]} ${blockLabel(BLOCKS[b])}: ${show(value)} ${slow && !value ? `(fewer than ${HEAT_MIN_TICKETS} tickets)` : unit}${isPeak ? `, the ${slow ? 'slowest' : 'peak'}` : ''}`}
                        aria-selected={isCell(d, b)}
                        onClick={() => onPick(isCell(d, b) ? null : d, isCell(d, b) ? null : BLOCKS[b])}
                        className={cn('flex items-center justify-center rounded-md font-mono text-xs tabular-nums transition-colors', size, dimmed(d, b) ? 'bg-muted text-muted-foreground' : [STEPS[step], STEP_TEXT[step]], isCell(d, b) ? 'ring-2 ring-foreground' : isPeak && 'ring-1 ring-inset ring-foreground', 'hover:ring-2 hover:ring-ring', FOCUS)}
                      />
                    }
                  >
                    {show(value)}
                  </TooltipTrigger>
                  <TooltipContent className="text-xs">
                    <TipBody
                      title={`${WEEKDAY_NAMES[d]}, ${blockLabel(BLOCKS[b])}`}
                      rows={slow ? [{ key: 'm', label: value ? 'Median' : 'Too few for a median', value: value ? formatValue(value, measure) : '' }, { key: 'n', label: 'Tickets', value: String(counts[d][b]) }] : [{ key: 'v', label: unit[0].toUpperCase() + unit.slice(1), value: formatValue(value, measure) }]}
                      hint={isCell(d, b) ? 'Click to clear' : 'Click to narrow the other views'}
                    />
                  </TooltipContent>
                </Tooltip>
              );
            })}
            <span className={cn('flex items-center justify-end pr-1 font-mono text-xs tabular-nums', size, inRow(d) ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{num(rowTotals[d])}</span>
          </div>
        ))}
        <div role="row" className="contents">
          <span className="flex h-8 items-center pl-1 text-xs text-muted-foreground">{slow ? 'Median' : 'All'}</span>
          {colTotals.map((value, b) => (
            <span key={b} className={cn('flex h-8 items-center justify-center border-t border-border font-mono text-xs tabular-nums', inCol(b) ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
              {num(value)}
            </span>
          ))}
          <span className="flex h-8 items-center justify-end border-t border-border pr-1 font-mono text-xs font-semibold tabular-nums text-foreground">{num(total)}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{weekday !== null || hour !== null ? 'Click the selected cell, day or block again to clear it.' : 'Click a cell, a day or a block to narrow the other views.'}</span>
        {/* The numbers are in the cells, so the key only says which way the shades run. */}
        {scaleNote && <span className="ml-auto">{scaleNote}</span>}
        <span className="flex items-center gap-1.5" aria-hidden="true">
          {slow ? 'Faster' : 'Fewer'}
          <span className="flex gap-0.5">
            {STEPS.map((step) => (
              <span key={step} className={cn('size-3 rounded-[3px] border border-border', step)} />
            ))}
          </span>
          {slow ? 'Slower' : 'More'}
        </span>
      </div>
      {max > 0 && (
        <dl className="mt-auto grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-1 rounded-lg bg-muted p-3 text-xs">
          {summary.map(([label, where, v]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold text-foreground">{where}</dd>
              <dd className="text-right font-mono tabular-nums text-foreground">{v}</dd>
            </div>
          ))}
          {slow && <p className="col-span-3 pt-1 text-muted-foreground">Cells with fewer than {HEAT_MIN_TICKETS} tickets show {EMPTY_VALUE}.</p>}
        </dl>
      )}
    </div>
  );
}
