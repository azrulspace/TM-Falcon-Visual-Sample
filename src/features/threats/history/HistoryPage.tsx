import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, TriangleAlert } from 'lucide-react';
import { PlainHeader, TablePagination } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { ThreatPageBar } from '../ThreatPageBar';
import { CountBar, ShareBars, SourceLine, TicketCard, ValueColumns } from './charts';
import { FindingFigure } from './FindingFigures';
import { FINDINGS, READ_WITH_CARE } from './findings';
import { cabinetRows, dateLabel, FIBRE_TICKETS, hoursLabel, parseTicketFilter, ticketFilterParams, ticketSummary, WEEKDAYS, type PlaceRow, type TicketFilter, type TicketSummary } from './summary';
import { TicketFilters } from './TicketFilters';

const TM = 'TM NTT FIBER 2025 and 2026';
const number = (value: number) => value.toLocaleString('en-US');
const cellClass = 'h-9 px-2 text-foreground';

function Kpis({ summary }: { summary: TicketSummary }) {
  const change = summary.before ? ((summary.after - summary.before) / summary.before) * 100 : 0;
  const cells = [
    { label: `Animal tickets, ${summary.years}`, value: number(summary.tickets) },
    { label: 'Share of all fibre tickets here (30% nationally)', value: `${summary.sharePercent}%` },
    { label: `Jan–Oct 2025 → 2026${summary.few ? '' : ` (${change < 0 ? '−' : '+'}${Math.abs(change).toFixed(1)}%)`}`, value: `${number(summary.before)} → ${number(summary.after)}` },
    { label: 'Median restore (5.9 h nationally)', value: summary.tickets ? hoursLabel(summary.medianRestore) : 'No tickets' },
    { label: 'Services cut (TM #MASS, summed over tickets)', value: number(summary.servicesCut) },
  ];
  return (
    <div className="flex flex-col gap-2">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-xs lg:grid-cols-5">
        {cells.map((cell) => (
          <div key={cell.label} className="flex flex-col justify-center gap-1 bg-card px-4 py-3 last:col-span-2 lg:last:col-span-1">
            <dt className="text-xs text-muted-foreground">{cell.label}</dt>
            <dd className="whitespace-nowrap text-2xl font-bold tabular-nums text-foreground">{cell.value}</dd>
          </div>
        ))}
      </dl>
      <SourceLine>{TM}: Type of Incident, alarm start time, Duration 2 (Alarm Start) and #MASS</SourceLine>
      {summary.few && <p className="text-xs text-foreground">There are too few tickets here to see a trend, so take the year-on-year change as a rough guide only.</p>}
    </div>
  );
}

const PLACE_TEXT = {
  state: { title: 'Where: states', column: 'State', description: 'Click a row to drill down.' },
  exchange: { title: 'Where: exchanges', column: 'Exchange', description: 'Click a row to drill down.' },
  element: {
    title: 'Where: network elements',
    column: 'Network element',
    description: "The NE ID on TM's ticket: a feeder runs from the exchange to its cabinets, a junction cable between exchanges. Click an element to see its cabinets.",
  },
  cabinet: { title: 'Where: cabinets', column: 'Cabinet', description: 'The cabinet on the tickets of this network element.' },
} as const;

