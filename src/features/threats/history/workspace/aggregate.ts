/**
 * Everything the History workspace draws, counted from one list of tickets so the chart, the
 * heatmap, the ranked table and the finding always agree. Each view skips the part of the selection
 * it made itself (the main chart keeps all its bars, the heatmap all its cells). Pure, reached by tests.
 */
import { animalTickets, dayNumber, LAST_DATA_DAY, monthIndexOf, weekdayOf, type AnimalTicket } from '../tickets.ts';
import { ticketExchangeByCode, ticketExchanges, ticketStateById } from '../places.ts';
import { elementKind, median } from '../summary.ts';
import { AREAS, LAST_MONTH, monthName, monthShort, hourLabel, PLACEMENTS, WEEKDAY_NAMES, type GroupBy, type HistoryQuery, type Measure, type Selection } from './query.ts';
import { assetsOf, bandShare, dayBand, hourBand, isRainy, RAIN_BANDS, RAIN_IDS, type RainBand } from './weather.ts';
import { ANIMALS } from '../tickets.ts';

export interface WsTicket extends AnimalTicket {
  month: number;
  weekday: number;
  rainDay: RainBand;
  rainHour: RainBand;
  /** Another animal ticket on the same element in the 90 days before. */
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
const REPEAT_DAYS = 90;
let enriched: WsTicket[] | null = null;

/** The tickets with their month, weekday, rain bands and repeat flag. Built once. */
export function workspaceTickets(): readonly WsTicket[] {
  if (enriched) return enriched;
  const list: WsTicket[] = animalTickets().map((ticket) => ({
    ...ticket,
    month: monthIndexOf(ticket.date),
    weekday: weekdayOf(ticket.date),
    rainDay: dayBand(ticket.stateId, ticket.date),
    rainHour: hourBand(ticket.stateId, ticket.date, ticket.hour),
    repeat: false,
    sample: !LISTED.has(ticket.exchange),
  }));
  markRepeats(list);
  return (enriched = list);
}

/** Sets `repeat` on every ticket whose element had another ticket 1 to 90 days earlier. */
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

export const rainOf = (ticket: WsTicket, window: HistoryQuery['window']) => (window === 'day' ? ticket.rainDay : ticket.rainHour);

export type PlaceLevel = 'state' | 'exchange' | 'element';
export const placeLevel = (filters: HistoryQuery['filters']): PlaceLevel => (filters.exchange ? 'element' : filters.state ? 'exchange' : 'state');
export const PLACE_NOUN: Record<PlaceLevel, string> = { state: 'State', exchange: 'Exchange', element: 'Network element' };

/** The key a ticket falls under for a grouping. */
export function groupKeyOf(ticket: WsTicket, query: HistoryQuery, by: GroupBy = query.groupBy): string {
  switch (by) {
    case 'month':
      return String(query.compare === 'year' ? ticket.month % 12 : ticket.month);
    case 'weekday':
      return String(ticket.weekday);
    case 'hour':
      return String(ticket.hour);
    case 'place': {
      const level = placeLevel(query.filters);
      return level === 'state' ? ticket.stateId : level === 'exchange' ? ticket.exchange : (ticket.element ?? 'none');
    }
    case 'elementType':
      return ticket.element ? elementKind(ticket.element) : 'Other';
    case 'placement':
      return ticket.placement;
    case 'area':
      return ticket.area;
    case 'animal':
      return ticket.animal;
    case 'rain':
      return rainOf(ticket, query.window);
  }
}

const baseCache = new Map<string, WsTicket[]>();

/** The tickets of the filters alone, scanned once per view and kept for the next calls. */
export function filteredTickets(query: HistoryQuery): WsTicket[] {
  const key = `${query.window}|${query.groupBy}|${query.compare}|${JSON.stringify(query.filters)}`;
  const saved = baseCache.get(key);
  if (saved) return saved;
  const f = query.filters;
  const rain = new Set(f.rain);
  const list = workspaceTickets().filter(
    (t) =>
      t.month >= f.from &&
      t.month <= f.to &&
      (f.exchange ? t.exchange === f.exchange : !f.state || t.stateId === f.state) &&
      (!f.hours || (t.hour >= f.hours[0] && t.hour < f.hours[1])) &&
      (!f.weekdays.length || f.weekdays.includes(t.weekday)) &&
      (!rain.size || rain.has(rainOf(t, query.window))) &&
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
  return base.filter((t) => (group === null || groupKeyOf(t, query) === group) && (weekday === null || t.weekday === weekday) && (hour === null || t.hour === hour));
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
  year?: '2025' | '2026';
  weekday?: number;
  hour?: number;
  bands?: readonly RainBand[];
}

const weightCache = new Map<string, Array<{ code: string; stateId: string; byBand: Record<RainBand, number> }>>();

/** Each exchange's sample assets split by the share of time in each rain band. Built once per window. */
function exchangeWeights(window: HistoryQuery['window']) {
  const saved = weightCache.get(window);
  if (saved) return saved;
  const list = ticketExchanges().map((exchange) => {
    const share = bandShare(exchange.stateId, window);
    const assets = assetsOf(exchange.code);
    return { code: exchange.code, stateId: exchange.stateId, byBand: Object.fromEntries(RAIN_IDS.map((b) => [b, assets * share[b]])) as Record<RainBand, number> };
  });
  weightCache.set(window, list);
  return list;
}

const daysIn = (month: number) => (month === LAST_MONTH ? LAST_DATA_DAY : new Date(Date.UTC(2025, month + 1, 0)).getUTCDate());

/** Sample monitored asset-hours: elements in service in the places, times the hours that match every limit. */
export function exposureHours(query: HistoryQuery, scope: Scope = {}): number {
  const f = query.filters;
  const months = Array.from({ length: f.to - f.from + 1 }, (_, i) => f.from + i).filter(
    (m) => (scope.month === undefined || m === scope.month) && (scope.monthOfYear === undefined || m % 12 === scope.monthOfYear) && (!scope.year || String(2025 + Math.floor(m / 12)) === scope.year),
  );
  const hours = months.reduce((sum, m) => sum + daysIn(m) * 24, 0);
  const inHour = (h: number) => (!f.hours || (h >= f.hours[0] && h < f.hours[1])) && (scope.hour === undefined || h === scope.hour);
  const hourShare = Array.from({ length: 24 }, (_, h) => h).filter(inHour).length / 24;
  const inDay = (d: number) => (!f.weekdays.length || f.weekdays.includes(d)) && (scope.weekday === undefined || d === scope.weekday);
  const dayShare = Array.from({ length: 7 }, (_, d) => d).filter(inDay).length / 7;
  const bands = RAIN_IDS.filter((b) => (!f.rain.length || f.rain.includes(b)) && (!scope.bands || scope.bands.includes(b)));
  let assets = 0;
  for (const exchange of exchangeWeights(query.window)) {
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
      return { hour: Number(key) };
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
  /** Only part of the period is in the data (November 2026 stops on day 11). */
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
      return Array.from({ length: f.to - f.from + 1 }, (_, i) => f.from + i).map((m) => (m === LAST_MONTH ? { key: String(m), label: monthShort(m), title: `${monthName(m)} (to day ${LAST_DATA_DAY})`, partial: true } : { key: String(m), label: monthShort(m), title: monthName(m) }));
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
      return RAIN_BANDS.map((b) => ({ key: b.id, label: b.label, title: `${b.label} (${query.window === 'day' ? b.day : b.hour}${b.id === 'unknown' ? '' : query.window === 'day' ? ' a day' : ' an hour'})` }));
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
  return key === 'none' ? { key, label: 'No element', title: 'No element on the ticket' } : { key, label: key, title: key, note: `${elementKind(key)} cable` };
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
  const rain = (t: WsTicket) => rainOf(t, query.window);
  switch (query.compare) {
    case 'rain2':
      return [
        { key: 'dry', label: 'Dry', swatch: 'bg-category-slate', keep: (t) => rain(t) === 'none', scope: { bands: ['none'] } },
        { key: 'rainy', label: 'Rainy', swatch: 'bg-category-blue', keep: (t) => isRainy(rain(t)), scope: { bands: RAINY } },
      ];
    case 'rainBands':
      return RAIN_BANDS.filter((b) => b.id !== 'unknown').map((b) => ({ key: b.id, label: b.label, swatch: b.swatch, keep: (t) => rain(t) === b.id, scope: { bands: [b.id] } }));
    case 'year':
      return (['2025', '2026'] as const).map((y, i) => ({ key: y, label: y, swatch: i ? 'bg-primary' : 'bg-category-slate', keep: (t) => t.date.startsWith(y), scope: { year: y } }));
    case 'placement':
      return (['Overhead', 'Underground'] as const).map((p, i) => ({ key: p, label: p, swatch: i ? 'bg-category-amber' : 'bg-primary', keep: (t) => t.placement === p, scope: {} }));
    default:
      return [];
  }
}

const merge = (a: Scope, b: Scope): Scope => ({ ...a, ...b, bands: a.bands && b.bands ? a.bands.filter((x) => b.bands!.includes(x)) : (a.bands ?? b.bands) });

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
  if (!skip.includes('hour') && selection.hour !== null) scope = merge(scope, { hour: selection.hour });
  return scope;
}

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
        return { key: s.key, label: s.label, swatch: s.swatch, count: part.length, value: measureOf(part, query.measure, query.measure === 'rate' ? exposureHours(query, merge(scope, s.scope)) : null) };
      }),
    };
  });
  return query.groupBy === 'place' ? rows.sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || b.count - a.count) : rows;
}

