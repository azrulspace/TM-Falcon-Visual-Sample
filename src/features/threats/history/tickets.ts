/**
 * Animal tickets of the national fibre analysis, one record per ticket. Two exchanges are kept
 * ticket by ticket: AAR as staging lists it, and TPG, the pilot site, from its published feeder
 * table. The other tickets are sample records dealt from the published national counts (month,
 * weekday, hour, cable, area, animal), so every filter adds up to the figures of Malaysia.
 */
import { mulberry32 } from '../../../data/eventSeed.ts';
import { TICKET_STATES, ticketExchanges, type TicketExchange } from './places.ts';

export type Placement = 'Overhead' | 'Underground' | 'Both';
export type AreaKind = 'Urban' | 'Suburban' | 'Rural';
export const ANIMALS = ['Rodent', 'Squirrel', 'Monkey', 'Bird', 'Animal, type not named'] as const;
export type AnimalNamed = (typeof ANIMALS)[number];

export interface AnimalTicket {
  exchange: string;
  stateId: string;
  /** Alarm date, YYYY-MM-DD in local time. */
  date: string;
  /** Hour the alarm started, 0 to 23. The files hold no more than this. */
  hour: number;
  /** Minute the alarm started, for an import that has it. Without it a time reads as its whole hour. */
  minute?: number;
  /** TM's NE ID: a feeder, or a junction cable between two exchanges. Null when the ticket has none. */
  element: string | null;
  cabinet: string | null;
  restoreHours: number;
  services: number;
  placement: Placement;
  area: AreaKind;
  animal: AnimalNamed;
}

/** Tickets per month, January 2025 to November 2026 (the last month stops on day 11). */
export const MONTH_COUNTS = [339, 379, 374, 365, 400, 399, 435, 434, 485, 460, 410, 397, 511, 462, 432, 479, 365, 451, 526, 508, 630, 665, 197] as const;
export const HOUR_COUNTS = [167, 165, 144, 166, 186, 312, 610, 745, 403, 580, 683, 732, 656, 548, 563, 571, 544, 498, 422, 371, 283, 263, 251, 240] as const;
/** Monday first. */
export const WEEKDAY_COUNTS = [1493, 1574, 1535, 1527, 1370, 1380, 1224] as const;
const PLACEMENT_COUNTS: ReadonlyArray<readonly [Placement, number]> = [['Overhead', 6920], ['Underground', 3165], ['Both', 18]];
const AREA_COUNTS: ReadonlyArray<readonly [AreaKind, number]> = [['Urban', 3319], ['Suburban', 5574], ['Rural', 1210]];
const ANIMAL_COUNTS: ReadonlyArray<readonly [AnimalNamed, number]> = [['Rodent', 4225], ['Squirrel', 47], ['Monkey', 33], ['Bird', 1], ['Animal, type not named', 5797]];
export const SERVICES_CUT = 512_637;
/** Last day of the data. */
export const LAST_DATA_DAY = 11;

type Row = readonly [date: string, hour: number, element: string | null, restoreHours: number, services: number, placement: Placement, area: AreaKind, animal: AnimalNamed, cabinet?: string];
const UNNAMED: AnimalNamed = 'Animal, type not named';

/** Every animal ticket at AAR (Teruntum, Pahang), newest first, as staging lists them. */
const AAR_ROWS: readonly Row[] = [
  ['2026-11-08', 15, 'AAR_F046', 6.54, 0, 'Overhead', 'Urban', 'Rodent', 'AAR_C046'],
  ['2026-09-08', 10, 'AAR_F019', 5.58, 0, 'Overhead', 'Urban', 'Rodent', 'AAR_C019'],
  ['2026-09-01', 10, 'AAR_F019', 3.1, 0, 'Overhead', 'Urban', 'Rodent', 'AAR_C019'],
  ['2026-06-27', 14, 'AAR_F043', 3.97, 0, 'Underground', 'Urban', 'Rodent'],
  ['2026-05-15', 19, 'AAR_F048', 12.4, 0, 'Overhead', 'Urban', 'Rodent', 'AAR_C048'],
  ['2026-03-13', 18, 'AAR_F020', 14.38, 0, 'Overhead', 'Urban', 'Rodent', 'AAR_C020'],
  ['2026-03-12', 12, 'AAR_F048', 4.4, 0, 'Overhead', 'Urban', UNNAMED],
  ['2026-02-18', 9, 'AAR_F020', 9.28, 0, 'Overhead', 'Urban', 'Rodent', 'AAR_C020'],
];

