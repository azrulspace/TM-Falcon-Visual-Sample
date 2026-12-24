import { useUiMode } from '@/hooks/useUiMode';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart';
import { Bar, BarChart as RBarChart, CartesianGrid, Cell, Line, LineChart as RLineChart, ReferenceLine, XAxis, YAxis } from 'recharts';
import { formatValue, HEAT_MIN_TICKETS } from './aggregate';
import { BLOCK_HOURS, blockLabel, WEEKDAY_NAMES, type Measure } from './query';

const FOCUS = 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary';
const tick = (value: number) => (value >= 1000 ? `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}K` : value.toLocaleString('en-US', { maximumFractionDigits: 1 }));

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

/** A series of the main chart: its key, name and swatch class (`bg-…`), whose token also colours the marks. */
export interface ChartSeries {
  key: string;
  label: string;
  swatch: string;
}

/** One group of the main chart, with a value per series when there is a comparison. */
export interface ChartRow {
  key: string;
  label: string;
  title: string;
  value: number | null;
  count: number;
  partial?: boolean;
  series: ReadonlyArray<{ key: string; value: number | null }>;
}

interface MainChartProps {
  rows: readonly ChartRow[];
  /** The compared series; empty draws the view itself in the action colour. */
  series: readonly ChartSeries[];
  measure: Measure;
  unit: string;
  selectedGroup: string | null;
  selectedSeries: string | null;
  onPickGroup: (key: string) => void;
  /** Absent when a series cannot be picked (the baseline): the legend is then a plain key. */
  onPickSeries?: (key: string) => void;
}

/** The token behind a swatch class, for Recharts props: `bg-category-amber` gives `var(--category-amber)`. */
const tokenOf = (swatch: string) => `var(--${swatch.replace(/^bg-/, '')})`;
const QUIET = 'var(--status-info-border)';
const MUTED = 'var(--border-strong)';
const ONE: ChartSeries = { key: 'value', label: 'Value', swatch: 'bg-primary' };

/** Recharts rows: one per group, a field `s0`, `s1` … per series (safe CSS names for the chart colours). */
function chartData(rows: readonly ChartRow[], series: readonly ChartSeries[]) {
  return rows.map((r) => ({
    key: r.key,
    label: r.label,
    ...Object.fromEntries(series.length ? series.map((x, i) => [`s${i}`, r.series.find((v) => v.key === x.key)?.value ?? null]) : [['s0', r.value]]),
  }));
}

/** The one tooltip of the main chart: the group, every series largest first, and what a click does. */
function MainTip({ active, label, rows, series, measure, unit, selectedGroup }: { active?: boolean; label?: unknown; rows: readonly ChartRow[]; series: readonly ChartSeries[]; measure: Measure; unit: string; selectedGroup: string | null }) {
  const row = rows.find((r) => r.key === label);
  if (!active || !row) return null;
  const lines = series.length
    ? series.map((x) => ({ key: x.key, label: x.label, swatch: x.swatch, value: row.series.find((v) => v.key === x.key)?.value ?? null })).sort((a, b) => (b.value ?? -1) - (a.value ?? -1))
    : [{ key: 'v', label: unit[0].toUpperCase() + unit.slice(1), swatch: 'bg-primary', value: row.value }];
  return (
    <div className="grid min-w-40 gap-1.5 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-xs">
      <span className="font-semibold">{`${row.title}${row.partial ? ', partial' : ''}`}</span>
      {lines.map((l) => (
        <span key={l.key} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-[2px]', l.swatch)} />
          <span className="flex-1 text-muted-foreground">{l.label}</span>
          <span className="pl-3 font-mono font-semibold tabular-nums">{l.value === null ? 'Not in the data' : formatValue(l.value, measure)}</span>
        </span>
      ))}
      <span className="text-muted-foreground">{selectedGroup === row.key ? 'Click to clear' : 'Click to narrow the other views'}</span>
    </div>
  );
}

