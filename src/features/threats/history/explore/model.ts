/**
 * The Explorer variation of History and patterns: one list of fields, each usable three ways (filter,
 * show by, compare), with one rule: a field used one way is not offered the other ways, and the menu
 * says why. Counts come from the workspace tickets, so every view agrees with the workspace. The
 * repair and impact fields are dealt from TM's value lists until the real files are imported. Pure,
 * reached by tests.
 */
import { mulberry32 } from '../../../../data/eventSeed.ts';
import { elementKind, median } from '../summary.ts';
import { exposureHours, filteredTickets, measureOf, placeDomain, placeKeyOf, rankTickets, workspaceTickets, type RankRow, type Scope, type WsTicket } from '../workspace/aggregate.ts';
import {
  BLOCK_HOURS,
  blockLabel,
  blockOf,
  DEFAULT_QUERY,
  FIRST_MONTH,
  LAST_MONTH,
  MEASURES,
  monthName,
  monthShort,
  PLACE_LEVELS,
  placeLevel,
  rankChoices,
  WEEKDAY_NAMES,
  type HistoryFilters,
  type HistoryQuery,
  type Measure,
  type PlaceLevel,
} from '../workspace/query.ts';
import { FIRST_YEAR, YEARS } from '../workspace/range.ts';
import { RAIN_BANDS, type RainBand } from '../workspace/weather.ts';

/* ---------- Tickets with every field ---------- */

export interface ExTicket extends WsTicket {
  block: number;
  restoreBand: string;
  action: string;
  delay: string;
  contractor: string;
  sa: string;
  segment: string;
}

/** Shares of TM's 2025 and 2026 files, for the fields dealt until the import. */
const ACTIONS: ReadonlyArray<readonly [string, number]> = [['Re-splice', 72], ['Pull and splice', 22], ['Transfer core', 6]];
const SA: ReadonlyArray<readonly [string, number]> = [['Service affecting', 90], ['Not service affecting', 10]];
const SEGMENTS: ReadonlyArray<readonly [string, number]> = [['Mass', 83], ['Manage', 11], ['Mix', 2], ['Not recorded', 4]];
/** Delay reasons lean on how long the repair took, as they do in TM's files. */
const DELAY_FAST: ReadonlyArray<readonly [string, number]> = [['No delay', 80], ['Severe damage', 10], ['Another fault first', 5], ['Safety issue', 3], ['Other', 2]];
const DELAY_SLOW: ReadonlyArray<readonly [string, number]> = [['No delay', 15], ['Severe damage', 35], ['Another fault first', 22], ['Safety issue', 18], ['Other', 10]];
/** Contractors per state: TM gives each region its own few. */
const CONTRACTORS_PER_STATE = 3;

const dealt = (list: ReadonlyArray<readonly [string, number]>, r: number) => {
  let left = r * list.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, w] of list) if ((left -= w) < 0) return value;
  return list[list.length - 1][0];
};

export const RESTORE_BANDS = ['Under 4 h', '4 to 8 h', '8 to 24 h', 'Over 24 h'] as const;
const restoreBandOf = (hours: number) => (hours < 4 ? RESTORE_BANDS[0] : hours < 8 ? RESTORE_BANDS[1] : hours < 24 ? RESTORE_BANDS[2] : RESTORE_BANDS[3]);

let exTickets: ExTicket[] | null = null;
const byTicket = new WeakMap<WsTicket, ExTicket>();

/** The workspace tickets with the Explorer fields. Same records on every load. */
export function explorerTickets(): readonly ExTicket[] {
  if (exTickets) return exTickets;
  const rand = mulberry32(20261224);
  const states = [...new Set(workspaceTickets().map((t) => t.stateId))].sort();
  exTickets = workspaceTickets().map((t) => {
    const ex: ExTicket = {
      ...t,
      block: blockOf(t.hour),
      restoreBand: restoreBandOf(t.restoreHours),
      action: dealt(ACTIONS, rand()),
      delay: dealt(t.restoreHours > 8 ? DELAY_SLOW : DELAY_FAST, rand()),
      contractor: `Contractor ${String(states.indexOf(t.stateId) * CONTRACTORS_PER_STATE + 1 + Math.floor(rand() ** 1.4 * CONTRACTORS_PER_STATE)).padStart(2, '0')}`,
      sa: dealt(SA, rand()),
      segment: dealt(SEGMENTS, rand()),
    };
    byTicket.set(t, ex);
    return ex;
  });
  return exTickets;
}

