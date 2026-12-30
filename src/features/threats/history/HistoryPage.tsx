import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { BarChart3, CircleSlash, Grid3x3, Lightbulb, MapPinned, PanelRightOpen, RotateCcw, SearchX, X } from 'lucide-react';
import { BENTO_PANEL, BENTO_SHELL, BentoCard, Details, SourceNote } from '@/components/common/Bento';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Button, buttonVariants } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { threatPath } from '../rules';
import { ThreatPageBar } from '../ThreatPageBar';
import { measureOf } from './explore/aggregate';
import { PeriodPicker, PlacePicker, SavedViewsMenu } from './explore/ScopeControls';
import { FindingCard, ShowInCharts } from './explore/Finding';
import { blockOf, drillFilters, HISTORY_SHOWS, MEASURES, parseHistory, placeName, rankChoices, rankLevel, upOne, historyParams, type PlaceLevel } from './explore/query';
import { RANGE_LABEL, YEARS } from './explore/range';
import { RankedTable } from './explore/RankedTable';
import { deleteView, listViews, saveView, type SavedView } from './explore/savedViews';
import { CategoryBars, TimeChart, WeekHourHeatmap } from './explore/Charts';
import { FaultTickets, FaultTimes } from './explore/FaultTimes';
import { FieldMenu, FilterChips, FilterPanel, MeasureMenu, NarrowedNote, YearPicker } from './explore/QuestionControls';
import {
  asHistory,
  baselineRows,
  chartRows,
  compareLabel,
  DEFAULT_EXPLORE,
  exploreFindings,
  exploreHeatmap,
  exploreHours,
  exploreParams,
  exploreRanked,
  exploreRecords,
  exploreTickets,
  FIELD,
  FINDING_MIN,
  FINDING_RATIO,
  fromHistory,
  hoursOf,
  lineable,
  NO_PICK,
  OTHER,
  parseExplore,
  pickedTickets,
  quarterCoverage,
  resolvedChart,
  seriesOf,
  settle,
  timePickLabel,
  unknownRain,
  usesRain,
  type ChartKind,
  type ExploreQuery,
  type ExploreSelection,
  type FindingResult,
  type RainWindow,
} from './explore/model';

const MINE_KEY = 'falcon_history_mine';

/** "My view" kept in this tab: only for the same view (a reload) or the way back from Hotspots, never a stale one. */
function restoreMine(viewKey: string, keepMine: boolean): string | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(MINE_KEY) ?? 'null') as { mine?: unknown; at?: unknown } | null;
    if (!saved || typeof saved.mine !== 'string' || (saved.at !== viewKey && !keepMine)) return null;
    return saved.mine === viewKey ? null : saved.mine;
  } catch {
    return null;
  }
}

/** A compared chart keeps about this many bars in all, so each bar stays wide enough to read. */
const COMPARE_BARS = 60;
/** Categories with an order of their own, drawn in that order and not biggest first. */
const ORDERED_FIELDS = ['restoreBand', 'rain', 'rainAmount'];
const TIME_FIELDS = ['month', 'quarter', 'weekday', 'block', 'year'];
/** The engineer's own last question, for "Return to my view". */

/**
 * History and patterns. The page is read top down: the scope (where, when,
 * filters) applies to every card; one finding follows it; the question card is what the engineer
 * builds (measure, group by, compare, chart); when faults start (every hour, the tickets, the
 * week in one grid) and the ranked table follow the same measure. A click on any chart narrows the other cards, which say so. Show in charts and a drill in the
 * table explore; only the engineer's own choices become "my view".
 */
