/**
 * The question an engineer asks in the History workspace: measure, grouping, comparison, chart and
 * filters, plus the temporary selection made by clicking a chart. Both live in the address, so a
 * link reproduces the view. Presets are ready-made queries. Pure, reached by tests.
 */
import { ANIMALS, type AnimalNamed, type AreaKind, type Placement } from '../tickets.ts';
import { ticketExchangeByCode, ticketStateById } from '../places.ts';
import { FIRST_MONTH, LAST_FULL_MONTH, LAST_MONTH, LAST_YEAR, yearOfMonth } from './range.ts';
import { DATA_SOURCES, SOURCE_MISSING, type DataSources } from './sources.ts';
import { RAIN_IDS, rainLabel, type RainBand } from './weather.ts';

export type Measure = 'count' | 'rate' | 'restore' | 'repeat' | 'impact';
export type GroupBy = 'month' | 'weekday' | 'hour' | 'place' | 'elementType' | 'placement' | 'area' | 'animal' | 'rain';
export type Compare = 'none' | 'rain2' | 'rainBands' | 'year' | 'placement' | 'baseline';
export type ChartKind = 'auto' | 'line' | 'bars';
/** The levels of the network, top down. A ticket sits on one place at each level. */
export type PlaceLevel = 'state' | 'exchange' | 'cable' | 'cabinet' | 'dp';
export const PLACE_LEVELS: readonly PlaceLevel[] = ['state', 'exchange', 'cable', 'cabinet', 'dp'];
export const PLACE_NOUN: Record<PlaceLevel, string> = { state: 'State', exchange: 'Exchange', cable: 'Cable', cabinet: 'Cabinet', dp: 'DP' };
/** The noun in running text: lower case, except DP. */
export const placeNoun = (level: PlaceLevel, plural = false) => `${level === 'dp' ? 'DP' : PLACE_NOUN[level].toLowerCase()}${plural ? 's' : ''}`;

export interface HistoryFilters {
  /** Month index since January of the first year of data (`range.ts`). */
  from: number;
  to: number;
  state: string | null;
  exchange: string | null;
  /** TM's NE ID: a feeder or a junction cable of the exchange. */
  cable: string | null;
  /** A cabinet of the exchange (on the cable when one is set). */
  cabinet: string | null;
  /** Start hour and end hour (exclusive), for example [6, 9] for 06:00–09:00. */
  hours: [number, number] | null;
  /** Monday = 0. Empty means every day. */
  weekdays: number[];
  rain: RainBand[];
  placement: Placement[];
  area: AreaKind[];
  animal: AnimalNamed[];
}

export interface HistoryQuery {
  measure: Measure;
  groupBy: GroupBy;
  compare: Compare;
  chart: ChartKind;
  /** The level the ranked table lists; null is the level just below the place in the filters. */
  rank: PlaceLevel | null;
  filters: HistoryFilters;
}

/** A click on a chart: narrows the other views until it is cleared. */
export interface Selection {
  group: string | null;
  weekday: number | null;
  /** Start of a time block of the heatmap (0, 3 … 21): that hour and the next two. */
  hour: number | null;
}

/** Hours in one time block of the heatmap. */
export const BLOCK_HOURS = 3;
export const blockOf = (hour: number) => hour - (hour % BLOCK_HOURS);
export const inBlock = (hour: number, start: number) => hour >= start && hour < start + BLOCK_HOURS;
export const blockLabel = (start: number) => `${hourLabel(start)}–${hourLabel((start + BLOCK_HOURS) % 24)}`;

export { FIRST_MONTH, LAST_MONTH } from './range.ts';
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'] as const;
export const monthName = (index: number) => `${MONTH_NAMES[index % 12]} ${yearOfMonth(index)}`;
/** Short axis label; January carries its year, so "Jan '26" never reads as a day of the month. */
export const monthShort = (index: number) => (index % 12 === 0 ? `Jan '${String(yearOfMonth(index)).slice(2)}` : MONTH_NAMES[index % 12]);
export const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
export const PLACEMENTS: readonly Placement[] = ['Overhead', 'Underground', 'Both'];
export const AREAS: readonly AreaKind[] = ['Urban', 'Suburban', 'Rural'];