/* ---------- Fields ---------- */

export type FieldId = 'month' | 'weekday' | 'block' | 'year' | 'location' | 'placement' | 'area' | 'cableType' | 'restoreBand' | 'action' | 'delay' | 'contractor' | 'sa' | 'segment' | 'rain';
export type FieldGroup = 'Time' | 'Place' | 'Network' | 'Repair' | 'Impact' | 'Weather';
export const FIELD_GROUPS: readonly FieldGroup[] = ['Time', 'Place', 'Network', 'Repair', 'Impact', 'Weather'];

export interface FieldValue {
  key: string;
  label: string;
}

export interface Field {
  id: FieldId;
  group: FieldGroup;
  label: string;
  /** The key of a ticket under this field. */
  keyOf: (t: ExTicket, q: ExploreQuery) => string;
  /** Every value, in reading order. Some depend on the view (months of the period, places of the level, contractors seen). */
  values: (q: ExploreQuery, tickets: readonly ExTicket[]) => FieldValue[];
  /** Where the rate can be worked out: the monitored hours of one value. */
  scope?: (key: string, q: ExploreQuery) => Scope;
  /** Not offered as a filter (time and place have their own pickers). */
  noFilter?: string;
}

const fixed = (list: readonly string[]) => () => list.map((v) => ({ key: v, label: v }));
const seen = (keyOf: (t: ExTicket) => string) => (_q: ExploreQuery, tickets: readonly ExTicket[]) => [...new Set(tickets.map(keyOf))].sort().map((v) => ({ key: v, label: v }));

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
    keyOf: (t) => t.date.slice(0, 4),
    values: (q) => YEARS.filter((y) => (Number(y) - FIRST_YEAR) * 12 + 11 >= q.from && (Number(y) - FIRST_YEAR) * 12 <= q.to).map((y) => ({ key: y, label: y })),
    scope: (key) => ({ year: key }),
    noFilter: 'Set the year with the period',
  },
  {
    id: 'location',
    group: 'Place',
    label: 'Location',
    keyOf: (t, q) => placeKeyOf(t, placeLevel(q.where)),
    values: (q, tickets) => [...new Set(tickets.map((t) => placeKeyOf(t, placeLevel(q.where))))].sort().map((key) => ({ key, label: placeDomain(placeLevel(q.where), key).label })),
    scope: (key, q) => ({ place: { level: placeLevel(q.where), key } }),
    noFilter: 'Set the place with the location',
  },
  { id: 'placement', group: 'Network', label: 'Overhead or underground', keyOf: (t) => t.placement, values: fixed(['Overhead', 'Underground', 'Both']) },
  { id: 'area', group: 'Network', label: 'Urban, suburban or rural', keyOf: (t) => t.area, values: fixed(['Urban', 'Suburban', 'Rural']) },
  { id: 'cableType', group: 'Network', label: 'Feeder or junction cable', keyOf: (t) => (t.element ? elementKind(t.element) : 'No cable'), values: fixed(['Feeder', 'Junction', 'No cable']) },
  { id: 'restoreBand', group: 'Repair', label: 'Restoration time', keyOf: (t) => t.restoreBand, values: fixed(RESTORE_BANDS) },
  { id: 'action', group: 'Repair', label: 'Repair action', keyOf: (t) => t.action, values: fixed(ACTIONS.map(([v]) => v)) },
  { id: 'delay', group: 'Repair', label: 'Delay reason', keyOf: (t) => t.delay, values: fixed(DELAY_FAST.map(([v]) => v)) },
  { id: 'contractor', group: 'Repair', label: 'Contractor', keyOf: (t) => t.contractor, values: seen((t) => t.contractor) },
  { id: 'sa', group: 'Impact', label: 'Service affecting', keyOf: (t) => t.sa, values: fixed(SA.map(([v]) => v)) },
  { id: 'segment', group: 'Impact', label: 'Mass or Manage', keyOf: (t) => t.segment, values: fixed(SEGMENTS.map(([v]) => v)) },
  {
    id: 'rain',
    group: 'Weather',
    label: 'Rain that day',
    keyOf: (t) => t.rain,
    // Unknown rain is never a group of its own; its tickets are counted apart.
    values: () => RAIN_BANDS.filter((b) => b.id !== 'unknown').map((b) => ({ key: b.id, label: b.label })),
    scope: (key) => ({ bands: [key as RainBand] }),
  },
];
export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.id, f])) as Record<FieldId, Field>;