/** Ranked places, one level at a time: states, exchanges, network elements, cabinets. */
function Places({ summary, onFilter }: { summary: TicketSummary; onFilter: (filter: TicketFilter) => void }) {
  const { isTablet } = useUiMode();
  const [element, setElement] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const level = element ? 'cabinet' : summary.level;
  const text = PLACE_TEXT[level];
  const rows: PlaceRow[] = element ? cabinetRows(summary.list ?? [], element) : summary.places;
  const max = Math.max(1, ...rows.map((row) => row.tickets));
  const back = element
    ? { label: summary.exchange!.code, go: () => setElement(null) }
    : summary.exchange
      ? { label: summary.state!.name, go: () => onFilter({ ...summary.filter, exchange: null }) }
      : summary.state
        ? { label: 'Malaysia', go: () => onFilter({ ...summary.filter, state: null }) }
        : null;
  const open = (row: PlaceRow) => {
    if (level === 'state') onFilter({ ...summary.filter, state: row.key });
    else if (level === 'exchange') onFilter({ ...summary.filter, exchange: row.key });
    else if (level === 'element' && row.key) setElement(row.key);
  };
  const shown = rows.slice((page - 1) * pageSize, page * pageSize);
  return (
    <TicketCard
      title={text.title}
      description={element ? `${element}. ${text.description}` : text.description}
      source={`${TM}: exchange, TM region, NE ID and cabinet; Klang Valley states from OpenStreetMap boundaries`}
      action={
        back && (
          <Button variant="outline" size="sm" onClick={back.go} className={cn('shrink-0 gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
            <ArrowLeft className="size-3.5" />
            Back to {back.label}
          </Button>
        )
      }
    >
      <div className="flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead className="border-b border-border">
              <tr>
                <PlainHeader className="w-10">#</PlainHeader>
                <PlainHeader className="w-[22%]">{text.column}</PlainHeader>
                <PlainHeader>Tickets</PlainHeader>
                <PlainHeader className="w-20 text-right">Share</PlainHeader>
                <PlainHeader className="w-36 whitespace-nowrap text-right">Median restore</PlainHeader>
                <PlainHeader className="w-28 text-right">Typical gap</PlainHeader>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.map((row, index) => {
                const link = level !== 'cabinet' && row.key !== '';
                return (
                  <tr key={row.key || 'none'} onClick={link ? () => open(row) : undefined} className={cn(link && 'cursor-pointer hover:bg-muted', isTablet && 'h-11')}>
                    <td className={cn(cellClass, 'tabular-nums text-muted-foreground')}>{(page - 1) * pageSize + index + 1}</td>
                    <td className={cellClass}>
                      {link ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            open(row);
                          }}
                          className={cn('rounded text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary', level !== 'state' && 'font-mono')}
                        >
                          {row.label}
                        </button>
                      ) : (
                        <span className={cn(row.key && 'font-mono')}>{row.label}</span>
                      )}
                      {row.note && <span className="ml-2 text-muted-foreground">{row.note}</span>}
                    </td>
                    <td className={cellClass}>
                      <CountBar value={row.tickets} max={max} />
                    </td>
                    <td className={cn(cellClass, 'text-right tabular-nums')}>{row.percent}%</td>
                    <td className={cn(cellClass, 'text-right tabular-nums')}>{hoursLabel(row.medianRestore)}</td>
                    <td className={cn(cellClass, 'text-right tabular-nums')}>{row.gap}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length > 25 && (
          <TablePagination
            page={page}
            pageSize={pageSize}
            total={rows.length}
            noun={['exchange', 'exchanges']}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </div>
    </TicketCard>
  );
}

function MostRepeated({ summary }: { summary: TicketSummary }) {
  return (
    <TicketCard title="How often: most repeated elements" description="Days counts separate alarm dates, since several tickets on one day may be the same incident." source={`${TM}: NE ID and alarm start time`} className="lg:col-span-3">
      {summary.mostRepeated.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-xs">
            <thead className="border-b border-border">
              <tr>
                <PlainHeader>Network element</PlainHeader>
                <PlainHeader className="text-right">Tickets</PlainHeader>
                <PlainHeader className="text-right">Days</PlainHeader>
                <PlainHeader className="pl-4">First</PlainHeader>
                <PlainHeader>Last</PlainHeader>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {summary.mostRepeated.map((row) => (
                <tr key={row.element}>
                  <td className={cn(cellClass, 'font-mono')}>{row.element}</td>
                  <td className={cn(cellClass, 'text-right tabular-nums')}>{row.tickets}</td>
                  <td className={cn(cellClass, 'text-right tabular-nums')}>{row.days}</td>
                  <td className={cn(cellClass, 'whitespace-nowrap pl-4')}>{dateLabel(row.first)}</td>
                  <td className={cn(cellClass, 'whitespace-nowrap')}>{dateLabel(row.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No network element had more than one ticket.</p>
      )}
    </TicketCard>
  );
}

/** Every ticket of one exchange, newest first. */
function EveryTicket({ summary }: { summary: TicketSummary }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const list = summary.list ?? [];
  return (
    <TicketCard title={`Every animal ticket at ${summary.exchange!.code}, ${summary.years}`} description="Newest first. Restores that took more than a day are highlighted." source={TM}>
      <div className="flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-xs">
            <thead className="border-b border-border">
              <tr>
                <PlainHeader>Alarm</PlainHeader>
                <PlainHeader>Network element</PlainHeader>
                <PlainHeader className="text-right">Restore</PlainHeader>
                <PlainHeader className="text-right">Services</PlainHeader>
                <PlainHeader className="pl-4">Cable</PlainHeader>
                <PlainHeader>Named in text</PlainHeader>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.slice((page - 1) * pageSize, page * pageSize).map((ticket, index) => (
                <tr key={`${ticket.date}-${ticket.hour}-${ticket.element}-${index}`}>
                  <td className={cn(cellClass, 'whitespace-nowrap')}>
                    {dateLabel(ticket.date)} <span className="text-muted-foreground">{String(ticket.hour).padStart(2, '0')}:00</span>
                  </td>
                  <td className={cn(cellClass, ticket.element ? 'font-mono' : 'text-muted-foreground')}>{ticket.element ?? 'Not on the ticket'}</td>
                  <td className={cn(cellClass, 'text-right tabular-nums')}>
                    <span className={cn(ticket.restoreHours > 24 && 'rounded-md border border-status-warning-border bg-status-warning-tint px-1.5 py-0.5 font-semibold text-status-warning')}>{hoursLabel(ticket.restoreHours)}</span>
                  </td>
                  <td className={cn(cellClass, 'text-right tabular-nums')}>{number(ticket.services)}</td>
                  <td className={cn(cellClass, 'pl-4')}>{ticket.placement}</td>
                  <td className={cellClass}>{ticket.animal}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.length > 25 && (
          <TablePagination
            page={page}
            pageSize={pageSize}
            total={list.length}
            noun={['ticket', 'tickets']}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </div>
    </TicketCard>
  );
}

const Divided = ({ children }: { children: ReactNode }) => <div className="flex flex-col gap-4 divide-y divide-border [&>*+*]:pt-4">{children}</div>;

/**
 * History and patterns: TM's fibre fault tickets caused by animals, filtered by state, exchange
 * and year, then the findings across the whole country. The filter lives in the address.
 */
export function HistoryPage() {
  const [params, setParams] = useSearchParams();
  const filter = parseTicketFilter(params);
  const summary = ticketSummary(filter);
  const key = ticketFilterParams(filter).toString();
  const change = (next: TicketFilter) => setParams(ticketFilterParams(next), { replace: true });

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description="TM's national fibre fault tickets from January 2025 to November 2026. Filter by state, exchange and year." meta={`${number(FIBRE_TICKETS)} fibre tickets, every state.`} />
      <TicketFilters filter={filter} onChange={change} />
      <p role="status" aria-live="polite" className="text-xs text-foreground">
        <span className="font-semibold">{summary.place}</span>, {summary.years}.
      </p>
      <Kpis summary={summary} />

      {summary.highlights.length > 0 && (
        <TicketCard title="What stands out here" description="What the tickets in this filter tell us." source={`${TM}, counted by the FALCON PoC analysis`}>
          <ul className="flex list-disc flex-col gap-2 pl-4 text-xs text-foreground">
            {summary.highlights.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </TicketCard>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TicketCard title="When: tickets by month" description="Tickets by the month the alarm went off. The last month isn't complete yet, so it's drawn lighter." source={`${TM}: alarm start time (created time where it is blank)`}>
          <ValueColumns label="Animal tickets by month" className="h-40" items={summary.months.map((month) => ({ key: month.title, label: month.label, title: month.title, value: month.value, light: month.partial }))} />
        </TicketCard>
        <TicketCard title="When: time of day" description="Hour the alarm went off, local time. That's when the fibre failed, not when it was reported." source={`${TM}: alarm start time (created time where it is blank)`}>
          <ValueColumns label="Animal tickets by hour" className="h-32" items={summary.hours.map((value, hour) => ({ key: String(hour), label: hour % 3 === 0 ? String(hour).padStart(2, '0') : '', title: `${String(hour).padStart(2, '0')}:00`, value }))} />
          <ValueColumns label="Animal tickets by weekday" className="h-20" barClass="max-w-8" items={summary.weekdays.map((value, day) => ({ key: WEEKDAYS[day], label: WEEKDAYS[day], title: WEEKDAYS[day], value }))} />
        </TicketCard>

        <TicketCard
          title="Severity: time to restore"
          description="TM's restore-time bands, from alarm to restoration. The thin grey bar shows other fibre faults in the same area, for comparison."
          source={`${TM}: Duration 2 and MTTR 2 (Alarm Start); service impact from Severity / Priority (2025) and Severity (2026)`}
        >
          <ShareBars rows={summary.bands.map((band) => ({ label: band.label, count: band.count, percent: band.percent, other: band.otherPercent }))} />
          <dl className="grid grid-cols-3 gap-4 border-t border-border pt-4 text-xs">
            {[
              ['More than a day', `${summary.overDayPercent}%`],
              ['Service affecting', `${summary.affectingPercent}%`],
              ['Median services per cut', number(summary.medianServices)],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-sm font-semibold tabular-nums text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </TicketCard>
        <TicketCard
          title="Severity: what was hit"
          description="Whether the cable was overhead or underground, and how built-up the area is. Plus the animal, when the ticket text names one."
          source={`${TM}: # Cable Affected (2025), Cause Code Category (2026) and Urban/Sub/Rural; animal named in the ticket text`}
        >
          <Divided>
            <ShareBars rows={summary.placements} />
            <ShareBars rows={summary.areas} />
            <ShareBars rows={summary.animals} />
          </Divided>
        </TicketCard>
      </div>

      <Places key={`places-${key}`} summary={summary} onFilter={change} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <TicketCard title="How often: repeats" description="How many tickets each network element had in this filter." source={`${TM}: NE ID and alarm start time`} className="lg:col-span-2">
          <ShareBars rows={summary.repeats} />
          <p className="text-xs text-foreground">
            {number(summary.repeatedElements)} of {number(summary.elements)} elements had more than one ticket, and they hold {summary.repeatedPercent}% of the tickets.
          </p>
        </TicketCard>
        <MostRepeated summary={summary} />
      </div>

      {summary.list && summary.list.length > 0 && <EveryTicket key={`list-${key}`} summary={summary} />}

      <h2 className="pt-2 text-sm font-semibold text-foreground">Findings across Malaysia</h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {FINDINGS.map((finding) => (
          <section key={finding.id} aria-label={finding.title} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-foreground">{finding.title}</h3>
            <p className="text-sm text-foreground">{finding.text}</p>
            <FindingFigure id={finding.id} />
            <p className="text-xs text-muted-foreground">{finding.method}</p>
            <SourceLine>{finding.source}</SourceLine>
          </section>
        ))}
      </div>

      <section aria-label="Read with care" className="flex gap-3 rounded-xl border border-status-warning-border bg-status-warning-tint p-4">
        <TriangleAlert className="size-4 shrink-0 text-status-warning" strokeWidth={1.5} />
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-status-warning">Read with care</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-4 text-xs text-foreground">
            {READ_WITH_CARE.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </section>
      <SourceLine>NTT FIBER 2025.xlsx and NTT FIBER 2026.xlsx.</SourceLine>
    </div>
  );
}
