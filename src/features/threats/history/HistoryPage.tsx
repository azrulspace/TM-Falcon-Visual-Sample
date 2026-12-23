import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownToLine, ArrowLeft, ArrowRight, CalendarClock, ChevronRight, Clock3, Flame, Gauge, Lightbulb, ListOrdered, MapPinned, Repeat2, Sparkles, TrendingDown, TrendingUp, TriangleAlert } from 'lucide-react';
import { BENTO_HEAD, BENTO_PANEL, BENTO_SHELL, BentoCard, BentoHeading, Details, InfoTip, SourceNote, StatTile } from '@/components/common/Bento';
import { CardSelect } from '@/components/common/CardSelect';
import { SearchField } from '@/components/common/SearchField';
import { TablePagination } from '@/components/common/TableParts';
import { Button, buttonVariants } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { threatPath } from '../rules';
import { ROW, ROW_STATIC, TD } from '../tabs/table';
import { ActionCell, NoMatchRow, RowAction, TableHeadRow, TableToolbar } from '../tabs/TableCard';
import { useTableView } from '../tabs/usePage';
import { ThreatPageBar } from '../ThreatPageBar';
import { CountBar, ShareBars } from './charts';
import { FindingFigure } from './FindingFigures';
import { FINDINGS, READ_WITH_CARE } from './findings';
import { ticketExchangeByCode } from './places';
import { HISTORY_SECTIONS, SectionNav } from './SectionNav';
import { cabinetRows, dateLabel, FIBRE_TICKETS, hoursLabel, parseTicketFilter, ticketFilterParams, ticketSummary, type PlaceRow, type TicketFilter, type TicketSummary } from './summary';
import { TicketFilters } from './TicketFilters';
import type { AnimalTicket } from './tickets';
import { TimeCharts } from './TimeCharts';
import { LayoutSwitch, useHistoryLayout } from './workspace/LayoutSwitch';
import { WorkspacePage } from './workspace/WorkspacePage';
import { ExplorePage } from './explore/ExplorePage';

const TM = 'TM NTT FIBER 2025 and 2026';
const number = (value: number) => value.toLocaleString('en-US');
/** Days of a "20 days" gap; "one day" has no gap to sort by. */
const gapDays = (gap: string) => (/^\d/.test(gap) ? parseInt(gap, 10) : null);
const hour = (value: number) => `${String(value).padStart(2, '0')}:00`;
/** One short name per "Read with care" line, in the same order. */
const CARE_LABELS = ['Cause labels', 'Restoration time', 'Services cut', 'State boundaries', 'Partial final month'];

/** A strip of small cells, the first `share` percent of them coloured: the hero figure's drawing. */
function ShareStrip({ share }: { share: number }) {
  const cells = 50;
  const on = Math.round((share / 100) * cells);
  return (
    <span aria-hidden="true" className="mt-2 flex gap-0.5">
      {Array.from({ length: cells }, (_, i) => (
        <span key={i} className={cn('h-3 flex-1 rounded-[2px]', i < on ? 'bg-primary' : 'bg-border')} />
      ))}
    </span>
  );
}