/** A repeat fault: another ticket on the same cable within this many days before. */
export const REPEAT_DAYS = 90;

/** `column` heads the ranked table's value column: it names the measure, since a unit alone ("tickets") can repeat another column. */
/** `short` is the one line shown in a menu; `definition` is the full text, behind an info tip. */
export const MEASURES: ReadonlyArray<{ value: Measure; label: string; unit: string; column: string; short: string; definition: string }> = [
  { value: 'count', label: 'Fault count', unit: 'tickets', column: 'Tickets', short: 'Number of animal fault tickets', definition: 'Distinct animal tickets, by alarm start time.' },
  { value: 'rate', label: 'Fault rate', unit: 'per 100,000 asset-hours', column: 'Fault rate per 100,000 asset-hours', short: 'Faults per 100,000 asset-hours, so big and small areas compare fairly', definition: 'Faults for every 100,000 hours that in-service assets were monitored, in the same places, period and rain condition. Hours without faults count too, so a bigger or wetter place does not look worse just for having more hours. One asset-hour is one asset in service for one hour.' },
  { value: 'restore', label: 'Restoration time', unit: 'hours, median', column: 'Median restore time', short: 'Typical hours from alarm to restored (median)', definition: 'Alarm start to restoration (TM Duration 2). Half of the tickets were restored within this time.' },
  { value: 'repeat', label: 'Repeat faults', unit: 'tickets', column: 'Repeat tickets', short: 'Faults on a cable that also failed in the 90 days before', definition: `Tickets on a cable that had another animal ticket in the ${REPEAT_DAYS} days before.` },
  { value: 'impact', label: 'Customer impact', unit: 'services cut', column: 'Services cut', short: 'Customer services cut by the faults', definition: "Sum of TM's #MASS on the tickets. A service cut twice counts twice." },
];

export const GROUPS: ReadonlyArray<{ value: GroupBy; label: string; kind: 'time' | 'location' | 'asset' | 'weather' }> = [
  { value: 'month', label: 'Month', kind: 'time' },
  { value: 'weekday', label: 'Day of week', kind: 'time' },
  { value: 'hour', label: 'Hour of day', kind: 'time' },
  { value: 'place', label: 'Location', kind: 'location' },
  { value: 'elementType', label: 'Cable type', kind: 'asset' },
  { value: 'placement', label: 'Cable placement', kind: 'asset' },
  { value: 'area', label: 'Area type', kind: 'location' },
  { value: 'animal', label: 'Animal named', kind: 'asset' },
  { value: 'rain', label: 'Rain band', kind: 'weather' },
];

/** The two most recent years of data, newest first: "2026 vs 2025". */
const YEAR_LABEL = `${LAST_YEAR} vs ${LAST_YEAR - 1}`;

export const COMPARES: ReadonlyArray<{ value: Compare; label: string; hint: string }> = [
  { value: 'none', label: 'No comparison', hint: 'One value per group.' },
  { value: 'rain2', label: 'Rainy vs dry', hint: 'Splits each group into tickets on rainy days and tickets on dry days, by the rain on the local day of the fault.' },
  { value: 'rainBands', label: 'Rain bands', hint: 'Splits each group by how hard it rained: none, light, moderate, heavy, very heavy.' },
  { value: 'year', label: YEAR_LABEL, hint: 'The same month of each year side by side. Months outside the period have no bar.' },
  { value: 'placement', label: 'Overhead vs underground', hint: 'Splits each group by where the cable runs.' },
  { value: 'baseline', label: 'Against the baseline', hint: 'Each group next to the same question one level up: the state for an exchange, Malaysia for a state. Counts are scaled to this total.' },
];