/** The 28 tickets at TPG (Teluk Panglima Garang). Their feeder totals match the Ticket feeders table of Hotspots. */
const TPG_ROWS: readonly Row[] = [
  ['2026-11-07', 8, 'TPG_F010', 1.4, 9, 'Overhead', 'Suburban', 'Rodent', 'TPG_C037'],
  ['2026-09-27', 11, 'TPG_F010', 0.1, 18, 'Overhead', 'Suburban', UNNAMED, 'TPG_C035'],
  ['2026-09-19', 7, 'TPG_F003', 0.4, 23, 'Overhead', 'Suburban', 'Rodent', 'TPG_C008'],
  ['2026-07-07', 10, 'TPG_F015', 9.6, 40, 'Overhead', 'Suburban', UNNAMED],
  ['2026-05-16', 6, 'TPG_F008', 46.5, 14, 'Underground', 'Suburban', 'Rodent'],
  ['2026-03-29', 14, 'TPG_F008', 45.9, 8, 'Underground', 'Suburban', UNNAMED],
  ['2026-03-09', 9, 'TPG_F013', 7.1, 12, 'Overhead', 'Suburban', UNNAMED],
  ['2026-03-08', 16, 'TPG_F016', 4.4, 0, 'Overhead', 'Suburban', 'Monkey'],
  ['2026-02-27', 12, 'TPG_F012', 8.9, 134, 'Overhead', 'Suburban', UNNAMED, 'TPG_C022'],
  ['2026-02-27', 12, 'TPG_F002', 1.3, 88, 'Overhead', 'Suburban', UNNAMED, 'TPG_C022'],
  ['2026-01-28', 7, null, 3.8, 180, 'Overhead', 'Suburban', 'Rodent'],
  ['2026-01-20', 13, 'TPG_F013', 2.1, 10, 'Overhead', 'Suburban', UNNAMED],
  ['2026-01-09', 11, 'TPG_F002', 1.2, 70, 'Underground', 'Suburban', 'Rodent'],
  ['2026-01-06', 8, 'TPG_F005', 5.9, 0, 'Overhead', 'Suburban', UNNAMED],
  ['2025-12-03', 15, 'TPG_F015', 5.4, 43, 'Overhead', 'Suburban', UNNAMED],
  ['2025-11-15', 10, null, 0.6, 126, 'Underground', 'Suburban', 'Rodent', 'TPG_C002'],
  ['2025-11-08', 17, 'TPG_F002', 0.7, 58, 'Overhead', 'Suburban', UNNAMED],
  ['2025-09-27', 7, 'TPG_F001', 2.9, 63, 'Overhead', 'Suburban', 'Rodent', 'TPG_C030'],
  ['2025-09-10', 9, null, 4.6, 162, 'Overhead', 'Suburban', UNNAMED],
  ['2025-08-23', 12, 'TPG_F001', 3.2, 31, 'Overhead', 'Suburban', UNNAMED, 'TPG_C018'],
  ['2025-08-18', 18, 'TPG_F004', 12.5, 96, 'Underground', 'Suburban', 'Rodent'],
  ['2025-07-15', 10, 'TPG_F004', 1.4, 92, 'Overhead', 'Suburban', UNNAMED],
  ['2025-06-27', 5, null, 6.3, 212, 'Overhead', 'Suburban', UNNAMED],
  ['2025-05-06', 11, 'TPG_F010', 1.2, 24, 'Overhead', 'Suburban', 'Rodent'],
  ['2025-04-16', 8, null, 17.1, 199, 'Underground', 'Suburban', UNNAMED, 'TPG_C011'],
  ['2025-03-24', 7, 'TPG_F004', 3.0, 47, 'Overhead', 'Suburban', 'Rodent', 'TPG_C020A'],
  ['2025-02-12', 14, 'TPG_F001', 1.6, 37, 'Overhead', 'Suburban', UNNAMED],
  ['2025-01-05', 19, 'TPG_F004', 0.9, 87, 'Overhead', 'Suburban', UNNAMED],
];

