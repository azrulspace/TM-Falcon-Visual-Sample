/**
 * The figures of History and patterns for one filter (state, exchange, year). The country for
 * both years and the states table use the published figures; every other filter is counted from
 * the tickets. Pure, reached by tests.
 */
import { mulberry32 } from '../../../data/eventSeed.ts';
import { TICKET_STATES, ticketExchangeByCode, ticketExchanges, ticketStateById, type TicketExchange, type TicketState } from './places.ts';
import { animalTickets, ANIMALS, dayNumber, HOUR_COUNTS, MONTH_COUNTS, monthIndexOf, REPEATED_ELEMENTS, SERVICES_CUT, WEEKDAY_COUNTS, weekdayOf, type AnimalTicket } from './tickets.ts';

export type TicketYear = 'both' | '2025' | '2026';
export interface TicketFilter {
  state: string | null;
  exchange: string | null;
  year: TicketYear;
}

/** Every fibre ticket of the two files, whatever its cause. */
export const FIBRE_TICKETS = 34_040;
/** Below this, a year-on-year change says little. Prototype assumption. */
const FEW_TICKETS = 30;
const FIBRE_TICKETS_OF_YEAR = { '2025': 16_790, '2026': 17_250 } as const;
const NATIONAL = { share: 30, medianRestore: 5.9, otherMedian: 6.2 };
/** Share of the other fibre faults per restore band, in percent. */
const OTHER_BANDS = [33.9, 28, 11.7, 10.8, 4, 6, 5.6];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'] as const;
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const BANDS = [
  { label: '<4 hours', to: 4 },
  { label: '4–8 hours', to: 8 },
  { label: '8–12 hours', to: 12 },
  { label: '12–18 hours', to: 18 },
  { label: '18–24 hours', to: 24 },
  { label: '24–48 hours', to: 48 },
  { label: '>48 hours', to: Infinity },
] as const;

export interface CountRow {
  label: string;
  count: number;
  /** Whole percent of the tickets that carry this field. */
  percent: number;
}

export interface PlaceRow {
  key: string;
  label: string;
  /** Second label: the TM area of an exchange, or the kind of network element. */
  note?: string;
  tickets: number;
  percent: number;
  medianRestore: number;
  gap: string;
}

export type PlaceLevel = 'state' | 'exchange' | 'element' | 'cabinet';

export interface RepeatedElement {
  element: string;
  tickets: number;
  days: number;
  first: string;
  last: string;
}

export interface TicketSummary {
  filter: TicketFilter;
  state: TicketState | null;
  exchange: TicketExchange | null;
  /** "Malaysia", "Pahang" or "AAR exchange (Teruntum, Pahang)". */
  place: string;
  /** "2025–2026" or one year. */
  years: string;
  tickets: number;
  sharePercent: number;
  before: number;
  after: number;
  few: boolean;
  medianRestore: number;
  servicesCut: number;
  highlights: string[];
  months: Array<{ label: string; title: string; value: number; partial: boolean }>;
  hours: number[];
  weekdays: number[];
  bands: Array<CountRow & { otherPercent: number }>;
  overDayPercent: number;
  affectingPercent: number;
  medianServices: number;
  placements: CountRow[];
  areas: CountRow[];
  animals: CountRow[];
  level: PlaceLevel;
  places: PlaceRow[];
  repeats: CountRow[];
  elements: number;
  repeatedElements: number;
  repeatedPercent: number;
  mostRepeated: RepeatedElement[];
  /** Newest first, for one exchange only. */
  list: AnimalTicket[] | null;
}

const percentOf = (count: number, total: number) => (total ? Math.round((count / total) * 100) : 0);
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const count = (value: number) => value.toLocaleString('en-US');