/** More series than this cannot be read side by side. */
export const MAX_COMPARE = 5;

/* ---------- Query ---------- */

export interface ExploreQuery {
  measure: Measure;
  showBy: FieldId;
  compare: FieldId | null;
  rank: PlaceLevel | null;
  where: Pick<HistoryFilters, 'state' | 'exchange' | 'cable' | 'cabinet'>;
  from: number;
  to: number;
  /** Values kept per field. A field that is not here keeps every value. */
  filters: Partial<Record<FieldId, string[]>>;
}

/** A click on a chart: narrows the other views until it is cleared. */
export interface ExploreSelection {
  /** A value of the Show by field. */
  bar: string | null;
  weekday: number | null;
  /** Start hour of a 3-hour block. */
  block: number | null;
}

export const NO_PICK: ExploreSelection = { bar: null, weekday: null, block: null };
export const DEFAULT_EXPLORE: ExploreQuery = { measure: 'count', showBy: 'month', compare: null, rank: null, where: { state: null, exchange: null, cable: null, cabinet: null }, from: FIRST_MONTH, to: LAST_MONTH, filters: {} };

/** The workspace query with the same place and period, to reuse its pickers and counts. */
export const asHistory = (q: ExploreQuery): HistoryQuery => ({ ...DEFAULT_QUERY, measure: q.measure, rank: q.rank, filters: { ...DEFAULT_QUERY.filters, ...q.where, from: q.from, to: q.to } });
export const fromHistory = (q: ExploreQuery, f: HistoryFilters): ExploreQuery => ({ ...q, where: { state: f.state, exchange: f.exchange, cable: f.cable, cabinet: f.cabinet }, from: f.from, to: f.to });

/** The values a field shows in a chart of this view. */
export function valuesOf(field: Field, q: ExploreQuery): FieldValue[] {
  return field.values(q, placeTickets(q));
}

/**
 * The one rule: why a field cannot be used a way right now, or null when it can. A field already
 * used one way is not offered another; Compare needs few values; the rate needs monitored hours.
 */
export function blocked(id: FieldId, use: 'filter' | 'showBy' | 'compare', q: ExploreQuery): string | null {
  const field = FIELD[id];
  const kept = q.filters[id];
  if (use === 'filter') {
    if (field.noFilter) return field.noFilter;
    if (q.compare === id) return 'Already compared';
    return null;
  }
  if (use === 'showBy') {
    if (q.compare === id) return 'Already compared';
    if (kept?.length === 1) return `Filtered to one value`;
    if (q.measure === 'rate' && !field.scope) return 'No monitored hours are kept for it, so no rate';
    return null;
  }
  if (q.showBy === id) return 'Already the chart’s columns';
  if (kept?.length === 1) return 'Filtered to one value';
  if ((kept?.length ?? valuesOf(field, q).length) > MAX_COMPARE) return `More than ${MAX_COMPARE} values, too many side by side`;
  if (q.measure === 'rate' && !field.scope) return 'No monitored hours are kept for it, so no rate';
  return null;
}