/** The ten most repeated elements of the country, as published. */
export const REPEATED_ELEMENTS: ReadonlyArray<{ element: string; tickets: number; days: number; first: string; last: string }> = [
  { element: 'TNM_F007', tickets: 45, days: 44, first: '2025-01-05', last: '2026-10-18' },
  { element: 'KGU_F001', tickets: 33, days: 33, first: '2025-01-17', last: '2026-10-14' },
  { element: 'KKI_F001', tickets: 31, days: 30, first: '2025-01-05', last: '2026-10-12' },
  { element: 'TNM_F021', tickets: 30, days: 29, first: '2025-01-25', last: '2026-10-26' },
  { element: 'BFT_F004', tickets: 25, days: 25, first: '2025-01-10', last: '2026-11-09' },
  { element: 'BEN_F001', tickets: 23, days: 23, first: '2025-02-15', last: '2026-11-08' },
  { element: 'TH_F023', tickets: 22, days: 22, first: '2025-02-26', last: '2026-11-07' },
  { element: 'KBD_F001', tickets: 20, days: 20, first: '2025-03-07', last: '2026-10-19' },
  { element: 'KGU_F023', tickets: 20, days: 20, first: '2025-10-26', last: '2026-08-19' },
  { element: 'MAG_F001', tickets: 20, days: 20, first: '2025-08-06', last: '2026-11-03' },
];

const DAY_MS = 86_400_000;
export const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
const dateOfDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
/** Months since January 2025. */
export const monthIndexOf = (date: string) => (Number(date.slice(0, 4)) - 2025) * 12 + Number(date.slice(5, 7)) - 1;
/** Monday is 0. */
export const weekdayOf = (date: string) => (dayNumber(date) + 3) % 7;

/** Counts that are handed out one by one, so the totals never change. */
class Deck<T> {
  private readonly left = new Map<T, number>();
  private cards: T[] = [];
  private readonly rand: () => number;
  constructor(counts: ReadonlyArray<readonly [T, number]>, rand: () => number) {
    this.rand = rand;
    counts.forEach(([value, count]) => this.left.set(value, count));
  }
  /** Takes out a value that a fixed ticket already uses. */
  use(value: T) {
    this.left.set(value, (this.left.get(value) ?? 0) - 1);
  }
  shuffle() {
    this.cards = [...this.left].flatMap(([value, count]) => Array.from({ length: Math.max(0, count) }, () => value));
    for (let i = this.cards.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [this.cards[i], this.cards[j]] = [this.cards[j], this.cards[i]];
    }
  }
  deal(): T {
    return this.cards.pop()!;
  }
}

/** A normal random number (Box and Muller). */
const normal = (rand: () => number) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

const medianOf = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

/** Alarm dates of a published element: the first and last day are kept, the rest spread between them. */
function repeatedDates(item: (typeof REPEATED_ELEMENTS)[number], rand: () => number): string[] {
  const [first, last] = [dayNumber(item.first), dayNumber(item.last)];
  const step = (last - first) / (item.days - 1);
  const days = Array.from({ length: item.days }, (_, i) => (i === 0 ? first : i === item.days - 1 ? last : Math.round(first + i * step + (rand() - 0.5) * step * 0.8)));
  // Fewer days than tickets: some days had two.
  for (let i = item.days; i < item.tickets; i++) days.push(days[3 + i - item.days]);
  return days.map(dateOfDay);
}

/** The elements of the tickets of an exchange that no list names: a few feeders with most of the tickets. */
function elementsFor(exchange: TicketExchange, count: number, taken: ReadonlySet<string>, codes: readonly string[], rand: () => number): string[] {
  const size = Math.max(1, Math.ceil(count * 0.47));
  const names: string[] = [];
  while (names.length < size) {
    const number = 1 + Math.floor(rand() * Math.max(60, size * 2));
    const name = rand() < 0.14 ? `${exchange.code}-${codes[Math.floor(rand() * codes.length)]}${[12, 24, 48, 96][Math.floor(rand() * 4)]}C_J` : `${exchange.code}_F${String(number).padStart(3, '0')}`;
    if (!taken.has(name) && !names.includes(name)) names.push(name);
  }
  const used = new Map<string, number>();
  return Array.from({ length: count }, () => {
    for (;;) {
      const name = names[Math.floor(rand() ** 1.5 * names.length)];
      // Nothing outside the published list may have 20 tickets or more.
      if ((used.get(name) ?? 0) >= 17 && names.length > 1) continue;
      used.set(name, (used.get(name) ?? 0) + 1);
      return name;
    }
  });
}

let built: AnimalTicket[] | null = null;