export function median(values: readonly number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

/** "5.9 h" */
export const hoursLabel = (hours: number) => `${(Math.round(hours * 10) / 10).toFixed(1)} h`;
/** "8 Sept 2026" */
export const dateLabel = (date: string) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
const monthLabel = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** Median days between days with a ticket; "one day" when every ticket fell on the same day. */
export function gapLabel(dates: readonly string[]): string {
  const days = [...new Set(dates)].map(dayNumber).sort((a, b) => a - b);
  if (days.length < 2) return 'one day';
  return daysLabel(Math.max(1, Math.round(median(days.slice(1).map((day, i) => day - days[i])))));
}
const daysLabel = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

export const elementKind = (element: string) => (/_J$/.test(element) ? 'Junction' : /_F\d+$/.test(element) ? 'Feeder' : 'Other');

const tally = <T extends string>(labels: readonly T[], values: readonly T[]): CountRow[] =>
  labels.map((label) => {
    const own = values.filter((value) => value === label).length;
    return { label, count: own, percent: percentOf(own, values.length) };
  });

function groupBy(tickets: readonly AnimalTicket[], key: (ticket: AnimalTicket) => string | null): Map<string, AnimalTicket[]> {
  const groups = new Map<string, AnimalTicket[]>();
  for (const ticket of tickets) {
    const value = key(ticket);
    if (value === null) continue;
    const group = groups.get(value);
    if (group) group.push(ticket);
    else groups.set(value, [ticket]);
  }
  return groups;
}

function placeRows(tickets: readonly AnimalTicket[], key: (ticket: AnimalTicket) => string | null, describe: (key: string) => { label: string; note?: string }): PlaceRow[] {
  return [...groupBy(tickets, key)]
    .map(([id, own]) => ({ key: id, ...describe(id), tickets: own.length, percent: percentOf(own.length, tickets.length), medianRestore: median(own.map((ticket) => ticket.restoreHours)), gap: gapLabel(own.map((ticket) => ticket.date)) }))
    .sort((a, b) => b.tickets - a.tickets || (a.label < b.label ? -1 : 1));
}

/** The cabinets on the tickets of one network element. */
export const cabinetRows = (tickets: readonly AnimalTicket[], element: string): PlaceRow[] =>
  placeRows(tickets.filter((ticket) => ticket.element === element), (ticket) => ticket.cabinet ?? '', (id) => ({ label: id || 'No cabinet on the ticket' }));

/** Reads the filter from the address. An unknown state or exchange is ignored. */
export function parseTicketFilter(params: URLSearchParams): TicketFilter {
  const exchange = ticketExchangeByCode(params.get('exchange')) ?? null;
  const state = exchange ? exchange.stateId : (ticketStateById(params.get('state'))?.id ?? null);
  const year = params.get('year');
  return { state, exchange: exchange?.code ?? null, year: year === '2025' || year === '2026' ? year : 'both' };
}

export function ticketFilterParams(filter: TicketFilter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.exchange) params.set('exchange', filter.exchange);
  else if (filter.state) params.set('state', filter.state);
  if (filter.year !== 'both') params.set('year', filter.year);
  return params;
}

/** The exchanges of a state, or all of them, in code order. */
export const exchangesOf = (state: string | null) => ticketExchanges().filter((exchange) => !state || exchange.stateId === state);

/** What the other fibre faults of a place look like. AAR and the country are published; the rest is a sample. */
function otherFaults(filter: TicketFilter, tickets: number, medianRestore: number): { fibre: number; medianRestore: number; bands: number[] } {
  if (!filter.state) {
    const fibre = filter.year === 'both' ? FIBRE_TICKETS : FIBRE_TICKETS_OF_YEAR[filter.year];
    return { fibre, medianRestore: NATIONAL.otherMedian, bands: OTHER_BANDS };
  }
  if (filter.exchange === 'AAR') return { fibre: Math.max(tickets, filter.year === 'both' ? 28 : 14), medianRestore: 5.1, bands: [7, 9, 1, 1, 1, 1, 0].map((value) => value * 5) };
  const place = `${filter.exchange ?? filter.state}`;
  const rand = mulberry32([...place].reduce((seed, letter) => seed * 31 + letter.charCodeAt(0), 7));
  const share = 0.23 + rand() * 0.14;
  const spread = sum(OTHER_BANDS.map((value, i) => value * (1 + Math.sin(i + rand() * 6) * 0.15)));
  return {
    fibre: Math.max(tickets, Math.round(tickets / share)),
    medianRestore: medianRestore * (0.9 + rand() * 0.35),
    bands: OTHER_BANDS.map((value, i) => ((value * (1 + Math.sin(i + rand() * 6) * 0.15)) / spread) * 100),
  };
}

/** "had 45 on 44 different days between Jan 2025 and Oct 2026" */
function repeatedSentence(top: RepeatedElement): string {
  const [first, last] = [monthLabel(top.first), monthLabel(top.last)];
  const when = first === last ? `in ${first}` : `between ${first} and ${last}`;
  return `had ${top.tickets} on ${top.days} different ${top.days === 1 ? 'day' : 'days'} ${when}`;
}

