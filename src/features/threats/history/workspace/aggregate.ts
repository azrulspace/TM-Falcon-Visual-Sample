/**
 * Everything the History workspace draws, counted from one list of tickets so the chart, the
 * heatmap, the ranked table and the finding always agree. Each view skips the part of the selection
 * it made itself (the main chart keeps all its bars, the heatmap all its cells). Pure, reached by tests.
 */
import { animalTickets, dayNumber, weekdayOf, type AnimalTicket } from '../tickets.ts';
import { daysWithData, FIRST_YEAR, LAST_MONTH_PARTIAL, LAST_DAY, monthIndex, YEARS } from './range.ts';
import { ticketExchangeByCode, ticketExchanges, ticketStateById } from '../places.ts';
import { elementKind, median } from '../summary.ts';
import { mulberry32 } from '../../../../data/eventSeed.ts';
import { AREAS, BLOCK_HOURS, placeLevel, placeName, rankLevel, upOne, type PlaceLevel, REPEAT_DAYS, blockOf, inBlock, LAST_MONTH, monthName, monthShort, hourLabel, PLACEMENTS, WEEKDAY_NAMES, type GroupBy, type HistoryQuery, type Measure, type Selection } from './query.ts';
import { assetsOf, bandShare, dayBand, isRainy, RAIN_BANDS, RAIN_IDS, type RainBand } from './weather.ts';
import { ANIMALS } from '../tickets.ts';

export { PLACE_NOUN, placeLevel, type PlaceLevel } from './query.ts';

export interface WsTicket extends AnimalTicket {
  /** The distribution point, under the cabinet. Null when there is no cabinet. */
  dp: string | null;
  month: number;
  weekday: number;
  /** Rain at the ticket's state on its local day. */
  rain: RainBand;
  /** Another animal ticket on the same element in the REPEAT_DAYS days before. */
  repeat: boolean;
  /** Dealt from the national counts, not a staging record (only AAR and TPG are). */
  sample: boolean;
}

function push<T>(map: Map<string, T[]>, key: string, item: T) {
  const list = map.get(key);
  if (list) list.push(item);
  else map.set(key, [item]);
}

const LISTED = new Set(['AAR', 'TPG']);
let enriched: WsTicket[] | null = null;

/** Highest DP number a sample DP takes under one cabinet. */
const DPS_PER_CABINET = 24;

/**
 * The cabinet and DP of a ticket. TM names the cabinet on most feeder tickets and never the DP; the
 * asset register is to link every DP to its cabinet. Until then a feeder ticket without a cabinet gets
 * a sample one on its feeder, and every cabinet a sample DP (lower numbers more often, so some DPs
 * repeat). Junction cables run between exchanges and have neither.
 */
function placeOnNetwork(ticket: AnimalTicket, rand: () => number): { cabinet: string | null; dp: string | null } {
  const feeder = ticket.element?.match(/_F(\d+)$/)?.[1];
  const junction = ticket.element !== null && !feeder;
  const cabinet = junction ? null : (ticket.cabinet ?? (feeder ? `${ticket.exchange}_C${feeder}` : null));
  // ponytail: skewed sample, so a few DPs repeat as they do in TM's 2024 export; the register replaces it.
  const number = 1 + Math.floor(rand() ** 3 * DPS_PER_CABINET);
  return { cabinet, dp: cabinet ? `${cabinet}_DP${String(number).padStart(4, '0')}` : null };
}

/** The tickets with their month, weekday, rain bands, cabinet, DP and repeat flag. Built once. */
export function workspaceTickets(): readonly WsTicket[] {
  if (enriched) return enriched;
  const rand = mulberry32(20261223);
  const list: WsTicket[] = animalTickets().map((ticket) => ({
    ...ticket,
    ...placeOnNetwork(ticket, rand),
    month: monthIndex(ticket.date),
    weekday: weekdayOf(ticket.date),
    rain: dayBand(ticket.stateId, ticket.date),
    repeat: false,
    sample: !LISTED.has(ticket.exchange),
  }));
  markRepeats(list);
  return (enriched = list);
}