export function HistoryPage() {
  const { isTablet } = useUiMode();
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';
  const [params, setParams] = useSearchParams();
  const placeAndPeriod = parseHistory(params).query.filters;
  const { query, selection: asked } = parseExplore(params, placeAndPeriod);
  const paramsOf = (q: ExploreQuery, s: ExploreSelection = NO_PICK) => exploreParams(q, s, historyParams(asHistory(q)));
  const key = paramsOf(query, asked).toString();
  // Findings depend on the question, not on the chart picks, so a click never recounts them.
  const viewKey = paramsOf(query).toString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const findings = useMemo(() => exploreFindings(query), [viewKey]);

  const data = useMemo(() => {
    const rows = chartRows(query, asked);
    // A pick that is not on the chart any more (an old link) is ignored.
    const series = seriesOf(query);
    const selection = {
      ...asked,
      bar: asked.bar === null || rows.some((r) => r.key === asked.bar) ? asked.bar : null,
      series: asked.series === null || series.some((x) => x.key === asked.series) ? asked.series : null,
    };
    const picked = pickedTickets(query, selection);
    return {
      rows,
      series,
      selection,
      baseline: baselineRows(query, selection, rows),
      heat: exploreHeatmap(query, selection),
      times: exploreHours(query, selection),
      tickets: exploreTickets(query, selection),
      total: picked.length,
      value: measureOf(picked, query.measure, query.measure === 'rate' ? hoursOf(query, {}) : null),
      unknown: unknownRain(query, selection),
      ranked: exploreRanked(query, selection, rankLevel(asHistory(query))),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const { selection, heat } = data;

  // "My view" (brief: restores the original measure, filters, breakdown and comparison, even after further
  // exploration). Null until the engineer explores (Show in charts, a drill, a step up the trail); then it
  // holds the view from before and stays put, whatever else changes, until Return to my view or a saved
  // view. It survives a reload of the same view and the way back from Hotspots, so GIS needs no rebuild.
  const location = useLocation();
  const [mine, setMine] = useState<string | null>(() => restoreMine(viewKey, (location.state as { keepMine?: boolean } | null)?.keepMine === true));
  useEffect(() => {
    sessionStorage.setItem(MINE_KEY, JSON.stringify({ mine: mine ?? viewKey, at: viewKey }));
  }, [mine, viewKey]);
  const exploring = mine !== null && mine !== viewKey;
  const [views, setViews] = useState<SavedView[]>(listViews);
  const [findingsOpen, setFindingsOpen] = useState(false);

  /** Every change of view goes through here. Exploring first keeps the current view as "my view". */
  const go = (next: ExploreQuery, pick: ExploreSelection = NO_PICK, { push = false } = {}) => {
    setParams(paramsOf(next, pick), { replace: !push });
  };
  const choose = (next: ExploreQuery) => go(next);
  const explore = (next: ExploreQuery) => {
    setMine((m) => m ?? viewKey);
    go(next, NO_PICK, { push: true });
  };
  const pickChange = (pick: ExploreSelection) => go(query, pick);
  const clearPicks = () => pickChange(NO_PICK);
  const returnToMine = () => {
    if (mine !== null) setParams(new URLSearchParams(mine), { replace: false });
    setMine(null);
  };

  useEffect(() => {
    if (selection.bar === null && selection.series === null && timePickLabel(selection) === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"],[role="menu"]')) clearPicks();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // The question of the chart card, apart from the scope: Reset chart brings these back and keeps where, when and the filters.
  const QUESTION_KEYS = ['measure', 'groupBy', 'compare', 'years', 'chart', 'rainWindow'] as const;
  const questionChanged = QUESTION_KEYS.some((k) => JSON.stringify(query[k]) !== JSON.stringify(DEFAULT_EXPLORE[k]));
  const { measure: m, groupBy, compare, years, chart: ch, rainWindow } = DEFAULT_EXPLORE;
  const resetQuestion = () => choose(settle({ ...query, measure: m, groupBy, compare, years, chart: ch, rainWindow }));
  const measure = MEASURES.find((m) => m.value === query.measure)!;
  const heatMeasure = MEASURES.find((m) => m.value === heat.measure)!;
  const group = FIELD[query.groupBy];
  const f = asHistory(query).filters;
  const rank = rankLevel(asHistory(query));
  const rain = usesRain(query);
  const rainWindowText = query.rainWindow === 'hour' ? 'the hour of the fault' : 'the local day of the fault';

  // What each pick is called, for the chips and the notes on the other cards.
  const allRows = data.baseline?.rows ?? data.rows;
  // Time keeps its order. Categories go biggest first, except bands with an order of their own.
  const timeGroup = TIME_FIELDS.includes(query.groupBy);
  const ordered = timeGroup || ORDERED_FIELDS.includes(query.groupBy);
  const seriesCount = allRows[0]?.series.length ?? 0;
  // Bars stay readable: up to 12 rows, fewer when each row holds several compared bars.
  const BAR_ROWS = seriesCount ? Math.max(4, Math.min(12, Math.floor(COMPARE_BARS / seriesCount))) : 12;
  const sortedRows = ordered ? allRows : [...allRows].sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  const trimmed = !timeGroup && sortedRows.length > BAR_ROWS;
  const rows = trimmed ? sortedRows.slice(0, BAR_ROWS) : sortedRows;
  const barLabel = selection.bar === null ? null : `${group.label}: ${(() => { const r = allRows.find((x) => x.key === selection.bar); return r ? (r.title || r.label) : selection.bar; })()}`;
  const seriesLabel = selection.series === null || !query.compare ? null : `${compareLabel(query.compare)}: ${data.series.find((s) => s.key === selection.series)?.label ?? selection.series}`;
  const timeLabel = timePickLabel(selection);
  const clearTime = () => pickChange({ ...selection, weekday: null, block: null, hour: null });
  const chartPicks = [barLabel, seriesLabel].filter((x): x is string => x !== null);

  const trail: Array<{ label: string; go?: () => void }> = [];
  for (let up = f; ; up = upOne(up)) {
    const here = up;
    trail.unshift({ label: placeName(here), go: here === f ? undefined : () => explore(settle(fromHistory({ ...query, rank: null }, here))) });
    if (!here.state) break;
  }
  const drill = (placeKey: string) => explore(settle(fromHistory({ ...query, rank: null }, drillFilters(f, rank, placeKey))));
  const mapLink = (placeKey?: string, level: PlaceLevel = rank, cable?: string) => {
    const filters = placeKey && level !== 'dp' ? drillFilters(f, level, placeKey) : f;
    // The whole question goes along, so the way back from Hotspots lands on it unchanged.
    const out = paramsOf({ ...fromHistory(query, filters), rank: null });
    out.set('via', 'history');
    const onCable = level === 'cable' ? placeKey : cable;
    if (onCable) out.set('elements', onCable);
    return `${threatPath('animal', 'analysis', 'hotspots')}?${out.toString()}`;
  };

  // The chart: Auto picks a line for months and bars for the rest; the switch overrides it where both fit.
  const kind = resolvedChart(query);
  const coverage = quarterCoverage(query);
  const chartSeries = (allRows[0]?.series ?? []).map(({ key, label, swatch }) => ({ key, label, swatch }));
  // A series is picked only for a compared field; the baseline is a reference, not a slice of tickets.
  const picksSeries = query.compare !== null && query.compare !== 'baseline';
  const chartProps = {
    rows,
    series: chartSeries,
    measure: query.measure,
    unit: measure.unit,
    selectedGroup: selection.bar,
    selectedSeries: picksSeries ? selection.series : null,
    onPickGroup: (k: string) => pickChange({ ...selection, bar: selection.bar === k ? null : k }),
    onPickSeries: picksSeries ? (k: string) => pickChange({ ...selection, series: selection.series === k ? null : k }) : undefined,
  };
  const chart = timeGroup ? <TimeChart {...chartProps} kind={kind} /> : <CategoryBars {...chartProps} />;

  const title =
    query.compare === 'year'
      ? `${measure.label} by ${group.label.toLowerCase()}, year against year`
      : query.compare === 'baseline'
        ? `${measure.label} by ${group.label.toLowerCase()}, against ${data.baseline?.label ?? 'the place above'}`
        : `${measure.label} by ${group.label.toLowerCase()}${query.compare ? `, compared by ${FIELD[query.compare].label.toLowerCase()}` : ''}`;

  const facts = [
    { label: 'Tickets in this view', value: data.total.toLocaleString('en-US') },
    ...(data.baseline ? [{ label: 'Baseline', value: data.baseline.label }] : []),
    ...(rain ? [{ label: 'Rain matched on', value: rainWindowText }, { label: 'Unknown weather, kept apart', value: `${data.unknown} tickets` }] : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={`When and where animals caused cable faults, ${RANGE_LABEL}. Choose what to count and how to group it. Select part of a chart to filter the rest.`}
        meta={`${data.total.toLocaleString('en-US')} tickets in this view.`}
        actions={
          <>
            <Link to={mapLink()} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-1.5', control)}>
              <MapPinned className="size-3.5" />
              See hotspots
            </Link>
          </>
        }
      />

      {/* 1. Scope: which tickets every card counts. Chart picks sit on their own line. */}
      <section aria-label="Which tickets" className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <PlacePicker filters={f} onChange={(next) => choose(settle(fromHistory({ ...query, rank: null }, next)))} />
          <PeriodPicker filters={f} onChange={(next) => choose(settle(fromHistory(query, next)))} />
          <FilterPanel query={query} onChange={choose} />
          <div className="ml-auto flex items-center gap-2">
            {exploring && (
              <Button variant="outline" size="sm" className={cn('gap-1.5', control)} onClick={returnToMine}>
                <RotateCcw className="size-3.5" />
                Return to my view
              </Button>
            )}
            {HISTORY_SHOWS.savedViews && <SavedViewsMenu
              views={views}
              onLoadView={(view) => {
                const saved = new URLSearchParams(view.params);
                // A saved view is a new starting point, not exploration.
                setMine(null);
                go(parseExplore(saved, parseHistory(saved).query.filters).query, NO_PICK, { push: true });
              }}
              onDeleteView={(id) => setViews(deleteView(id))}
              onSave={(name) => {
                setViews(saveView(name, paramsOf(query).toString(), new Date()));
              }}
            />}
          </div>
        </div>
        <FilterChips query={query} onChange={choose} />
        {(chartPicks.length > 0 || timeLabel) && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-foreground">Picked on charts</span>
            {barLabel && <PickChip label={barLabel} onClear={() => pickChange({ ...selection, bar: null })} />}
            {seriesLabel && <PickChip label={seriesLabel} onClear={() => pickChange({ ...selection, series: null })} />}
            {timeLabel && <PickChip label={timeLabel} onClear={clearTime} />}
            <Button variant="link" size="sm" className="ml-auto h-7 px-1 text-xs" onClick={clearPicks}>
              Clear picks (Esc)
            </Button>
          </div>
        )}
      </section>

      {/* 2. One finding; every finding and its numbers in a side panel. */}
      <FindingBar result={findings} onFindings={() => setFindingsOpen(true)} onApply={explore} onClearAll={() => choose({ ...query, filters: {} })} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* 3. The question the engineer builds. */}
        <BentoCard
          className="xl:col-span-12"
          title={title}
          icon={BarChart3}
          description={`${measure.unit === 'tickets' ? '' : `${measure.unit[0].toUpperCase()}${measure.unit.slice(1)} · `}${data.total.toLocaleString('en-US')} tickets`}
          info={
            <>
              <p>
                <span className="font-semibold">{measure.label}</span> ({measure.unit}). {measure.definition}
              </p>
              {query.measure !== 'rate' && <p>Fault rate compares faults with the amount of network. It is off when a filter has no such figure, such as repair action.</p>}
              <p>Group by decides what each bar or point is. Compare adds a second line or bar, such as another year or the wider area.</p>
              <p>Select a bar or a point to filter the times and the tables. Select it again, or press Esc, to clear it.</p>
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <MeasureMenu query={query} onChange={choose} />
            <FieldMenu use="groupBy" query={query} onChange={choose} />
            <FieldMenu use="compare" query={query} onChange={choose} />
            {query.compare === 'year' && <YearPicker query={query} onChange={choose} />}
            {questionChanged && (
              <Button variant="ghost" size="sm" className={cn('gap-1.5 text-muted-foreground', control)} onClick={resetQuestion}>
                <RotateCcw className="size-3.5" />
                Reset chart
              </Button>
            )}
            {lineable(query) && (
              <SegmentedRadio<ChartKind>
                label="Chart type"
                className="ml-auto"
                value={query.chart}
                onChange={(chart) => choose({ ...query, chart })}
                options={[
                  { value: 'auto', label: `Auto (${resolvedChart({ ...query, chart: 'auto' }) === 'line' ? 'line' : 'bars'})` },
                  { value: 'line', label: 'Line' },
                  { value: 'bars', label: 'Bars' },
                ]}
              />
            )}
          </div>
          {rain && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span id="rain-window" className="font-medium text-foreground">
                Rain matched on
              </span>
              <SegmentedRadio<RainWindow>
                labelledBy="rain-window"
                value={query.rainWindow}
                onChange={(rainWindow) => choose({ ...query, rainWindow })}
                options={[
                  { value: 'hour', label: 'Hour of the fault' },
                  { value: 'day', label: 'Whole day' },
                ]}
              />
              <span className="text-muted-foreground">
                {data.unknown.toLocaleString('en-US')} {data.unknown === 1 ? 'ticket has' : 'tickets have'} no weather for {rainWindowText}, kept apart.
              </span>
            </div>
          )}
          <NarrowedNote by={timeLabel ? [timeLabel] : []} onClear={clearTime} />
          {chart}
          {coverage && (
            <p className="text-xs text-muted-foreground">
              {`Some quarters have more months in this period than others: ${coverage.map((c) => `${c.quarter} ${c.months} months`).join(', ')}.${query.measure === 'rate' ? ' Fault rate already corrects for that.' : ' Choose Fault rate for a fair comparison.'}`}
            </p>
          )}
          {query.compare === 'year' && rows.some((r) => r.series.some((x) => x.value === null)) && <p className="text-xs text-muted-foreground">A gap means the data of that month or quarter is not complete.</p>}
          {trimmed && <p className="text-xs text-muted-foreground">{`Top ${BAR_ROWS} of ${allRows.length} by ${measure.label.toLowerCase()}. The table below lists every one.`}</p>}
          {picksSeries && chartSeries.some((x) => x.key === OTHER) && (
            <p className="text-xs text-muted-foreground">{`The ${chartSeries.length - 1} ${compareLabel(query.compare!).toLowerCase()} values with the most tickets have their own colour; Other adds up the rest, so totals still match. Filter ${compareLabel(query.compare!).toLowerCase()} to compare others.`}</p>
          )}
        </BentoCard>

        {/* 4. When faults start: every hour in full, the tickets behind it, and the week in one short grid. */}
        <div className="min-w-0 xl:col-span-12">
          <FaultTimes times={data.times} dayTotals={heat.rowTotals} pick={selection} onPick={(time) => pickChange({ ...selection, ...time })} narrowedBy={chartPicks} onClearNarrowed={() => pickChange({ ...selection, bar: null, series: null })} />
        </div>
        <FaultTickets tickets={data.tickets} listKey={key} pickLabel={timeLabel} onClear={clearTime} />
        <BentoCard className="xl:col-span-5" title="Week at a glance" icon={Grid3x3} description={`${heatMeasure.label}${heatMeasure.value === 'count' ? '' : ` (${heatMeasure.unit})`} by day and time. A stronger colour means ${heat.measure === 'restore' ? 'slower repairs' : 'more'}.`}>
          <WeekHourHeatmap
            cells={heat.cells}
            counts={heat.counts}
            rowTotals={heat.rowTotals}
            colTotals={heat.colTotals}
            total={heat.total}
            measure={heat.measure}
            unit={heatMeasure.unit}
            weekday={selection.weekday}
            hour={selection.hour === null ? selection.block : blockOf(selection.hour)}
            onPick={(weekday, block) => pickChange({ ...selection, weekday, block, hour: null })}
          />
        </BentoCard>
      </div>

      {/* 5. Where it happens, down to DP and the records. */}
      <RankedTable
        key={`${rank}`}
        rows={data.ranked}
        level={rank}
        levels={rankChoices(f)}
        onRank={(next) => choose({ ...query, rank: next })}
        query={asHistory(query)}
        selection={{ group: selection.bar, weekday: selection.weekday, hour: selection.block }}
        trail={trail}
        baseline={null}
        listKey={key}
        mapLink={mapLink}
        onDrill={drill}
        onClearAll={() => choose({ ...DEFAULT_EXPLORE, where: query.where, from: query.from, to: query.to })}
        recordsFor={(placeKey) => exploreRecords(query, selection, rank, placeKey)}
        notice={<NarrowedNote by={[...chartPicks, ...(timeLabel ? [timeLabel] : [])]} onClear={clearPicks} />}
      />

      <SourceNote>{`TM fault tickets of ${YEARS.join(' and ')} (NTT FIBER files): fault tickets, hourly rainfall at each exchange (GPM IMERG), and the assets in use per exchange for the fault rate.`}</SourceNote>

      <FindingsSheet open={findingsOpen} onOpenChange={setFindingsOpen} result={findings} facts={facts} onApply={explore} />
    </div>
  );
}

function PickChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-md border border-status-info-border bg-status-info-tint pl-2.5 pr-1 font-medium text-foreground">
      {label}
      <button type="button" aria-label={`Clear pick ${label}`} onClick={onClear} className="rounded p-0.5 text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
        <X className="size-3" />
      </button>
    </span>
  );
}

/** The one finding of the view, or why there is none: no tickets, too few to say, or nothing stands out. */
function FindingBar({ result, onFindings, onApply, onClearAll }: { result: FindingResult; onFindings: () => void; onApply: (query: ExploreQuery) => void; onClearAll: () => void }) {
  const { isTablet } = useUiMode();
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';
  const { state, top, count } = result;
  const Icon = state === 'found' ? Lightbulb : state === 'empty' ? SearchX : CircleSlash;
  const title = state === 'found' ? top!.sentence : state === 'empty' ? 'No tickets in this view' : state === 'few' ? 'Too few tickets to point out a pattern' : 'Nothing stands out in this view';
  const n = (x: number) => x.toLocaleString('en-US');
  const detail =
    state === 'found' ? (
      <>
        {`${top!.noun.charAt(0).toUpperCase()}${top!.noun.slice(1)}: ${top!.group.label} `}
        <span className="font-mono font-semibold text-foreground">{top!.group.text}</span>
        {`, ${top!.other.label.toLowerCase()} `}
        <span className="font-mono font-semibold text-foreground">{top!.other.text}</span>
        {'.'}
      </>
    ) : state === 'empty' ? (
      'Widen the place or period, or remove a filter.'
    ) : state === 'few' ? (
      `${n(count)} ${count === 1 ? 'ticket' : 'tickets'}. That is too few to see a pattern: at least ${FINDING_MIN * 2} are needed. The charts still show them.`
    ) : (
      result.unconfirmed
        ? `${n(result.unconfirmed)} ${result.unconfirmed === 1 ? 'difference' : 'differences'} did not come back every year, so no pattern is shown.`
        : `${n(count)} tickets, but no clear pattern. Open All findings to see how patterns are checked.`
    );
  return (
    <section aria-label="Finding" aria-live="polite" className={BENTO_SHELL}>
      <div className={cn(BENTO_PANEL, 'flex-row flex-wrap items-center gap-3 p-3 sm:flex-nowrap')}>
        <span aria-hidden="true" className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg border', state === 'found' ? 'border-status-info-border bg-status-info-tint text-status-info' : 'border-border bg-muted text-muted-foreground')}>
          <Icon className="size-4" strokeWidth={1.75} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className={cn('text-sm font-semibold', state === 'found' ? 'text-foreground' : 'text-muted-foreground')}>{title}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {state === 'empty' ? (
            <Button variant="outline" size="sm" className={control} onClick={onClearAll}>
              Clear filters
            </Button>
          ) : (
            <Button variant="outline" size="sm" className={cn('gap-1.5', control)} onClick={onFindings}>
              <PanelRightOpen className="size-3.5" />
              {top ? `All findings (${result.others.length + 1})` : 'How findings work'}
            </Button>
          )}
          {top && <ShowInCharts changes={top.changes} onApply={() => onApply(top.apply)} />}
        </div>
      </div>
    </section>
  );
}

/** Every finding as a small comparison, and how findings are counted. */
function FindingsSheet({ open, onOpenChange, result, facts, onApply }: { open: boolean; onOpenChange: (open: boolean) => void; result: FindingResult; facts: Array<{ label: string; value: string }>; onApply: (query: ExploreQuery) => void }) {
  const { isTablet } = useUiMode();
  const apply = (query: ExploreQuery) => {
    onOpenChange(false);
    onApply(query);
  };
  const all = result.top ? [result.top, ...result.others] : [];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={isTablet ? 'bottom' : 'right'} className={cn('flex flex-col gap-0 overflow-y-auto p-0', isTablet ? 'max-h-[85vh]' : 'w-[440px] sm:max-w-[440px]')}>
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle className="text-sm font-semibold text-foreground">{all.length ? `Findings (${all.length})` : 'Findings'}</SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">{facts.map((f) => `${f.label}: ${f.value}`).join(' · ')}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-5 py-4 text-xs">
          {all.length > 0 &&
            MEASURES.filter((m) => all.some((f) => f.measure === m.value)).map((m) => (
              <section key={m.value} aria-label={m.label} className="flex flex-col gap-2">
                <h3 className="font-semibold uppercase tracking-wider text-muted-foreground">{m.label}</h3>
                <ul className="flex flex-col gap-3">
                  {all
                    .filter((f) => f.measure === m.value)
                    .map((item) => (
                      <FindingCard key={item.id} finding={item} shown={item === result.top} onApply={() => apply(item.apply)} />
                    ))}
                </ul>
              </section>
            ))}
          {all.length > 0 && MEASURES.some((m) => !all.some((f) => f.measure === m.value)) && (
            <p className="text-muted-foreground">{`No clear pattern for ${MEASURES.filter((m) => !all.some((f) => f.measure === m.value)).map((m) => m.label.toLowerCase()).join(', ')}.`}</p>
          )}
          <Details title="How findings work">
            <ol className="flex list-decimal flex-col gap-1.5 pl-4 text-xs text-muted-foreground">
              <li>It is something you can act on: a place, cable type, day, time of day or rain. Never the repair itself.</li>
              <li>The comparison is fair, so a large area does not look worse only because it has more cable.</li>
              <li>At least {FINDING_RATIO} times as bad as the rest.</li>
              <li>At least {FINDING_MIN} tickets on both sides of the comparison.</li>
              <li>It was true in every year of the period, or in both halves of one year.</li>
              <li>It tells you something the chart does not already show.</li>
            </ol>
            <p className="mt-2 text-xs text-muted-foreground">Rain is the weather in the hour or on the day of the fault. Faults with unknown weather are counted apart.</p>
          </Details>
        </div>
      </SheetContent>
    </Sheet>
  );
}