function highlightsOf(summary: Omit<TicketSummary, 'highlights'>, otherMedian: number): string[] {
  const { exchange, state, tickets } = summary;
  if (!tickets) return [];
  const lines: string[] = [];
  if (exchange) {
    const more = ticketExchanges().filter((item) => item.tickets > exchange.tickets).length;
    lines.push(`Ranks ${more + 1} out of ${ticketExchanges().length} exchanges nationwide that had any animal tickets, so ${more || 'none'} had more.`);
  } else if (state) {
    const more = TICKET_STATES.filter((item) => item.tickets > state.tickets).length;
    lines.push(`Ranks ${more + 1} out of ${TICKET_STATES.length} states by animal tickets, so ${more || 'none'} had more.`);
  }
  if (state) lines.push(`Animal faults make up ${summary.sharePercent}% of fibre tickets here, compared with ${NATIONAL.share}% nationally.`);
  const busiest = summary.hours.indexOf(Math.max(...summary.hours));
  lines.push(`The busiest hour for alarms is ${String(busiest).padStart(2, '0')}:00, and ${percentOf(sum(summary.hours.slice(0, 6)), tickets)}% start between midnight and 06:00.`);
  lines.push(
    `Half were back up within ${hoursLabel(summary.medianRestore)}, compared with ${hoursLabel(otherMedian)} for other fibre faults here${state ? ` and ${hoursLabel(NATIONAL.medianRestore)} nationally` : ''}. ${summary.overDayPercent}% took more than a day.`,
  );
  const [top, second] = summary.mostRepeated;
  if (top) {
    const tied = second?.tickets === top.tickets;
    lines.push(`${count(summary.repeatedElements)} network ${summary.repeatedElements === 1 ? 'element' : 'elements'} had more than one ticket. ${tied ? 'One of the worst' : 'The worst'}, ${top.element}, ${repeatedSentence(top)}.`);
  }
  return lines;
}

const cache = new Map<string, TicketSummary>();

/** The figures of one filter. */
export function ticketSummary(filter: TicketFilter): TicketSummary {
  const key = ticketFilterParams(filter).toString();
  const saved = cache.get(key);
  if (saved) return saved;
  const result = build(filter);
  cache.set(key, result);
  return result;
}

/** The tickets of one filter. */
export function ticketsOf(filter: TicketFilter): readonly AnimalTicket[] {
  return animalTickets().filter(
    (ticket) => (filter.exchange ? ticket.exchange === filter.exchange : !filter.state || ticket.stateId === filter.state) && (filter.year === 'both' || ticket.date.startsWith(filter.year)),
  );
}

