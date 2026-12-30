/**
 * The Explorer variation of History and patterns. The engineer builds the question: a measure, a
 * Group by field, an optional Compare (another field, years they pick, or a labelled baseline), a
 * chart type and filters. Every field comes from TM's tickets or the asset register. Counts come from
 * the history tickets, so every view agrees. The repair and impact fields are
 * dealt from TM's value lists, and rain is sample, until the real files and weather are connected.
 * Pure, reached by tests.
 */
import { mulberry32 } from '../../../../data/eventSeed.ts';
import { elementKind, median } from '../summary.ts';
import { exposureHours, filteredTickets, HEAT_MIN_TICKETS, measureOf, placeDomain, placeKeyOf, rankTickets, historyTickets, type RankRow, type Scope, type HistoryTicket } from './aggregate.ts';
import {
  BLOCK_HOURS,
  blockLabel,
  blockOf,
  DAY_PARTS,
  DEFAULT_QUERY,
  FIRST_MONTH,
  hourLabel,
  hourRange,
  LAST_MONTH,
  MEASURES,
  monthName,
  monthShort,
  PLACE_LEVELS,
  placeLevel,
  placeName,
  rankChoices,
  upOne,
  WEEKDAY_NAMES,
  type HistoryFilters,
  type HistoryQuery,
  type Measure,
  type PlaceLevel,
} from './query.ts';
import { FIRST_YEAR, LAST_FULL_MONTH, YEARS } from './range.ts';
import { RAIN_BANDS, type RainBand } from './weather.ts';

/* ---------- Tickets with every field ---------- */

export type Wet = 'rainy' | 'dry' | 'unknown';

export interface ExTicket extends HistoryTicket {
  block: number;
  restoreBand: string;
  action: string;
  delay: string;
  sa: string;
  segment: string;
  /** Rain in the hour of the fault, at the exchange (sample until hourly rainfall is connected). */
  rainHour: Wet;
}

/** Shares of TM's 2025 and 2026 files, for the fields dealt until the import. */
const ACTIONS: ReadonlyArray<readonly [string, number]> = [['Re-splice', 72], ['Pull and splice', 22], ['Transfer core', 6]];
/** Pulling new cable takes longer than splicing, so long repairs lean to it. */
const ACTIONS_SLOW: ReadonlyArray<readonly [string, number]> = [['Re-splice', 40], ['Pull and splice', 48], ['Transfer core', 12]];
const SA: ReadonlyArray<readonly [string, number]> = [['Service affecting', 90], ['Not service affecting', 10]];
const SEGMENTS: ReadonlyArray<readonly [string, number]> = [['Mass', 83], ['Manage', 11], ['Mix', 2], ['Not recorded', 4]];
/** Delay reasons lean on how long the repair took, as they do in TM's files. */
const DELAY_FAST: ReadonlyArray<readonly [string, number]> = [['No delay', 80], ['Severe damage', 10], ['Another fault first', 5], ['Safety issue', 3], ['Other', 2]];
const DELAY_SLOW: ReadonlyArray<readonly [string, number]> = [['No delay', 15], ['Severe damage', 35], ['Another fault first', 22], ['Safety issue', 18], ['Other', 10]];

const dealt = (list: ReadonlyArray<readonly [string, number]>, r: number) => {
  let left = r * list.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, w] of list) if ((left -= w) < 0) return value;
  return list[list.length - 1][0];
};

export const RESTORE_BANDS = ['Under 4 h', '4 to 8 h', '8 to 24 h', 'Over 24 h'] as const;
const restoreBandOf = (hours: number) => (hours < 4 ? RESTORE_BANDS[0] : hours < 8 ? RESTORE_BANDS[1] : hours < 24 ? RESTORE_BANDS[2] : RESTORE_BANDS[3]);

/** On a rainy day, the chance that one hour is wet: Malaysian rain falls mostly in the afternoon. */
const wetHourChance = (hour: number) => (hour >= 14 && hour < 20 ? 0.4 : 0.12);
/** Share of the hours of a rainy day that are wet, for the monitored hours of the rate. */
export const WET_HOUR_SHARE = Array.from({ length: 24 }, (_, h) => wetHourChance(h)).reduce((a, b) => a + b, 0) / 24;
// ponytail: sample tickets lean 1.6 times to wet hours so the rate has something to show; hourly rainfall replaces it.
const WET_LEAN = 1.6;
/** Hourly observations missing on a day that has a daily total. */
const HOUR_MISSING = 0.02;

let exTickets: ExTicket[] | null = null;
const byTicket = new WeakMap<HistoryTicket, ExTicket>();

/** The history tickets with the Explorer fields. Same records on every load. */
export function explorerTickets(): readonly ExTicket[] {
  if (exTickets) return exTickets;
  const rand = mulberry32(20261224);
  exTickets = historyTickets().map((t) => {
    const hourRoll = rand();
    const ex: ExTicket = {
      ...t,
      block: blockOf(t.hour),
      restoreBand: restoreBandOf(t.restoreHours),
      action: dealt(t.restoreHours > 12 ? ACTIONS_SLOW : ACTIONS, rand()),
      delay: dealt(t.restoreHours > 8 ? DELAY_SLOW : DELAY_FAST, rand()),
      sa: dealt(SA, rand()),
      segment: dealt(SEGMENTS, rand()),
      rainHour: t.rain === 'unknown' || hourRoll < HOUR_MISSING ? 'unknown' : t.rain === 'none' ? 'dry' : rand() < wetHourChance(t.hour) * WET_LEAN ? 'rainy' : 'dry',
    };
    byTicket.set(t, ex);
    return ex;
  });
  return exTickets;
}

/* ---------- Fields ---------- */

export type FieldId = 'month' | 'quarter' | 'weekday' | 'block' | 'year' | 'location' | 'placement' | 'area' | 'cableType' | 'restoreBand' | 'action' | 'delay' | 'sa' | 'segment' | 'rain' | 'rainAmount';
export type FieldGroup = 'Time' | 'Place' | 'Network' | 'Repair' | 'Impact' | 'Weather';
export const FIELD_GROUPS: readonly FieldGroup[] = ['Time', 'Place', 'Network', 'Repair', 'Impact', 'Weather'];

export interface FieldValue {
  key: string;
  label: string;
}

/** What a group is limited to for the rate: the history scope, plus wet or dry hours or days. */
export interface ExScope extends Scope {
  wet?: 'rainy' | 'dry';
  /** Calendar quarter, 1 to 4: its three months of every year. */
  quarter?: number;
}

