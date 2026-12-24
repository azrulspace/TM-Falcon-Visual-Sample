import { Fragment, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, History, ListOrdered, MapPinned, Receipt, X } from 'lucide-react';
import { BentoCard, BentoHeading, Details, InfoTip, MetricStrip, SourceNote } from '@/components/common/Bento';
import { CardSelect } from '@/components/common/CardSelect';
import { SearchField } from '@/components/common/SearchField';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Button, buttonVariants } from '@/components/ui/button';
import type { FalconEvent } from '@/data/events';
import { useUiMode } from '@/hooks/useUiMode';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { eventListPath, threatPagePath } from '../rules';
import { matchesQuery } from '../tabs/tableRules';
import { ThreatPageBar } from '../ThreatPageBar';
import { FromHistoryNote } from '../history/explore/FromHistoryNote';
import { FAULT_SUMMARY, TICKET_CABINETS, TICKET_FEEDERS, type FaultRow } from './faultTickets';
import { boundsOf, hotspotShapes, zoneKey, type Bounds } from './geometry';
import { HotspotsMap } from './HotspotsMap';
import { EventZoneTable, FaultTicketTable } from './HotspotTables';
import { cabinetPath, dayTone, EVENT_LEVELS, EVENT_PERIODS, gapText, hotspotEvents, parseHotspotTarget, zoneTables, type DayTone, type EventLevel, type EventPeriod, type HotspotLevel, type ZoneRow } from './zones';

const LEVELS: ReadonlyArray<{ id: HotspotLevel; label: string }> = [
  { id: 'streets', label: 'Street zones' },
  { id: 'areas', label: 'Event areas' },
  { id: 'boxes', label: 'Street boxes' },
  { id: 'ticketCabinets', label: 'Ticket cabinets' },
  { id: 'ticketFeeders', label: 'Ticket feeders' },
];

type EventZoneLevel = 'streets' | 'areas' | 'boxes';
type TicketLevel = 'ticketCabinets' | 'ticketFeeders';
const EVENT_TABLES: ReadonlyArray<{ value: EventZoneLevel; label: string }> = [
  { value: 'streets', label: 'Street zones' },
  { value: 'areas', label: 'Event areas' },
  { value: 'boxes', label: 'Street boxes' },
];
const TICKET_TABLES: ReadonlyArray<{ value: TicketLevel; label: string }> = [
  { value: 'ticketCabinets', label: 'Cabinets' },
  { value: 'ticketFeeders', label: 'Feeders' },
];
const isTicketLevel = (level: HotspotLevel): level is TicketLevel => level === 'ticketCabinets' || level === 'ticketFeeders';
const NO_STREET = 'No named street within 40 m';
const NO_BOX = 'No distribution point within 150 m';

const TONE_DOT: Record<DayTone, string> = { most: 'bg-destructive', several: 'bg-severity-high', one: 'bg-status-stale' };
const count = (value: number, one: string, many = `${one}s`) => `${value.toLocaleString('en-US')} ${value === 1 ? one : many}`;
const severity = (row: ZoneRow) => `${row.high} high · ${row.medium} medium · ${row.low} low`;
const frequency = (row: ZoneRow) => `${count(row.repeats, 'repeat')} in 90 d${row.gap === null ? '' : ` · typical gap ${gapText(row.gap)}`}`;

/** One ranked zone of the side list: rank, tone, name and totals, then how bad and how often. */
function ZoneItem({ rank, tone, label, mono, total, lines, active, onSelect }: { rank: number; tone: DayTone; label: string; mono: boolean; total: string; lines: ReadonlyArray<{ label: string; alert?: string; value: string }>; active: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn('relative flex w-full gap-3 px-4 py-3 text-left text-xs transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', active && 'bg-muted')}
    >
      {active && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
      <span className="w-4 shrink-0 tabular-nums text-muted-foreground">{rank}</span>
      <span aria-hidden="true" className={cn('mt-1 size-2 shrink-0 rounded-full', TONE_DOT[tone])} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className={cn('font-semibold text-foreground', mono && 'font-mono')}>{label}</span>
          <span className="tabular-nums text-muted-foreground">{total}</span>
        </span>
        {lines.map((line) => (
          <span key={line.label} className="text-muted-foreground">
            {line.label}: {line.alert && <span className="font-semibold text-destructive">{line.alert}</span>}
            <span className="text-foreground">{line.value}</span>
          </span>
        ))}
      </span>
    </button>
  );
}