/** Quick periods beside the month pickers. Built from the last month of data, so they move with new data. */
const YEAR_START = LAST_MONTH - (LAST_MONTH % 12);
export const PERIODS: ReadonlyArray<{ id: string; label: string; from: number; to: number }> = [
  { id: 'last12', label: 'Last 12 months', from: Math.max(FIRST_MONTH, LAST_MONTH - 11), to: LAST_MONTH },
  { id: 'lastYear', label: String(LAST_YEAR), from: Math.max(FIRST_MONTH, YEAR_START), to: LAST_MONTH },
  { id: 'prevYear', label: String(LAST_YEAR - 1), from: Math.max(FIRST_MONTH, YEAR_START - 12), to: YEAR_START - 1 },
  { id: 'all', label: 'All', from: FIRST_MONTH, to: LAST_MONTH },
].filter((p) => p.to >= p.from);

export const DEFAULT_FILTERS: HistoryFilters = { from: FIRST_MONTH, to: LAST_MONTH, state: null, exchange: null, cable: null, cabinet: null, hours: null, weekdays: [], rain: [], placement: [], area: [], animal: [] };
export const DEFAULT_QUERY: HistoryQuery = { measure: 'count', groupBy: 'month', compare: 'none', chart: 'auto', rank: null, filters: DEFAULT_FILTERS };
export const NO_SELECTION: Selection = { group: null, weekday: null, hour: null };

export interface Preset {
  id: string;
  label: string;
  question: string;
  query: HistoryQuery;
}

const preset = (id: string, label: string, question: string, change: Partial<Omit<HistoryQuery, 'filters'>>, filters: Partial<HistoryFilters> = {}): Preset => ({
  id,
  label,
  question,
  query: { ...DEFAULT_QUERY, ...change, filters: { ...DEFAULT_FILTERS, ...filters } },
});

export const PRESETS: readonly Preset[] = [
  preset('overview', 'Overview', 'How many animal tickets came in each month?', {}),
  preset('morning', 'Morning peak', 'Is the morning peak spread across the region, or do the same few places keep failing?', { groupBy: 'place' }, { hours: [6, 9] }),
  preset('repeat', 'Repeat cables', 'Which places have cables that fail again and again?', { measure: 'repeat', groupBy: 'place' }),
  preset('rain', 'Rain bands', 'Do animal faults happen more often on rainy days?', { measure: 'rate', groupBy: 'rain' }),
  preset('rain-exchange', 'Rainy vs dry by place', 'Within each place, is the fault rate higher on rainy days than on dry days?', { measure: 'rate', groupBy: 'place', compare: 'rain2' }),
  preset('slow', 'Slow restores', 'Where do animal faults take longest to restore?', { measure: 'restore', groupBy: 'area' }),
  preset('year', YEAR_LABEL, `Are there more animal tickets in ${LAST_YEAR} than in ${LAST_YEAR - 1}, month by month?`, { groupBy: 'month', compare: 'year' }, { from: Math.max(FIRST_MONTH, LAST_MONTH - 12 - (LAST_MONTH % 12)), to: LAST_FULL_MONTH }),
  preset('impact', 'Biggest impact', 'Which places cut the most customer services?', { measure: 'impact', groupBy: 'place' }),
];

/** Why the fault rate is not available for a query, or null when it is. */
export function rateUnavailable(query: HistoryQuery, sources: DataSources = DATA_SOURCES): string | null {
  if (sources.coverage === 'missing') return SOURCE_MISSING.coverage;
  if (query.filters.cable || query.filters.cabinet) return 'Rate not available inside a cable: coverage is known per exchange only.';
  if (query.groupBy === 'place' && query.filters.exchange) return 'Rate not available by cable: coverage is known per exchange only.';
  if (['elementType', 'placement', 'area', 'animal'].includes(query.groupBy)) return `Rate not available by ${GROUPS.find((g) => g.value === query.groupBy)!.label.toLowerCase()}: no monitored hours are kept for it.`;
  if (query.compare === 'placement') return 'Rate not available by cable placement: no monitored hours are kept for it.';
  return null;
}