export interface Field {
  id: FieldId;
  group: FieldGroup;
  label: string;
  /** The key of a ticket under this field. */
  keyOf: (t: ExTicket, q: ExploreQuery) => string;
  /** Every value, in reading order. Some depend on the view (months of the period, places of the level). */
  values: (q: ExploreQuery, tickets: readonly ExTicket[]) => FieldValue[];
  /** Where the rate can be worked out: the monitored hours of one value. */
  scope?: (key: string, q: ExploreQuery) => ExScope;
  /** Not offered as a filter (time and place have their own pickers). */
  noFilter?: string;
}

const QUARTER_MONTHS = ['Jan–Mar', 'Apr–Jun', 'Jul–Sept', 'Oct–Dec'];
const fixed = (list: readonly string[]) => () => list.map((v) => ({ key: v, label: v }));
const RAINY_DAY: readonly RainBand[] = ['light', 'moderate', 'heavy', 'veryHeavy'];
const wetOfDay = (band: RainBand): Wet => (band === 'unknown' ? 'unknown' : band === 'none' ? 'dry' : 'rainy');
const yearOf = (t: ExTicket) => t.date.slice(0, 4);

export const FIELDS: readonly Field[] = [
  {
    id: 'month',
    group: 'Time',
    label: 'Month',
    keyOf: (t) => String(t.month),
    values: (q) => Array.from({ length: q.to - q.from + 1 }, (_, i) => q.from + i).map((m) => ({ key: String(m), label: monthShort(m) })),
    scope: (key) => ({ month: Number(key) }),
    noFilter: 'Set the months with the period',
  },
  {
    id: 'quarter',
    group: 'Time',
    label: 'Quarter',
    // Calendar quarters of every year, so Q1 2025 and Q1 2026 fall together and years can be compared.
    keyOf: (t) => `Q${Math.floor((t.month % 12) / 3) + 1}`,
    values: () => ['Q1', 'Q2', 'Q3', 'Q4'].map((v, i) => ({ key: v, label: `${v} (${QUARTER_MONTHS[i]})` })),
    scope: (key) => ({ quarter: Number(key.slice(1)) }),
  },
  { id: 'weekday', group: 'Time', label: 'Day of week', keyOf: (t) => String(t.weekday), values: () => WEEKDAY_NAMES.map((d, i) => ({ key: String(i), label: d })), scope: (key) => ({ weekday: Number(key) }) },
  {
    id: 'block',
    group: 'Time',
    label: 'Time of day',
    keyOf: (t) => String(t.block),
    values: () => Array.from({ length: 24 / BLOCK_HOURS }, (_, i) => ({ key: String(i * BLOCK_HOURS), label: blockLabel(i * BLOCK_HOURS) })),
    scope: (key) => ({ hours: [Number(key), Number(key) + BLOCK_HOURS] }),
  },
  {
    id: 'year',
    group: 'Time',
    label: 'Year',
    keyOf: yearOf,
    values: (q) => yearsIn(q).map((y) => ({ key: y, label: y })),
    scope: (key) => ({ year: key }),
    noFilter: 'Set the years with the period',
  },
  {
    id: 'location',
    group: 'Place',
    label: 'Location',
    keyOf: (t, q) => placeKeyOf(t, placeLevel(q.where)),
    values: (q, tickets) => [...new Set(tickets.map((t) => placeKeyOf(t, placeLevel(q.where))))].sort().map((key) => ({ key, label: placeDomain(placeLevel(q.where), key).label })),
    scope: (key, q) => ({ place: { level: placeLevel(q.where), key } }),
    noFilter: 'Set the place with Where',
  },
  { id: 'placement', group: 'Network', label: 'Overhead or underground', keyOf: (t) => t.placement, values: fixed(['Overhead', 'Underground', 'Both']) },
  { id: 'area', group: 'Network', label: 'Urban, suburban or rural', keyOf: (t) => t.area, values: fixed(['Urban', 'Suburban', 'Rural']) },
  { id: 'cableType', group: 'Network', label: 'Feeder or junction cable', keyOf: (t) => (t.element ? elementKind(t.element) : 'No cable'), values: fixed(['Feeder', 'Junction', 'No cable']) },
  { id: 'restoreBand', group: 'Repair', label: 'Restoration time', keyOf: (t) => t.restoreBand, values: fixed(RESTORE_BANDS) },
  { id: 'action', group: 'Repair', label: 'Repair action', keyOf: (t) => t.action, values: fixed(ACTIONS.map(([v]) => v)) },
  { id: 'delay', group: 'Repair', label: 'Delay reason', keyOf: (t) => t.delay, values: fixed(DELAY_FAST.map(([v]) => v)) },
  { id: 'sa', group: 'Impact', label: 'Service affecting', keyOf: (t) => t.sa, values: fixed(SA.map(([v]) => v)) },
  { id: 'segment', group: 'Impact', label: 'Mass or Manage', keyOf: (t) => t.segment, values: fixed(SEGMENTS.map(([v]) => v)) },
  {
    id: 'rain',
    group: 'Weather',
    label: 'Rainy or dry',
    // The window is the query's: the hour of the fault, or its whole local day.
    keyOf: (t, q) => (q.rainWindow === 'hour' ? t.rainHour : wetOfDay(t.rain)),
    // Unknown weather is never a group of its own; its tickets are counted apart.
    values: (q) => (['rainy', 'dry'] as const).map((key) => ({ key, label: `${key === 'rainy' ? 'Rainy' : 'Dry'} ${q.rainWindow}` })),
    scope: (key) => ({ wet: key as 'rainy' | 'dry' }),
  },
  {
    id: 'rainAmount',
    group: 'Weather',
    label: 'Rain that day',
    keyOf: (t) => t.rain,
    values: () => RAIN_BANDS.filter((b) => b.id !== 'unknown').map((b) => ({ key: b.id, label: `${b.label} (${b.day})` })),
    scope: (key) => ({ bands: [key as RainBand] }),
  },
];
export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.id, f])) as Record<FieldId, Field>;

/**
 * Series a chart can tell apart: the design system has eight colours. A comparison with more values
 * is not refused: the top ones by tickets keep a colour each and the rest add up as "Other", so the
 * totals still match. Filtering the field picks other values.
 */
export const MAX_COMPARE = 8;
/** The key of the series that holds every value past the top ones. */
export const OTHER = 'other';
/** Up to this many series read as side-by-side bars; more are drawn as lines where the groups are in time order. */
export const BAR_SERIES = 5;

/* ---------- Query ---------- */

/** A field, or the same view at the place one level up. */
export type CompareBy = FieldId | 'baseline';
export type ChartKind = 'auto' | 'line' | 'bars';
/** Rain matched on the hour of the fault, or its local day. */
export type RainWindow = 'hour' | 'day';

