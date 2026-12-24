import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, ListOrdered, MapPinned, SearchX } from 'lucide-react';
import { BentoCard } from '@/components/common/Bento';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { SortHeader, TablePagination } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { TD, TH } from '../../tabs/table';
import { dateLabel, hoursLabel } from '../summary';
import { formatValue, rainOf, type HistoryTicket, RECORD_SORT_START, recordsOf, sortRecords, type PlaceLevel, type RankRow, type RecordSort } from './aggregate';
import { hourLabel, MEASURES, PLACE_NOUN, placeNoun, type HistoryQuery, type Selection } from './query';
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
 * The ranked places of one level inside the place in the filters, 25 to a page. The trail is Where;
 * Rank picks the level the rows are (state, exchange, cable, cabinet or DP), any level below Where.
 * The name of a place narrows Where to it, the chevron opens its ticket records in place, 10 to a
 * page, and Open in map goes to Hotspots. An open row and the page stay put while the charts narrow the view.
 */
export function RankedTable({
  rows,
  level,
  levels,
  onRank,
  query,
  selection,
  trail,
  baseline,
  listKey,
  mapLink,
  onDrill,
  onClearAll,
  recordsFor,
  notice,
}: {
  rows: readonly RankRow[];
  level: PlaceLevel;
  /** The levels Rank offers: every level below Where. */
  levels: readonly PlaceLevel[];
  onRank: (level: PlaceLevel) => void;
  query: HistoryQuery;
  selection: Selection;
  trail: Array<{ label: string; go?: () => void }>;
  baseline: { label: string; value: number | null } | null;
  /** Changes when the list means something else (new filters or measure); the page then starts over. */
  listKey: string;
  mapLink: (key: string, level: PlaceLevel, cable?: string) => string;
  onDrill: (key: string) => void;
  onClearAll: () => void;
  /** The ticket records of a row, when the view counts them itself (Explorer). Default: the history query. */
  recordsFor?: (key: string) => HistoryTicket[];
  /** A line under the trail, for example what a chart pick narrowed the table to. */
  notice?: ReactNode;
}) {
  const { isTablet } = useUiMode();
  const [openKey, setOpen] = useState<string | null>(null);
  const open = openKey !== null && rows.some((row) => row.key === openKey) ? openKey : null;
  const paging = usePage(listKey, rows.length, PAGE_SIZE);
  const first = (paging.page - 1) * paging.size;
  const shown = rows.slice(first, first + paging.size);
  // The no-place row is not a place, so the bars are scaled to the places alone.
  const max = Math.max(1, ...rows.filter((r) => r.key !== 'none').map((r) => r.value ?? 0));
  const noun = PLACE_NOUN[level];
  const nouns = placeNoun(level, true);
  const measureName = MEASURES.find((m) => m.value === query.measure)!.label.toLowerCase();
  const measureInfo = MEASURES.find((m) => m.value === query.measure)!;
  const counted = query.measure === 'count';
  const comparable = baseline && baseline.value && (query.measure === 'rate' || query.measure === 'restore');
  // GIS opens selected assets (the requirement): cables and what sits on them. The page action opens the whole place.
  const mapped = level === 'cable' || level === 'cabinet' || level === 'dp';
  const under = level === 'cabinet' || level === 'dp';
  const columns = 5 + (mapped ? 1 : 0) + (counted ? 0 : 1) + (comparable ? 1 : 0);
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';

  return (
    <BentoCard
      flush
      title={`${noun}s ranked by ${measureName}`}
      icon={ListOrdered}
      info={
        <>
          <p>{`${noun}s from the highest ${measureName} down. ${measureInfo.definition}`}</p>
          <p>The trail is the place you are looking at. Rank picks which level the rows are, any level below it, so the worst DPs of a whole state are one click away. Select a name to look inside it.</p>
          {(level === 'cabinet' || level === 'dp') && <p>The second line names the cable most of its tickets are on. DPs are sample data until the asset register links them to cabinets.</p>}
          <p>Last ticket is the alarm date of the newest ticket, so you can see whether a place is still being hit.</p>
          <p>{counted ? 'Share of tickets is the part of all tickets in the view that each row holds.' : 'All tickets and Share of tickets count every ticket in the view, whatever the ranking, so a row can rank high on a few tickets.'}</p>
          {comparable && <p>{`The last column compares each row with ${baseline!.label}. A value more than 30% above it is highlighted.`}</p>}
          <p>Open a row for its ticket records.{mapped ? ' Open in map shows its cable on Hotspots.' : ''}</p>
        </>
      }
      description={level === 'dp' ? 'Open a row for its ticket records. DPs are the lowest level.' : 'Open a row for its ticket records. Select a name to look inside it.'}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2">
      <nav aria-label="Place trail" className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted-foreground">Where</span>
        {trail.map((step, index) => (
          <span key={step.label} className="flex items-center gap-1.5">
            {index > 0 ? <ChevronRight aria-hidden="true" className="size-3 text-muted-foreground" /> : null}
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
      {levels.length > 1 && (
        <div className="flex items-center gap-2">
          <span id="rank-level-label" className="text-xs text-muted-foreground">Rank</span>
          <SegmentedRadio labelledBy="rank-level-label" value={level} onChange={onRank} options={levels.map((l) => ({ value: l, label: PLACE_NOUN[l] }))} />
        </div>
      )}
      </div>
      {notice && <div className="border-b border-border px-4 py-2">{notice}</div>}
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
            <table aria-label={`${nouns} ranked by ${measureName}`} className="w-full min-w-[760px] table-fixed border-collapse text-xs">
              <colgroup>
                <col className="w-12" />
                <col className="w-14" />
                <col className="w-[30%]" />
                <col />
                {!counted && <col className="w-24" />}
                <col className="w-32" />
                {comparable && <col className="w-28" />}
                <col className="w-28" />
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
                  <th scope="col" className={TH}>Last ticket</th>
                  {mapped && <th scope="col" className={TH}><span className="sr-only">Map</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((row, index) => {
                  const expanded = open === row.key;
                  // A DP is the lowest level, and a junction cable runs between exchanges with no cabinet behind it.
                  const drillable = level !== 'dp' && row.key !== 'none' && !(level === 'cable' && row.note === 'Junction');
                  return (
                    <Fragment key={row.key}>
                      <tr className={cn(under ? 'h-14' : 'h-11', 'transition-colors hover:bg-muted', expanded && 'bg-muted')}>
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
                        <td className={cn(TD, 'truncate', under && 'py-1.5')}>
                          {drillable ? (
                            <button type="button" onClick={() => onDrill(row.key)} aria-label={`Look inside ${row.label}`} className={cn('font-semibold text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', level !== 'state' && 'font-mono')}>
                              {row.label}
                            </button>
                          ) : (
                            <span className={cn('font-semibold text-foreground', level !== 'state' && 'font-mono')}>{row.label}</span>
                          )}
                          {row.note && (under ? <span className="block truncate font-mono text-muted-foreground">{row.note}</span> : <span className="ml-2 text-muted-foreground">{row.note}</span>)}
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
                        <td className={cn(TD, 'font-mono tabular-nums text-muted-foreground')}>{dateLabel(row.last)}</td>
                        {mapped && (
                          <td className={cn(TD, 'text-right')}>
                            {row.key !== 'none' && (level === 'cable' || row.note) && (
                              <Link to={mapLink(row.key, level, under ? row.note : undefined)} aria-label={`Open ${row.label} in the map`} className={cn('inline-flex items-center gap-1.5 rounded-md font-medium text-link hover:bg-card hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', control)}>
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
                            <Records query={query} selection={selection} placeKey={row.key} viewKey={`${listKey}|${selection.group}|${selection.weekday}|${selection.hour}`} recordsFor={recordsFor} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length > PAGE_SIZE && <TablePagination range page={paging.page} pageSize={paging.size} total={rows.length} noun={[placeNoun(level), nouns]} onPage={paging.setPage} onPageSize={paging.setSize} />}
        </>
      )}
    </BentoCard>
  );
}

/** The ticket records of one row, newest first, ten to a page, with the rain matched to each. */
function Records({ query, selection, placeKey, viewKey, recordsFor }: { query: HistoryQuery; selection: Selection; placeKey: string; viewKey: string; recordsFor?: (key: string) => HistoryTicket[] }) {
  // The query objects are rebuilt from the address on every render, so the view key decides when to recount.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => (recordsFor ? recordsFor(placeKey) : recordsOf(query, selection, placeKey)), [viewKey, placeKey]);
  const [sort, setSort] = useState<{ key: RecordSort; direction: 'asc' | 'desc' }>({ key: 'alarm', direction: 'desc' });
  const records = useMemo(() => sortRecords(all, sort.key, sort.direction), [all, sort]);
  // A new order starts at page 1.
  const paging = usePage(`${placeKey}|${records.length}|${sort.key}|${sort.direction}`, records.length, RECORD_PAGE);
  const first = (paging.page - 1) * paging.size;
  const onSort = (key: RecordSort) => setSort((now) => (now.key === key ? { key, direction: now.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: RECORD_SORT_START[key] }));
  const columns: Array<[RecordSort, string]> = [
    ['alarm', 'Alarm start'],
    ['element', 'Cable'],
    ['cabinet', 'Cabinet'],
    ['dp', 'DP'],
    ['restore', 'Restore time'],
    ['services', 'Services cut'],
    ['placement', 'Placement'],
    ['rain', 'Rain that day'],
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
              <td className="px-3 font-mono text-muted-foreground">{t.dp ?? EMPTY_VALUE}</td>
              <td className={cn('px-3 font-mono tabular-nums', t.restoreHours > 24 && 'font-semibold text-status-warning')}>{hoursLabel(t.restoreHours)}</td>
              <td className="px-3 font-mono tabular-nums">{t.services.toLocaleString('en-US')}</td>
              <td className="px-3">{t.placement}</td>
              <td className="px-3">{rainLabel(rainOf(t))}</td>
              <td className="px-3 text-muted-foreground">{t.sample ? 'Sample' : 'Staging'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {records.length > RECORD_PAGE && <TablePagination range page={paging.page} pageSize={paging.size} total={records.length} noun={['ticket', 'tickets']} onPage={paging.setPage} onPageSize={paging.setSize} />}
    </div>
  );
}