/** Whether a query looks at rain: grouped, compared or filtered by it. */
export const usesRain = (query: HistoryQuery) => query.groupBy === 'rain' || query.compare === 'rain2' || query.compare === 'rainBands' || query.filters.rain.length > 0;

/** Why a query cannot be drawn with the data connected, or null when it can. */
export function viewUnavailable(query: HistoryQuery, sources: DataSources = DATA_SOURCES): string | null {
  if (usesRain(query) && sources.weather === 'missing') return SOURCE_MISSING.weather;
  return query.measure === 'rate' ? rateUnavailable(query, sources) : null;
}

/** The chart drawn for a query: the manual choice when it fits, otherwise the automatic one. */
export function resolvedChart(query: HistoryQuery): 'line' | 'bars' | 'grouped' {
  if (query.compare !== 'none' && query.compare !== 'baseline') return 'grouped';
  const time = query.groupBy === 'month' || query.groupBy === 'hour';
  if (query.chart === 'line' && time) return 'line';
  if (query.chart === 'bars') return 'bars';
  return query.groupBy === 'month' ? 'line' : 'bars';
}
// Location without a comparison is always the trend of the top places, so there is nothing to choose.
export const chartChoices = (query: HistoryQuery): ChartKind[] => ((query.compare !== 'none' && query.compare !== 'baseline') || (query.groupBy === 'place' && query.compare === 'none') ? ['auto'] : query.groupBy === 'month' || query.groupBy === 'hour' ? ['auto', 'line', 'bars'] : ['auto', 'bars']);

const pick = <T extends string>(value: string | null, options: readonly T[], fallback: T): T => (options.includes(value as T) ? (value as T) : fallback);
const list = <T extends string>(value: string | null, options: readonly T[]): T[] => (value ? value.split(',').filter((item): item is T => options.includes(item as T)) : []);
const int = (value: string | null, min: number, max: number, fallback: number) => {
  const n = Number(value);
  return value !== null && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};
const intOrNull = (value: string | null, min: number, max: number) => (value === null ? null : int(value, min, max, -1) === -1 ? null : Number(value));

/** The level of the place the filters are set to (Malaysia is above every level). */
const whereLevel = (f: Pick<HistoryFilters, 'state' | 'exchange' | 'cable' | 'cabinet'>): number => (f.cabinet ? 3 : f.cable ? 2 : f.exchange ? 1 : f.state ? 0 : -1);

/** The level just below the place in the filters: what the charts group places by. */
export const placeLevel = (f: Pick<HistoryFilters, 'state' | 'exchange' | 'cable' | 'cabinet'>): PlaceLevel => PLACE_LEVELS[whereLevel(f) + 1];

/** The levels the ranked table can list from here: every level below the place. */
export const rankChoices = (f: HistoryFilters): PlaceLevel[] => PLACE_LEVELS.slice(whereLevel(f) + 1);

/** The level the ranked table lists. */
export const rankLevel = (query: HistoryQuery): PlaceLevel => (query.rank && rankChoices(query.filters).includes(query.rank) ? query.rank : placeLevel(query.filters));

/** The exchange a cable or cabinet code belongs to: its prefix (`MAG_F15`, `MAG-KB 48C_J`, `MAG_C013M`). */
export const exchangeOfCode = (code: string) => code.split(/[_-]/)[0];

/** The filters narrowed to one place of a level. Its exchange and state are set too, so a place ranked from far up opens in full. */
export function drillFilters(f: HistoryFilters, level: PlaceLevel, key: string): HistoryFilters {
  if (level === 'state') return { ...f, state: key, exchange: null, cable: null, cabinet: null };
  const exchange = level === 'exchange' ? key : exchangeOfCode(key);
  const state = ticketExchangeByCode(exchange)?.stateId ?? f.state;
  if (level === 'exchange') return { ...f, state, exchange, cable: null, cabinet: null };
  if (level === 'cable') return { ...f, state, exchange, cable: key, cabinet: null };
  // A cabinet keeps the cable only when it was already the place; a DP has nothing below it.
  if (level === 'cabinet') return { ...f, state, exchange, cable: f.exchange === exchange ? f.cable : null, cabinet: key };
  return f;
}