export interface ExploreQuery {
  measure: Measure;
  groupBy: FieldId;
  compare: CompareBy | null;
  /** Years to compare when Compare is Year. Empty means every year in the period. */
  years: string[];
  chart: ChartKind;
  rainWindow: RainWindow;
  rank: PlaceLevel | null;
  where: Pick<HistoryFilters, 'state' | 'exchange' | 'cable' | 'cabinet'>;
  from: number;
  to: number;
  /** Values kept per field. A field that is not here keeps every value. */
  filters: Partial<Record<FieldId, string[]>>;
}

/** A click on a chart: narrows the other views until it is cleared. */
export interface ExploreSelection {
  /** A group of the main chart. */
  bar: string | null;
  /** A series of the main chart (a year, a value of the Compare field). */
  series: string | null;
  weekday: number | null;
  /** Start hour of a 3-hour block. */
  block: number | null;
  /** One hour of the day, 0 to 23. Set instead of a block, never with it. */
  hour: number | null;
}

export const NO_PICK: ExploreSelection = { bar: null, series: null, weekday: null, block: null, hour: null };
export const DEFAULT_EXPLORE: ExploreQuery = { measure: 'count', groupBy: 'month', compare: null, years: [], chart: 'auto', rainWindow: 'hour', rank: null, where: { state: null, exchange: null, cable: null, cabinet: null }, from: FIRST_MONTH, to: LAST_MONTH, filters: {} };

/** The history query with the same place and period, to reuse its pickers and counts. */
export const asHistory = (q: ExploreQuery): HistoryQuery => ({ ...DEFAULT_QUERY, measure: q.measure, rank: q.rank, filters: { ...DEFAULT_QUERY.filters, ...q.where, from: q.from, to: q.to } });
export const fromHistory = (q: ExploreQuery, f: HistoryFilters): ExploreQuery => ({ ...q, where: { state: f.state, exchange: f.exchange, cable: f.cable, cabinet: f.cabinet }, from: f.from, to: f.to });

/** Years that have a month in the period. */
export const yearsIn = (q: Pick<ExploreQuery, 'from' | 'to'>) => YEARS.filter((y) => (Number(y) - FIRST_YEAR) * 12 + 11 >= q.from && (Number(y) - FIRST_YEAR) * 12 <= q.to);

/** The values a field shows in a chart of this view. */
export function valuesOf(field: Field, q: ExploreQuery): FieldValue[] {
  return field.values(q, placeTickets(q));
}

export const compareLabel = (c: CompareBy) => (c === 'baseline' ? 'Baseline' : FIELD[c].label);
export const usesRain = (q: ExploreQuery) => q.groupBy === 'rain' || q.compare === 'rain' || !!q.filters.rain?.length;

/** Why the fault rate cannot be worked out for this view, or null. It needs monitored hours for every filter. */
export function rateBlocked(q: ExploreQuery): string | null {
  const noHours = (Object.keys(q.filters) as FieldId[]).find((id) => q.filters[id]?.length && !FIELD[id].scope);
  return noHours ? `Not with the ${FIELD[noHours].label.toLowerCase()} filter` : null;
}

/**
 * Why a field or choice cannot be used a way right now, or null when it can. Group by and Compare
 * cannot be the same field; Compare needs few values; the rate needs monitored hours.
 */
export function blocked(id: CompareBy, use: 'filter' | 'groupBy' | 'compare', q: ExploreQuery): string | null {
  if (id === 'baseline') {
    if (!q.where.state) return 'Pick a place first: the baseline is the place one level up';
    if (q.groupBy === 'location') return 'Grouped by location: each one has the same place above';
    return null;
  }
  const field = FIELD[id];
  const noRate = q.measure === 'rate' && !field.scope ? 'Assets are not counted by it, so there is no fault rate' : null;
  if (use === 'filter') return field.noFilter ?? null;
  if (use === 'groupBy') return noRate;
  if (q.groupBy === id) return 'Already used in Group by';
  if (id === 'quarter' && q.groupBy === 'month') return 'Each month is in one quarter, so there is nothing to compare';
  if (id === 'month') return 'Months run along the chart: Group by Month, then compare by another field';
  if (q.filters[id]?.length === 1) return 'Filtered to one value';
  return noRate;
}

/** Line is offered for groups in time order. */
export const lineable = (q: ExploreQuery) => q.groupBy === 'month' || q.groupBy === 'quarter' || q.groupBy === 'weekday' || q.groupBy === 'block';

/** The chart drawn: Auto picks a line for months and bars for the rest. */
export function resolvedChart(q: ExploreQuery): 'line' | 'bars' {
  if (!lineable(q)) return 'bars';
  if (q.chart !== 'auto') return q.chart;
  if (q.compare !== 'baseline' && seriesOf(q).length > BAR_SERIES) return 'line';
  return q.groupBy === 'month' && q.compare !== 'baseline' ? 'line' : 'bars';
}

/** The query with a change made valid again: a choice that no longer fits falls back to the default. */
export function settle(q: ExploreQuery): ExploreQuery {
  let next = q;
  if (next.measure === 'rate' && rateBlocked(next)) next = { ...next, measure: 'count' };
  if (blocked(next.groupBy, 'groupBy', next)) next = { ...next, groupBy: 'month' };
  if (next.compare && blocked(next.compare, 'compare', next)) next = { ...next, compare: null };
  if (next.compare !== 'year' && next.years.length) next = { ...next, years: [] };
  if (next.years.length) next = { ...next, years: next.years.filter((y) => yearsIn(next).includes(y)) };
  if (next.chart === 'line' && !lineable(next)) next = { ...next, chart: 'auto' };
  return next;
}

const FIELD_IDS = FIELDS.map((f) => f.id);
const MEASURE_IDS = MEASURES.map((m) => m.value);