/**
 * Hotspots: where events and fault tickets repeat, by street, cabinet area, street box, ticket
 * cabinet and ticket feeder. The level buttons choose what the map and the side list show; the
 * tables below show one level at a time. The period and risk level filter the events everywhere.
 */
export function HotspotsPage({ events: all }: { events: readonly FalconEvent[] }) {
  const { isTablet } = useUiMode();
  const [period, setPeriod] = useState<EventPeriod>('all');
  const [risk, setRisk] = useState<EventLevel>('all');
  const [query, setQuery] = useState('');
  const mapRow = useRef<HTMLDivElement>(null);
  const events = useMemo(() => hotspotEvents(all, period, risk, getServerNow()), [all, period, risk]);
  const filtered = period !== 'all' || risk !== 'all';
  const tables = useMemo(() => zoneTables(events), [events]);
  const [params] = useSearchParams();
  // Read once: a link can open the page on one level and place. After that the page keeps its own state.
  const [start] = useState(() => {
    const target = parseHotspotTarget(params);
    const level = target?.level ?? 'streets';
    const rows: ReadonlyArray<{ id: string }> = level === 'ticketCabinets' ? TICKET_CABINETS.rows : level === 'ticketFeeders' ? TICKET_FEEDERS.rows : tables[level].rows;
    const id = rows.find((row) => row.id === target?.id)?.id;
    const on: ReadonlySet<HotspotLevel> = new Set([level]);
    return { level, on, selected: id ? { level, id } : null, fitTo: id ? boundsOf(hotspotShapes(on, tables, null), zoneKey(level, id)) : null };
  });
  const [eventTable, setEventTable] = useState<EventZoneLevel>(isTicketLevel(start.level) ? 'streets' : start.level);
  const [ticketTable, setTicketTable] = useState<TicketLevel>(isTicketLevel(start.level) ? start.level : 'ticketCabinets');
  const [levels, setLevels] = useState(start.on);
  const [selected, setSelected] = useState<{ level: HotspotLevel; id: string } | null>(start.selected);
  const [fitTo, setFitTo] = useState<Bounds | null>(start.fitTo);
  const selectedKey = selected && zoneKey(selected.level, selected.id);
  const shapes = useMemo(() => hotspotShapes(levels, tables, selectedKey), [levels, tables, selectedKey]);

  const toggle = (level: HotspotLevel) => {
    const next = new Set(levels);
    if (next.has(level)) next.delete(level);
    else next.add(level);
    setLevels(next);
    if (selected?.level === level && !next.has(level)) setSelected(null);
  };
  const select = (level: HotspotLevel, id: string) => {
    if (selected?.level === level && selected.id === id) return setSelected(null);
    const next = new Set(levels).add(level);
    setLevels(next);
    setSelected({ level, id });
    setFitTo(boundsOf(hotspotShapes(next, tables, null), zoneKey(level, id)));
    if (isTicketLevel(level)) setTicketTable(level);
    else setEventTable(level);
  };
  // The tables sit far below the map, so a row that shows its zone also brings the map into view.
  const showOnMap = (level: HotspotLevel, id: string) => {
    if (idOf(level) !== id) select(level, id);
    mapRow.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const filterEvents = (change: () => void) => {
    change();
    setSelected(null);
  };
  const idOf = (level: HotspotLevel) => (selected?.level === level ? selected.id : null);
  // A distribution point or cabinet on the map opens its zone, when it has one.
  const pickCode = (code: string) => {
    if (tables.boxes.rows.some((row) => row.id === code) && levels.has('boxes')) select('boxes', code);
    else {
      const cabinet = code.replace(/_DP\d+$/, '');
      if (tables.areas.rows.some((row) => row.id === cabinet)) select('areas', cabinet);
    }
  };

  const eventRows = (level: HotspotLevel) => (level === 'streets' || level === 'areas' || level === 'boxes' ? tables[level].rows : null);
  const ticketRows = (level: HotspotLevel) => (level === 'ticketCabinets' ? TICKET_CABINETS.rows : level === 'ticketFeeders' ? TICKET_FEEDERS.rows : null);
  const chosen: ZoneRow | null = (selected && eventRows(selected.level)?.find((row) => row.id === selected.id)) ?? null;
  const chosenTicket: FaultRow | null = (selected && ticketRows(selected.level)?.find((row) => row.id === selected.id)) ?? null;
  const cabinet = chosen?.cabinet ?? (selected?.level === 'ticketCabinets' ? selected.id : null);

  const button = cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');
  const countOf = (level: HotspotLevel) => (eventRows(level) ?? ticketRows(level) ?? []).length;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description="Places where animal events and fault tickets repeat. Turn levels on to draw them on the map; choose a zone to zoom to it."
        meta={`${filtered ? `${events.length.toLocaleString('en-US')} of ${all.length}` : all.length} events, ${TICKET_CABINETS.rows.length} ticket cabinets.`}
        actions={
          <>
            <Link to={threatPagePath('animal', 'history')} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), button)}>
              <History className="size-3.5" />
              National history
            </Link>
            <Link to={eventListPath('animal')} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), button)}>
              <ListOrdered className="size-3.5" />
              Open events
            </Link>
          </>
        }
      />
      <FromHistoryNote pickedTicketZone={selected?.level === 'ticketCabinets' || selected?.level === 'ticketFeeders'} />

      <section aria-label="Map levels" className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-1.5 shadow-xs">
        <span className="flex items-center gap-1 pl-2 pr-1 text-xs font-medium text-muted-foreground">
          Levels on the map
          <InfoTip label="levels">
            <p>Never add levels together: each one totals its events or tickets at the site on its own.</p>
          </InfoTip>
        </span>
        {LEVELS.map((level) => {
          const on = levels.has(level.id);
          return (
            <button
              key={level.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(level.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-lg border font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs',
                on ? 'border-border-strong bg-segment-active text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {on ? <Check aria-hidden="true" className="size-3.5" /> : <span aria-hidden="true" className="size-3.5 rounded-sm border border-border-strong" />}
              {level.label}
              <span className="rounded-md bg-muted px-1.5 font-mono tabular-nums text-muted-foreground">{countOf(level.id)}</span>
            </button>
          );
        })}
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <CardSelect label="Period of the events" value={period} onChange={(next) => filterEvents(() => setPeriod(next))} options={EVENT_PERIODS} />
          <CardSelect label="Risk level of the events" value={risk} onChange={(next) => filterEvents(() => setRisk(next))} options={EVENT_LEVELS} />
          {filtered && (
            <Button
              variant="ghost"
              size="sm"
              className={button}
              onClick={() =>
                filterEvents(() => {
                  setPeriod('all');
                  setRisk('all');
                })
              }
            >
              <X className="size-3.5" />
              Clear
            </Button>
          )}
          <InfoTip label="the event filters">
            <p>Period and risk level filter the events on the map, in the list and in the event tables. Fault tickets cover January 2025 to November 2026 and do not change.</p>
          </InfoTip>
        </span>
      </section>

      {(chosen || chosenTicket) && (
        <div role="status" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-border bg-card p-1 shadow-xs">
          <div className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-muted px-4 py-2.5 text-xs">
            <span className="flex flex-col">
              <span className="text-muted-foreground">Selected</span>
              <span className={cn('font-semibold text-foreground', selected?.level !== 'streets' && 'font-mono')}>{chosen?.label ?? chosenTicket?.id}</span>
            </span>
            <span className="flex flex-col">
              <span className="text-muted-foreground">Severity</span>
              <span className="text-foreground">{chosen ? severity(chosen) : `median restore ${chosenTicket!.median.toFixed(1)} h · ${count(chosenTicket!.services, 'service')} cut`}</span>
            </span>
            <span className="flex flex-col">
              <span className="text-muted-foreground">Frequency</span>
              <span className="text-foreground">{chosen ? frequency(chosen) : `${chosenTicket!.perYear.toFixed(1)} a year · ${count(chosenTicket!.repeats, 'repeat')} in 90 d`}</span>
            </span>
            <span className="ml-auto flex items-center gap-2">
              {cabinet && (
                <Link to={cabinetPath(cabinet)} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), button)}>
                  Open cabinet page
                  <ArrowRight className="size-3.5" />
                </Link>
              )}
              <Button variant="ghost" size="sm" className={button} onClick={() => setSelected(null)}>
                <X className="size-3.5" />
                Clear
              </Button>
            </span>
          </div>
        </div>
      )}

      <div ref={mapRow} className="grid scroll-mt-4 gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <HotspotsMap events={events} shapes={shapes} fitTo={fitTo} onPickCode={pickCode} />
        <BentoCard flush title="Hotspots" icon={ListOrdered} description="Ranked by distinct event days, then count." info={<p>Under each place: how bad it was (severity) and how often it came back (frequency). The dot colour matches the map.</p>} className="max-h-[520px]">
          <div className="border-b border-border p-2">
            <SearchField label="Search hotspots" placeholder="Street, cabinet or feeder" value={query} onChange={setQuery} className="sm:w-full" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {levels.size === 0 && <p className="px-4 py-3 text-xs text-muted-foreground">Turn on a level to list its hotspots.</p>}
            {LEVELS.filter((level) => levels.has(level.id)).map((level) => {
              const own = eventRows(level.id);
              const tickets = ticketRows(level.id);
              const most = (own ?? tickets)![0]?.days ?? 0;
              const found = (own ?? tickets)!.some((row) => matchesQuery(query, ['label' in row ? row.label : row.id]));
              return (
                <Fragment key={level.id}>
                  <h4 className="sticky top-0 z-10 border-y border-border bg-muted px-4 py-2 text-xs font-semibold text-foreground first:border-t-0">{level.label}</h4>
                  {!found && <p className="px-4 py-3 text-xs text-muted-foreground">{query ? `No match for "${query}".` : 'No event in this choice.'}</p>}
                  {own?.map((row, index) => matchesQuery(query, [row.label]) && (
                    <ZoneItem
                      key={row.id}
                      rank={index + 1}
                      tone={dayTone(row.days, most)}
                      label={row.label}
                      mono={level.id !== 'streets'}
                      total={`${count(row.days, 'day')} · ${count(row.events, 'event')}`}
                      lines={[
                        row.high > 0 ? { label: 'Severity', alert: `${row.high} high`, value: ` · ${row.medium} medium · ${row.low} low` } : { label: 'Severity', value: severity(row) },
                        { label: 'Frequency', value: frequency(row) },
                      ]}
                      active={idOf(level.id) === row.id}
                      onSelect={() => select(level.id, row.id)}
                    />
                  ))}
                  {tickets?.map((row, index) => matchesQuery(query, [row.id]) && (
                    <ZoneItem
                      key={row.id}
                      rank={index + 1}
                      tone={dayTone(row.days, most)}
                      label={row.id}
                      mono
                      total={`${count(row.days, 'day')} · ${count(row.tickets, 'ticket')}`}
                      lines={[
                        row.overDay > 0
                          ? { label: 'Severity', alert: `median restore ${row.median.toFixed(1)} h`, value: ` · ${count(row.services, 'service')} cut` }
                          : { label: 'Severity', value: `median restore ${row.median.toFixed(1)} h · ${count(row.services, 'service')} cut` },
                        { label: 'Frequency', value: `${row.perYear.toFixed(1)} a year · ${count(row.repeats, 'repeat')} in 90 d` },
                      ]}
                      active={idOf(level.id) === row.id}
                      onSelect={() => select(level.id, row.id)}
                    />
                  ))}
                </Fragment>
              );
            })}
          </div>
        </BentoCard>
      </div>

      <MetricStrip
        title="What the map can place"
        description="How many events and tickets have a zone to count under."
        icon={MapPinned}
        items={[
          { key: 'areas', label: 'Events placed in an area', value: `${tables.areas.assigned} of ${tables.areas.assigned + tables.areas.unassigned.events}`, caption: count(tables.areas.rows.length, 'cabinet area'), info: <p>Each event counts under the cabinet of its nearest NEPS distribution point. Events past 150 m from any point, corrected to no cabinet, or under a cabinet with no area yet are left unassigned.</p> },
          { key: 'streets', label: 'Street zones', value: '1,904', caption: `${count(tables.streets.unassigned.events, 'event')} near no named street`, info: <p>Each event counts under the nearest named street within 40 m. Main roads and streets over 4 km come in 500 m stretches. Streets © OpenStreetMap contributors.</p> },
          { key: 'cables', label: 'Events on distribution cables', value: String(events.length), caption: '0 on drop fibres, 0 on a feeder', info: <p>Drop fibre means no NEPS cable within 15 m of the event.</p> },
          { key: 'tickets', label: 'Fault tickets at the site', value: '28', caption: '15.1 a year, matched to NEPS cabinets', tone: 'warning', info: <p>Tickets from NTT FIBER 2025 and 2026, matched to cabinets and feeders by the FALCON PoC analysis (run 12 Dec 2026).</p> },
        ]}
      />

      <Details title="How the zones are built">
        <p>
          A cabinet area is the ground nearest to the points of that cabinet. Street boxes show the same events by the distribution point each one joined. Street zones count each event under the nearest named street within 40 m, from one end of the
          street to the other.
        </p>
        <p>Cabinet areas built Dec 14, 2026, 11:25 AM, from the NEPS points then; each NEPS import rebuilds them. NEPS points that TM&apos;s file puts in two places place no events until TM corrects them.</p>
        <p>1904 street zones built Dec 14, 2026, 11:27 AM. Main roads and streets over 4 km come in 500 m stretches.</p>
      </Details>

      <BentoHeading title="Events by zone" description="One level at a time. Show on map zooms the map to the zone; the last row holds the events no zone could take." />
      <EventZoneTable
        key={eventTable}
        title={EVENT_TABLES.find((level) => level.value === eventTable)!.label}
        table={tables[eventTable]}
        reason={eventTable === 'streets' ? NO_STREET : eventTable === 'areas' ? NO_BOX : `${NO_BOX}, or corrected to no cabinet`}
        selected={idOf(eventTable)}
        mono={eventTable !== 'streets'}
        cabinetLink={eventTable === 'streets' ? undefined : 'Open cabinet'}
        onSelect={(id) => showOnMap(eventTable, id)}
        action={<SegmentedRadio label="Level of the event table" options={EVENT_TABLES} value={eventTable} onChange={setEventTable} />}
      />
      <Details title="How the event tables are counted">
        <p>
          High, medium and low count each zone&apos;s events by their priority, as the markers colour them. A repeat is an event day within 90 days of the zone&apos;s previous one, and the typical gap is the middle number of days between event days.
          Events carry no restore time, so there is no restore figure here.
        </p>
        <SourceNote>FALCON events from cameras and reports: priority and capture time</SourceNote>
      </Details>

      <MetricStrip
        title="Fault tickets at the site"
        description="FALCON PoC analysis of TM's tickets, run 12 Dec 2026."
        icon={Receipt}
        tone="warning"
        info={<p>From TM_NEPS_Deterrent_Platform_Analysis.py over NTT FIBER 2025 and 2026. Per year counts tickets from Jan 1, 2025 to Nov 11, 2026.</p>}
        items={FAULT_SUMMARY.map((cell) => ({ key: cell.label, label: cell.label, value: cell.value }))}
      />
      <FaultTicketTable
        key={ticketTable}
        title={ticketTable === 'ticketCabinets' ? 'Ticket cabinets' : 'Ticket feeders'}
        table={ticketTable === 'ticketCabinets' ? TICKET_CABINETS : TICKET_FEEDERS}
        cabinetLink={ticketTable === 'ticketCabinets' ? 'Open cabinet' : undefined}
        selected={idOf(ticketTable)}
        mono
        onSelect={(id) => showOnMap(ticketTable, id)}
        action={<SegmentedRadio label="Level of the ticket table" options={TICKET_TABLES} value={ticketTable} onChange={setTicketTable} />}
      />
      <Details title="How the ticket tables are counted">
        <p>
          Per year counts tickets from Jan 1, 2025 to Nov 11, 2026. A repeat is a fault day within 90 days of the last one in the same cabinet or feeder. Restore time runs from the alarm to restoration, and services cut adds up TM&apos;s #MASS for each
          ticket. Only fault tickets carry these; events from cameras and reports don&apos;t.
        </p>
        <SourceNote>NTT FIBER 2025.xlsx and NTT FIBER 2026.xlsx: Duration 2 (Alarm Start), #MASS and alarm start time, matched to NEPS cabinets and feeders</SourceNote>
      </Details>
    </div>
  );
}