/** The figures a reader needs first: share, change, restore time and services cut. */
function Overview({ summary }: { summary: TicketSummary }) {
  const change = summary.before ? ((summary.after - summary.before) / summary.before) * 100 : 0;
  const most = Math.max(summary.before, summary.after, 1);
  const Trend = change < 0 ? TrendingDown : TrendingUp;
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
      <StatTile
        size="hero"
        className="md:col-span-2 xl:col-span-5"
        label="Share of fibre tickets that were animal related"
        value={`${summary.sharePercent}%`}
        hint={`${number(summary.tickets)} animal tickets in ${summary.place}, ${summary.years}. Nationally the share is 30%.`}
        info={<p>TM&apos;s fibre fault tickets whose cause is an animal or rodent, out of every fibre fault ticket in the same place and years. Almost half of all tickets carry no cause, so the real share may be higher.</p>}
        icon={Sparkles}
        tone="link"
      >
        <ShareStrip share={summary.sharePercent} />
      </StatTile>
      <StatTile
        className="xl:col-span-4"
        label="Change in animal tickets, January to October"
        value={summary.few || !summary.before ? 'Too few to tell' : `${change < 0 ? '−' : '+'}${Math.abs(change).toFixed(1)}%`}
        icon={Trend}
        info={<p>Tickets from January to October of each year, so the partial November 2026 does not skew the change. All fibre tickets grew 17.9% nationally over the same months.</p>}
      >
        <ul className="mt-2 flex flex-col gap-2 text-xs">
          {[
            { label: 'Jan to Oct 2025', value: summary.before, tone: 'bg-status-stale' },
            { label: 'Jan to Oct 2026', value: summary.after, tone: 'bg-primary' },
          ].map((row) => (
            <li key={row.label} className="grid grid-cols-[6.5rem_minmax(0,1fr)_3rem] items-center gap-3">
              <span className="text-muted-foreground">{row.label}</span>
              <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-border">
                <span className={cn('block h-full rounded-full', row.tone)} style={{ width: `${(row.value / most) * 100}%`, minWidth: row.value ? 3 : 0 }} />
              </span>
              <span className="text-right font-semibold tabular-nums text-foreground">{number(row.value)}</span>
            </li>
          ))}
        </ul>
      </StatTile>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:col-span-2 xl:col-span-3 xl:grid-cols-1">
        <StatTile label="Median time to restore" value={summary.tickets ? hoursLabel(summary.medianRestore) : 'No tickets'} hint="5.9 h nationally" icon={Clock3} info={<p>Half of the tickets were back in service within this time. It runs from the alarm to restoration, so it includes travel and waiting for a crew.</p>} />
        <StatTile label="Mass-market services cut" value={number(summary.servicesCut)} hint="TM #MASS, summed across tickets" icon={Gauge} info={<p>A service cut twice is counted twice. Business circuits are not part of #MASS.</p>} />
      </div>
    </div>
  );
}

/** The lines the analysis picks out for this filter, as three small panels. */
function Highlights({ lines }: { lines: string[] }) {
  return (
    <BentoCard title="What stands out here" icon={Lightbulb} description="What the tickets in this filter tell us, counted by the FALCON PoC analysis." source={TM}>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {lines.map((line) => (
          <li key={line} className="flex gap-2.5 rounded-lg bg-muted p-3 text-xs text-foreground">
            <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
            {line}
          </li>
        ))}
      </ul>
    </BentoCard>
  );
}

const PLACE_TEXT = {
  state: { title: 'States and federal territories', column: 'State or territory', description: 'Ranked by animal tickets. Open a state to see its exchanges.', noun: ['state', 'states'], action: 'See exchanges', search: 'State name' },
  exchange: { title: 'Exchanges', column: 'Exchange', description: 'Ranked by animal tickets. Open an exchange to see its network elements and every ticket.', noun: ['exchange', 'exchanges'], action: 'See elements', search: 'Code or area' },
  element: { title: 'Cables', column: 'Cable', description: 'Ranked by animal tickets. Open a cable to see its cabinets.', noun: ['cable', 'cables'], action: 'See cabinets', search: 'Cable or kind' },
  cabinet: { title: 'Cabinets', column: 'Cabinet', description: 'The cabinets on the tickets of this network element.', noun: ['cabinet', 'cabinets'], action: null, search: 'Cabinet code' },
} as const;
const ELEMENT_INFO = "The NE ID on TM's ticket. A feeder runs from the exchange to its cabinets, a junction cable joins two exchanges.";
/** Fewer rows than this read at a glance, so a search box would only add noise. */
const SEARCH_FROM = 8;

type RankedPlace = PlaceRow & { rank: number };