/** Sets `repeat` on every ticket whose element had another ticket 1 to REPEAT_DAYS days earlier. */
export function markRepeats(list: Array<{ element: string | null; date: string; repeat: boolean }>): void {
  const byElement = new Map<string, typeof list>();
  for (const ticket of list) if (ticket.element) push(byElement, ticket.element, ticket);
  for (const own of byElement.values()) {
    own.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    let last: number | null = null;
    for (const ticket of own) {
      const day = dayNumber(ticket.date);
      ticket.repeat = last !== null && day - last >= 1 && day - last <= REPEAT_DAYS;
      last = day;
    }
  }
}

export const rainOf = (ticket: WsTicket) => ticket.rain;

/** The place of a ticket at one level; 'none' when the ticket has none there. */
export function placeKeyOf(ticket: WsTicket, level: PlaceLevel): string {
  switch (level) {
    case 'state': return ticket.stateId;
    case 'exchange': return ticket.exchange;
    case 'cable': return ticket.element ?? 'none';
    case 'cabinet': return ticket.cabinet ?? 'none';
    case 'dp': return ticket.dp ?? 'none';
  }
}

/** The key a ticket falls under for a grouping. */
export function groupKeyOf(ticket: WsTicket, query: HistoryQuery, by: GroupBy = query.groupBy): string {
  switch (by) {
    case 'month':
      return String(query.compare === 'year' ? ticket.month % 12 : ticket.month);
    case 'weekday':
      return String(ticket.weekday);
    case 'hour':
      return String(ticket.hour);
    case 'place':
      return placeKeyOf(ticket, placeLevel(query.filters));
    case 'elementType':
      return ticket.element ? elementKind(ticket.element) : 'Other';
    case 'placement':
      return ticket.placement;
    case 'area':
      return ticket.area;
    case 'animal':
      return ticket.animal;
    case 'rain':
      return rainOf(ticket);
  }
}

const baseCache = new Map<string, WsTicket[]>();

/** The tickets of the filters alone, scanned once per view and kept for the next calls. */
export function filteredTickets(query: HistoryQuery): WsTicket[] {
  const key = `${query.groupBy}|${query.compare}|${JSON.stringify(query.filters)}`;
  const saved = baseCache.get(key);
  if (saved) return saved;
  const f = query.filters;
  const rain = new Set(f.rain);
  const list = workspaceTickets().filter(
    (t) =>
      t.month >= f.from &&
      t.month <= f.to &&
      (f.exchange ? t.exchange === f.exchange : !f.state || t.stateId === f.state) &&
      (!f.cable || t.element === f.cable) &&
      (!f.cabinet || t.cabinet === f.cabinet) &&
      (!f.hours || (t.hour >= f.hours[0] && t.hour < f.hours[1])) &&
      (!f.weekdays.length || f.weekdays.includes(t.weekday)) &&
      (!rain.size || rain.has(rainOf(t))) &&
      (!f.placement.length || f.placement.includes(t.placement)) &&
      (!f.area.length || f.area.includes(t.area)) &&
      (!f.animal.length || f.animal.includes(t.animal)),
  );
  // ponytail: small LRU by insertion order; views change one at a time, so 24 recent ones is plenty.
  if (baseCache.size >= 24) baseCache.delete(baseCache.keys().next().value!);
  baseCache.set(key, list);
  return list;
}