/** Weekday by hour. Follows the measure, except the rate, which needs hourly coverage: then it counts. */
export function heatmap(query: HistoryQuery, selection: Selection): { cells: number[][]; counts: number[][]; rowTotals: number[]; colTotals: number[]; measure: Measure; note: string | null } {
  const tickets = ticketsFor(query, selection, ['weekday', 'hour']);
  const measure: Measure = query.measure === 'rate' ? 'count' : query.measure;
  const buckets = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => [] as WsTicket[]));
  for (const t of tickets) buckets[t.weekday][t.hour].push(t);
  return {
    cells: buckets.map((row) => row.map((cell) => measureOf(cell, measure) ?? 0)),
    counts: buckets.map((row) => row.map((cell) => cell.length)),
    // Totals of the same measure: a median is taken over the whole row or column, not summed.
    rowTotals: buckets.map((row) => measureOf(row.flat(), measure) ?? 0),
    colTotals: Array.from({ length: 24 }, (_, h) => measureOf(buckets.map((row) => row[h]).flat(), measure) ?? 0),
    measure,
    note: query.measure === 'rate' ? 'Shows the fault count: a rate by hour needs hourly coverage.' : null,
  };
}

export interface RankRow extends Domain {
  count: number;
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

/** The ranked table: places one level below the filter, by the measure. */
export function rankedRows(query: HistoryQuery, selection: Selection): RankRow[] {
  const tickets = ticketsFor(query, selection);
  const level = placeLevel(query.filters);
  const scope = selectionScope(query, selection, []);
  const byKey = new Map<string, WsTicket[]>();
  for (const t of tickets) {
    push(byKey, groupKeyOf(t, query, 'place'), t);
  }
  const rateOk = query.measure !== 'rate' || level !== 'element';
  return [...byKey]
    .map(([key, own]) => ({
      ...placeDomain(level, key),
      count: own.length,
      share: tickets.length ? (own.length / tickets.length) * 100 : 0,
      sample: own.some((t) => t.sample),
      value: rateOk ? measureOf(own, query.measure, query.measure === 'rate' ? exposureHours(query, merge(scope, { place: { level, key } })) : null) : null,
    }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || b.count - a.count || (a.key < b.key ? -1 : 1));
}

/** The records of one ranked row, newest first. */
export function recordsOf(query: HistoryQuery, selection: Selection, key: string): WsTicket[] {
  return ticketsFor(query, selection)
    .filter((t) => groupKeyOf(t, query, 'place') === key)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.hour - a.hour));
}

/** The baseline: the same question one level up the trail, every other filter kept. */
export function baselineOf(query: HistoryQuery, selection: Selection): { label: string; value: number | null } | null {
  const f = query.filters;
  if (!f.state) return null;
  const up: HistoryQuery = { ...query, filters: { ...f, exchange: null, state: f.exchange ? f.state : null } };
  const label = f.exchange ? (ticketStateById(f.state)?.name ?? f.state) : 'Malaysia';
  const tickets = ticketsFor(up, selection);
  return { label, value: measureOf(tickets, query.measure, query.measure === 'rate' ? exposureHours(up, selectionScope(up, selection, [])) : null) };
}

/** The value of the whole selection, with its rate hours. */
export function totalOf(query: HistoryQuery, selection: Selection): { count: number; value: number | null; unknownRain: number; sample: boolean } {
  const tickets = ticketsFor(query, selection);
  return {
    count: tickets.length,
    value: measureOf(tickets, query.measure, query.measure === 'rate' ? exposureHours(query, selectionScope(query, selection, [])) : null),
    unknownRain: tickets.filter((t) => rainOf(t, query.window) === 'unknown').length,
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