/** Reads the Explorer view from the address. Unknown values fall back to the defaults. */
export function parseExplore(params: URLSearchParams, where: HistoryFilters): { query: ExploreQuery; selection: ExploreSelection } {
  const pickField = (v: string | null) => (FIELD_IDS.includes(v as FieldId) ? (v as FieldId) : null);
  const filters: ExploreQuery['filters'] = {};
  for (const field of FIELDS) {
    const raw = params.get(`f.${field.id}`);
    if (raw && !field.noFilter) filters[field.id] = raw.split('|').filter(Boolean);
  }
  const rank = params.get('rk') as PlaceLevel | null;
  const cmp = params.get('cmp');
  const chart = params.get('ch');
  const query = settle({
    measure: MEASURE_IDS.includes(params.get('m') as Measure) ? (params.get('m') as Measure) : 'count',
    groupBy: pickField(params.get('by')) ?? 'month',
    compare: cmp === 'baseline' ? 'baseline' : pickField(cmp),
    years: (params.get('yr') ?? '').split('|').filter((y) => YEARS.includes(y)),
    chart: chart === 'line' || chart === 'bars' ? chart : 'auto',
    rainWindow: params.get('rw') === 'day' ? 'day' : 'hour',
    rank: rank && PLACE_LEVELS.includes(rank) && rankChoices(where).includes(rank) ? rank : null,
    where: { state: where.state, exchange: where.exchange, cable: where.cable, cabinet: where.cabinet },
    from: where.from,
    to: where.to,
    filters,
  });
  const int = (v: string | null, max: number) => (v !== null && /^\d+$/.test(v) && Number(v) <= max ? Number(v) : null);
  const block = int(params.get('sh'), 23);
  return { query, selection: { bar: params.get('sb'), series: params.get('ss'), weekday: int(params.get('sw'), 6), block: block === null ? null : blockOf(block), hour: block === null ? int(params.get('st'), 23) : null } };
}

/** The address of an Explorer view; the place and period use the history keys. Defaults are left out. */
export function exploreParams(q: ExploreQuery, s: ExploreSelection, placeAndPeriod: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams(placeAndPeriod);
  if (q.measure !== 'count') out.set('m', q.measure);
  if (q.groupBy !== 'month') out.set('by', q.groupBy);
  if (q.compare) out.set('cmp', q.compare);
  if (q.years.length) out.set('yr', q.years.join('|'));
  if (q.chart !== 'auto') out.set('ch', q.chart);
  if (q.rainWindow !== 'hour') out.set('rw', q.rainWindow);
  for (const [id, values] of Object.entries(q.filters)) if (values?.length) out.set(`f.${id}`, values.join('|'));
  if (s.bar !== null) out.set('sb', s.bar);
  if (s.series !== null) out.set('ss', s.series);
  if (s.weekday !== null) out.set('sw', String(s.weekday));
  if (s.block !== null) out.set('sh', String(s.block));
  if (s.hour !== null) out.set('st', String(s.hour));
  return out;
}

/* ---------- Groups ---------- */

const MONTHS_OF_YEAR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
/** Months compared by year line up by calendar month, not by month of the data. */
const byCalendarMonth = (q: ExploreQuery) => q.groupBy === 'month' && q.compare === 'year';

/** The group of a ticket in the main chart. */
export function groupKeyOf(t: ExTicket, q: ExploreQuery): string {
  return byCalendarMonth(q) ? String(t.month % 12) : FIELD[q.groupBy].keyOf(t, q);
}

/** The groups of the main chart, in reading order, as kept by the filters. */
export function groupsOf(q: ExploreQuery): Array<FieldValue & { title: string; scope: ExScope }> {
  const field = FIELD[q.groupBy];
  if (byCalendarMonth(q)) {
    const seen = [...new Set(Array.from({ length: q.to - q.from + 1 }, (_, i) => (q.from + i) % 12))].sort((a, b) => a - b);
    return seen.map((m) => ({ key: String(m), label: MONTHS_OF_YEAR[m], title: MONTHS_OF_YEAR[m], scope: { monthOfYear: m } }));
  }
  const kept = q.filters[q.groupBy];
  return valuesOf(field, q)
    .filter((v) => !kept || kept.includes(v.key))
    .map((v) => ({ ...v, label: q.groupBy === 'block' ? hourLabel(Number(v.key)) : v.label, title: q.groupBy === 'month' ? monthName(Number(v.key)) : v.label, scope: field.scope?.(v.key, q) ?? {} }));
}

export interface SeriesDef {
  key: string;
  label: string;
  swatch: string;
  scope: ExScope;
}

export const SERIES_COLOURS = [
  'bg-primary',
  'bg-category-amber',
  'bg-category-teal',
  'bg-category-purple',
  'bg-category-red',
  'bg-category-green',
  'bg-category-orange',
  'bg-category-aqua',
] as const;

/** The side-by-side series of a field comparison (years limited to the ones picked). */
export function seriesOf(q: ExploreQuery): SeriesDef[] {
  if (!q.compare || q.compare === 'baseline') return [];
  const field = FIELD[q.compare];
  const kept = q.compare === 'year' ? (q.years.length ? q.years : null) : q.filters[q.compare];
  let values = valuesOf(field, q).filter((v) => !kept || kept.includes(v.key));
  const more = values.length > MAX_COMPARE;
  if (more) {
    // The top values by tickets in the view keep a colour; the rest become "Other".
    const counts = new Map<string, number>();
    for (const t of viewTickets(q)) counts.set(field.keyOf(t, q), (counts.get(field.keyOf(t, q)) ?? 0) + 1);
    values = [...values].sort((a, b) => (counts.get(b.key) ?? 0) - (counts.get(a.key) ?? 0)).slice(0, MAX_COMPARE - 1);
  }
  const defs: SeriesDef[] = values.map((v, i) => ({ key: v.key, label: v.label, swatch: SERIES_COLOURS[i], scope: field.scope?.(v.key, q) ?? {} }));
  if (more) defs.push({ key: OTHER, label: 'Other', swatch: 'bg-muted-foreground', scope: {} });
  return defs;
}

/** Whether a ticket belongs to a series; "Other" holds every value not named. */
function inSeries(t: ExTicket, q: ExploreQuery, key: string, series: readonly SeriesDef[]): boolean {
  const cmp = FIELD[q.compare as FieldId];
  const own = cmp.keyOf(t, q);
  return key === OTHER ? !series.some((c) => c.key !== OTHER && c.key === own) : own === key;
}

/** The value of one series inside a scope. "Other" takes the hours of the view less those of the named values. */
function seriesValue(list: readonly ExTicket[], q: ExploreQuery, scope: ExScope, c: SeriesDef, series: readonly SeriesDef[]): number | null {
  if (c.key !== OTHER) return valueFor(list, q, merge(scope, c.scope));
  if (q.measure !== 'rate') return measureOf(list, q.measure, null);
  const named = series.filter((x) => x.key !== OTHER).reduce((sum, x) => sum + hoursOf(q, merge(scope, x.scope)), 0);
  return measureOf(list, q.measure, Math.max(0, hoursOf(q, scope) - named));
}

/* ---------- Counting ---------- */

/** Tickets of the place and period alone. */
function placeTickets(q: ExploreQuery): ExTicket[] {
  explorerTickets();
  return filteredTickets(asHistory(q)).map((t) => byTicket.get(t)!);
}