/** The tickets of a query, narrowed by the selection except the parts listed in `skip`. */
export function ticketsFor(query: HistoryQuery, selection: Selection, skip: ReadonlyArray<keyof Selection> = []): WsTicket[] {
  const base = filteredTickets(query);
  const group = skip.includes('group') ? null : selection.group;
  const weekday = skip.includes('weekday') ? null : selection.weekday;
  const hour = skip.includes('hour') ? null : selection.hour;
  if (group === null && weekday === null && hour === null) return base;
  return base.filter((t) => (group === null || groupKeyOf(t, query) === group) && (weekday === null || t.weekday === weekday) && (hour === null || inBlock(t.hour, hour)));
}

/** The value of a measure for some tickets. `hours` is their monitored asset-hours, for the rate. */
export function measureOf(tickets: readonly WsTicket[], measure: Measure, hours: number | null = null): number | null {
  switch (measure) {
    case 'count':
      return tickets.length;
    case 'repeat':
      return tickets.filter((t) => t.repeat).length;
    case 'impact':
      return tickets.reduce((sum, t) => sum + t.services, 0);
    case 'restore':
      return tickets.length ? median(tickets.map((t) => t.restoreHours)) : null;
    case 'rate':
      return hours ? (tickets.length / hours) * 100_000 : null;
  }
}

/** What a set of tickets is limited to, for the monitored hours of the rate. */
export interface Scope {
  place?: { level: PlaceLevel; key: string };
  month?: number;
  monthOfYear?: number;
  year?: string;
  weekday?: number;
  /** Start and end hour (exclusive). */
  hours?: readonly [number, number];
  bands?: readonly RainBand[];
}

let weightCache: Array<{ code: string; stateId: string; byBand: Record<RainBand, number> }> | null = null;

/** Each exchange's sample assets split by the share of days in each rain band. Built once. */
function exchangeWeights() {
  if (weightCache) return weightCache;
  const list = ticketExchanges().map((exchange) => {
    const share = bandShare(exchange.stateId);
    const assets = assetsOf(exchange.code);
    return { code: exchange.code, stateId: exchange.stateId, byBand: Object.fromEntries(RAIN_IDS.map((b) => [b, assets * share[b]])) as Record<RainBand, number> };
  });
  weightCache = list;
  return list;
}


/** Sample monitored asset-hours: elements in service in the places, times the hours that match every limit. */
export function exposureHours(query: HistoryQuery, scope: Scope = {}): number {
  const f = query.filters;
  const months = Array.from({ length: f.to - f.from + 1 }, (_, i) => f.from + i).filter(
    (m) => (scope.month === undefined || m === scope.month) && (scope.monthOfYear === undefined || m % 12 === scope.monthOfYear) && (!scope.year || String(FIRST_YEAR + Math.floor(m / 12)) === scope.year),
  );
  const hours = months.reduce((sum, m) => sum + daysWithData(m) * 24, 0);
  const inHour = (h: number) => (!f.hours || (h >= f.hours[0] && h < f.hours[1])) && (!scope.hours || (h >= scope.hours[0] && h < scope.hours[1]));
  const hourShare = Array.from({ length: 24 }, (_, h) => h).filter(inHour).length / 24;
  const inDay = (d: number) => (!f.weekdays.length || f.weekdays.includes(d)) && (scope.weekday === undefined || d === scope.weekday);
  const dayShare = Array.from({ length: 7 }, (_, d) => d).filter(inDay).length / 7;
  const bands = RAIN_IDS.filter((b) => (!f.rain.length || f.rain.includes(b)) && (!scope.bands || scope.bands.includes(b)));
  let assets = 0;
  for (const exchange of exchangeWeights()) {
    if (f.exchange ? exchange.code !== f.exchange : f.state && exchange.stateId !== f.state) continue;
    if (scope.place && (scope.place.level === 'state' ? exchange.stateId !== scope.place.key : scope.place.level === 'exchange' ? exchange.code !== scope.place.key : true)) continue;
    for (const b of bands) assets += exchange.byBand[b];
  }
  return assets * hours * hourShare * dayShare;
}

