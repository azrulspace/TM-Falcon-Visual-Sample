/**
 * The prediction model of staging: a Gamma prior updated by the site's own tickets of the last 12
 * months, a negative binomial count, and places that split the site rate by their cable. Pure.
 */
import type { ThreatId } from '../threats/types.ts';
import { CABINET_AREAS, CABLE_KM, FIRST_TEST_MONTH, PARTIAL_MONTH, PREDICTIONS, type PredictionData, type StreetFacts } from './data.ts';

export type Horizon = 'week' | 'month' | 'quarter';
export const HORIZONS: readonly Horizon[] = ['week', 'month', 'quarter'];
export type PlaceLevel = 'areas' | 'streets';
/** Risk step of a place, named like the map shapes. */
export type RiskTone = 'most' | 'several' | 'one';

const MONTHS_IN: Readonly<Record<Horizon, number>> = { week: 12 / 52, month: 1, quarter: 3 };
const WINDOW = 12;
/** Areas staging shows before its list scrolls. */
const AREAS_SHOWN = 6;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'] as const;

export const monthName = (index: number) => MONTH_NAMES[index % 12];
export const yearOf = (index: number) => 2025 + Math.floor(index / 12);
export const monthLabel = (index: number) => `${monthName(index)} ${yearOf(index)}`;

/** The months a prediction can be made from again, newest first. */
export const PAST_MONTHS: readonly number[] = Array.from({ length: PARTIAL_MONTH - FIRST_TEST_MONTH }, (_, i) => PARTIAL_MONTH - 1 - i);

