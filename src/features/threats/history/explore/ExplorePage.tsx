import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BarChart3, CircleSlash, Grid3x3, Lightbulb, ListChecks, MapPinned, ScanSearch, X } from 'lucide-react';
import { BENTO_PANEL, BENTO_SHELL, BentoCard, SourceNote } from '@/components/common/Bento';
import { CardSelect } from '@/components/common/CardSelect';
import { Button, buttonVariants } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { threatPath } from '../../rules';
import { ThreatPageBar } from '../../ThreatPageBar';
import { PeriodPicker, PlacePicker } from '../workspace/Controls';
import { LayoutSwitch } from '../workspace/LayoutSwitch';
import { blockLabel, drillFilters, MEASURES, parseWorkspace, placeName, rankChoices, rankLevel, upOne, WEEKDAY_NAMES, workspaceParams, type PlaceLevel } from '../workspace/query';
import { RANGE_LABEL, YEARS } from '../workspace/range';
import { RankedTable } from '../workspace/RankedTable';
import { Columns, GroupedColumns, LineChart, RankedBars, WeekHourHeatmap } from '../workspace/WorkspaceCharts';
import { AddFilter, FieldMenu, FilterChips, NarrowedNote } from './ExploreControls';
import { asHistory, chartRows, DEFAULT_EXPLORE, exploreFindings, exploreHeatmap, exploreParams, exploreRanked, exploreRecords, FIELD, fromHistory, NO_PICK, parseExplore, pickedTickets, settle, type ExploreFinding, type ExploreQuery, type ExploreSelection } from './model';

/** More columns than this read better as ranked bars. */
const RANKED_FROM = 13;

/**
 * History and patterns, Explorer variation: one list of fields, each usable as a filter, as the
 * chart's columns (Show by) or as side-by-side series (Compare), and never two ways at once. A click
 * on a chart narrows the other cards, which say so. The table drills down to DP as in the workspace.
 */