/** The rate scope of one group key. */
function scopeOf(query: HistoryQuery, key: string, by: GroupBy = query.groupBy): Scope {
  switch (by) {
    case 'month':
      return query.compare === 'year' ? { monthOfYear: Number(key) } : { month: Number(key) };
    case 'weekday':
      return { weekday: Number(key) };
    case 'hour':
      return { hours: [Number(key), Number(key) + 1] };
    case 'place':
      return { place: { level: placeLevel(query.filters), key } };
    case 'rain':
      return { bands: [key as RainBand] };
    default:
      return {};
  }
}

export interface Domain {
  key: string;
  label: string;
  /** Longer name, for tooltips and the table. */
  title: string;
  note?: string;
  /** Only part of the month is in the data (the last month stops on its last day with data). */
  partial?: boolean;
}

/** Every group of a grouping, in reading order (places: as they come, ranked later). */
export function domainOf(query: HistoryQuery, tickets: readonly WsTicket[], by: GroupBy = query.groupBy): Domain[] {
  const f = query.filters;
  switch (by) {
    case 'month':
      if (query.compare === 'year') {
        const seen = [...new Set(Array.from({ length: f.to - f.from + 1 }, (_, i) => (f.from + i) % 12))].sort((a, b) => a - b);
        return seen.map((m) => ({ key: String(m), label: monthName(m).split(' ')[0], title: monthName(m).split(' ')[0] }));
      }
      return Array.from({ length: f.to - f.from + 1 }, (_, i) => f.from + i).map((m) => (m === LAST_MONTH && LAST_MONTH_PARTIAL ? { key: String(m), label: monthShort(m), title: `${monthName(m)} (to day ${LAST_DAY})`, partial: true } : { key: String(m), label: monthShort(m), title: monthName(m) }));
    case 'weekday':
      return WEEKDAY_NAMES.map((name, d) => ({ key: String(d), label: name, title: name }));
    case 'hour':
      return Array.from({ length: 24 }, (_, h) => ({ key: String(h), label: h % 3 === 0 ? String(h).padStart(2, '0') : '', title: `${hourLabel(h)}–${hourLabel((h + 1) % 24)}` }));
    case 'place':
      return [...new Set(tickets.map((t) => groupKeyOf(t, query, 'place')))].map((key) => placeDomain(placeLevel(f), key));
    case 'elementType':
      return ['Feeder', 'Junction', 'Other'].map((k) => ({ key: k, label: k, title: k === 'Other' ? 'Other or none' : `${k} cable` }));
    case 'placement':
      return PLACEMENTS.map((k) => ({ key: k, label: k, title: k }));
    case 'area':
      return AREAS.map((k) => ({ key: k, label: k, title: k }));
    case 'animal':
      return ANIMALS.map((k) => ({ key: k, label: k === 'Animal, type not named' ? 'Not named' : k, title: k }));
    case 'rain':
      return RAIN_BANDS.map((b) => ({ key: b.id, label: b.label, title: `${b.label} (${b.day}${b.id === 'unknown' ? '' : ' a day'})` }));
  }
}

export function placeDomain(level: PlaceLevel, key: string): Domain {
  if (level === 'state') {
    const name = ticketStateById(key)?.name ?? key;
    return { key, label: name, title: name };
  }
  if (level === 'exchange') {
    const area = ticketExchangeByCode(key)?.area;
    return { key, label: key, title: area ? `${key} (${area})` : key, note: area };
  }
  if (key === 'none') {
    if (level === 'cable') return { key, label: 'No cable', title: 'No cable on the ticket' };
    return { key, label: level === 'cabinet' ? 'No cabinet' : 'No DP', title: 'Junction cable, or no cable on the ticket' };
  }
  return level === 'cable' ? { key, label: key, title: key, note: elementKind(key) } : { key, label: key, title: key };
}

export interface Series {
  key: string;
  label: string;
  swatch: string;
  /** Filter on the tickets of one group, and the matching rate scope. */
  keep: (t: WsTicket) => boolean;
  scope: Scope;
}