/** Tickets of the view: place, period and every field filter. */
export function viewTickets(q: ExploreQuery): ExTicket[] {
  const active = (Object.entries(q.filters) as Array<[FieldId, string[]]>).filter(([, v]) => v.length);
  return placeTickets(q).filter((t) => active.every(([id, keep]) => keep.includes(FIELD[id].keyOf(t, q))));
}

/** Tickets narrowed by the chart picks, except the ones a view made itself. */
export function pickedTickets(q: ExploreQuery, s: ExploreSelection, skip: 'chart' | 'cell' | 'hour' | null = null): ExTicket[] {
  const cmp = q.compare && q.compare !== 'baseline' ? FIELD[q.compare] : null;
  const series = cmp && s.series !== null && skip !== 'chart' ? seriesOf(q) : [];
  return viewTickets(q).filter(
    (t) =>
      (skip === 'chart' || ((s.bar === null || groupKeyOf(t, q) === s.bar) && (s.series === null || !cmp || inSeries(t, q, s.series, series)))) &&
      (skip === 'cell' || ((s.weekday === null || t.weekday === s.weekday) && (skip === 'hour' || ((s.block === null || t.block === s.block) && (s.hour === null || t.hour === s.hour))))),
  );
}

/**
 * Monitored asset-hours of the view within a scope, for the rate. Wet and dry split the hours by the
 * rain window: whole days by the daily band, hours by the share of a rainy day's hours that are wet.
 */
export function hoursOf(q: ExploreQuery, scope: ExScope): number {
  if (scope.quarter !== undefined) {
    const { quarter, ...rest } = scope;
    return [0, 1, 2].reduce((sum, i) => sum + hoursOf(q, { ...rest, monthOfYear: (quarter - 1) * 3 + i }), 0);
  }
  const { wet: scoped, ...base } = scope;
  const kept = q.filters.rain;
  const wet = scoped ?? (kept?.length === 1 ? (kept[0] as 'rainy' | 'dry') : undefined);
  const amount = q.filters.rainAmount?.length ? (q.filters.rainAmount as RainBand[]) : null;
  const h = asHistory(q);
  const within = (bands: readonly RainBand[]) => exposureHours(h, { ...base, bands: bands.filter((b) => (!base.bands || base.bands.includes(b)) && (!amount || amount.includes(b))) });
  if (!wet) return amount || base.bands ? within(RAIN_BANDS.map((b) => b.id)) : exposureHours(h, base);
  if (q.rainWindow === 'day') return within(wet === 'rainy' ? RAINY_DAY : ['none']);
  const wetHours = within(RAINY_DAY) * WET_HOUR_SHARE;
  return wet === 'rainy' ? wetHours : within(['none']) + within(RAINY_DAY) - wetHours;
}

const ADDITIVE: readonly Measure[] = ['count', 'repeat', 'impact'];
const merge = (...scopes: ExScope[]): ExScope => Object.assign({}, ...scopes);
const valueFor = (list: readonly ExTicket[], q: ExploreQuery, scope: ExScope) => measureOf(list, q.measure, q.measure === 'rate' ? hoursOf(q, scope) : null);
const cellScope = (s: ExploreSelection): ExScope => ({ ...(s.weekday !== null ? { weekday: s.weekday } : {}), ...(s.block !== null ? { hours: [s.block, s.block + BLOCK_HOURS] as const } : s.hour !== null ? { hours: [s.hour, s.hour + 1] as const } : {}) });

export interface ExploreSeries {
  key: string;
  label: string;
  swatch: string;
  value: number | null;
  count: number;
}

/** One group of the main chart, shaped like `GroupRow` so the same charts draw it. */
export interface ExploreRow {
  key: string;
  label: string;
  title: string;
  value: number | null;
  count: number;
  sample: boolean;
  /** The last month of the data, which stops part way through it. */
  partial?: boolean;
  series: ExploreSeries[];
}

/** The main chart: one row per group, split into the Compare series when one is set. Skips its own picks. */
export function chartRows(q: ExploreQuery, s: ExploreSelection): ExploreRow[] {
  const tickets = pickedTickets(q, s, 'chart');
  const series = seriesOf(q);
  const cell = cellScope(s);
  const groups = new Map<string, ExTicket[]>();
  for (const t of tickets) {
    const key = groupKeyOf(t, q);
    const list = groups.get(key);
    if (list) list.push(t);
    else groups.set(key, [t]);
  }
  return groupsOf(q).map((g) => {
    const own = groups.get(g.key) ?? [];
    const scope = merge(cell, g.scope);
    return {
      key: g.key,
      label: g.label,
      title: g.title,
      count: own.length,
      sample: true,
      partial: q.groupBy === 'month' && !byCalendarMonth(q) && Number(g.key) > LAST_FULL_MONTH,
      value: valueFor(own, q, scope),
      series: series.map((c) => {
        const part = own.filter((t) => inSeries(t, q, c.key, series));
        // A month or quarter a year does not fully have has no value, not a low one: a count over part
        // of it would read as a drop. A median or a rate stays, as long as some of it is in the period.
        const months = q.compare !== 'year' ? null : byCalendarMonth(q) ? [Number(g.key)] : q.groupBy === 'quarter' ? quarterMonths(g.key) : null;
        const at = months?.map((m) => (Number(c.key) - FIRST_YEAR) * 12 + m) ?? [];
        const outside = (m: number) => m < q.from || m > q.to;
        const missing = months !== null && (at.every(outside) || (ADDITIVE.includes(q.measure) && at.some((m) => outside(m) || m > LAST_FULL_MONTH)));
        return { key: c.key, label: c.label, swatch: c.swatch, count: part.length, value: missing ? null : seriesValue(part, q, scope, c, series) };
      }),
    };
  });
}

/**
 * Compare with a baseline: each group beside the same group at the place one level up. Counts are
 * scaled to this view's total, so a bigger place does not look worse for being bigger; the label says so.
 */
export function baselineRows(q: ExploreQuery, s: ExploreSelection, rows: readonly ExploreRow[]): { rows: ExploreRow[]; label: string } | null {
  if (q.compare !== 'baseline' || blocked('baseline', 'compare', q)) return null;
  const upFilters = upOne(asHistory(q).filters);
  const up = fromHistory({ ...q, compare: null }, upFilters);
  const upRows = new Map(chartRows(up, s).map((r) => [r.key, r]));
  const additive = ADDITIVE.includes(q.measure);
  const here = rows.reduce((sum, r) => sum + (r.value ?? 0), 0);
  const there = [...upRows.values()].reduce((sum, r) => sum + (r.value ?? 0), 0);
  const scale = additive && there ? here / there : 1;
  const label = `${placeName(upFilters)}${additive ? ', scaled to this total' : ''}`;
  return {
    label,
    rows: rows.map((r) => {
      const base = upRows.get(r.key);
      return {
        ...r,
        series: [
          { key: 'here', label: 'This view', swatch: 'bg-primary', value: r.value, count: r.count },
          { key: 'base', label: `Baseline: ${label}`, swatch: 'bg-category-slate', value: base?.value == null ? null : base.value * scale, count: base?.count ?? 0 },
        ],
      };
    }),
  };
}

