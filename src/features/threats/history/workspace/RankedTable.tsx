import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, ListOrdered, MapPinned, SearchX } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';
import { SortHeader, TablePagination } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { TD, TH } from '../../tabs/table';
import { dateLabel, hoursLabel } from '../summary';
import { formatValue, PLACE_NOUN, rainOf, RECORD_SORT_START, recordsOf, sortRecords, type PlaceLevel, type RankRow, type RecordSort } from './aggregate';
import { hourLabel, MEASURES, type HistoryQuery, type Selection } from './query';
import { rainLabel } from './weather';

const PAGE_SIZE = 25;
const RECORD_PAGE = 10;

/** Keeps a page number in range when the list under it shrinks, and starts over when the list itself changes. */
function usePage(listKey: string, total: number, size: number) {
  const [state, setState] = useState({ key: listKey, page: 1, size });
  const pages = Math.max(1, Math.ceil(total / state.size));
  const page = state.key === listKey ? Math.min(state.page, pages) : 1;
  return {
    page,
    size: state.size,
    setPage: (next: number) => setState({ key: listKey, page: next, size: state.size }),
    setSize: (next: number) => setState({ key: listKey, page: 1, size: next }),
  };
}

/**
 * The ranked places one level below the filter, 25 to a page. The name of a place opens the level
 * below (state, exchange, element), the chevron opens its ticket records in place, 10 to a page,
 * and Map goes to Hotspots. An open row and the page stay put while the charts narrow the view.
 */