const RAINY = RAIN_IDS.filter(isRainy);

/** The side-by-side groups of a comparison. Unknown rain is never a series; its count is shown apart. */
export function seriesOf(query: HistoryQuery): Series[] {
  const rain = (t: WsTicket) => rainOf(t);
  switch (query.compare) {
    case 'rain2':
      return [
        { key: 'dry', label: 'Dry', swatch: 'bg-category-slate', keep: (t) => rain(t) === 'none', scope: { bands: ['none'] } },
        { key: 'rainy', label: 'Rainy', swatch: 'bg-category-blue', keep: (t) => isRainy(rain(t)), scope: { bands: RAINY } },
      ];
    case 'rainBands':
      return RAIN_BANDS.filter((b) => b.id !== 'unknown').map((b) => ({ key: b.id, label: b.label, swatch: b.swatch, keep: (t) => rain(t) === b.id, scope: { bands: [b.id] } }));
    case 'year':
      // The two most recent years of data.
      return YEARS.slice(-2).map((y, i) => ({ key: y, label: y, swatch: i ? 'bg-primary' : 'bg-category-slate', keep: (t) => t.date.startsWith(y), scope: { year: y } }));
    case 'placement':
      return (['Overhead', 'Underground'] as const).map((p, i) => ({ key: p, label: p, swatch: i ? 'bg-category-amber' : 'bg-primary', keep: (t) => t.placement === p, scope: {} }));
    default:
      return [];
  }
}

const merge = (a: Scope, b: Scope): Scope => ({
  ...a,
  ...b,
  bands: a.bands && b.bands ? a.bands.filter((x) => b.bands!.includes(x)) : (a.bands ?? b.bands),
  hours: a.hours && b.hours ? [Math.max(a.hours[0], b.hours[0]), Math.min(a.hours[1], b.hours[1])] : (a.hours ?? b.hours),
});

export interface GroupRow extends Domain {
  value: number | null;
  count: number;
  sample: boolean;
  series: Array<{ key: string; label: string; swatch: string; value: number | null; count: number }>;
}

export function selectionScope(query: HistoryQuery, selection: Selection, skip: ReadonlyArray<keyof Selection>): Scope {
  let scope: Scope = {};
  if (!skip.includes('group') && selection.group !== null) scope = merge(scope, scopeOf(query, selection.group));
  if (!skip.includes('weekday') && selection.weekday !== null) scope = merge(scope, { weekday: selection.weekday });
  if (!skip.includes('hour') && selection.hour !== null) scope = merge(scope, { hours: [selection.hour, selection.hour + BLOCK_HOURS] });
  return scope;
}

const inPeriod = (query: HistoryQuery, month: number) => month >= query.filters.from && month <= query.filters.to;

/** The main chart: one row per group, with the comparison series when one is on. */
export function groupRows(query: HistoryQuery, selection: Selection): GroupRow[] {
  const skip: Array<keyof Selection> = ['group'];
  const tickets = ticketsFor(query, selection, skip);
  const base = selectionScope(query, selection, skip);
  const series = seriesOf(query);
  const byKey = new Map<string, WsTicket[]>();
  for (const t of tickets) {
    push(byKey, groupKeyOf(t, query), t);
  }
  const rows = domainOf(query, tickets).map((d) => {
    const own = byKey.get(d.key) ?? [];
    const scope = merge(base, scopeOf(query, d.key));
    return {
      ...d,
      count: own.length,
      sample: own.some((t) => t.sample),
      value: measureOf(own, query.measure, query.measure === 'rate' ? exposureHours(query, scope) : null),
      series: series.map((s) => {
        const part = own.filter(s.keep);
        // A year's month outside the period has no data at all: no value, not zero.
        const outside = query.groupBy === 'month' && s.scope.year !== undefined && !inPeriod(query, (Number(s.scope.year) - FIRST_YEAR) * 12 + Number(d.key));
        return { key: s.key, label: s.label, swatch: s.swatch, count: part.length, value: outside ? null : measureOf(part, query.measure, query.measure === 'rate' ? exposureHours(query, merge(scope, s.scope)) : null) };
      }),
    };
  });
  return query.groupBy === 'place' ? rows.sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || b.count - a.count) : rows;
}