export function ExplorePage() {
  const { isTablet } = useUiMode();
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';
  const [params, setParams] = useSearchParams();
  const history = parseWorkspace(params).query;
  const { query, selection: asked } = parseExplore(params, history.filters);
  const key = exploreParams(query, asked, workspaceParams(asHistory(query))).toString();
  // Findings depend on the filters, not on the chart picks, so a click never recounts them.
  const viewKey = exploreParams(query, NO_PICK, workspaceParams(asHistory(query))).toString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const findings = useMemo(() => exploreFindings(query), [viewKey]);

  const data = useMemo(() => {
    const rows = chartRows(query, asked);
    // A pick that is not a column any more (an old link) is ignored.
    const selection = asked.bar === null || rows.some((r) => r.key === asked.bar) ? asked : { ...asked, bar: null };
    const level = rankLevel(asHistory(query));
    return { rows, selection, heat: exploreHeatmap(query, selection), total: pickedTickets(query, selection).length, ranked: exploreRanked(query, selection, level) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const { rows, selection, heat } = data;

  const go = (next: ExploreQuery, pick: ExploreSelection = NO_PICK, push = false) => {
    const out = exploreParams(next, pick, workspaceParams(asHistory(next)));
    out.set('layout', 'explore');
    setParams(out, { replace: !push });
  };
  const change = (next: ExploreQuery) => go(next);
  const pickChange = (pick: ExploreSelection) => go(query, pick);
  const clearPicks = () => pickChange(NO_PICK);

  useEffect(() => {
    if (selection.bar === null && selection.weekday === null && selection.block === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"],[role="menu"]')) clearPicks();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const show = FIELD[query.showBy];
  const cmp = query.compare ? FIELD[query.compare] : null;
  const measure = MEASURES.find((m) => m.value === query.measure)!;
  const heatMeasure = MEASURES.find((m) => m.value === heat.measure)!;
  const f = asHistory(query).filters;
  const rank = rankLevel(asHistory(query));

  // What each pick is called, for the chips and the notes on the other cards.
  const barLabel = selection.bar === null ? null : `${show.label}: ${rows.find((r) => r.key === selection.bar)?.label ?? selection.bar}`;
  const cellLabel = selection.weekday === null && selection.block === null ? null : [selection.weekday !== null ? WEEKDAY_NAMES[selection.weekday] : null, selection.block !== null ? blockLabel(selection.block) : null].filter(Boolean).join(' ');
  const hasFilters = Object.values(query.filters).some((v) => v?.length);

  const trail: Array<{ label: string; go?: () => void }> = [];
  for (let up = f; ; up = upOne(up)) {
    const here = up;
    trail.unshift({ label: placeName(here), go: here === f ? undefined : () => go(fromHistory({ ...query, rank: null }, here), NO_PICK, true) });
    if (!here.state) break;
  }
  const drill = (placeKey: string) => go(settle(fromHistory({ ...query, rank: null }, drillFilters(f, rank, placeKey))), NO_PICK, true);
  const mapLink = (placeKey?: string, level: PlaceLevel = rank, cable?: string) => {
    const filters = placeKey && level !== 'dp' ? drillFilters(f, level, placeKey) : f;
    const out = workspaceParams({ ...asHistory(query), rank: null, filters });
    out.set('via', 'history');
    const onCable = level === 'cable' ? placeKey : cable;
    if (onCable) out.set('elements', onCable);
    return `${threatPath('animal', 'analysis', 'hotspots')}?${out.toString()}`;
  };

  const chartProps = { rows, measure: query.measure, unit: measure.unit, selected: selection.bar, onPick: (k: string) => pickChange({ ...selection, bar: selection.bar === k ? null : k }) };
  const chart = cmp ? <GroupedColumns {...chartProps} /> : rows.length >= RANKED_FROM && query.showBy !== 'month' ? <RankedBars {...chartProps} /> : query.showBy === 'month' ? <LineChart {...chartProps} /> : <Columns {...chartProps} />;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={`TM's animal fault tickets, ${RANGE_LABEL}. Filter them, show them by one field and compare them by another. Click a chart to narrow the others.`}
        meta={`${data.total.toLocaleString('en-US')} tickets in this view.`}
        actions={
          <>
            <LayoutSwitch />
            <Link to={mapLink()} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-1.5', control)}>
              <MapPinned className="size-3.5" />
              See hotspots
            </Link>
          </>
        }
      />

      {/* Which tickets: place, period and field filters. Chart picks sit on their own line. */}
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <PlacePicker filters={f} onChange={(next) => change(settle(fromHistory({ ...query, rank: null }, next)))} />
          <PeriodPicker filters={f} onChange={(next) => change(settle(fromHistory(query, next)))} />
          <AddFilter query={query} onChange={change} />
          <FilterChips query={query} onChange={change} />
          {hasFilters && (
            <Button variant="link" size="sm" className="ml-auto h-7 px-1 text-xs" onClick={() => change({ ...query, filters: {} })}>
              Clear filters
            </Button>
          )}
        </div>
        {(barLabel || cellLabel) && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2 text-xs">
            <span className="font-semibold text-foreground">Picked on charts</span>
            {barLabel && <PickChip label={barLabel} onClear={() => pickChange({ ...selection, bar: null })} />}
            {cellLabel && <PickChip label={cellLabel} onClear={() => pickChange({ ...selection, weekday: null, block: null })} />}
            <span className="text-muted-foreground">Changing a filter clears these.</span>
            <Button variant="link" size="sm" className="ml-auto h-7 px-1 text-xs" onClick={clearPicks}>
              Clear picks (Esc)
            </Button>
          </div>
        )}
      </div>

      <FindingStrip findings={findings} count={data.total} onApply={(next) => go(next, NO_PICK, true)} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <BentoCard
          className="xl:col-span-7"
          title={`${measure.label} by ${show.label.toLowerCase()}${cmp ? `, compared by ${cmp.label.toLowerCase()}` : ''}`}
          icon={BarChart3}
          description={measure.unit === 'tickets' ? `${data.total.toLocaleString('en-US')} tickets` : `${measure.unit[0].toUpperCase()}${measure.unit.slice(1)} · ${data.total.toLocaleString('en-US')} tickets`}
          info={
            <>
              <p>{measure.definition}</p>
              <p>Show by sets the columns. Compare splits each column into side-by-side series. A field used one way is greyed out in the other menu, with the reason.</p>
              <p>Click a column to narrow the heatmap and the table. Click it again, or press Esc, to clear it.</p>
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <CardSelect label="Measure" value={query.measure} onChange={(value) => change(settle({ ...query, measure: value }))} options={MEASURES.map((m) => ({ value: m.value, label: m.label }))} />
            <FieldMenu use="showBy" query={query} onChange={change} />
            <FieldMenu use="compare" query={query} onChange={change} />
          </div>
          <NarrowedNote by={cellLabel ? [cellLabel] : []} onClear={() => pickChange({ ...selection, weekday: null, block: null })} />
          {cmp && rows[0] && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {rows[0].series.map((s) => (
                <span key={s.key} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={cn('size-2.5 rounded-[3px]', s.swatch)} />
                  {s.label}
                </span>
              ))}
            </div>
          )}
          {chart}
        </BentoCard>
        <BentoCard
          className="xl:col-span-5"
          title="Day of week and time"
          icon={Grid3x3}
          description={`${heatMeasure.label}${heatMeasure.value === 'count' ? '' : ` (${heatMeasure.unit})`} by local alarm start time, in 3-hour blocks.`}
          info={<p>Each cell is one day of the week and one 3-hour block. Click a cell, a day or a block to narrow the main chart and the table.</p>}
        >
          <NarrowedNote by={barLabel ? [barLabel] : []} onClear={() => pickChange({ ...selection, bar: null })} />
          <WeekHourHeatmap cells={heat.cells} counts={heat.counts} rowTotals={heat.rowTotals} colTotals={heat.colTotals} total={heat.total} measure={heat.measure} unit={heatMeasure.unit} weekday={selection.weekday} hour={selection.block} onPick={(weekday, hour) => pickChange({ ...selection, weekday, block: hour })} />
        </BentoCard>
      </div>

      <RankedTable
        key={`${rank}`}
        rows={data.ranked}
        level={rank}
        levels={rankChoices(f)}
        onRank={(next) => go({ ...query, rank: next })}
        query={asHistory(query)}
        selection={{ group: selection.bar, weekday: selection.weekday, hour: selection.block }}
        trail={trail}
        baseline={null}
        listKey={key}
        mapLink={mapLink}
        onDrill={drill}
        onClearAll={() => go({ ...DEFAULT_EXPLORE, where: query.where, from: query.from, to: query.to })}
        recordsFor={(placeKey) => exploreRecords(query, selection, rank, placeKey)}
        notice={<NarrowedNote by={[barLabel, cellLabel].filter((x): x is string => x !== null)} onClear={clearPicks} />}
      />

      <SourceNote>{`TM NTT FIBER ${YEARS.join(' and ')}: exchange, NE ID (cable), cabinet, alarm start time, Duration 2, resolution code, delay reason, contractor, severity, segmentation and #MASS`}</SourceNote>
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

/** The strongest difference in the view, with the others behind a button. Investigate sets up the view that shows it. */
function FindingStrip({ findings, count, onApply }: { findings: ExploreFinding[]; count: number; onApply: (query: ExploreQuery) => void }) {
  const { isTablet } = useUiMode();
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';
  const top = findings[0];
  const Icon = top ? Lightbulb : CircleSlash;
  return (
    <section aria-label="Finding" aria-live="polite" className={BENTO_SHELL}>
      <div className={cn(BENTO_PANEL, 'flex-row flex-wrap items-center gap-3 p-3 sm:flex-nowrap')}>
        <span aria-hidden="true" className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg border', top ? 'border-status-info-border bg-status-info-tint text-status-info' : 'border-border bg-muted text-muted-foreground')}>
          <Icon className="size-4" strokeWidth={1.75} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className={cn('text-sm', top ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{top ? top.sentence : `${count.toLocaleString('en-US')} tickets, and no group stands out from the rest.`}</p>
          {top && <p className="text-xs text-muted-foreground">{top.detail} A difference alone cannot show what causes it.</p>}
        </div>
        {top && (
          <div className="flex shrink-0 items-center gap-2">
            {findings.length > 1 && (
              <Popover>
                <PopoverTrigger render={<Button variant="outline" size="sm" className={cn('gap-1.5', control)} />}>
                  <ListChecks className="size-3.5" />
                  All findings ({findings.length})
                </PopoverTrigger>
                <PopoverContent align="end" className="flex w-96 flex-col gap-1 border border-border p-2 text-xs">
                  {findings.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-3 rounded-md p-2 hover:bg-muted">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-foreground">{item.sentence}</span>
                        <span className="text-muted-foreground">{item.detail}</span>
                      </div>
                      <Button variant="outline" size="sm" className="h-7 shrink-0 px-2.5 text-xs" onClick={() => onApply(item.apply)}>
                        Show
                      </Button>
                    </div>
                  ))}
                </PopoverContent>
              </Popover>
            )}
            <Button size="sm" className={cn('gap-1.5 font-semibold', control)} onClick={() => onApply(top.apply)}>
              <ScanSearch className="size-3.5" />
              Investigate
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
