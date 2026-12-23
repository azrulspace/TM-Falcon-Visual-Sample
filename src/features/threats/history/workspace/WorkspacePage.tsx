import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BarChart3, Grid3x3, MapPinned, TrendingUp } from 'lucide-react';
import { BentoCard, SourceNote } from '@/components/common/Bento';
import { Button, buttonVariants } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { threatPath } from '../../rules';
import { ThreatPageBar } from '../../ThreatPageBar';
import { ticketExchangeByCode, ticketStateById } from '../places';
import { baselineOf, formatValue, PLACE_NOUN, groupRows, heatmap, placeLevel, placeTrends, rankedRows, totalOf, type GroupRow } from './aggregate';
import { FilterBar, PresetStrip, QueryBar, SelectionBar } from './Controls';
import { EvidenceSheet, FindingBar } from './Finding';
import { LayoutSwitch } from './LayoutSwitch';
import { SamplePill } from './parts';
import { findPatterns } from './patterns';
import { DEFAULT_FILTERS, GROUPS, hasSelection, LAST_MONTH, hourLabel, MEASURES, NO_SELECTION, parseWorkspace, rateUnavailable, resolvedChart, WEEKDAY_NAMES, workspaceParams, type HistoryQuery, type Selection } from './query';
import { RankedTable } from './RankedTable';
import { deleteView, listViews, saveView, type SavedView } from './savedViews';
import { Columns, GroupedColumns, LineChart, RankedBars, TrendChart, WeekHourHeatmap } from './WorkspaceCharts';

const MINE_KEY = 'falcon_history_myview';
const TM = 'TM NTT FIBER 2025 and 2026: alarm start time, exchange, NE ID, Duration 2 and #MASS';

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
      heat: heatmap(query, selection),
      ranked: rankedRows(query, selection),
      total: totalOf(query, selection),
      result: findPatterns(query, selection),
      parent: baselineOf(query, selection),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const selection = data.selection;
  const [mine, setMine] = useState<HistoryQuery | null>(() => readMine() ?? query);
  const [views, setViews] = useState<SavedView[]>(listViews);
  const [evidence, setEvidence] = useState(false);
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
  const group = GROUPS.find((g) => g.value === query.groupBy)!;
  const f = query.filters;
  const level = placeLevel(f);
  const weather = query.groupBy === 'rain' || query.compare === 'rain2' || query.compare === 'rainBands' || f.rain.length > 0;
  const sample = data.total.sample || query.measure === 'rate' || weather;
  const rateReason = query.measure === 'rate' ? rateUnavailable(query) : null;
  const rows = data.baseline?.rows ?? data.rows;
  const chart = data.baseline ? 'grouped' : resolvedChart(query);
  const placeNoun = `${PLACE_NOUN[level].toLowerCase()}s`;
  const placeName = f.exchange ?? (f.state ? (ticketStateById(f.state)?.name ?? f.state) : 'Malaysia');

  const selectionChips = [
    ...(selection.group !== null ? [{ id: 'group', label: data.rows.find((row) => row.key === selection.group)?.title ?? selection.group, clear: () => select({ ...selection, group: null }) }] : []),
    ...(selection.weekday !== null ? [{ id: 'weekday', label: WEEKDAY_NAMES[selection.weekday], clear: () => select({ ...selection, weekday: null }) }] : []),
    ...(selection.hour !== null ? [{ id: 'hour', label: `${hourLabel(selection.hour)}–${hourLabel((selection.hour + 1) % 24)}`, clear: () => select({ ...selection, hour: null }) }] : []),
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
        description="Ask a question of TM's animal fault tickets, January 2025 to November 2026. Start from a preset, then change the measure, grouping and filters. Click a chart to narrow the other views."
        meta={`${data.total.count.toLocaleString('en-US')} tickets in this view.`}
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
        <QueryBar query={query} onChange={choose} mine={mine} onReturn={() => mine && go(mine, NO_SELECTION, { push: true })} weather={weather || query.measure === 'rate'} />
        <FilterBar filters={f} onChange={(filters) => choose({ ...query, filters })} />
      </div>

      <SelectionBar chips={selectionChips} onClear={() => select(NO_SELECTION)} />
      <div className="sr-only" role="status" aria-live="polite">{`${data.total.count} tickets in this view.`}</div>

      <FindingBar result={data.result} onApply={explore} onEvidence={() => setEvidence(true)} onClearAll={clearAll} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <BentoCard
          className="xl:col-span-7"
          title={data.trend ? `${measure.label} over time, top ${data.trend.lines.length} ${placeNoun}` : `${measure.label} by ${group.label.toLowerCase()}`}
          icon={BarChart3}
          description={`${measure.unit[0].toUpperCase() + measure.unit.slice(1)} · ${placeName} · ${data.total.count.toLocaleString('en-US')} tickets${data.baseline ? ` · Baseline: ${data.baseline.label}` : ''}${query.groupBy === 'month' && f.to === LAST_MONTH ? ' · Nov 2026 runs to day 11' : ''}`}
          info={<p>{measure.definition}</p>}
          action={sample ? <SamplePill /> : undefined}
          source={TM}
        >
          {rateReason ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-10 text-center text-xs">
              <p className="max-w-sm text-muted-foreground">{rateReason} Counts are still available.</p>
              <Button variant="outline" size="sm" className={control} onClick={() => choose({ ...query, measure: 'count' })}>
                Show the fault count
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
          title="Day of week and hour"
          icon={Grid3x3}
          description={data.heat.note ?? `${MEASURES.find((m) => m.value === data.heat.measure)!.unit[0].toUpperCase() + MEASURES.find((m) => m.value === data.heat.measure)!.unit.slice(1)}, by the local alarm start time.`}
          source="TM NTT FIBER 2025 and 2026: alarm start time"
        >
          <WeekHourHeatmap cells={data.heat.cells} rowTotals={data.heat.rowTotals} colTotals={data.heat.colTotals} measure={data.heat.measure} unit={MEASURES.find((m) => m.value === data.heat.measure)!.unit} weekday={selection.weekday} hour={selection.hour} onPick={(weekday, hour) => select({ ...selection, weekday, hour })} />
        </BentoCard>
      </div>

      <RankedTable
        key={level}
        rows={data.ranked}
        level={level}
        query={query}
        selection={selection}
        unit={measure.unit}
        trail={trail}
        baseline={data.parent}
        listKey={workspaceParams(query).toString()}
        mapLink={mapLink}
        onDrill={drill}
        onClearAll={clearAll}
      />

      <EvidenceSheet open={evidence} onOpenChange={setEvidence} result={data.result} facts={facts} onApply={explore} />
      <SourceNote>NTT FIBER 2025.xlsx and NTT FIBER 2026.xlsx: Exchange and Type of Incident fields, alarm start time, Duration 2 and #MASS</SourceNote>
    </div>
  );
}