const quarterMonths = (key: string) => [0, 1, 2].map((i) => (Number(key.slice(1)) - 1) * 3 + i);

/**
 * Quarters add up every year of the period, so they can cover different lengths of time (the data
 * stops part way through a year). Full months per quarter when they differ, or null when they are equal.
 */
export function quarterCoverage(q: ExploreQuery): Array<{ quarter: string; months: number }> | null {
  if (q.groupBy !== 'quarter' && q.compare !== 'quarter') return null;
  if (q.compare === 'year') return null;
  const rows = ['Q1', 'Q2', 'Q3', 'Q4'].map((quarter) => {
    const own = quarterMonths(quarter);
    let months = 0;
    for (let m = q.from; m <= Math.min(q.to, LAST_FULL_MONTH); m++) if (own.includes(m % 12)) months++;
    return { quarter, months };
  });
  return rows.every((r) => r.months === rows[0].months) ? null : rows;
}

/** Tickets of the view whose weather is unknown in the rain window, kept out of rain groups. */
export const unknownRain = (q: ExploreQuery, s: ExploreSelection) => (usesRain(q) ? pickedTickets({ ...q, filters: { ...q.filters, rain: [] } }, s).filter((t) => FIELD.rain.keyOf(t, q) === 'unknown').length : 0);

/** Weekday by 3-hour block, by the measure (the rate counts instead: it needs hourly coverage). Skips its own pick. */
export function exploreHeatmap(q: ExploreQuery, s: ExploreSelection) {
  const tickets = pickedTickets(q, s, 'cell');
  const measure: Measure = q.measure === 'rate' ? 'count' : q.measure;
  const blocks = 24 / BLOCK_HOURS;
  const buckets = Array.from({ length: 7 }, () => Array.from({ length: blocks }, () => [] as ExTicket[]));
  for (const t of tickets) buckets[t.weekday][t.block / BLOCK_HOURS].push(t);
  const value = (list: ExTicket[]) => measureOf(list, measure) ?? 0;
  return {
    measure,
    cells: buckets.map((row) => row.map((cell) => (measure === 'restore' && cell.length < 5 ? 0 : value(cell)))),
    counts: buckets.map((row) => row.map((cell) => cell.length)),
    rowTotals: buckets.map((row) => value(row.flat())),
    colTotals: Array.from({ length: blocks }, (_, b) => value(buckets.map((row) => row[b]).flat())),
    total: value(tickets),
  };
}

/**
 * Every hour of the day by the measure (the rate counts instead, as in the heatmap), for the picked day
 * of the week or all of them. Its own hour or block pick is skipped, so every hour stays readable.
 * A median of fewer than HEAT_MIN_TICKETS tickets is null. `top` is the hour with the highest value.
 */
export function exploreHours(q: ExploreQuery, s: ExploreSelection) {
  const tickets = pickedTickets(q, s, 'hour');
  const measure: Measure = q.measure === 'rate' ? 'count' : q.measure;
  const value = (list: ExTicket[]) => (measure === 'restore' && list.length < HEAT_MIN_TICKETS ? null : (measureOf(list, measure) ?? 0));
  const hours = Array.from({ length: 24 }, (_, hour) => {
    const own = tickets.filter((t) => t.hour === hour);
    return { hour, value: value(own), count: own.length };
  });
  const top = hours.reduce((best, item) => ((item.value ?? 0) > (best.value ?? 0) ? item : best));
  return {
    measure,
    hours,
    parts: DAY_PARTS.map((part) => {
      const own = tickets.filter((t) => t.hour >= part.from && t.hour < part.to);
      return { ...part, value: value(own), count: own.length };
    }),
    top: top.value ? top.hour : null,
    total: value(tickets),
    count: tickets.length,
  };
}

/** "Tue, 09:00 to 09:59", for the chips and titles that name a picked time. */
export function timePickLabel({ weekday, block, hour }: Pick<ExploreSelection, 'weekday' | 'block' | 'hour'>): string | null {
  const parts = [weekday === null ? null : WEEKDAY_NAMES[weekday], hour !== null ? hourRange(hour) : block !== null ? blockLabel(block) : null].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

/** Every ticket of the view and its picks, newest first. */
export const exploreTickets = (q: ExploreQuery, s: ExploreSelection): ExTicket[] => pickedTickets(q, s).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.hour - a.hour));

/** The ranked table of the view and every pick. */
export function exploreRanked(q: ExploreQuery, s: ExploreSelection, level: PlaceLevel): RankRow[] {
  return rankTickets(pickedTickets(q, s), level, q.measure, (key) => hoursOf(q, { place: { level, key } }));
}

/** Ticket records of one ranked row, newest first. */
export function exploreRecords(q: ExploreQuery, s: ExploreSelection, level: PlaceLevel, key: string): HistoryTicket[] {
  return pickedTickets(q, s)
    .filter((t) => placeKeyOf(t, level) === key)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.hour - a.hour));
}

/* ---------- Findings ---------- */

export interface ExploreFinding {
  id: string;
  /** The measure it is about. */
  measure: Measure;
  /** What stands out, in one plain sentence. */
  sentence: string;
  /** What Show in charts will set, shown before it changes anything. */
  changes: string[];
  apply: ExploreQuery;
  /** Times the comparison, used to rank findings. */
  ratio: number;
  /** The measure and field it is about, as tags. */
  measureLabel: string;
  fieldLabel: string;
  /** The group that stands out and what it is compared with, as numbers for bars and as text. */
  group: { label: string; value: number; text: string };
  other: { label: string; value: number; text: string };
  /** What the figures are, such as "median restore". */
  noun: string;
  /** The tickets behind it, and where it held over time, in words. */
  basis: string;
}

export interface FindingResult {
  /** found: a pattern; none: enough tickets, nothing passes; few: too few to say; empty: no tickets. */
  state: 'found' | 'none' | 'few' | 'empty';
  count: number;
  top: ExploreFinding | null;
  others: ExploreFinding[];
  /** Differences big enough that did not hold in every part of the period, so none is shown. */
  unconfirmed: number;
}

/**
 * When a pattern warrants a finding (docs/threats/history_finding_rules.md). The joint review tunes these.
 * - ratio: the group must be at least this many times what it is compared with.
 * - min: tickets the group and what it is compared with each need.
 * - shown: findings listed per measure under All findings.
 * - share: part of the DPs the concentration finding follows.
 */
