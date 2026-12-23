/**
 * Sample rain for the History workspace. Falcon will match each ticket to rainfall at the asset's
 * place and time (CHIRPS v3 gives daily totals, about 5 km). Until then this module deals a
 * deterministic sample per state and day, with the monsoon seasons of Malaysia, so the rain bands,
 * the matching window and the fault rate can be tried end to end. Every figure from here is sample.
 * Pure, reached by tests.
 */
import { FIRST_DATE, LAST_DATE } from './range.ts';
import { mulberry32 } from '../../../../data/eventSeed.ts';
import { dayNumber } from '../tickets.ts';
import { ticketExchanges } from '../places.ts';

export type RainBand = 'none' | 'light' | 'moderate' | 'heavy' | 'veryHeavy' | 'unknown';
export type RainWindow = 'day' | 'hour';

/** MET Malaysia daily bands (mm per day) and the usual hourly intensity bands (mm per hour). */
export const RAIN_BANDS: ReadonlyArray<{ id: RainBand; label: string; day: string; hour: string; swatch: string }> = [
  { id: 'none', label: 'No rain', day: 'under 1 mm', hour: 'under 0.1 mm', swatch: 'bg-category-slate' },
  { id: 'light', label: 'Light', day: '1–10 mm', hour: '0.1–2.5 mm', swatch: 'bg-category-aqua' },
  { id: 'moderate', label: 'Moderate', day: '11–30 mm', hour: '2.5–7.6 mm', swatch: 'bg-category-blue' },
  { id: 'heavy', label: 'Heavy', day: '31–60 mm', hour: '7.6–20 mm', swatch: 'bg-category-purple' },
  { id: 'veryHeavy', label: 'Very heavy', day: 'over 60 mm', hour: 'over 20 mm', swatch: 'bg-category-red' },
  { id: 'unknown', label: 'Unknown', day: 'no observation', hour: 'no observation', swatch: 'bg-border-strong' },
];
export const RAIN_IDS = RAIN_BANDS.map((band) => band.id);
export const rainLabel = (band: RainBand) => RAIN_BANDS.find((item) => item.id === band)!.label;
export const isRainy = (band: RainBand) => band !== 'none' && band !== 'unknown';

/** East coast states take the north-east monsoon (November to January); the rest peak between the monsoons. */
const EAST = new Set(['kelantan', 'terengganu', 'pahang', 'sabah', 'sarawak']);
const EAST_WET = [0.62, 0.4, 0.35, 0.4, 0.42, 0.38, 0.36, 0.38, 0.45, 0.55, 0.7, 0.75];
const WEST_WET = [0.4, 0.38, 0.5, 0.62, 0.55, 0.4, 0.38, 0.42, 0.5, 0.62, 0.65, 0.5];
const UNKNOWN = 0.03;

const seedOf = (text: string) => [...text].reduce((seed, letter) => (Math.imul(seed, 31) + letter.charCodeAt(0)) >>> 0, 17);
const dayCache = new Map<string, number | null>();

/** Daily rainfall in mm for a state and date, or null when the observation is missing. */
export function dayRain(stateId: string, date: string): number | null {
  const key = `${stateId}|${date}`;
  if (dayCache.has(key)) return dayCache.get(key)!;
  const rand = mulberry32(seedOf(key));
  const month = Number(date.slice(5, 7)) - 1;
  const wet = (EAST.has(stateId) ? EAST_WET : WEST_WET)[month];
  let value: number | null;
  if (rand() < UNKNOWN) value = null;
  else if (rand() > wet) value = rand() * 0.9;
  else value = 1 + -Math.log(1 - rand()) * (EAST.has(stateId) && (month >= 10 || month === 0) ? 22 : 13);
  dayCache.set(key, value);
  return value;
}

export function dayBandOf(mm: number | null): RainBand {
  if (mm === null) return 'unknown';
  return mm < 1 ? 'none' : mm <= 10 ? 'light' : mm <= 30 ? 'moderate' : mm <= 60 ? 'heavy' : 'veryHeavy';
}
export function hourBandOf(mm: number | null): RainBand {
  if (mm === null) return 'unknown';
  return mm < 0.1 ? 'none' : mm <= 2.5 ? 'light' : mm <= 7.6 ? 'moderate' : mm <= 20 ? 'heavy' : 'veryHeavy';
}

export const dayBand = (stateId: string, date: string) => dayBandOf(dayRain(stateId, date));

/** Rain is mostly an afternoon storm: the share of a wet day's rain that can fall in each hour. */
const HOUR_WEIGHT = Array.from({ length: 24 }, (_, hour) => 0.25 + Math.exp(-((hour - 16) ** 2) / 8) * 2.2);

/** Rainfall in mm in one hour of a day, or null when missing. */
export function hourRain(stateId: string, date: string, hour: number): number | null {
  const day = dayRain(stateId, date);
  if (day === null) return null;
  const rand = mulberry32(seedOf(`${stateId}|${date}|${hour}`));
  if (rand() < UNKNOWN / 2) return null;
  if (day < 1) return 0;
  // A wet day rains in a few hours only; those hours share the day's total.
  const chance = Math.min(0.95, (HOUR_WEIGHT[hour] / 3) * (0.4 + Math.min(day, 60) / 60));
  return rand() < chance ? (day * HOUR_WEIGHT[hour] * (0.5 + rand())) / 6 : 0;
}

export const hourBand = (stateId: string, date: string, hour: number) => hourBandOf(hourRain(stateId, date, hour));

const zero = (): Record<RainBand, number> => ({ none: 0, light: 0, moderate: 0, heavy: 0, veryHeavy: 0, unknown: 0 });
const shareCache = new Map<string, Record<RainBand, number>>();
const FIRST_DAY = dayNumber(FIRST_DATE);
const LAST_DAY = dayNumber(LAST_DATE);
const dateOf = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);

/** Share of the monitored time in each band, for one state and window, over the whole data period. */
export function bandShare(stateId: string, window: RainWindow): Record<RainBand, number> {
  const key = `${stateId}|${window}`;
  const saved = shareCache.get(key);
  if (saved) return saved;
  const counts = zero();
  let total = 0;
  for (let day = FIRST_DAY; day <= LAST_DAY; day++) {
    const date = dateOf(day);
    if (window === 'day') {
      counts[dayBand(stateId, date)]++;
      total++;
    } else {
      // Every third hour keeps it quick; the sample is smooth enough for shares.
      for (let hour = 1; hour < 24; hour += 3) {
        counts[hourBand(stateId, date, hour)]++;
        total++;
      }
    }
  }
  for (const band of RAIN_IDS) counts[band] /= total;
  shareCache.set(key, counts);
  return counts;
}

const assetCache = new Map<string, number>();

/** Sample in-service network elements of an exchange, the denominator of the fault rate. */
export function assetsOf(exchange: string): number {
  const saved = assetCache.get(exchange);
  if (saved !== undefined) return saved;
  if (!assetCache.size) for (const item of ticketExchanges()) assetCache.set(item.code, Math.round(30 + item.tickets * (3 + mulberry32(seedOf(item.code))() * 3)));
  return assetCache.get(exchange) ?? Math.round(30 + 3 + mulberry32(seedOf(exchange))() * 3);
}