function build(filter: TicketFilter): TicketSummary {
  const exchange = ticketExchangeByCode(filter.exchange) ?? null;
  const state = ticketStateById(exchange?.stateId ?? filter.state) ?? null;
  const national = !state && filter.year === 'both';
  const here = animalTickets().filter((ticket) => (exchange ? ticket.exchange === exchange.code : !state || ticket.stateId === state.id));
  const tickets = filter.year === 'both' ? here : here.filter((ticket) => ticket.date.startsWith(filter.year));
  const total = tickets.length;

  const perMonth = MONTH_COUNTS.map(() => 0);
  here.forEach((ticket) => perMonth[monthIndexOf(ticket.date)]++);
  const months = perMonth
    .map((value, index) => ({
      value,
      index,
      label: `${MONTHS[index % 12][0]}${index % 12 === 0 ? ` ${25 + Math.floor(index / 12)}` : ''}`,
      title: `${MONTHS[index % 12]} ${2025 + Math.floor(index / 12)}`,
      partial: index === MONTH_COUNTS.length - 1,
    }))
    .filter((month) => filter.year === 'both' || (filter.year === '2025') === month.index < 12)
    .map(({ value, label, title, partial }) => ({ value, label, title, partial }));

  const hours = HOUR_COUNTS.map(() => 0);
  const weekdays = WEEKDAY_COUNTS.map(() => 0);
  tickets.forEach((ticket) => {
    hours[ticket.hour]++;
    weekdays[weekdayOf(ticket.date)]++;
  });

  // One year of the whole country is counted from sample restore times, so they are set to the published median first.
  const scale = state ? 1 : NATIONAL.medianRestore / median(here.map((ticket) => ticket.restoreHours));
  const restores = tickets.map((ticket) => ticket.restoreHours * scale);
  // The published state medians hold for both years together.
  const medianRestore = national ? NATIONAL.medianRestore : state && !exchange && filter.year === 'both' ? state.medianRestore : median(restores);
  const other = otherFaults(filter, total, medianRestore);
  const bandCounts = national ? [3448, 3002, 1146, 1002, 347, 550, 531] : BANDS.map((band, i) => restores.filter((value) => value < band.to && value >= (i ? BANDS[i - 1].to : 0)).length);
  const banded = sum(bandCounts);

  const perElement = groupBy(tickets, (ticket) => ticket.element);
  const groups = [...perElement.values()];
  const repeatCounts = national ? [2602, 855, 406, 707] : [1, 2, 3].map((size) => groups.filter((group) => group.length === size).length).concat(groups.filter((group) => group.length > 3).length);
  const elements = sum(repeatCounts);
  const repeatedElements = elements - repeatCounts[0];
  const repeatedTickets = national ? 7501 : sum(groups.filter((group) => group.length > 1).map((group) => group.length));
  const mostRepeated: RepeatedElement[] = national
    ? REPEATED_ELEMENTS.map((item) => ({ ...item }))
    : [...perElement]
        .filter(([, own]) => own.length > 1)
        .map(([element, own]) => {
          const dates = own.map((ticket) => ticket.date).sort();
          return { element, tickets: own.length, days: new Set(dates).size, first: dates[0], last: dates[dates.length - 1] };
        })
        .sort((a, b) => b.tickets - a.tickets || b.days - a.days || (a.element < b.element ? -1 : 1))
        .slice(0, 10);

  const level: PlaceLevel = exchange ? 'element' : state ? 'exchange' : 'state';
  const places: PlaceRow[] = national
    ? TICKET_STATES.map((item) => ({ key: item.id, label: item.name, tickets: item.tickets, percent: percentOf(item.tickets, total), medianRestore: item.medianRestore, gap: daysLabel(item.gapDays) }))
    : level === 'state'
      ? placeRows(tickets, (ticket) => ticket.stateId, (id) => ({ label: ticketStateById(id)!.name }))
      : level === 'exchange'
        ? placeRows(tickets, (ticket) => ticket.exchange, (code) => ({ label: code, note: ticketExchangeByCode(code)!.area }))
        : placeRows(tickets, (ticket) => ticket.element ?? '', (id) => (id ? { label: id, note: elementKind(id) } : { label: 'No network element on the ticket' }));

  const cut = tickets.filter((ticket) => ticket.services > 0);
  const summary: Omit<TicketSummary, 'highlights'> = {
    filter,
    state,
    exchange,
    place: exchange ? `${exchange.code} exchange (${exchange.area}, ${state!.name})` : (state?.name ?? 'Malaysia'),
    years: filter.year === 'both' ? '2025–2026' : filter.year,
    tickets: total,
    sharePercent: percentOf(total, other.fibre),
    before: sum(perMonth.slice(0, 10)),
    after: sum(perMonth.slice(12, 22)),
    few: here.length < FEW_TICKETS,
    medianRestore,
    servicesCut: national ? SERVICES_CUT : sum(tickets.map((ticket) => ticket.services)),
    months,
    hours,
    weekdays,
    bands: BANDS.map((band, i) => ({ label: band.label, count: bandCounts[i], percent: percentOf(bandCounts[i], banded), otherPercent: other.bands[i] })),
    overDayPercent: percentOf(bandCounts[5] + bandCounts[6], banded),
    affectingPercent: national ? 92 : exchange?.code === 'AAR' ? 100 : percentOf(cut.length, total),
    medianServices: national ? 19 : Math.round(median(cut.map((ticket) => ticket.services))),
    placements: national
      ? ([['Overhead', 6920], ['Underground', 3164], ['Both', 18]] as const).map(([label, own]) => ({ label, count: own, percent: percentOf(own, 10_102) }))
      : tally(['Overhead', 'Underground', 'Both'], tickets.map((ticket) => ticket.placement)),
    areas: tally(['Urban', 'Suburban', 'Rural'], tickets.map((ticket) => ticket.area)),
    animals: tally(ANIMALS, tickets.map((ticket) => ticket.animal)),
    level,
    places,
    repeats: ['Once', 'Twice', 'Three times', 'Four or more'].map((label, i) => ({ label, count: repeatCounts[i], percent: percentOf(repeatCounts[i], elements) })),
    elements,
    repeatedElements,
    repeatedPercent: percentOf(repeatedTickets, total),
    mostRepeated,
    list: exchange ? [...tickets].sort((a, b) => (a.date === b.date ? b.hour - a.hour : a.date < b.date ? 1 : -1)) : null,
  };
  return { ...summary, highlights: highlightsOf(summary, other.medianRestore) };
}