/** Fewest tickets behind a median restoration time in one heatmap cell. */
export const HEAT_MIN_TICKETS = 5;

/**
 * Months of the year (0 to 11) that every compared year has in full inside the period. The heatmap of one
 * year counts only these, so two years are compared on the same months, never 12 months against 10.
 */
export function sharedMonths(query: HistoryQuery): number[] {
  const years = seriesOf({ ...query, compare: 'year' }).map((s) => Number(s.key));
  const has = (index: number) => index >= query.filters.from && index <= query.filters.to && !(index === LAST_MONTH && LAST_MONTH_PARTIAL);
  return Array.from({ length: 12 }, (_, m) => m).filter((m) => years.every((y) => has((y - FIRST_YEAR) * 12 + m)));
}

/**
 * Weekday by 3-hour block. Follows the measure, except the rate, which needs hourly coverage: then it counts.
 * With a `year`, only that year's tickets in the months shared by the compared years (`sharedMonths`).
 */
export function heatmap(query: HistoryQuery, selection: Selection, year?: string): { cells: number[][]; counts: number[][]; rowTotals: number[]; colTotals: number[]; total: number; measure: Measure; note: string | null; months: number[] | null; scaleMax: number | null } {
  const months = year ? sharedMonths(query) : null;
  const all = ticketsFor(query, selection, ['weekday', 'hour']);
  const measure: Measure = query.measure === 'rate' ? 'count' : query.measure;
  const blocks = 24 / BLOCK_HOURS;
  const value = (list: WsTicket[]) => measureOf(list, measure) ?? 0;
  const gridOf = (tickets: WsTicket[]) => {
    const buckets = Array.from({ length: 7 }, () => Array.from({ length: blocks }, () => [] as WsTicket[]));
    for (const t of tickets) buckets[t.weekday][blockOf(t.hour) / BLOCK_HOURS].push(t);
    // A median of a handful of tickets is noise, so such a cell stays empty.
    return { buckets, cells: buckets.map((row) => row.map((cell) => (measure === 'restore' && cell.length < HEAT_MIN_TICKETS ? 0 : value(cell)))) };
  };
  const ofYear = (y: string) => all.filter((t) => t.date.startsWith(y) && months!.includes(t.month % 12));
  const tickets = months ? ofYear(year!) : all;
  const { buckets, cells } = gridOf(tickets);
  // Comparing years, every year is shaded against the busiest cell of all of them, so a shade means the same in each.
  const scaleMax = months ? Math.max(0, ...seriesOf({ ...query, compare: 'year' }).flatMap((s) => gridOf(ofYear(s.key)).cells.flat())) : null;
  return {
    cells,
    // Totals of the same measure: a median is taken over the whole row or column, not summed.
    counts: buckets.map((row) => row.map((cell) => cell.length)),
    rowTotals: buckets.map((row) => value(row.flat())),
    colTotals: Array.from({ length: blocks }, (_, b) => value(buckets.map((row) => row[b]).flat())),
    total: value(tickets),
    measure,
    note: query.measure === 'rate' ? 'Fault count by local alarm start time, in 3-hour blocks. A rate by time of day needs hourly coverage.' : null,
    months,
    scaleMax,
  };
}

export interface RankRow extends Domain {
  count: number;
  /** Date of the newest ticket, YYYY-MM-DD. */
  last: string;
  value: number | null;
  /** Share of the tickets in the table, 0 to 100. */
  share: number;
  sample: boolean;
}