export interface SiteForecast {
  horizon: Horizon;
  /** The month the prediction is made from, or null for today's data. */
  from: number | null;
  mean: number;
  low: number;
  high: number;
  /** Chance of at least one ticket. */
  chance: number;
  /** Chance of 0, 1, 2... up to `high`, then of more. */
  distribution: ReadonlyArray<{ label: string; chance: number; likely: boolean }>;
  servicesAtRisk: number;
  /** Tickets the prediction is based on, and their first and last month. */
  basedOn: { tickets: number; first: number; last: number };
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
/** Chance of at least one ticket at a rate. */
const atLeastOne = (rate: number) => 1 - Math.exp(-rate);

/** Average tickets a month at the site, with the shape of the count. */
function siteRate(data: PredictionData, from: number | null) {
  const end = from ?? PARTIAL_MONTH;
  const tickets = sum(data.months.slice(end - WINDOW, end));
  const shape = tickets + data.prior.tickets;
  return { tickets, shape, mean: shape / (WINDOW + data.prior.months), first: end - WINDOW, last: end - 1 };
}

export function siteForecast(data: PredictionData, horizon: Horizon, from: number | null): SiteForecast {
  const site = siteRate(data, from);
  const mean = site.mean * MONTHS_IN[horizon];
  const ratio = mean / (site.shape + mean);
  const counts = [(1 - ratio) ** site.shape];
  let total = counts[0];
  let low = total >= 0.1 ? 0 : -1;
  while (total < 0.9) {
    const k = counts.length;
    counts.push(((counts[k - 1] * (k - 1 + site.shape)) / k) * ratio);
    total += counts[k];
    if (low < 0 && total >= 0.1) low = k;
  }
  const high = counts.length - 1;
  return {
    horizon,
    from,
    mean,
    low,
    high,
    chance: 1 - counts[0],
    distribution: [...counts.map((chance, k) => ({ label: String(k), chance, likely: k >= low })), { label: `${high + 1}+`, chance: 1 - total, likely: false }],
    servicesAtRisk: Math.round(mean * data.servicesMean),
    basedOn: { tickets: site.tickets, first: site.first, last: site.last },
  };
}

/** What came after a past prediction. Null counts say why there is none. */
export function realCount(data: PredictionData, horizon: Horizon, from: number): { tickets: number } | { tickets: null; reason: 'weekly' | 'unfinished' } {
  if (horizon === 'week') return { tickets: null, reason: 'weekly' };
  const end = from + MONTHS_IN[horizon];
  return end > PARTIAL_MONTH ? { tickets: null, reason: 'unfinished' } : { tickets: sum(data.months.slice(from, end)) };
}

export interface TestedMonth {
  month: number;
  low: number;
  high: number;
  mean: number;
  tickets: number;
  inside: boolean;
}

/** Every past month predicted again from the 12 months before it, beside the tickets that came. */
export function backtest(data: PredictionData): TestedMonth[] {
  return [...PAST_MONTHS].reverse().map((month) => {
    const { low, high, mean } = siteForecast(data, 'month', month);
    const tickets = data.months[month];
    return { month, low, high, mean, tickets, inside: tickets >= low && tickets <= high };
  });
}

export interface PlaceForecast {
  id: string;
  level: PlaceLevel;
  chance: number;
  /** Chance within a year. */
  year: number;
  tone: RiskTone;
  km: number;
  points?: number;
  street?: StreetFacts;
}

/**
 * The places of a level, most likely first. Today uses the published chances. A past month splits
 * the site by cable only, because the area history of that month is not published.
 */
export function placeForecasts(data: PredictionData, level: PlaceLevel, horizon: Horizon, from: number | null): PlaceForecast[] {
  const byCable = (km: number) => (siteRate(data, from).mean * km) / CABLE_KM;
  const rates =
    level === 'areas'
      ? CABINET_AREAS.filter((area) => from !== null || !data.areaChance || area.code in data.areaChance).map((area) => {
          const published = from === null ? data.areaChance?.[area.code] : undefined;
          return { id: area.code, km: area.km, points: area.points, street: undefined, rate: published === undefined ? byCable(area.km) : -Math.log(1 - published) };
        })
      : data.streets.map(({ street, year }) => ({ id: street.name, km: street.cableKm, points: undefined, street, rate: from === null ? -Math.log(1 - year) / 12 : byCable(street.cableKm) }));
  rates.sort((a, b) => b.rate - a.rate);
  const monthly = (rate: number) => Math.round(atLeastOne(rate) * 100);
  const top = monthly(rates[0].rate);
  return rates.slice(0, level === 'areas' ? AREAS_SHOWN : undefined).map(({ rate, ...place }) => {
    const share = monthly(rate) / top;
    return { ...place, level, chance: atLeastOne(rate * MONTHS_IN[horizon]), year: atLeastOne(rate * 12), tone: share >= 0.8 ? 'most' : share >= 0.5 ? 'several' : 'one' };
  });
}

/** "10%", or "<1%" for a small chance. */
export const percent = (chance: number) => (chance < 0.005 ? '<1%' : `${Math.round(chance * 100)}%`);
export const average = (mean: number) => mean.toFixed(1);
export const aboutTickets = (mean: number) => (mean < 0.5 ? 'Under 1' : `About ${Math.round(mean)}`);

export const rangeText = (site: SiteForecast) => `${site.low} to ${site.high}`;
/** "animal fault ticket" or "animal fault tickets". */
export const ticketNoun = (data: PredictionData, count: number) => `${data.noun} fault ${count === 1 ? 'ticket' : 'tickets'}`;

/** How a page names the predicted time: "next month" or "Jan 2026". */
export function periodName(horizon: Horizon, from: number | null): string {
  if (from === null) return `next ${horizon}`;
  if (horizon === 'week') return `first week of ${monthLabel(from)}`;
  if (horizon === 'month') return monthLabel(from);
  const last = from + 2;
  return yearOf(from) === yearOf(last) ? `${monthName(from)} to ${monthLabel(last)}` : `${monthLabel(from)} to ${monthLabel(last)}`;
}
/** The same inside a sentence: "in the next month" or "in Jan 2026". */
export const inPeriod = (horizon: Horizon, from: number | null) => `in ${from === null || horizon === 'week' ? 'the ' : ''}${periodName(horizon, from)}`;

export interface PredictiveUrlState {
  horizon: Horizon;
  from: number | null;
  level: PlaceLevel;
  place: string | null;
}

/** Reads the page state from the URL. Anything unknown falls back to next month from today's data. */
export function parsePredictiveUrlState(params: URLSearchParams): PredictiveUrlState {
  const horizon = params.get('horizon') as Horizon;
  const match = /^(\d{4})-(\d{2})$/.exec(params.get('from') ?? '');
  const from = match ? (Number(match[1]) - 2025) * 12 + Number(match[2]) - 1 : null;
  return {
    horizon: HORIZONS.includes(horizon) ? horizon : 'month',
    from: from !== null && PAST_MONTHS.includes(from) ? from : null,
    level: params.get('level') === 'streets' ? 'streets' : 'areas',
    place: params.get('place'),
  };
}

export const monthKey = (index: number) => `${yearOf(index)}-${String((index % 12) + 1).padStart(2, '0')}`;

export function buildPredictiveSearchParams(state: Partial<PredictiveUrlState>): URLSearchParams {
  const params = new URLSearchParams();
  if (state.horizon && state.horizon !== 'month') params.set('horizon', state.horizon);
  if (state.from !== undefined && state.from !== null) params.set('from', monthKey(state.from));
  if (state.level === 'streets') params.set('level', state.level);
  if (state.place) params.set('place', state.place);
  return params;
}

export const predictionOf = (threatId: ThreatId): PredictionData | null => PREDICTIONS[threatId] ?? null;

/** Route of the prediction of a threat. */
export function predictivePath(threatId: ThreatId, state: Partial<PredictiveUrlState> = {}): string {
  const query = buildPredictiveSearchParams(state).toString();
  return `/predictive/${threatId}${query ? `?${query}` : ''}`;
}
