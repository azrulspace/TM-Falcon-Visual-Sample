import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { FalconEvent } from '@/data/events';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { SourceLine } from '../history/charts';
import { FAULT_SUMMARY, TICKET_CABINETS, TICKET_FEEDERS, type FaultRow } from './faultTickets';
import { boundsOf, hotspotShapes, zoneKey, type Bounds } from './geometry';
import { HotspotsMap } from './HotspotsMap';
import { EventZoneTable, FaultTicketTable } from './HotspotTables';
import { cabinetPath, dayTone, gapText, zoneTables, type DayTone, type HotspotLevel, type ZoneRow } from './zones';

const LEVELS: ReadonlyArray<{ id: HotspotLevel; label: string }> = [
  { id: 'streets', label: 'Street zones' },
  { id: 'areas', label: 'Event areas' },
  { id: 'boxes', label: 'Street boxes' },
  { id: 'ticketCabinets', label: 'Ticket cabinets' },
  { id: 'ticketFeeders', label: 'Ticket feeders' },
];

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
      className={cn('relative flex w-full gap-3 px-4 py-2.5 text-left text-xs hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', active && 'bg-muted')}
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
 * cabinet and ticket feeder. The level buttons choose what the map and the side list show; every
 * level keeps its table below.
 */
export function HotspotsPage({ events }: { events: readonly FalconEvent[] }) {
  const { isTablet } = useUiMode();
  const [levels, setLevels] = useState<ReadonlySet<HotspotLevel>>(new Set<HotspotLevel>(['streets']));
  const [selected, setSelected] = useState<{ level: HotspotLevel; id: string } | null>(null);
  const [fitTo, setFitTo] = useState<Bounds | null>(null);
  const tables = useMemo(() => zoneTables(events), [events]);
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 text-xs text-muted-foreground">
        <p>
          Each event counts under the cabinet of its nearest NEPS distribution point. A cabinet area is the ground nearest to the points of that cabinet. Street boxes show the same events by the distribution point each one joined. Street zones count
          each event under the nearest named street within 40 m, from one end of the street to the other.{' '}
          <span className="text-foreground">
            {tables.areas.assigned} events in {tables.areas.rows.length} areas; {tables.areas.unassigned.events} in none: past 150 m from any distribution point, corrected to no cabinet, or under a cabinet with no area yet.
          </span>
        </p>
        <p>Cabinet areas built Dec 14, 2026, 11:25 AM, from the NEPS points then; each NEPS import rebuilds them. NEPS points that TM&apos;s file puts in two places place no events until TM corrects them.</p>
        <p>
          1904 street zones built Dec 14, 2026, 11:27 AM; {tables.streets.unassigned.events} of the events are near no named street. Main roads and streets over 4 km come in 500 m stretches. Streets © OpenStreetMap contributors.
        </p>
        <p>By fibre: {events.length} on distribution cables, 0 likely on drop fibres (no NEPS cable within 15 m), 0 on a feeder.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {LEVELS.map((level) => (
          <Button
            key={level.id}
            variant={levels.has(level.id) ? 'secondary' : 'ghost'}
            size="sm"
            aria-pressed={levels.has(level.id)}
            onClick={() => toggle(level.id)}
            className={isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs'}
          >
            {level.label}
          </Button>
        ))}
        <p className="ml-1 text-xs text-muted-foreground">Never add levels together: each totals its events or tickets at the site on its own.</p>
      </div>

      {(chosen || chosenTicket) && (
        <p className="text-xs text-muted-foreground" role="status">
          <span className={cn('font-semibold text-foreground', selected?.level !== 'streets' && 'font-mono')}>{chosen?.label ?? chosenTicket?.id}</span> selected.{' '}
          {chosen && (
            <>
              Severity: <span className="text-foreground">{severity(chosen)}</span>. Frequency: <span className="text-foreground">{frequency(chosen)}</span>.
            </>
          )}
          {chosenTicket && (
            <>
              Severity: <span className="text-foreground">{`median restore ${chosenTicket.median.toFixed(1)} h · ${count(chosenTicket.services, 'service')} cut`}</span>. Frequency:{' '}
              <span className="text-foreground">{`${chosenTicket.perYear.toFixed(1)} a year · ${count(chosenTicket.repeats, 'repeat')} in 90 d`}</span>.
            </>
          )}
          {cabinet && (
            <Link to={cabinetPath(cabinet)} className="ml-2 inline-flex items-center gap-1 rounded text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">
              Open its cabinet&apos;s page
              <ArrowRight className="size-3" />
            </Link>
          )}
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <HotspotsMap events={events} shapes={shapes} fitTo={fitTo} onPickCode={pickCode} />
        <section aria-label="Hotspots" className="flex max-h-[520px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="flex flex-col gap-1 border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold text-foreground">Hotspots</h3>
            <p className="text-xs text-muted-foreground">Ranked by distinct event days, then count. Under each: how bad (severity) and how often (frequency).</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {levels.size === 0 && <p className="px-4 py-3 text-xs text-muted-foreground">Turn on a level to list its hotspots.</p>}
            {LEVELS.filter((level) => levels.has(level.id)).map((level) => {
              const own = eventRows(level.id);
              const tickets = ticketRows(level.id);
              const most = (own ?? tickets)![0]?.days ?? 0;
              return (
                <Fragment key={level.id}>
                  <h4 className="border-b border-border bg-background px-4 py-2 text-xs font-semibold text-foreground">{level.label}</h4>
                  {own?.map((row, index) => (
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
                  {tickets?.map((row, index) => (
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
        </section>
      </div>

      <EventZoneTable title="Street zones" table={tables.streets} reason="No named street within 40 m" selected={idOf('streets')} onSelect={(id) => select('streets', id)} />
      <EventZoneTable title="Event areas" table={tables.areas} reason="No distribution point within 150 m" selected={idOf('areas')} mono cabinetLink="Open" onSelect={(id) => select('areas', id)} />
      <EventZoneTable title="Street boxes" table={tables.boxes} reason="No distribution point within 150 m, or corrected to no cabinet" selected={idOf('boxes')} mono cabinetLink="Cabinet page" onSelect={(id) => select('boxes', id)} />
      <div className="flex flex-col gap-1">
        <p className="text-xs text-muted-foreground">
          High, medium and low count each zone&apos;s events by their priority, as the markers colour them. A repeat is an event day within 90 days of the zone&apos;s previous one, and the typical gap is the middle number of days between event days.
          Events carry no restore time, so there is no restore figure here.
        </p>
        <SourceLine>FALCON events from cameras and reports: priority and capture time</SourceLine>
      </div>

      <h2 className="mt-2 text-sm font-semibold text-foreground">Fault tickets, FALCON PoC, TM_NEPS_Deterrent_Platform_Analysis.py, run 12 Dec 2026</h2>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-xs lg:grid-cols-5">
        {FAULT_SUMMARY.map((cell) => (
          <div key={cell.label} className="flex flex-col justify-center gap-1 bg-card px-4 py-3 last:col-span-2 lg:last:col-span-1">
            <dt className="text-xs text-muted-foreground">{cell.label}</dt>
            <dd className="whitespace-nowrap text-2xl font-bold tabular-nums text-foreground">{cell.value}</dd>
          </div>
        ))}
      </dl>
      <FaultTicketTable title="Ticket cabinets" table={TICKET_CABINETS} selected={idOf('ticketCabinets')} mono onSelect={(id) => select('ticketCabinets', id)} />
      <FaultTicketTable title="Ticket feeders" table={TICKET_FEEDERS} selected={idOf('ticketFeeders')} mono onSelect={(id) => select('ticketFeeders', id)} />
      <div className="flex flex-col gap-1">
        <p className="text-xs text-muted-foreground">
          Per year counts tickets from Jan 1, 2025 to Nov 11, 2026. A repeat is a fault day within 90 days of the last one in the same cabinet or feeder. Restore time runs from the alarm to restoration, and services cut adds up TM&apos;s #MASS for each
          ticket. Only fault tickets carry these; events from cameras and reports don&apos;t.
        </p>
        <SourceLine>NTT FIBER 2025.xlsx and NTT FIBER 2026.xlsx (Duration 2 (Alarm Start), #MASS and alarm start time), matched to NEPS cabinets and feeders</SourceLine>
      </div>
    </div>
  );
}