/** One level of places: search, sortable columns and the way down as a visible button. */
function PlaceTable({ rows, level, onOpen }: { rows: PlaceRow[]; level: keyof typeof PLACE_TEXT; onOpen: (row: PlaceRow) => void }) {
  const { isTablet } = useUiMode();
  const text = PLACE_TEXT[level];
  const max = Math.max(1, ...rows.map((row) => row.tickets));
  const view = useTableView<RankedPlace>(
    rows.map((row, index) => ({ ...row, rank: index + 1 })),
    { fields: (row) => [row.label, row.note], values: { name: (row) => row.label, tickets: (row) => row.tickets, restore: (row) => row.medianRestore, gap: (row) => gapDays(row.gap) } },
  );
  return (
    <>
      {rows.length >= SEARCH_FROM && (
        <TableToolbar count={`${number(view.footer.total)} of ${number(rows.length)} ${text.noun[1]}`}>
          <SearchField label={`Search ${text.noun[1]}`} placeholder={text.search} value={view.query} onChange={view.search} />
        </TableToolbar>
      )}
      <div className="overflow-x-auto overscroll-x-contain">
        <table aria-label={text.title} className="w-full min-w-[820px] border-collapse text-xs">
          <TableHeadRow
            sort={view.sort}
            heads={[
              { label: 'Rank', className: 'w-14' },
              { label: text.column, sortKey: 'name' },
              { label: 'Animal tickets', className: 'w-[30%]', sortKey: 'tickets', first: 'desc' },
              { label: 'Share of tickets', align: 'right' },
              { label: 'Median restore', align: 'right', sortKey: 'restore', info: 'Half of the tickets here were back in service within this time.' },
              { label: 'Typical gap', align: 'right', sortKey: 'gap', first: 'asc', info: 'The median number of days between two days with a ticket. A short gap means the place is hit often.' },
              ...(text.action ? [{ label: 'Actions', hidden: true, action: true }] : []),
            ]}
          />
          <tbody className="divide-y divide-border">
            {!view.rows.length && <NoMatchRow columns={7} message={`No ${text.noun[0]} matches "${view.query}".`} onClear={() => view.search('')} />}
            {view.rows.map((row) => {
              const link = text.action !== null && row.key !== '';
              return (
                <tr key={row.key || 'none'} onClick={link ? () => onOpen(row) : undefined} className={cn(link ? ROW : ROW_STATIC, isTablet && 'h-14')}>
                  <td className={cn(TD, 'tabular-nums text-muted-foreground')}>{row.rank}</td>
                  <td className={TD}>
                    <span className={cn('font-semibold text-foreground', level !== 'state' && row.key && 'font-mono')}>{row.label}</span>
                    {row.note && <span className="ml-2 text-muted-foreground">{row.note}</span>}
                  </td>
                  <td className={TD}>
                    <CountBar value={row.tickets} max={max} />
                  </td>
                  <td className={cn(TD, 'text-right tabular-nums text-foreground')}>{row.percent === 0 ? '<1%' : `${row.percent}%`}</td>
                  <td className={cn(TD, 'text-right tabular-nums text-foreground')}>{hoursLabel(row.medianRestore)}</td>
                  <td className={cn(TD, 'text-right tabular-nums text-muted-foreground')}>{row.gap}</td>
                  {text.action && <ActionCell>{link && <RowAction label={text.action} name={row.label} icon={ArrowRight} onClick={() => onOpen(row)} />}</ActionCell>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > 25 && <TablePagination {...view.footer} noun={[...text.noun]} />}
    </>
  );
}

/** Ranked places, one level at a time (states, exchanges, network elements, cabinets), with the trail back up. */
function Places({ summary, onFilter }: { summary: TicketSummary; onFilter: (filter: TicketFilter) => void }) {
  const { isTablet } = useUiMode();
  const [element, setElement] = useState<string | null>(null);
  const level = element ? 'cabinet' : summary.level;
  const text = PLACE_TEXT[level];
  const rows: PlaceRow[] = element ? cabinetRows(summary.list ?? [], element) : summary.places;
  const trail: Array<{ label: string; go?: () => void }> = [{ label: 'Malaysia', go: summary.state ? () => onFilter({ ...summary.filter, state: null, exchange: null }) : undefined }];
  if (summary.state) trail.push({ label: summary.state.name, go: summary.exchange ? () => onFilter({ ...summary.filter, exchange: null }) : undefined });
  if (summary.exchange) trail.push({ label: summary.exchange.code, go: element ? () => setElement(null) : undefined });
  if (element) trail.push({ label: element });
  const back = trail.length > 1 ? trail[trail.length - 2] : null;
  const open = (row: PlaceRow) => {
    if (level === 'state') onFilter({ ...summary.filter, state: row.key });
    else if (level === 'exchange') onFilter({ ...summary.filter, exchange: row.key });
    else if (level === 'element' && row.key) setElement(row.key);
  };
  return (
    <BentoCard
      flush
      title={text.title}
      icon={MapPinned}
      description={text.description}
      info={level === 'element' || level === 'cabinet' ? <p>{ELEMENT_INFO}</p> : <p>State assignments use the exchange and TM region. Klang Valley exchanges are placed from where their faults cluster (OpenStreetMap boundaries).</p>}
      source={`${TM}: exchange, TM region, NE ID and cabinet; Klang Valley states from OpenStreetMap boundaries`}
      action={
        back?.go && (
          <Button variant="outline" size="sm" onClick={back.go} className={cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
            <ArrowLeft className="size-3.5" />
            Back to {back.label}
          </Button>
        )
      }
    >
      <nav aria-label="Place trail" className="flex flex-wrap items-center gap-1.5 border-b border-border px-4 py-2.5 text-xs">
        {trail.map((step, index) => (
          <span key={step.label} className="flex items-center gap-1.5">
            {index > 0 && <ChevronRight aria-hidden="true" className="size-3 text-muted-foreground" />}
            {step.go ? (
              <button type="button" onClick={step.go} className="rounded text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
                {step.label}
              </button>
            ) : (
              <span className={cn('font-semibold text-foreground', index > 1 && 'font-mono')}>{step.label}</span>
            )}
          </span>
        ))}
      </nav>
      <PlaceTable key={element ?? 'places'} rows={rows} level={level} onOpen={open} />
    </BentoCard>
  );
}

/** The exchange at the head of an element name (TPG_F004, TPG-KLV48C_J). */
const exchangeOfElement = (element: string) => ticketExchangeByCode(element.split(/[_-]/)[0]);

function MostRepeated({ summary, onExchange, onTickets }: { summary: TicketSummary; onExchange: (code: string) => void; onTickets: (element: string) => void }) {
  return (
    <BentoCard flush title="Elements with the most tickets" icon={ListOrdered} description="Alarm days count separate dates: several tickets on one day may be the same incident." info={<p>{ELEMENT_INFO}</p>} source={`${TM}: NE ID and alarm start time`} className="xl:col-span-7">
      {summary.mostRepeated.length ? (
        <div className="overflow-x-auto overscroll-x-contain">
          <table aria-label="Elements with the most tickets" className="w-full min-w-[620px] border-collapse text-xs">
            <TableHeadRow heads={[{ label: 'Cable' }, { label: 'Tickets', align: 'right' }, { label: 'Alarm days', align: 'right' }, { label: 'First alarm' }, { label: 'Last alarm' }, { label: 'Actions', hidden: true, action: true }]} />
            <tbody className="divide-y divide-border">
              {summary.mostRepeated.map((row) => {
                const exchange = exchangeOfElement(row.element);
                return (
                  <tr key={row.element} className={ROW_STATIC}>
                    <td className={cn(TD, 'font-mono font-semibold text-foreground')}>{row.element}</td>
                    <td className={cn(TD, 'text-right font-semibold tabular-nums text-foreground')}>{row.tickets}</td>
                    <td className={cn(TD, 'text-right tabular-nums text-foreground')}>{row.days}</td>
                    <td className={cn(TD, 'text-foreground')}>{dateLabel(row.first)}</td>
                    <td className={cn(TD, 'text-foreground')}>{dateLabel(row.last)}</td>
                    <ActionCell>
                      {summary.exchange ? (
                        <RowAction label="See tickets" name={row.element} icon={ArrowDownToLine} onClick={() => onTickets(row.element)} />
                      ) : (
                        exchange && <RowAction label={`Open ${exchange.code}`} name={`exchange of ${row.element}`} icon={ArrowRight} onClick={() => onExchange(exchange.code)} />
                      )}
                    </ActionCell>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-6 text-xs text-muted-foreground">No network element had more than one ticket.</p>
      )}
    </BentoCard>
  );
}

const RESTORES = [
  { value: 'all', label: 'Any restore time' },
  { value: 'day', label: 'Within a day' },
  { value: 'over', label: 'More than a day' },
] as const;
const CABLES = [
  { value: 'all', label: 'Every cable location' },
  { value: 'Overhead', label: 'Overhead' },
  { value: 'Underground', label: 'Underground' },
  { value: 'Both', label: 'Both' },
] as const;

/** Every ticket of one exchange, newest first, with search, filters and sortable columns. */
function EveryTicket({ summary, element }: { summary: TicketSummary; /** Network element to search for at the start. */ element: string }) {
  const [restore, setRestore] = useState<(typeof RESTORES)[number]['value']>('all');
  const [cable, setCable] = useState<(typeof CABLES)[number]['value']>('all');
  const list = summary.list ?? [];
  const view = useTableView<AnimalTicket>(
    list.filter((ticket) => (restore === 'all' || ticket.restoreHours > 24 === (restore === 'over')) && (cable === 'all' || ticket.placement === cable)),
    {
      initialQuery: element,
      fields: (ticket) => [ticket.element, ticket.cabinet, ticket.animal, dateLabel(ticket.date)],
      values: { alarm: (ticket) => `${ticket.date} ${String(ticket.hour).padStart(2, '0')}`, element: (ticket) => ticket.element, restore: (ticket) => ticket.restoreHours, services: (ticket) => ticket.services },
    },
  );
  const clear = () => {
    view.search('');
    setRestore('all');
    setCable('all');
  };
  return (
    <BentoCard flush title={`Every animal ticket at ${summary.exchange!.code}`} icon={CalendarClock} description={`${summary.years}, newest first. Restores that took more than a day are marked.`} source={TM}>
      <TableToolbar count={`${number(view.footer.total)} of ${number(list.length)} tickets`}>
        <SearchField label="Search tickets" placeholder="Element, cabinet, animal or date" value={view.query} onChange={view.search} />
        <CardSelect label="Restore time" value={restore} onChange={setRestore} options={RESTORES} />
        <CardSelect label="Cable location" value={cable} onChange={setCable} options={CABLES} />
      </TableToolbar>
      <div className="overflow-x-auto overscroll-x-contain">
        <table aria-label={`Every animal ticket at ${summary.exchange!.code}`} className="w-full min-w-[820px] border-collapse text-xs">
          <TableHeadRow
            sort={view.sort}
            heads={[
              { label: 'Alarm', sortKey: 'alarm', first: 'desc' },
              { label: 'Cable', sortKey: 'element' },
              { label: 'Cabinet' },
              { label: 'Restore', align: 'right', sortKey: 'restore' },
              { label: 'Services', align: 'right', sortKey: 'services', info: "TM's #MASS on the ticket: mass-market services that were cut." },
              { label: 'Placement' },
              { label: 'Animal named', info: 'The animal written in the ticket text, when there is one.' },
            ]}
          />
          <tbody className="divide-y divide-border">
            {!view.rows.length && <NoMatchRow columns={7} message="No ticket matches these filters." onClear={clear} />}
            {view.rows.map((ticket, index) => (
              <tr key={`${ticket.date}-${ticket.hour}-${ticket.element}-${index}`} className={ROW_STATIC}>
                <td className={cn(TD, 'text-foreground')}>
                  {dateLabel(ticket.date)} <span className="font-mono text-muted-foreground">{hour(ticket.hour)}</span>
                </td>
                <td className={cn(TD, ticket.element ? 'font-mono text-foreground' : 'text-muted-foreground')}>{ticket.element ?? 'Not on the ticket'}</td>
                <td className={cn(TD, ticket.cabinet ? 'font-mono text-foreground' : 'text-muted-foreground')}>{ticket.cabinet ?? 'Not on the ticket'}</td>
                <td className={cn(TD, 'text-right tabular-nums')}>
                  <span className={cn(ticket.restoreHours > 24 ? 'inline-flex items-center gap-1 rounded-[6px] border border-status-warning-border bg-status-warning-tint px-1.5 py-0.5 font-semibold text-status-warning' : 'text-foreground')}>
                    {ticket.restoreHours > 24 && <Flame aria-hidden="true" className="size-3" />}
                    {hoursLabel(ticket.restoreHours)}
                  </span>
                </td>
                <td className={cn(TD, 'text-right tabular-nums text-foreground')}>{number(ticket.services)}</td>
                <td className={cn(TD, 'text-foreground')}>{ticket.placement}</td>
                <td className={cn(TD, 'text-foreground')}>{ticket.animal}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.length > 10 && <TablePagination {...view.footer} noun={['ticket', 'tickets']} />}
    </BentoCard>
  );
}

/** A labelled group inside a card. */
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex flex-col gap-3">
    <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
    {children}
  </div>
);

/** The first sentence of a finding leads; the rest opens on demand. */
function splitLead(text: string): [string, string] {
  const match = text.match(/^(.+?[.!?])\s+(?=[A-Z0-9])/);
  return match ? [match[1], text.slice(match[0].length)] : [text, ''];
}

/**
 * History and patterns: TM's fibre fault tickets caused by animals, filtered by state, exchange
 * and year, then the findings across the whole country. The filter lives in the address.
 */
export function HistoryPage() {
  const layout = useHistoryLayout();
  return layout === 'workspace' ? <WorkspacePage /> : layout === 'explore' ? <ExplorePage /> : <CurrentHistoryPage />;
}

function CurrentHistoryPage() {
  const { isTablet } = useUiMode();
  const [params, setParams] = useSearchParams();
  const filter = parseTicketFilter(params);
  const summary = ticketSummary(filter);
  const key = ticketFilterParams(filter).toString();
  const change = (next: TicketFilter) => setParams(ticketFilterParams(next), { replace: true });
  // Going into a place is a step the Back button can undo, and the reader lands on the table it opened.
  const landOn = useRef<string | null>(null);
  const drill = (next: TicketFilter) => {
    landOn.current = 'places';
    setParams(ticketFilterParams(next));
  };
  useEffect(() => {
    if (landOn.current) document.getElementById(landOn.current)?.scrollIntoView({ block: 'start' });
    landOn.current = null;
  }, [key]);
  const [element, setElement] = useState({ name: '', turn: 0 });
  const showTickets = (name: string) => {
    setElement({ name, turn: element.turn + 1 });
    document.getElementById('tickets')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const link = cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description="TM's national fibre fault tickets from January 2025 to November 2026. Filter by state, exchange and year; every card below follows the filter."
        meta={`${number(FIBRE_TICKETS)} fibre tickets, every state.`}
        actions={
          <>
            <LayoutSwitch />
            <Link to={threatPath('animal', 'analysis', 'hotspots')} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), link)}>
              <MapPinned className="size-3.5" />
              See hotspots
            </Link>
            <Link to={threatPath('animal', 'analysis', 'predictive')} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), link)}>
              <TrendingUp className="size-3.5" />
              See prediction
            </Link>
          </>
        }
      />
      <TicketFilters filter={filter} onChange={change} />
      <SectionNav place={summary.place} years={summary.years} tickets={summary.tickets} />
      {summary.few && <p className="text-xs text-status-warning">Few tickets here: read the change as a rough guide only.</p>}

      <span id={HISTORY_SECTIONS[0].id} className="sr-only scroll-mt-28" />
      <Overview summary={summary} />
      {summary.highlights.length > 0 && <Highlights lines={summary.highlights} />}

      <BentoHeading id="when" title="When faults occur" description="Grouped by the local alarm start time: when the fibre went down, not when someone reported it." />
      <TimeCharts key={`time-${key}`} filter={filter} />

      <BentoHeading id="restore" title="Restoration and impact" description="Time from the alarm to restoration, the cables hit and the animal named on the ticket." />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <BentoCard
          title="Time to restore service"
          icon={Clock3}
          description="Share of tickets in each of TM's restore-time bands."
          info={<p>The thick bar is animal tickets, the thin grey bar other fibre faults in the same area, for comparison. Service impact uses Severity / Priority in 2025 and Severity in 2026.</p>}
          source={`${TM}: Duration 2 and MTTR 2 (Alarm Start); service impact from Severity / Priority (2025) and Severity (2026)`}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatTile variant="inset" label="Took more than a day" value={`${summary.overDayPercent}%`} />
            <StatTile variant="inset" label="Service affecting" value={`${summary.affectingPercent}%`} />
            <StatTile variant="inset" label="Median services per cut" value={number(summary.medianServices)} />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2 w-4 rounded-full bg-primary" />
              Animal-related tickets
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-1 w-4 rounded-full bg-status-stale" />
              Other fibre faults
            </span>
          </div>
          <ShareBars className="flex-1 justify-between" rows={summary.bands.map((band) => ({ label: band.label, count: band.count, percent: band.percent, other: band.otherPercent }))} />
        </BentoCard>
        <BentoCard
          title="What was affected"
          icon={Gauge}
          description="Recorded characteristics of the animal-related tickets."
          info={<p>Cable location comes from # Cable Affected (2025) and Cause Code Category (2026), the area from Urban/Sub/Rural, and the animal from the ticket text. Shares are rounded to whole percentages.</p>}
          source={`${TM}: # Cable Affected (2025), Cause Code Category (2026) and Urban/Sub/Rural; animal named in the ticket text`}
        >
          <div className="flex flex-col gap-5 divide-y divide-border [&>*+*]:pt-5">
            <Group title="Cable location">
              <ShareBars rows={summary.placements} />
            </Group>
            <Group title="Area type">
              <ShareBars rows={summary.areas} />
            </Group>
            <Group title="Animal recorded in ticket">
              <ShareBars rows={summary.animals} />
            </Group>
          </div>
        </BentoCard>
      </div>

      <BentoHeading id="where" title="Where and how often" description="Open a row to go one level down; the trail above the table takes you back up." />
      <div id="places" className="scroll-mt-28 xl:scroll-mt-16">
        <Places key={`places-${key}`} summary={summary} onFilter={drill} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <BentoCard
          title="Tickets per element"
          icon={Repeat2}
          description="How many tickets each network element had in this filter."
          info={<p>{ELEMENT_INFO}</p>}
          source={`${TM}: NE ID and alarm start time`}
          className="xl:col-span-5"
        >
          <ShareBars rows={summary.repeats} />
          <p className="mt-auto rounded-lg bg-muted p-3 text-xs text-foreground">
            <span className="font-semibold">{summary.repeatedPercent}%</span> of the tickets came from elements with repeat tickets: {number(summary.repeatedElements)} of {number(summary.elements)} elements had more than one.
          </p>
        </BentoCard>
        <MostRepeated summary={summary} onExchange={(code) => drill({ ...filter, exchange: code, state: ticketExchangeByCode(code)!.stateId })} onTickets={showTickets} />
      </div>

      {summary.list && summary.list.length > 0 && (
        <div id="tickets" className="scroll-mt-28 xl:scroll-mt-16">
          <EveryTicket key={`list-${key}-${element.turn}`} summary={summary} element={element.name} />
        </div>
      )}

      <BentoHeading id="findings" title="Findings across Malaysia" description="The eight findings of the FALCON PoC analysis. They cover the whole country, so the filter above does not change them." />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {FINDINGS.map((finding) => {
          const [lead, rest] = splitLead(finding.text);
          return (
            <BentoCard key={finding.id} title={finding.title} source={finding.source} headingLevel="h3">
              <p className="text-sm text-foreground">{lead}</p>
              <FindingFigure id={finding.id} />
              <Details title={rest ? 'The full finding and how it was counted' : 'How it was counted'}>
                {rest && <p className="text-foreground">{rest}</p>}
                <p className="font-semibold text-foreground">How it was counted</p>
                <p>{finding.method}</p>
              </Details>
            </BentoCard>
          );
        })}
      </div>

      <section aria-label="Read with care" className={cn(BENTO_SHELL, 'border-status-warning-border bg-status-warning-tint')}>
        <div className={cn(BENTO_HEAD, 'items-center justify-start gap-2')}>
          <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-status-warning" strokeWidth={1.75} />
          <h2 className="text-sm font-semibold text-foreground">Read with care</h2>
          <InfoTip label="read with care">
            <p>What the ticket data can and cannot say. Keep these in mind before you act on any figure above.</p>
          </InfoTip>
        </div>
        <dl className={cn(BENTO_PANEL, 'divide-y divide-border text-xs')}>
          {READ_WITH_CARE.map((line, index) => (
            <div key={line} className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4">
              <dt className="font-semibold text-foreground">{CARE_LABELS[index] ?? 'Note'}</dt>
              <dd className="text-muted-foreground">{line}</dd>
            </div>
          ))}
        </dl>
      </section>
      <SourceNote>NTT FIBER 2025.xlsx and NTT FIBER 2026.xlsx: Exchange and Type of Incident fields, alarm start time, Duration 2 and #MASS</SourceNote>
    </div>
  );
}
