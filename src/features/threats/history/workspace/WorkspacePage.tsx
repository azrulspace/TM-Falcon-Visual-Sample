import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BarChart3, Grid3x3, MapPinned, TrendingUp } from 'lucide-react';
import { BentoCard, SourceNote } from '@/components/common/Bento';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Button, buttonVariants } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { threatPath } from '../../rules';
import { ThreatPageBar } from '../../ThreatPageBar';
import { ticketExchangeByCode, ticketStateById } from '../places';
import { baselineOf, formatValue, HEAT_MIN_TICKETS, PLACE_NOUN, groupRows, heatmap, placeLevel, placeTrends, rankedRows, totalOf, type GroupRow } from './aggregate';
import { FilterBar, PeriodPicker, PlacePicker, PresetStrip, QueryBar, SelectionBar } from './Controls';
import { FindingsSheet, FindingBar } from './Finding';
import { LayoutSwitch } from './LayoutSwitch';
import { findPatterns } from './patterns';
import { DEFAULT_FILTERS, GROUPS, hasSelection, LAST_MONTH, blockLabel, MEASURES, monthName, NO_SELECTION, parseWorkspace, resolvedChart, usesRain, viewUnavailable, WEEKDAY_NAMES, workspaceParams, type HistoryQuery, type Selection } from './query';
import { LAST_MONTH_PARTIAL, PARTIAL_NOTE, RANGE_LABEL, YEARS } from './range';
import { RankedTable } from './RankedTable';
import { DATA_SOURCES } from './sources';
import { deleteView, listViews, saveView, type SavedView } from './savedViews';
import { Columns, GroupedColumns, LineChart, RankedBars, TrendChart, WeekHourHeatmap } from './WorkspaceCharts';

const MINE_KEY = 'falcon_history_myview';

function readMine(): HistoryQuery | null {
  const saved = sessionStorage.getItem(MINE_KEY);
  return saved === null ? null : parseWorkspace(new URLSearchParams(saved)).query;
}

/** For the baseline comparison: this view and its parent side by side, additive measures scaled to this total. */
function withBaseline(query: HistoryQuery, selection: Selection, rows: GroupRow[]): { rows: GroupRow[]; label: string } | null {
  const f = query.filters;
  if (query.compare !== 'baseline' || !f.state || query.groupBy === 'place') return null;
  const up: HistoryQuery = { ...query, compare: 'none', filters: { ...f, exchange: null, state: f.exchange ? f.state : null } };
  const upRows = new Map(groupRows(up, selection).map((row) => [row.key, row]));
  const additive = query.measure === 'count' || query.measure === 'repeat' || query.measure === 'impact';
  const here = rows.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const there = [...upRows.values()].reduce((sum, row) => sum + (row.value ?? 0), 0);
  const scale = additive && there ? here / there : 1;
  const label = `${f.exchange ? (ticketStateById(f.state)?.name ?? f.state) : 'Malaysia'}${additive ? ', scaled to this total' : ''}`;
  return {
    label,
    rows: rows.map((row) => {
      const base = upRows.get(row.key);
      return {
        ...row,
        series: [
          { key: 'here', label: 'This view', swatch: 'bg-primary', value: row.value, count: row.count },
          { key: 'base', label: `Baseline: ${label}`, swatch: 'bg-category-slate', value: base?.value === null || base === undefined ? null : base.value * scale, count: base?.count ?? 0 },
        ],
      };
    }),
  };
}

const shortMonth = (m: number) => monthName(m).split(' ')[0];
/** Which months the heatmap of one year counts, so both years read on the same months. */
const sharedNote = (months: number[], picked: string | null) =>
  picked !== null && !months.includes(Number(picked))
    ? `${shortMonth(Number(picked))} is not in both years in this period, so there is nothing to compare.`
    : months.length === 0 ? 'No month is in both years in this period, so there is nothing to compare.' : months.length === 12 ? 'Whole year.' : `${shortMonth(months[0])} to ${shortMonth(months[months.length - 1])}, the months both years have.`;