/** The legend of every compared chart: each entry is a button that picks its series. */
export function SeriesLegend({ series, selected, onPick }: { series: readonly ChartSeries[]; selected: string | null; onPick?: (key: string) => void }) {
  const { isTablet } = useUiMode();
  if (!series.length) return null;
  if (!onPick)
    return (
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {series.map((x) => (
          <span key={x.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn('size-2.5 rounded-[2px]', x.swatch)} />
            {x.label}
          </span>
        ))}
      </div>
    );
  return (
    <div role="group" aria-label="Series. Each is a button." className="flex flex-wrap gap-1.5">
      {series.map((x) => (
        <button
          key={x.key}
          type="button"
          aria-pressed={selected === x.key}
          onClick={() => onPick(x.key)}
          className={cn('inline-flex items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors', isTablet ? 'h-11' : 'h-7', selected === x.key ? 'border-ring bg-segment-active text-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground', FOCUS)}
        >
          <span aria-hidden="true" className={cn('size-2.5 rounded-[2px]', x.swatch)} />
          {x.label}
        </button>
      ))}
    </div>
  );
}

const AXIS = { tickLine: false, axisLine: false, tickMargin: 8, fontSize: 11 } as const;
const chartConfig = (series: readonly ChartSeries[]): ChartConfig => Object.fromEntries((series.length ? series : [ONE]).map((x, i) => [`s${i}`, { label: x.label, color: tokenOf(x.swatch) }]));
const indexOf = (state: { activeIndex?: unknown } | null | undefined) => (typeof state?.activeIndex === 'number' ? state.activeIndex : typeof state?.activeIndex === 'string' ? Number(state.activeIndex) : null);

/**
 * Groups in time order: a line, or columns when picked. One line or column per compared series.
 * A partial last period is dashed; a month a series does not have is a gap, never a drop to zero.
 * A click on the plot picks the group; the legend picks a series.
 */
export function TimeChart({ rows, series, kind, measure, unit, selectedGroup, selectedSeries, onPickGroup, onPickSeries }: MainChartProps & { kind: 'line' | 'bars' }) {
  const shown = series.length ? series : [ONE];
  const data = chartData(rows, series);
  const partial = kind === 'line' && rows.length > 1 && rows[rows.length - 1].partial;
  // The partial period gets its own dashed piece from the last full point, so the full line stays solid.
  const lineData = partial ? data.map((d, i) => ({ ...d, ...Object.fromEntries(shown.map((_, k) => [`p${k}`, i >= rows.length - 2 ? d[`s${k}` as keyof typeof d] : null])), ...Object.fromEntries(shown.map((_, k) => [`s${k}`, i === rows.length - 1 ? null : d[`s${k}` as keyof typeof d]])) })) : data;
  const colour = (x: ChartSeries, i: number) => (selectedSeries !== null && selectedSeries !== x.key ? MUTED : `var(--color-s${i})`);
  const pick = (state: { activeIndex?: unknown } | null | undefined) => {
    const i = indexOf(state);
    if (i !== null && rows[i]) onPickGroup(rows[i].key);
  };
  // Keys, not labels, so "Mar" of two years stay apart. Over 14 periods, every third is labelled.
  const xTicks = { tickFormatter: (k: string) => rows.find((r) => r.key === k)?.label ?? k, interval: 0, ticks: rows.length > 14 ? rows.filter((_, i) => i % 3 === 0).map((r) => r.key) : undefined };
  const tip = <ChartTooltip cursor={kind === 'line' ? { strokeDasharray: '4 4' } : true} content={<MainTip rows={rows} series={series} measure={measure} unit={unit} selectedGroup={selectedGroup} />} />;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SeriesLegend series={series} selected={selectedSeries} onPick={onPickSeries} />
      <ChartContainer config={chartConfig(series)} className="aspect-auto min-h-64 w-full flex-1 cursor-pointer" aria-label={`Chart of ${unit}. Click a ${kind === 'line' ? 'point' : 'column'} to narrow the other views.`}>
        {kind === 'line' ? (
          <RLineChart data={lineData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} onClick={pick} accessibilityLayer>
            <CartesianGrid vertical={false} strokeDasharray="4 4" />
            <XAxis dataKey="key" {...AXIS} {...xTicks} />
            <YAxis {...AXIS} width={40} tickFormatter={tick} />
            {selectedGroup !== null && <ReferenceLine x={selectedGroup} stroke="var(--foreground)" strokeDasharray="4 4" />}
            {tip}
            {shown.map((x, i) => (
              <Line key={x.key} dataKey={`s${i}`} name={x.label} type="linear" stroke={colour(x, i)} strokeWidth={selectedSeries === x.key ? 3 : 2} dot={series.length ? false : { r: 3, fill: colour(x, i), strokeWidth: 0 }} activeDot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
            ))}
            {partial && shown.map((x, i) => <Line key={`${x.key}-p`} dataKey={`p${i}`} legendType="none" tooltipType="none" type="linear" stroke={colour(x, i)} strokeWidth={2} strokeDasharray="4 4" dot={false} activeDot={false} isAnimationActive={false} />)}
          </RLineChart>
        ) : (
          <RBarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} onClick={pick} barCategoryGap="20%" accessibilityLayer>
            <CartesianGrid vertical={false} strokeDasharray="4 4" />
            <XAxis dataKey="key" {...AXIS} {...xTicks} />
            <YAxis {...AXIS} width={40} tickFormatter={tick} />
            {tip}
            {shown.map((x, i) => (
              <Bar key={x.key} dataKey={`s${i}`} name={x.label} radius={[3, 3, 0, 0]} maxBarSize={40} isAnimationActive={false}>
                {rows.map((r) => (
                  <Cell key={r.key} fill={(selectedGroup !== null && selectedGroup !== r.key) || (selectedSeries !== null && selectedSeries !== x.key) ? QUIET : `var(--color-s${i})`} />
                ))}
              </Bar>
            ))}
          </RBarChart>
        )}
      </ChartContainer>
      {partial && <p className="text-xs text-muted-foreground">{`${rows[rows.length - 1].title} is partial, so it is dashed.`}</p>}
    </div>
  );
}