export const FINDING_CFG = { ratio: 1.3, min: 30, shown: 3, share: 0.1 } as const;
export const FINDING_MIN = FINDING_CFG.min;
export const FINDING_RATIO = FINDING_CFG.ratio;

/** Check 1: conditions an engineer can act on. Never what happened in the repair (action, delay, service affecting, segment). */
export const FINDING_SUBJECTS: readonly FieldId[] = ['location', 'placement', 'area', 'cableType', 'weekday', 'block', 'rain'];
/** Fields whose values are the same length of time, so a count compares fairly. */
const EQUAL_TIME: readonly FieldId[] = ['weekday', 'block'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const n = (v: number) => v.toLocaleString('en-US');
const times = (r: number) => (Math.abs(r - 2) < 0.05 ? 'twice' : `${r.toFixed(1)} times`);
const lower = (label: string) => label.charAt(0).toLowerCase() + label.slice(1);
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Where or when the faults of one value are, for a sentence: "in Sabah", "on overhead cable", "from 09:00 to 11:59". */
function whereOf(id: FieldId, v: FieldValue): string {
  switch (id) {
    case 'location': return `in ${v.label}`;
    case 'placement': return v.key === 'Both' ? 'on both overhead and underground cable' : `on ${lower(v.label)} cable`;
    case 'area': return `in ${lower(v.label)} areas`;
    case 'cableType': return v.key === 'No cable' ? 'with no cable' : `on ${lower(v.label)} cables`;
    case 'weekday': return `on ${DAY_NAMES[Number(v.key)]}`;
    case 'block': return `from ${v.label}`;
    case 'rain': return `in ${lower(v.label)}s`;
    default: return `with ${v.label}`;
  }
}

/** Check 5: the parts of the period a finding must hold in. Each year, or each half of a one-year period; none for one month. */
function periodParts(q: ExploreQuery): Array<{ q: ExploreQuery; label: string }> {
  const first = FIRST_YEAR + Math.floor(q.from / 12);
  const last = FIRST_YEAR + Math.floor(q.to / 12);
  if (last > first) {
    const parts = [];
    for (let y = first; y <= last; y++) parts.push({ q: { ...q, from: Math.max(q.from, (y - FIRST_YEAR) * 12), to: Math.min(q.to, (y - FIRST_YEAR) * 12 + 11) }, label: String(y) });
    return parts;
  }
  if (q.to === q.from) return [];
  const mid = Math.floor((q.from + q.to) / 2);
  return [
    { q: { ...q, to: mid }, label: 'the first half' },
    { q: { ...q, from: mid + 1 }, label: 'the second half' },
  ];
}
const heldIn = (parts: ReadonlyArray<{ label: string }>) => (parts.length > 2 ? `Held in each year: ${parts.map((x) => x.label).join(', ')}` : parts[0].label.startsWith('the') ? 'Held in both halves of the period' : `Held in ${parts[0].label} and ${parts[1].label}`);

type Pair = { group: number; other: number; groupCount: number; otherCount: number };

/** The whole-list figure of each measure, worked out once per list of tickets. */
const listFigures = new WeakMap<readonly ExTicket[], Partial<Record<Measure, number>>>();
function figureOf(list: readonly ExTicket[], measure: 'restore' | 'repeat' | 'impact'): number {
  let cached = listFigures.get(list);
  if (!cached) listFigures.set(list, (cached = {}));
  if (cached[measure] === undefined) {
    cached[measure] =
      measure === 'restore' ? median(list.map((t) => t.restoreHours)) : measure === 'repeat' ? list.filter((t) => t.repeat).length / list.length : list.reduce((x, t) => x + t.services, 0) / list.length;
  }
  return cached[measure]!;
}

/**
 * Check 2: compare a value with a measure that allows for size, or null when the measure cannot.
 * Rate: faults per asset-hour against the view. Restoration time: medians. Repeat faults: share of repeats.
 * Customer impact: services cut per fault. Fault count: only for values of equal time, against the average value.
 */
function comparePair(id: FieldId, key: string, q: ExploreQuery, tickets: readonly ExTicket[], own: readonly ExTicket[], valueCount: number): Pair | null {
  const field = FIELD[id];
  if (!own.length) return { group: 0, other: 0, groupCount: 0, otherCount: tickets.length };
  switch (q.measure) {
    case 'restore':
    case 'repeat':
    case 'impact':
      return { group: figureOf(own, q.measure), other: figureOf(tickets, q.measure), groupCount: own.length, otherCount: tickets.length };
    case 'rate': {
      if (!field.scope || rateBlocked(q)) return null;
      const hOwn = hoursOf(q, field.scope(key, q));
      const hAll = hoursOf(q, {});
      if (!hOwn || !hAll) return null;
      return { group: (own.length / hOwn) * 100_000, other: (tickets.length / hAll) * 100_000, groupCount: own.length, otherCount: tickets.length };
    }
    case 'count':
      if (!EQUAL_TIME.includes(id)) return null;
      return { group: own.length, other: tickets.length / valueCount, groupCount: own.length, otherCount: tickets.length };
  }
}

/** The sentence, figures and words of one measure. */
function phrase(id: FieldId, v: FieldValue, q: ExploreQuery, ratio: number) {
  const w = whereOf(id, v);
  const x = times(ratio);
  switch (q.measure) {
    case 'restore': return { sentence: `Faults ${w} take ${x} as long to restore as all faults.`, noun: 'median restore', text: (y: number) => `${y.toFixed(1)} h`, other: 'All faults' };
    case 'repeat': return { sentence: `Faults ${w} repeat ${x} as often as all faults.`, noun: 'repeat share', text: pct, other: 'All faults' };
    case 'impact': return { sentence: `Faults ${w} cut ${x} as many services each as all faults.`, noun: 'services cut per fault', text: (y: number) => y.toFixed(1), other: 'All faults' };
    case 'rate': return { sentence: `The fault rate ${w} is ${x} the rate of the whole view.`, noun: 'faults per 100,000 asset-hours', text: (y: number) => y.toFixed(1), other: 'Whole view' };
    case 'count': {
      const unit = id === 'block' ? '3-hour block' : 'day of the week';
      return { sentence: `There are ${x} as many faults ${w} as in an average ${unit}.`, noun: 'faults', text: (y: number) => n(Math.round(y)), other: `Average ${unit}` };
    }
  }
}

/**
 * Concentration on fault count (check 2 for counts): do the same few DPs keep failing? The tenth of DPs with
 * the most faults in the first part must hold this many times their share of the faults in every later part.
 */
function concentration(q: ExploreQuery, tickets: readonly ExTicket[], parts: ReturnType<typeof periodParts>): ExploreFinding | 'unconfirmed' | null {
  if (parts.length < 2 || !rankChoices(asHistory(q).filters).includes('dp')) return null;
  const dps = new Set(tickets.flatMap((t) => (t.dp ? [t.dp] : [])));
  const first = viewTickets(parts[0].q);
  const counts = new Map<string, number>();
  for (const t of first) if (t.dp) counts.set(t.dp, (counts.get(t.dp) ?? 0) + 1);
  const k = Math.max(1, Math.round(dps.size * FINDING_CFG.share));
  const top = new Set([...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([dp]) => dp));
  const fair = top.size / dps.size;
  const later = parts.slice(1).map((p) => viewTickets(p.q).filter((t) => t.dp));
  const laterAll = later.flat();
  const own = laterAll.filter((t) => top.has(t.dp!)).length;
  if (top.size === 0 || own < FINDING_CFG.min || laterAll.length - own < FINDING_CFG.min) return null;
  const share = own / laterAll.length;
  const ratio = share / fair;
  if (ratio < FINDING_CFG.ratio) return null;
  if (!later.every((list) => list.length && list.filter((t) => top.has(t.dp!)).length / list.length > fair)) return 'unconfirmed';
  const after = parts.slice(1).map((p) => p.label).join(' and ');
  return {
    id: 'count-dp',
    measure: 'count',
    sentence: `The same few DPs keep failing: the ${n(top.size)} with the most faults in ${parts[0].label} had ${pct(share)} of the faults in ${after}.`,
    changes: ['Ranked table: by DP'],
    apply: { ...q, rank: 'dp' },
    ratio,
    measureLabel: 'Fault count',
    fieldLabel: 'DP',
    group: { label: `Those ${n(top.size)} DPs`, value: share, text: pct(share) },
    other: { label: 'Their share of DPs', value: fair, text: pct(fair) },
    noun: `share of faults in ${after}`,
    basis: `${n(top.size)} of ${n(dps.size)} DPs with faults; ${n(own)} of ${n(laterAll.length)} faults in ${after}`,
  };
}

/**
 * The findings of a view, by the rules in docs/threats/history_finding_rules.md. A pattern is shown only when it
 * (1) is about a condition an engineer can act on, (2) uses a measure that allows for size, (3) is at least
 * FINDING_CFG.ratio times what it is compared with, (4) has FINDING_CFG.min tickets on each side, (5) holds in
 * each year, or each half of a one-year period, and (6) is not a field the view is already narrowed to or split by.
 * Only differences for the worse count. The biggest difference is shown; the rest are under All findings.
 */
export function exploreFindings(q: ExploreQuery): FindingResult {
  const tickets = viewTickets(q);
  if (!tickets.length) return { state: 'empty', count: 0, top: null, others: [], unconfirmed: 0 };
  if (tickets.length < FINDING_CFG.min * 2) return { state: 'few', count: tickets.length, top: null, others: [], unconfirmed: 0 };
  const parts = periodParts(q);
  const partTickets = parts.map((p) => viewTickets(p.q));
  // Check 6: not what the view is already narrowed to or split by. Each field's tickets are grouped once.
  const subjects = FINDING_SUBJECTS.filter((id) => !(q.filters[id]?.length === 1 || q.groupBy === id || q.compare === id)).map((id) => {
    const field = FIELD[id];
    const group = (list: readonly ExTicket[]) => {
      const map = new Map<string, ExTicket[]>();
      for (const t of list) {
        const key = field.keyOf(t, q);
        const at = map.get(key);
        if (at) at.push(t);
        else map.set(key, [t]);
      }
      return map;
    };
    return { id, field, values: valuesOf(field, q), all: group(tickets), parts: partTickets.map(group) };
  });
  const found: ExploreFinding[] = [];
  let unconfirmed = 0;
  // Every measure, not only the one on the chart: a finding is worth seeing whatever the chart shows.
  for (const { value: measure, label } of MEASURES) {
    const mq: ExploreQuery = { ...q, measure };
    const own: ExploreFinding[] = [];
    // The changes Show in charts makes, measure first when it is not the one on the chart.
    const changes = (field: string) => [...(measure !== q.measure ? [`Measure: ${label}`] : []), field, ...(q.compare ? ['Compare: none'] : [])];
    // A count of days or blocks says what their rate says, so the rate is kept when it can be had.
    for (const { id, field, values, all, parts: grouped } of measure === 'count' && !rateBlocked(q) ? [] : subjects) {
      for (const v of values) {
        const pair = comparePair(id, v.key, mq, tickets, all.get(v.key) ?? [], values.length);
        if (!pair || !pair.other) continue;
        const ratio = pair.group / pair.other;
        if (ratio < FINDING_CFG.ratio || pair.groupCount < FINDING_CFG.min || pair.otherCount - pair.groupCount < FINDING_CFG.min) continue;
        const held = parts.length > 0 && parts.every((p, i) => {
          const part = comparePair(id, v.key, { ...p.q, measure }, partTickets[i], grouped[i].get(v.key) ?? [], values.length);
          return part !== null && part.groupCount > 0 && part.other > 0 && part.group > part.other;
        });
        if (!held) {
          unconfirmed++;
          continue;
        }
        const words = phrase(id, v, mq, ratio);
        own.push({
          id: `${measure}-${id}-${v.key}`,
          measure,
          sentence: words.sentence,
          changes: changes(`Group by: ${field.label}`),
          apply: settle({ ...q, measure, groupBy: id, compare: null, chart: 'auto' }),
          ratio,
          measureLabel: label,
          fieldLabel: field.label,
          group: { label: v.label, value: pair.group, text: words.text(pair.group) },
          other: { label: words.other, value: pair.other, text: words.text(pair.other) },
          noun: words.noun,
          basis: `${n(pair.groupCount)} of ${n(pair.otherCount)} tickets. ${heldIn(parts)}`,
        });
      }
    }
    if (measure === 'count') {
      const dp = concentration(mq, tickets, parts);
      if (dp === 'unconfirmed') unconfirmed++;
      else if (dp) own.push({ ...dp, changes: changes('Ranked table: by DP') });
    }
    found.push(...own.sort((x, y) => y.ratio - x.ratio).slice(0, FINDING_CFG.shown));
  }
  // The bar shows the biggest difference of all; the panel lists every measure's findings.
  const top = found.reduce<ExploreFinding | null>((best, f) => (!best || f.ratio > best.ratio ? f : best), null);
  return { state: top ? 'found' : 'none', count: tickets.length, top, others: found.filter((f) => f !== top), unconfirmed };
}