export interface TrendLine {
  key: string;
  label: string;
  swatch: string;
  stroke: string;
  points: Array<number | null>;
}

const TREND_COLOURS = [
  ['bg-category-blue', 'stroke-category-blue'],
  ['bg-category-amber', 'stroke-category-amber'],
  ['bg-category-teal', 'stroke-category-teal'],
  ['bg-category-purple', 'stroke-category-purple'],
  ['bg-category-red', 'stroke-category-red'],
] as const;

/**
 * Location over time: the top places of the view (by its measure) month by month, so the chart
 * shows what the ranked table cannot. The selected place is kept in the lines even when it is not
 * in the top.
 */
export function placeTrends(query: HistoryQuery, selection: Selection, top = 5): { months: Domain[]; lines: TrendLine[] } {
  const ranked = groupRows({ ...query, compare: 'none' }, selection);
  const keys = ranked.slice(0, top).map((row) => row.key);
  if (selection.group !== null && !keys.includes(selection.group) && ranked.some((row) => row.key === selection.group)) keys[keys.length - 1] = selection.group;
  const months = domainOf({ ...query, groupBy: 'month', compare: 'none' }, []);
  const tickets = ticketsFor(query, selection, ['group']);
  const level = placeLevel(query.filters);
  const buckets = new Map(keys.map((k) => [k, months.map(() => [] as WsTicket[])]));
  for (const t of tickets) {
    const own = buckets.get(groupKeyOf(t, query, 'place'));
    if (own) own[t.month - query.filters.from].push(t);
  }
  const base = selectionScope(query, selection, ['group']);
  return {
    months,
    lines: keys.map((key, i) => ({
      key,
      label: ranked.find((row) => row.key === key)!.label,
      swatch: TREND_COLOURS[i % 5][0],
      stroke: TREND_COLOURS[i % 5][1],
      points: buckets.get(key)!.map((own, m) => measureOf(own, query.measure, query.measure === 'rate' ? exposureHours(query, merge(base, { place: { level, key }, month: query.filters.from + m })) : null)),
    })),
  };
}