/** The query with a change that can leave a field used twice made valid again. */
export function settle(q: ExploreQuery): ExploreQuery {
  let next = q;
  if (next.compare && blocked(next.compare, 'compare', next)) next = { ...next, compare: null };
  if (blocked(next.showBy, 'showBy', next)) next = { ...next, showBy: 'month' };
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
  const query = settle({
    measure: MEASURE_IDS.includes(params.get('m') as Measure) ? (params.get('m') as Measure) : 'count',
    showBy: pickField(params.get('by')) ?? 'month',
    compare: pickField(params.get('cmp')),
    rank: rank && PLACE_LEVELS.includes(rank) && rankChoices(where).includes(rank) ? rank : null,
    where: { state: where.state, exchange: where.exchange, cable: where.cable, cabinet: where.cabinet },
    from: where.from,
    to: where.to,
    filters,
  });
  const int = (v: string | null, max: number) => (v !== null && /^\d+$/.test(v) && Number(v) <= max ? Number(v) : null);
  const block = int(params.get('sh'), 23);
  return { query, selection: { bar: params.get('sb'), weekday: int(params.get('sw'), 6), block: block === null ? null : blockOf(block) } };
}

/** The address of an Explorer view; the place and period use the workspace keys. Defaults are left out. */
export function exploreParams(q: ExploreQuery, s: ExploreSelection, placeAndPeriod: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams(placeAndPeriod);
  if (q.measure !== 'count') out.set('m', q.measure);
  if (q.showBy !== 'month') out.set('by', q.showBy);
  if (q.compare) out.set('cmp', q.compare);
  for (const [id, values] of Object.entries(q.filters)) if (values?.length) out.set(`f.${id}`, values.join('|'));
  if (s.bar !== null) out.set('sb', s.bar);
  if (s.weekday !== null) out.set('sw', String(s.weekday));
  if (s.block !== null) out.set('sh', String(s.block));
  return out;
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

/** Tickets narrowed by the chart picks, except the one a view made itself. */
export function pickedTickets(q: ExploreQuery, s: ExploreSelection, skip: 'bar' | 'cell' | null = null): ExTicket[] {
  const show = FIELD[q.showBy];
  return viewTickets(q).filter((t) => (skip === 'bar' || s.bar === null || show.keyOf(t, q) === s.bar) && (skip === 'cell' || ((s.weekday === null || t.weekday === s.weekday) && (s.block === null || t.block === s.block))));
}

/** Monitored hours of the view, limited to some scopes, for the rate. */
const hoursOf = (q: ExploreQuery, scope: Scope) => exposureHours(asHistory(q), scope);
const merge = (a: Scope, b: Scope): Scope => ({ ...a, ...b });

export interface ExploreSeries {
  key: string;
  label: string;
  swatch: string;
  value: number | null;
  count: number;
}

/** One column of the main chart, shaped like the workspace chart rows so the same charts draw it. */
export interface ExploreRow {
  key: string;
  label: string;
  title: string;
  value: number | null;
  count: number;
  sample: boolean;
  series: ExploreSeries[];
}

export const SERIES_SWATCHES = ['bg-primary', 'bg-category-amber', 'bg-category-teal', 'bg-category-purple', 'bg-category-red'] as const;

const valueFor = (list: readonly ExTicket[], q: ExploreQuery, scope: Scope) => measureOf(list, q.measure, q.measure === 'rate' ? hoursOf(q, scope) : null);

/** The main chart: one column per value of Show by, split by Compare when one is set. Skips its own pick. */
export function chartRows(q: ExploreQuery, s: ExploreSelection): ExploreRow[] {
  const tickets = pickedTickets(q, s, 'bar');
  const show = FIELD[q.showBy];
  const cmp = q.compare ? FIELD[q.compare] : null;
  const cellScope: Scope = { ...(s.weekday !== null ? { weekday: s.weekday } : {}), ...(s.block !== null ? { hours: [s.block, s.block + BLOCK_HOURS] as const } : {}) };
  const groups = new Map<string, ExTicket[]>();
  for (const t of tickets) {
    const key = show.keyOf(t, q);
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const keptShow = q.filters[q.showBy];
  const keptCmp = q.compare ? q.filters[q.compare] : undefined;
  const cmpValues = cmp ? valuesOf(cmp, q).filter((v) => !keptCmp || keptCmp.includes(v.key)) : [];
  return valuesOf(show, q)
    .filter((v) => !keptShow || keptShow.includes(v.key))
    .map((v) => {
      const own = groups.get(v.key) ?? [];
      const scope = merge(cellScope, show.scope?.(v.key, q) ?? {});
      return {
        key: v.key,
        label: v.label,
        title: q.showBy === 'month' ? monthName(Number(v.key)) : v.label,
        count: own.length,
        sample: true,
        value: valueFor(own, q, scope),
        series: cmpValues.map((c, i) => {
          const part = own.filter((t) => cmp!.keyOf(t, q) === c.key);
          return { key: c.key, label: c.label, swatch: SERIES_SWATCHES[i], count: part.length, value: valueFor(part, q, merge(scope, cmp!.scope?.(c.key, q) ?? {})) };
        }),
      };
    });
}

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

/** The ranked table of the view and both picks. */
export function exploreRanked(q: ExploreQuery, s: ExploreSelection, level: PlaceLevel): RankRow[] {
  return rankTickets(pickedTickets(q, s), level, q.measure, (key) => hoursOf(q, { place: { level, key } }));
}

/** Ticket records of one ranked row, newest first. */
export function exploreRecords(q: ExploreQuery, s: ExploreSelection, level: PlaceLevel, key: string): WsTicket[] {
  return pickedTickets(q, s)
    .filter((t) => placeKeyOf(t, level) === key)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.hour - a.hour));
}