/** The filters one level up the trail. */
export function upOne(f: HistoryFilters): HistoryFilters {
  if (f.cabinet) return { ...f, cabinet: null };
  if (f.cable) return { ...f, cable: null };
  if (f.exchange) return { ...f, exchange: null };
  return { ...f, state: null };
}

/** The name of the place in the filters. */
export const placeName = (f: HistoryFilters) => f.cabinet ?? f.cable ?? f.exchange ?? (f.state ? (ticketStateById(f.state)?.name ?? f.state) : 'Malaysia');

/** Reads the query and the selection from the address. Unknown values fall back to the defaults. */
export function parseWorkspace(params: URLSearchParams): { query: HistoryQuery; selection: Selection } {
  // A cable or cabinet names its exchange, so a link with only the cabinet still opens in full.
  const code = (value: string | null) => (value && /^[A-Z0-9]+[_-][A-Z0-9_ -]+$/i.test(value) ? value : null);
  const rawCabinet = code(params.get('cab'));
  const rawCable = code(params.get('cable'));
  const exchange = ticketExchangeByCode(params.get('exchange') ?? (rawCable && exchangeOfCode(rawCable)) ?? (rawCabinet && exchangeOfCode(rawCabinet)))?.code ?? null;
  const cable = exchange && rawCable && exchangeOfCode(rawCable) === exchange ? rawCable : null;
  const cabinet = exchange && rawCabinet && exchangeOfCode(rawCabinet) === exchange ? rawCabinet : null;
  const state = exchange ? ticketExchangeByCode(exchange)!.stateId : (ticketStateById(params.get('state'))?.id ?? null);
  const from = int(params.get('from'), FIRST_MONTH, LAST_MONTH, FIRST_MONTH);
  const to = Math.max(from, int(params.get('to'), 0, LAST_MONTH, LAST_MONTH));
  const hours = params.get('hours')?.match(/^(\d{1,2})-(\d{1,2})$/);
  const range: [number, number] | null = hours && Number(hours[1]) < Number(hours[2]) && Number(hours[2]) <= 24 ? [Number(hours[1]), Number(hours[2])] : null;
  const query: HistoryQuery = {
    measure: pick(params.get('m'), MEASURES.map((m) => m.value), 'count'),
    groupBy: pick(params.get('g'), GROUPS.map((g) => g.value), 'month'),
    compare: pick(params.get('c'), COMPARES.map((c) => c.value), 'none'),
    chart: pick(params.get('ch'), ['auto', 'line', 'bars'] as const, 'auto'),
    rank: null,
    filters: {
      from,
      to,
      state,
      exchange,
      cable,
      cabinet,
      hours: range,
      weekdays: (params.get('wd') ?? '').split(',').filter((d) => /^[0-6]$/.test(d)).map(Number),
      rain: list(params.get('rain'), RAIN_IDS),
      placement: list(params.get('pl'), PLACEMENTS),
      area: list(params.get('ar'), AREAS),
      animal: list(params.get('an'), ANIMALS),
    },
  };
  // Only a level below the place, and not the default one, so the link stays short.
  const rank = pick(params.get('rk'), PLACE_LEVELS, 'state');
  if (params.get('rk') === rank && rankChoices(query.filters).slice(1).includes(rank)) query.rank = rank;
  const sh = intOrNull(params.get('sh'), 0, 23);
  const selection: Selection = { group: params.get('sg'), weekday: intOrNull(params.get('sw'), 0, 6), hour: sh === null ? null : blockOf(sh) };
  return { query, selection };
}