export function RankedTable({
  rows,
  level,
  query,
  selection,
  trail,
  baseline,
  listKey,
  mapLink,
  onDrill,
  onClearAll,
}: {
  rows: readonly RankRow[];
  level: PlaceLevel;
  query: HistoryQuery;
  selection: Selection;
  trail: Array<{ label: string; go?: () => void }>;
  baseline: { label: string; value: number | null } | null;
  /** Changes when the list means something else (new filters or measure); the page then starts over. */
  listKey: string;
  mapLink: (key: string) => string;
  onDrill: (key: string) => void;
  onClearAll: () => void;
}) {
  const { isTablet } = useUiMode();
  const [openKey, setOpen] = useState<string | null>(null);
  const open = openKey !== null && rows.some((row) => row.key === openKey) ? openKey : null;
  const paging = usePage(listKey, rows.length, PAGE_SIZE);
  const first = (paging.page - 1) * paging.size;
  const shown = rows.slice(first, first + paging.size);
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
  const noun = PLACE_NOUN[level];
  const measureName = MEASURES.find((m) => m.value === query.measure)!.label.toLowerCase();
  const measureInfo = MEASURES.find((m) => m.value === query.measure)!;
  const counted = query.measure === 'count';
  const comparable = baseline && baseline.value && (query.measure === 'rate' || query.measure === 'restore');
  // GIS opens selected assets (the requirement): elements only. The page action opens the whole place.
  const mapped = level === 'element';
  const columns = 4 + (mapped ? 1 : 0) + (counted ? 0 : 1) + (comparable ? 1 : 0);
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';

  return (
    <BentoCard
      flush
      title={`${noun}s ranked by ${measureName}`}
      icon={ListOrdered}
      info={
        <>
          <p>{`${noun}s from the highest ${measureName} down. ${measureInfo.definition}`}</p>
          <p>{counted ? 'Share of tickets is the part of all tickets in the view that each row holds.' : 'All tickets and Share of tickets count every ticket in the view, whatever the ranking, so a row can rank high on a few tickets.'}</p>
          {comparable && <p>{`The last column compares each row with ${baseline!.label}. A value more than 30% above it is highlighted.`}</p>}
          <p>{level === 'element' ? 'Open a row for its ticket records, or show the element on Hotspots.' : 'Open a row for its ticket records, or select a name to rank what is inside it.'}</p>
        </>
      }
      description={level === 'element' ? 'Open a row for its ticket records. Open in map shows the element on Hotspots.' : `Open a row for its ticket records. Select a name to go one level down.`}
    >
      <nav aria-label="Place trail" className="flex flex-wrap items-center gap-1.5 border-b border-border px-4 py-2.5 text-xs">
        {trail.map((step, index) => (
          <span key={step.label} className="flex items-center gap-1.5">
            {index > 0 && <ChevronRight aria-hidden="true" className="size-3 text-muted-foreground" />}
            {step.go ? (
              <button type="button" onClick={step.go} className="font-medium text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
                {step.label}
              </button>
            ) : (
              <span className={cn('font-semibold text-foreground', index > 1 && 'font-mono')}>{step.label}</span>
            )}
          </span>
        ))}
      </nav>
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-xs">
          <SearchX aria-hidden="true" className="size-5 text-muted-foreground" />
          <p className="text-muted-foreground">No tickets match this view.</p>
          <Button variant="outline" size="sm" className={control} onClick={onClearAll}>
            Clear filters and selection
          </Button>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table aria-label={`${noun}s ranked by ${measureName}`} className="w-full min-w-[760px] table-fixed border-collapse text-xs">
              <colgroup>
                <col className="w-12" />
                <col className="w-14" />
                <col className="w-[30%]" />
                <col />
                {!counted && <col className="w-24" />}
                <col className="w-32" />
                {comparable && <col className="w-28" />}
                {mapped && <col className="w-32" />}
              </colgroup>
              <thead className="border-b border-border-strong bg-accent">
                <tr>
                  <th scope="col" className={cn(TH, 'px-2')}><span className="sr-only">Open records</span></th>
                  <th scope="col" className={cn(TH, 'px-2')}>Rank</th>
                  <th scope="col" className={TH}>{noun}</th>
                  <th scope="col" className={TH}>{MEASURES.find((m) => m.value === query.measure)!.column}</th>
                  {!counted && <th scope="col" className={cn(TH, 'text-right')}>All tickets</th>}
                  <th scope="col" className={cn(TH, 'text-right')}>Share of tickets</th>
                  {comparable && <th scope="col" className={cn(TH, 'text-right')}>vs {baseline!.label}</th>}
                  {mapped && <th scope="col" className={TH}><span className="sr-only">Map</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((row, index) => {
                  const expanded = open === row.key;
                  const drillable = level !== 'element' && row.key !== 'none';
                  return (
                    <Fragment key={row.key}>
                      <tr className={cn('h-11 transition-colors hover:bg-muted', expanded && 'bg-muted')}>
                        <td className="px-2 align-middle">
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-label={`${expanded ? 'Hide' : 'Show'} the tickets of ${row.label}`}
                            onClick={() => setOpen(expanded ? null : row.key)}
                            className={cn('flex items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet ? 'size-11' : 'size-7')}
                          >
                            <ChevronDown className={cn('size-3.5 transition-transform', !expanded && '-rotate-90')} />
                          </button>
                        </td>
                        <td className={cn(TD, 'px-2 font-mono tabular-nums text-muted-foreground')}>{first + index + 1}</td>
                        <td className={cn(TD, 'truncate')}>
                          {drillable ? (
                            <button type="button" onClick={() => onDrill(row.key)} aria-label={`Look inside ${row.label}`} className={cn('font-semibold text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', level !== 'state' && 'font-mono')}>
                              {row.label}
                            </button>
                          ) : (
                            <span className={cn('font-semibold text-foreground', level !== 'state' && 'font-mono')}>{row.label}</span>
                          )}
                          {row.note && <span className="ml-2 text-muted-foreground">{row.note}</span>}
                        </td>
                        <td className={TD}>
                          <span className="flex items-center gap-3">
                            <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                              <span className="block h-full rounded-full bg-primary" style={{ width: `${((row.value ?? 0) / max) * 100}%` }} />
                            </span>
                            <span className="w-14 text-right font-mono tabular-nums text-foreground">{formatValue(row.value, query.measure)}</span>
                          </span>
                        </td>
                        {!counted && <td className={cn(TD, 'text-right font-mono tabular-nums')}>{row.count.toLocaleString('en-US')}</td>}
                        <td className={cn(TD, 'text-right font-mono tabular-nums text-muted-foreground')}>{row.share < 1 ? '<1' : Math.round(row.share)}%</td>
                        {comparable && (
                          <td className={cn(TD, 'text-right font-mono tabular-nums', row.value !== null && row.value > baseline!.value! * 1.3 ? 'font-semibold text-status-warning' : 'text-muted-foreground')}>
                            {row.value === null ? EMPTY_VALUE : `${(row.value / baseline!.value!).toFixed(1)}×`}
                          </td>
                        )}
                        {mapped && (
                          <td className={cn(TD, 'text-right')}>
                            {row.key !== 'none' && (
                              <Link to={mapLink(row.key)} aria-label={`Open ${row.label} in the map`} className={cn('inline-flex items-center gap-1.5 rounded-md font-medium text-link hover:bg-card hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', control)}>
                                <MapPinned className="size-3.5" />
                                Open in map
                              </Link>
                            )}
                          </td>
                        )}
                      </tr>
                      {expanded && (
                        <tr className="bg-muted">
                          <td colSpan={columns + 1} className="px-4 pb-4 pt-1">
                            <Records query={query} selection={selection} placeKey={row.key} viewKey={`${listKey}|${selection.group}|${selection.weekday}|${selection.hour}`} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length > PAGE_SIZE && <TablePagination range page={paging.page} pageSize={paging.size} total={rows.length} noun={[noun.toLowerCase(), `${noun.toLowerCase()}s`]} onPage={paging.setPage} onPageSize={paging.setSize} />}
        </>
      )}
    </BentoCard>
  );
}

/** The ticket records of one row, newest first, ten to a page, with the rain matched to each. */
function Records({ query, selection, placeKey, viewKey }: { query: HistoryQuery; selection: Selection; placeKey: string; viewKey: string }) {
  // The query objects are rebuilt from the address on every render, so the view key decides when to recount.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => recordsOf(query, selection, placeKey), [viewKey, placeKey]);
  const window = query.window;
  const [sort, setSort] = useState<{ key: RecordSort; direction: 'asc' | 'desc' }>({ key: 'alarm', direction: 'desc' });
  const records = useMemo(() => sortRecords(all, sort.key, sort.direction, window), [all, sort, window]);
  // A new order starts at page 1.
  const paging = usePage(`${placeKey}|${records.length}|${sort.key}|${sort.direction}`, records.length, RECORD_PAGE);
  const first = (paging.page - 1) * paging.size;
  const onSort = (key: RecordSort) => setSort((now) => (now.key === key ? { key, direction: now.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: RECORD_SORT_START[key] }));
  const columns: Array<[RecordSort, string]> = [
    ['alarm', 'Alarm start'],
    ['element', 'Network element'],
    ['cabinet', 'Cabinet'],
    ['restore', 'Restore time'],
    ['services', 'Services cut'],
    ['placement', 'Placement'],
    ['rain', `Rain (${window === 'day' ? 'whole day' : 'same hour'})`],
    ['data', 'Source'],
  ];
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <table aria-label={`${records.length} ticket records`} className="w-full border-collapse text-xs">
        <thead className="border-b border-border bg-accent">
          <tr>
            {columns.map(([key, label]) => (
              <SortHeader key={key} label={label} field={key} sortKey={sort.key} direction={sort.direction} onSort={onSort} className="h-8 px-3 py-0" />
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {records.slice(first, first + paging.size).map((t, i) => (
            <tr key={`${t.date}-${t.hour}-${t.element}-${first + i}`} className="h-9">
              <td className="px-3 font-mono tabular-nums">
                {dateLabel(t.date)}, {hourLabel(t.hour)}
              </td>
              <td className="px-3 font-mono">{t.element ?? EMPTY_VALUE}</td>
              <td className="px-3 font-mono text-muted-foreground">{t.cabinet ?? EMPTY_VALUE}</td>
              <td className={cn('px-3 font-mono tabular-nums', t.restoreHours > 24 && 'font-semibold text-status-warning')}>{hoursLabel(t.restoreHours)}</td>
              <td className="px-3 font-mono tabular-nums">{t.services.toLocaleString('en-US')}</td>
              <td className="px-3">{t.placement}</td>
              <td className="px-3">{rainLabel(rainOf(t, window))}</td>
              <td className="px-3 text-muted-foreground">{t.sample ? 'Sample' : 'Staging'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {records.length > RECORD_PAGE && <TablePagination range page={paging.page} pageSize={paging.size} total={records.length} noun={['ticket', 'tickets']} onPage={paging.setPage} onPageSize={paging.setSize} />}
    </div>
  );
}