/**
 * Categories: horizontal bars, so long names read in full. The caller sets the order (biggest first,
 * or the field's own order for bands). One bar per compared series in each row.
 */
export function CategoryBars({ rows, series, measure, unit, selectedGroup, selectedSeries, onPickGroup, onPickSeries }: MainChartProps) {
  const { isTablet } = useUiMode();
  const shown = series.length ? series : [ONE];
  const data = chartData(rows, series);
  const per = series.length ? Math.max(isTablet ? 44 : 32, 9 * shown.length + 14) : isTablet ? 44 : 32;
  const longest = Math.max(...rows.map((r) => r.label.length), 4);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SeriesLegend series={series} selected={selectedSeries} onPick={onPickSeries} />
      <ChartContainer config={chartConfig(series)} className="aspect-auto w-full flex-1 cursor-pointer" style={{ minHeight: rows.length * per + 32 }} aria-label={`Bar chart of ${unit}. Click a bar to narrow the other views.`}>
        <RBarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
          onClick={(state) => {
            const i = indexOf(state);
            if (i !== null && rows[i]) onPickGroup(rows[i].key);
          }}
          barCategoryGap={series.length ? '18%' : '28%'}
          barGap={1}
          accessibilityLayer
        >
          <CartesianGrid horizontal={false} strokeDasharray="4 4" />
          <XAxis type="number" {...AXIS} tickFormatter={tick} />
          <YAxis type="category" dataKey="key" tickFormatter={(k: string) => rows.find((r) => r.key === k)?.label ?? k} {...AXIS} width={Math.min(180, 20 + longest * 7)} />
          <ChartTooltip cursor content={<MainTip rows={rows} series={series} measure={measure} unit={unit} selectedGroup={selectedGroup} />} />
          {shown.map((x, i) => (
            <Bar key={x.key} dataKey={`s${i}`} name={x.label} radius={[0, 3, 3, 0]} maxBarSize={series.length ? 12 : 24} isAnimationActive={false}>
              {rows.map((r) => (
                <Cell key={r.key} fill={(selectedGroup !== null && selectedGroup !== r.key) || (selectedSeries !== null && selectedSeries !== x.key) ? QUIET : `var(--color-s${i})`} />
              ))}
            </Bar>
          ))}
        </RBarChart>
      </ChartContainer>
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