/** The address of a query and selection. Defaults are left out, so links stay short. */
export function workspaceParams(query: HistoryQuery, selection: Selection = NO_SELECTION): URLSearchParams {
  const params = new URLSearchParams();
  const set = (key: string, value: string, fallback: string) => value !== fallback && params.set(key, value);
  set('m', query.measure, 'count');
  set('g', query.groupBy, 'month');
  set('c', query.compare, 'none');
  set('ch', query.chart, 'auto');
  const f = query.filters;
  set('from', String(f.from), String(FIRST_MONTH));
  set('to', String(f.to), String(LAST_MONTH));
  if (f.exchange) params.set('exchange', f.exchange);
  else if (f.state) params.set('state', f.state);
  if (f.cable) params.set('cable', f.cable);
  if (f.cabinet) params.set('cab', f.cabinet);
  if (query.rank && query.rank !== placeLevel(f) && rankChoices(f).includes(query.rank)) params.set('rk', query.rank);
  if (f.hours) params.set('hours', `${f.hours[0]}-${f.hours[1]}`);
  if (f.weekdays.length) params.set('wd', [...f.weekdays].sort().join(','));
  if (f.rain.length) params.set('rain', f.rain.join(','));
  if (f.placement.length) params.set('pl', f.placement.join(','));
  if (f.area.length) params.set('ar', f.area.join(','));
  if (f.animal.length) params.set('an', f.animal.join(','));
  if (selection.group !== null) params.set('sg', selection.group);
  if (selection.weekday !== null) params.set('sw', String(selection.weekday));
  if (selection.hour !== null) params.set('sh', String(selection.hour));
  return params;
}

export const sameQuery = (a: HistoryQuery, b: HistoryQuery) => workspaceParams(a).toString() === workspaceParams(b).toString();
export const hasSelection = (selection: Selection) => selection.group !== null || selection.weekday !== null || selection.hour !== null;

/** One removable chip per active filter, in reading order. */
export function filterChips(filters: HistoryFilters): Array<{ id: string; label: string; clear: (f: HistoryFilters) => HistoryFilters }> {
  const chips: Array<{ id: string; label: string; clear: (f: HistoryFilters) => HistoryFilters }> = [];
  if (filters.from !== FIRST_MONTH || filters.to !== LAST_MONTH) chips.push({ id: 'period', label: filters.from === filters.to ? monthName(filters.from) : `${monthName(filters.from)} – ${monthName(filters.to)}`, clear: (f) => ({ ...f, from: FIRST_MONTH, to: LAST_MONTH }) });
  if (filters.state) chips.push({ id: 'state', label: ticketStateById(filters.state)?.name ?? filters.state, clear: (f) => ({ ...f, state: null, exchange: null, cable: null, cabinet: null }) });
  if (filters.exchange) chips.push({ id: 'exchange', label: filters.exchange, clear: (f) => ({ ...f, exchange: null, cable: null, cabinet: null }) });
  if (filters.cable) chips.push({ id: 'cable', label: `Cable ${filters.cable}`, clear: (f) => ({ ...f, cable: null, cabinet: null }) });
  if (filters.cabinet) chips.push({ id: 'cabinet', label: `Cabinet ${filters.cabinet}`, clear: (f) => ({ ...f, cabinet: null }) });
  if (filters.hours) chips.push({ id: 'hours', label: `${hourLabel(filters.hours[0])}–${hourLabel(filters.hours[1] % 24)}`, clear: (f) => ({ ...f, hours: null }) });
  if (filters.weekdays.length) chips.push({ id: 'weekdays', label: [...filters.weekdays].sort().map((d) => WEEKDAY_NAMES[d]).join(', '), clear: (f) => ({ ...f, weekdays: [] }) });
  if (filters.rain.length) chips.push({ id: 'rain', label: `Rain: ${filters.rain.map(rainLabel).join(', ').toLowerCase()}`, clear: (f) => ({ ...f, rain: [] }) });
  if (filters.placement.length) chips.push({ id: 'placement', label: filters.placement.join(', '), clear: (f) => ({ ...f, placement: [] }) });
  if (filters.area.length) chips.push({ id: 'area', label: filters.area.join(', '), clear: (f) => ({ ...f, area: [] }) });
  if (filters.animal.length) chips.push({ id: 'animal', label: filters.animal.join(', '), clear: (f) => ({ ...f, animal: [] }) });
  return chips;
}