/**
 * History and patterns as one linked workspace: presets, the question (measure, group by, compare,
 * filters), one finding, the main chart beside the weekday-by-hour heatmap, and the ranked table
 * that drills down to the ticket records. Clicking a chart narrows the other views; only an explicit
 * choice changes the question, and "Return to my view" brings back the last one the engineer set.
 */
export function WorkspacePage() {
  const { isTablet } = useUiMode();
  const [params, setParams] = useSearchParams();
  const parsed = parseWorkspace(params);
  const { query } = parsed;
  const key = workspaceParams(query, parsed.selection).toString();

  // Everything the page draws, counted once per view. The tickets are filtered once and shared.
  const data = useMemo(() => {
    const rows = groupRows(query, parsed.selection);
    // A selected group that is not in the chart (an old link) is ignored.
    const selection = parsed.selection.group === null || rows.some((row) => row.key === parsed.selection.group) ? parsed.selection : { ...parsed.selection, group: null };
    return {
      selection,
      rows,
      baseline: withBaseline(query, selection, rows),
      trend: query.groupBy === 'place' && query.compare === 'none' ? placeTrends(query, selection) : null,
      ranked: rankedRows(query, selection),
      total: totalOf(query, selection),
      result: findPatterns(query, selection),
      parent: baselineOf(query, selection),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const selection = data.selection;
  // Comparing years: the heatmap shows one year at a time, on the months both years have.
  const years = query.compare === 'year' ? YEARS.slice(-2) : [];
  const [heatPick, setHeatPick] = useState<string | null>(null);
  const heatYear = years.length > 1 ? (heatPick !== null && years.includes(heatPick) ? heatPick : years[years.length - 1]) : undefined;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const heat = useMemo(() => heatmap(query, selection, heatYear), [key, heatYear]);
  const [mine, setMine] = useState<HistoryQuery | null>(() => readMine() ?? query);
  const [views, setViews] = useState<SavedView[]>(listViews);
  const [findingsOpen, setFindingsOpen] = useState(false);
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';

  /** Every change of view goes through here. `own` marks the engineer's own choice, which becomes "my view". */
  const go = (next: HistoryQuery, nextSelection: Selection = NO_SELECTION, { own = false, push = false } = {}) => {
    const out = workspaceParams(next, nextSelection);
    out.set('layout', 'workspace');
    setParams(out, { replace: !push });
    if (own) {
      sessionStorage.setItem(MINE_KEY, workspaceParams(next).toString());
      setMine(next);
    }
  };
  const choose = (next: HistoryQuery) => go(next, NO_SELECTION, { own: true });
  const explore = (next: HistoryQuery) => go(next, NO_SELECTION, { push: true });
  const select = (next: Selection) => go(query, next);
  const clearAll = () => choose({ ...query, filters: DEFAULT_FILTERS });

  useEffect(() => {
    if (!hasSelection(selection)) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) go(query, NO_SELECTION);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);


  const measure = MEASURES.find((m) => m.value === query.measure)!;
  const heatMeasure = MEASURES.find((m) => m.value === heat.measure)!;
  const group = GROUPS.find((g) => g.value === query.groupBy)!;
  const f = query.filters;
  const level = placeLevel(f);
  const weather = query.groupBy === 'rain' || query.compare === 'rain2' || query.compare === 'rainBands' || f.rain.length > 0;
  // A view the connected data cannot answer says why, and offers the nearest one it can.
  const unavailable = viewUnavailable(query);
  const noRain = unavailable !== null && usesRain(query) && DATA_SOURCES.weather === 'missing';
  const fallback: HistoryQuery = noRain
    ? { ...query, measure: query.measure === 'rate' ? 'count' : query.measure, groupBy: query.groupBy === 'rain' ? 'month' : query.groupBy, compare: query.compare === 'rain2' || query.compare === 'rainBands' ? 'none' : query.compare, filters: { ...f, rain: [] } }
    : { ...query, measure: 'count' };
  const rows = data.baseline?.rows ?? data.rows;
  const chart = data.baseline ? 'grouped' : resolvedChart(query);
  const placeNoun = `${PLACE_NOUN[level].toLowerCase()}s`;
  const placeName = f.exchange ?? (f.state ? (ticketStateById(f.state)?.name ?? f.state) : 'Malaysia');

  const selectionChips = [
    ...(selection.group !== null ? [{ id: 'group', label: data.rows.find((row) => row.key === selection.group)?.title ?? selection.group, clear: () => select({ ...selection, group: null }) }] : []),
    ...(selection.weekday !== null ? [{ id: 'weekday', label: WEEKDAY_NAMES[selection.weekday], clear: () => select({ ...selection, weekday: null }) }] : []),
    ...(selection.hour !== null ? [{ id: 'hour', label: blockLabel(selection.hour), clear: () => select({ ...selection, hour: null }) }] : []),
  ];

  const trail: Array<{ label: string; go?: () => void }> = [{ label: 'Malaysia', go: f.state ? () => explore({ ...query, filters: { ...f, state: null, exchange: null } }) : undefined }];
  if (f.state) trail.push({ label: ticketStateById(f.state)?.name ?? f.state, go: f.exchange ? () => explore({ ...query, filters: { ...f, exchange: null } }) : undefined });
  if (f.exchange) trail.push({ label: f.exchange });

  const drill = (placeKey: string) => {
    const filters = level === 'state' ? { ...f, state: placeKey } : { ...f, exchange: placeKey, state: ticketExchangeByCode(placeKey)?.stateId ?? f.state };
    explore({ ...query, filters });
  };
  const mapLink = (placeKey?: string) => {
    const filters = !placeKey ? f : level === 'state' ? { ...f, state: placeKey } : level === 'exchange' ? { ...f, exchange: placeKey, state: ticketExchangeByCode(placeKey)?.stateId ?? f.state } : f;
    const out = workspaceParams({ ...query, filters });
    out.set('via', 'history');
    if (placeKey && level === 'element') out.set('elements', placeKey);
    return `${threatPath('animal', 'analysis', 'hotspots')}?${out.toString()}`;
  };

  const facts = [
    { label: 'Tickets in this view', value: data.total.count.toLocaleString('en-US') },
    { label: `${measure.label} (${measure.unit})`, value: formatValue(data.total.value, query.measure) },
    ...(data.parent ? [{ label: `Baseline: ${data.parent.label}`, value: formatValue(data.parent.value, query.measure) }] : []),
    ...(weather || query.measure === 'rate' ? [{ label: 'Rain window', value: query.window === 'day' ? 'Whole day' : 'Same hour' }, { label: 'Unknown rain, kept apart', value: `${data.total.unknownRain} tickets` }] : []),
  ];

  const chartProps = { rows, measure: query.measure, unit: measure.unit, selected: selection.group, onPick: (k: string) => select({ ...selection, group: selection.group === k ? null : k }) };
  const legend = rows[0]?.series ?? [];

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={`TM's animal fault tickets, ${RANGE_LABEL}. Start from a preset, then change the measure, grouping or filters. Click any chart to narrow the others.`}
        meta={`${data.total.count.toLocaleString('en-US')} tickets in this view. Prototype: tickets outside AAR and TPG, rain and asset coverage are sample data.`}
        actions={
          <>
            <LayoutSwitch />
            <Link to={mapLink()} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-1.5', control)}>
              <MapPinned className="size-3.5" />
              See hotspots
            </Link>
            <Link to={threatPath('animal', 'analysis', 'predictive')} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-1.5', control)}>
              <TrendingUp className="size-3.5" />
              See prediction
            </Link>
          </>
        }
      />

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-xs">
        <PresetStrip
          query={query}
          onPreset={choose}
          views={views}
          onLoadView={(view) => choose(parseWorkspace(new URLSearchParams(view.params)).query)}
          onDeleteView={(id) => setViews(deleteView(id))}
          onSave={(name) => setViews(saveView(name, workspaceParams(query).toString(), getServerNow()))}
        />
        <div className="border-t border-border" />
        {/* What the view covers first (where, when, which tickets), then how it is measured and drawn. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <PlacePicker filters={f} onChange={(filters) => choose({ ...query, filters })} />
          <PeriodPicker filters={f} onChange={(filters) => choose({ ...query, filters })} />
          <FilterBar filters={f} onChange={(filters) => choose({ ...query, filters })} />
        </div>
        <QueryBar query={query} onChange={choose} mine={mine} onReturn={() => mine && go(mine, NO_SELECTION, { push: true })} weather={weather || query.measure === 'rate'} />
      </div>

      <SelectionBar chips={selectionChips} onClear={() => select(NO_SELECTION)} />
      <div className="sr-only" role="status" aria-live="polite">{`${data.total.count} tickets in this view.`}</div>

      <FindingBar result={data.result} onApply={explore} onFindings={() => setFindingsOpen(true)} onClearAll={clearAll} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <BentoCard
          className="xl:col-span-7"
          title={data.trend ? `${measure.label} over time, top ${data.trend.lines.length} ${placeNoun}` : `${measure.label} by ${group.label.toLowerCase()}`}
          icon={BarChart3}
          description={[measure.unit === 'tickets' ? null : measure.unit[0].toUpperCase() + measure.unit.slice(1), placeName, `${data.total.count.toLocaleString('en-US')} tickets`, data.baseline ? `Baseline: ${data.baseline.label}` : null, query.groupBy === 'month' && f.to === LAST_MONTH ? PARTIAL_NOTE : null].filter(Boolean).join(' · ')}
          info={
            <>
              <p>{measure.definition}</p>
              {data.trend ? (
                <p>Each line is one of the {data.trend.lines.length} {placeNoun} with the most tickets in the view, month by month. Point at a month for every place&apos;s value.</p>
              ) : (
                <p>
                  Each {chart === 'line' ? 'point' : 'column'} is one {group.label.toLowerCase()}. Point at it for the value and the ticket count.
                  {legend.length > 0 && ` Each colour is one series: ${legend.map((s) => s.label).join(', ')}.`}
                </p>
              )}
              {query.groupBy === 'month' && f.to === LAST_MONTH && LAST_MONTH_PARTIAL && <p>The last month is dashed: {PARTIAL_NOTE}, so it is not a full month.</p>}
              {(query.measure === 'rate' || weather) && <p>Rain and asset coverage are sample data in this prototype, so read rates and rain splits as a demonstration.</p>}
              <p>Click {data.trend ? 'a place above the chart' : `a ${chart === 'line' ? 'point' : 'column'}`} to narrow the heatmap and the table. Click it again, or press Esc, to clear it.</p>
            </>
          }
        >
          {unavailable ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-10 text-center text-xs">
              <p className="max-w-sm text-muted-foreground">
                {unavailable} {noRain ? 'The same view without rain is still available.' : 'Counts are still available.'}
              </p>
              <Button variant="outline" size="sm" className={control} onClick={() => choose(fallback)}>
                {noRain ? 'Show it without rain' : 'Show the fault count'}
              </Button>
            </div>
          ) : query.compare === 'baseline' && !data.baseline ? (
            <p className="py-10 text-center text-xs text-muted-foreground">{f.state ? 'The baseline compares each group with the level above; grouped by location, the table shows it instead.' : 'Pick a state or an exchange first: the baseline is the same question one level up.'}</p>
          ) : (
            <>
              {legend.length > 0 && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {legend.map((s) => (
                    <span key={s.key} className="flex items-center gap-1.5">
                      <span aria-hidden="true" className={cn('size-2.5 rounded-[3px]', s.swatch)} />
                      {s.label}
                    </span>
                  ))}
                </div>
              )}
              {data.trend ? (
                <TrendChart months={data.trend.months} lines={data.trend.lines} measure={query.measure} unit={measure.unit} selected={selection.group} onPick={chartProps.onPick} />
              ) : query.groupBy === 'place' ? <RankedBars {...chartProps} /> : chart === 'line' ? <LineChart {...chartProps} /> : chart === 'grouped' ? <GroupedColumns {...chartProps} /> : <Columns {...chartProps} />}
              {(weather || query.measure === 'rate') && (
                <p className="text-xs text-muted-foreground">
                  Rain matched on the {query.window === 'day' ? "asset's whole local day" : 'hour of the fault'}. {data.total.unknownRain} tickets with unknown rain are kept apart{query.groupBy === 'rain' ? ' in their own column' : ''}.
                </p>
              )}
            </>
          )}
        </BentoCard>
        <BentoCard
          className="xl:col-span-5"
          title="Day of week and time"
          icon={Grid3x3}
          info={
            <>
              <p>Each cell is one day of the week and one 3-hour block, by the local time the alarm started. The column on the right and the row at the bottom are the totals of each day and each block.</p>
              {heat.measure === 'restore' && <p>Each value is the median restore time of the tickets in that cell. A cell with fewer than {HEAT_MIN_TICKETS} tickets is left empty, because a median of so few is noise.</p>}
              {query.measure === 'rate' && <p>It shows the fault count, not the rate: a rate by time of day needs hourly asset coverage.</p>}
              <p>
                {heat.scaleMax !== null
                  ? `The four shades run from fewer to more against the busiest cell of ${years.join(' or ')}, so a shade means the same in both years. Only the months both years have are counted.`
                  : 'The four shades run from fewer to more against the busiest cell in this view, so compare the numbers, not the shades, across views.'}
              </p>
              <p>Click a cell, a day or a block to narrow the main chart and the table.</p>
            </>
          }
          description={`${heat.note ?? `${heatMeasure.label}${heatMeasure.value === 'count' ? '' : ` (${heatMeasure.unit})`} by local alarm start time, in 3-hour blocks.`}${heat.months && heatYear ? ` ${heatYear}: ${sharedNote(heat.months, selection.group)}` : ''}`}
          action={heatYear && <SegmentedRadio label="Year on the heatmap" options={years.map((y) => ({ value: y, label: y }))} value={heatYear} onChange={setHeatPick} />}
        >
          <WeekHourHeatmap cells={heat.cells} counts={heat.counts} rowTotals={heat.rowTotals} colTotals={heat.colTotals} total={heat.total} measure={heat.measure} unit={MEASURES.find((m) => m.value === heat.measure)!.unit} weekday={selection.weekday} hour={selection.hour} onPick={(weekday, hour) => select({ ...selection, weekday, hour })} scaleMax={heat.scaleMax} scaleNote={heat.scaleMax !== null ? `Same shades for ${years.join(' and ')}` : undefined} />
        </BentoCard>
      </div>

      <RankedTable
        key={level}
        rows={data.ranked}
        level={level}
        query={query}
        selection={selection}
        trail={trail}
        baseline={data.parent}
        listKey={workspaceParams(query).toString()}
        mapLink={mapLink}
        onDrill={drill}
        onClearAll={clearAll}
      />

      <FindingsSheet open={findingsOpen} onOpenChange={setFindingsOpen} result={data.result} facts={facts} onApply={explore} />
      <SourceNote>{`TM NTT FIBER ${YEARS.join(' and ')}: exchange, NE ID, type of incident, alarm start time, Duration 2 and #MASS`}</SourceNote>
    </div>
  );
}