/* ---------- Findings ---------- */

export interface ExploreFinding {
  id: string;
  sentence: string;
  detail: string;
  /** The view that shows it. */
  apply: ExploreQuery;
  ratio: number;
}

/** A group needs this many tickets before it is compared with the rest. */
export const FINDING_MIN = 30;
/** Times the rest a group must reach to be a finding. */
export const FINDING_RATIO = 1.3;
const CANDIDATES: readonly FieldId[] = ['placement', 'area', 'cableType', 'action', 'delay', 'contractor', 'sa', 'segment', 'rain'];

/**
 * The strongest differences in the view: for each field, the value whose tickets take longest to
 * restore, or repeat most often, against the rest. Investigate shows that field by itself.
 */
export function exploreFindings(q: ExploreQuery): ExploreFinding[] {
  const tickets = viewTickets(q);
  const found: ExploreFinding[] = [];
  const hours = (list: readonly ExTicket[]) => median(list.map((t) => t.restoreHours));
  const repeatShare = (list: readonly ExTicket[]) => list.filter((t) => t.repeat).length / list.length;
  for (const id of CANDIDATES) {
    if (q.filters[id]?.length === 1) continue;
    const field = FIELD[id];
    for (const v of valuesOf(field, q)) {
      const own = tickets.filter((t) => field.keyOf(t, q) === v.key);
      const rest = tickets.filter((t) => field.keyOf(t, q) !== v.key);
      if (own.length < FINDING_MIN || rest.length < FINDING_MIN) continue;
      // A delay reason is given because the repair was slow, so it is not a finding about restore time.
      const slow = id === 'delay' ? 0 : hours(own) / hours(rest);
      if (slow >= FINDING_RATIO) {
        found.push({
          id: `restore-${id}-${v.key}`,
          sentence: `${field.label}: ${v.label} takes ${slow.toFixed(1)} times as long to restore as the rest.`,
          detail: `Median ${hours(own).toFixed(1)} h against ${hours(rest).toFixed(1)} h, ${own.length.toLocaleString('en-US')} tickets.`,
          apply: settle({ ...q, measure: 'restore', showBy: id, compare: null }),
          ratio: slow,
        });
      }
      const again = repeatShare(rest) ? repeatShare(own) / repeatShare(rest) : 0;
      if (again >= FINDING_RATIO) {
        found.push({
          id: `repeat-${id}-${v.key}`,
          sentence: `${field.label}: ${v.label} repeats ${again.toFixed(1)} times as often as the rest.`,
          detail: `${Math.round(repeatShare(own) * 100)}% of its tickets were repeats, against ${Math.round(repeatShare(rest) * 100)}%.`,
          apply: settle({ ...q, measure: 'repeat', showBy: id, compare: null }),
          ratio: again,
        });
      }
    }
  }
  return found.sort((a, b) => b.ratio - a.ratio).slice(0, 5);
}