/** Every animal ticket of the country, built once. Same records on every load. */
export function animalTickets(): readonly AnimalTicket[] {
  if (built) return built;
  const rand = mulberry32(20261111);
  const months = new Deck<number>(MONTH_COUNTS.map((count, month) => [month, count] as const), rand);
  const weekdays = new Deck<number>(WEEKDAY_COUNTS.map((count, day) => [day, count] as const), rand);
  const hours = new Deck<number>(HOUR_COUNTS.map((count, hour) => [hour, count] as const), rand);
  const placements = new Deck(PLACEMENT_COUNTS, rand);
  const areas = new Deck(AREA_COUNTS, rand);
  const animals = new Deck(ANIMAL_COUNTS, rand);

  const stateOf = new Map(ticketExchanges().map((exchange) => [exchange.code, exchange.stateId]));
  const tickets: AnimalTicket[] = [];
  for (const [exchange, rows] of [['AAR', AAR_ROWS], ['TPG', TPG_ROWS]] as const) {
    for (const [date, hour, element, restoreHours, services, placement, area, animal, cabinet] of rows) {
      months.use(monthIndexOf(date));
      weekdays.use(weekdayOf(date));
      hours.use(hour);
      placements.use(placement);
      areas.use(area);
      animals.use(animal);
      tickets.push({ exchange, stateId: stateOf.get(exchange)!, date, hour, element, cabinet: cabinet ?? null, restoreHours, services, placement, area, animal });
    }
  }
  const listed = new Set(['AAR', 'TPG']);
  const fixedDates = new Map<string, Array<{ element: string; date: string }>>();
  for (const item of REPEATED_ELEMENTS) {
    const code = item.element.split('_')[0];
    const dates = repeatedDates(item, rand);
    dates.forEach((date) => {
      months.use(monthIndexOf(date));
      weekdays.use(weekdayOf(date));
    });
    fixedDates.set(code, [...(fixedDates.get(code) ?? []), ...dates.map((date) => ({ element: item.element, date }))]);
  }
  [months, weekdays, hours, placements, areas, animals].forEach((deck) => deck.shuffle());

  const codes = [...stateOf.keys()];
  const taken = new Set(REPEATED_ELEMENTS.map((item) => item.element));
  const dealDate = () => {
    const month = months.deal();
    const start = Math.round(Date.UTC(2025, month, 1) / DAY_MS);
    const length = month === MONTH_COUNTS.length - 1 ? LAST_DATA_DAY : Math.round(Date.UTC(2025, month + 1, 1) / DAY_MS) - start;
    const shift = (weekdays.deal() - ((start + 3) % 7) + 7) % 7;
    const weeks = Math.ceil((length - shift) / 7);
    return dateOfDay(start + shift + 7 * Math.floor(rand() * weeks));
  };
  // Dealt in a mixed order, so no state gets a run of the same cards.
  const open = ticketExchanges().filter((exchange) => !listed.has(exchange.code));
  for (const exchange of open) {
    const fixed = fixedDates.get(exchange.code) ?? [];
    const rest = elementsFor(exchange, exchange.tickets - fixed.length, taken, codes, rand).map((element) => ({ element, date: dealDate() }));
    for (const { element, date } of [...fixed, ...rest]) {
      const feeder = element.match(/_F(\d+)$/)?.[1];
      tickets.push({
        exchange: exchange.code,
        stateId: exchange.stateId,
        date,
        hour: hours.deal(),
        element,
        cabinet: feeder && rand() < 0.6 ? `${exchange.code}_C${feeder}${['', '', 'A', 'B'][Math.floor(rand() * 4)]}` : null,
        restoreHours: Math.exp(normal(rand) * 1.14),
        services: rand() < 0.08 ? 0 : Math.exp(normal(rand) * 1.4),
        placement: placements.deal(),
        area: areas.deal(),
        animal: animals.deal(),
      });
    }
  }

  // Restore times follow the published median of each state, and services add up to the published total.
  for (const state of TICKET_STATES) {
    const own = tickets.filter((ticket) => ticket.stateId === state.id && !listed.has(ticket.exchange));
    const scale = state.medianRestore / medianOf(own.map((ticket) => ticket.restoreHours));
    own.forEach((ticket) => (ticket.restoreHours = Math.max(0.1, ticket.restoreHours * scale)));
  }
  const sample = tickets.filter((ticket) => !listed.has(ticket.exchange));
  const target = SERVICES_CUT - tickets.filter((ticket) => listed.has(ticket.exchange)).reduce((sum, ticket) => sum + ticket.services, 0);
  const total = sample.reduce((sum, ticket) => sum + ticket.services, 0);
  let carry = 0;
  for (const ticket of sample) {
    const exact = (ticket.services * target) / total + carry;
    ticket.services = ticket.services === 0 ? 0 : Math.max(0, Math.round(exact));
    if (ticket.services > 0 || exact !== carry) carry = exact - ticket.services;
  }
  return (built = tickets);
}