/** The cable most of some tickets are on, to name what a cabinet or DP sits under. */
function mainCable(tickets: readonly WsTicket[]): string | undefined {
  const counts = new Map<string, number>();
  for (const t of tickets) if (t.element) counts.set(t.element, (counts.get(t.element) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** The ranked table: the places of the rank level (`rankLevel`) inside the filter, by the measure. */
export function rankedRows(query: HistoryQuery, selection: Selection): RankRow[] {
  const scope = selectionScope(query, selection, []);
  const level = rankLevel(query);
  return rankTickets(ticketsFor(query, selection), level, query.measure, (key) => exposureHours(query, merge(scope, { place: { level, key } })));
}

/**
 * Some tickets ranked as places of one level, by a measure. `hoursOf` gives the monitored hours of a
 * place for the rate; the rate is known per exchange only, so it is left out below that level.
 */
export function rankTickets(tickets: readonly WsTicket[], level: PlaceLevel, measure: Measure, hoursOf: (key: string) => number): RankRow[] {
  const byKey = new Map<string, WsTicket[]>();
  for (const t of tickets) {
    push(byKey, placeKeyOf(t, level), t);
  }
  // Coverage is known per exchange, so a rate below it would be made up.
  const rateOk = measure !== 'rate' || level === 'state' || level === 'exchange';
  const under = level === 'cabinet' || level === 'dp';
  return [...byKey]
    .map(([key, own]) => ({
      ...placeDomain(level, key),
      ...(under && key !== 'none' ? { note: mainCable(own) } : {}),
      last: own.reduce((max, t) => (t.date > max ? t.date : max), own[0].date),
      count: own.length,
      share: tickets.length ? (own.length / tickets.length) * 100 : 0,
      sample: own.some((t) => t.sample),
      value: rateOk ? measureOf(own, measure, measure === 'rate' ? hoursOf(key) : null) : null,
    }))
    // Tickets with no place at this level are not a place, so they go last whatever their value.
    .sort((a, b) => Number(a.key === 'none') - Number(b.key === 'none') || (b.value ?? -1) - (a.value ?? -1) || b.count - a.count || (a.key < b.key ? -1 : 1));
}

/** The records of one ranked row, newest first. */
export function recordsOf(query: HistoryQuery, selection: Selection, key: string): WsTicket[] {
  const level = rankLevel(query);
  return ticketsFor(query, selection)
    .filter((t) => placeKeyOf(t, level) === key)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.hour - a.hour));
}

export type RecordSort = 'alarm' | 'element' | 'cabinet' | 'dp' | 'restore' | 'services' | 'placement' | 'rain' | 'data';
/** Numbers and time start with the largest or newest; names start from A. */
export const RECORD_SORT_START: Record<RecordSort, 'asc' | 'desc'> = { alarm: 'desc', element: 'asc', cabinet: 'asc', dp: 'asc', restore: 'desc', services: 'desc', placement: 'asc', rain: 'desc', data: 'asc' };

/** Ticket records in a column's order. Ties fall back to the newest first; an empty value always goes last. */
export function sortRecords(records: readonly WsTicket[], key: RecordSort, direction: 'asc' | 'desc'): WsTicket[] {
  const sign = direction === 'asc' ? 1 : -1;
  const newest = (a: WsTicket, b: WsTicket) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.hour - a.hour);
  // Rain sorts by how hard it rained, unknown below no rain.
  const rainRank = (t: WsTicket) => { const band = rainOf(t); return band === 'unknown' ? null : RAIN_IDS.indexOf(band); };
  const value = (t: WsTicket): string | number | null => {
    switch (key) {
      case 'alarm': return `${t.date} ${String(t.hour).padStart(2, '0')}`;
      case 'element': return t.element;
      case 'cabinet': return t.cabinet;
      case 'dp': return t.dp;
      case 'restore': return t.restoreHours;
      case 'services': return t.services;
      case 'placement': return t.placement;
      case 'rain': return rainRank(t);
      case 'data': return t.sample ? 'Sample' : 'Staging';
    }
  };
  return [...records].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? newest(a, b) : x === null ? 1 : -1;
    return (x < y ? -1 : x > y ? 1 : 0) * sign || newest(a, b);
  });
}

/** The baseline: the same question one level up the trail, every other filter kept. */
export function baselineOf(query: HistoryQuery, selection: Selection): { label: string; value: number | null } | null {
  const f = query.filters;
  if (!f.state) return null;
  const up: HistoryQuery = { ...query, filters: upOne(f) };
  const label = placeName(up.filters);
  const tickets = ticketsFor(up, selection);
  return { label, value: measureOf(tickets, query.measure, query.measure === 'rate' ? exposureHours(up, selectionScope(up, selection, [])) : null) };
}

/** The value of the whole selection, with its rate hours. */
export function totalOf(query: HistoryQuery, selection: Selection): { count: number; value: number | null; unknownRain: number; sample: boolean } {
  const tickets = ticketsFor(query, selection);
  return {
    count: tickets.length,
    value: measureOf(tickets, query.measure, query.measure === 'rate' ? exposureHours(query, selectionScope(query, selection, [])) : null),
    unknownRain: tickets.filter((t) => rainOf(t) === 'unknown').length,
    sample: tickets.some((t) => t.sample),
  };
}

/** Short value with its unit, for tooltips and the table. */
export function formatValue(value: number | null, measure: Measure): string {
  if (value === null) return 'n/a';
  if (measure === 'restore') return `${(Math.round(value * 10) / 10).toFixed(1)} h`;
  if (measure === 'rate') return value >= 100 ? Math.round(value).toLocaleString('en-US') : value.toFixed(1);
  return Math.round(value).toLocaleString('en-US');
}
