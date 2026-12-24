/**
 * Hotspots of a threat: each event counted under the nearest named street, the cabinet of its
 * nearest distribution point, and that point itself. Pure, reached by tests.
 */
import type { FalconEvent } from '../../../data/events.ts';
import { getOverviewNetwork } from '../../../data/overviewNetwork.ts';
import { threatPagePath } from '../rules.ts';

const HOTSPOT_LEVELS = ['streets', 'areas', 'boxes', 'ticketCabinets', 'ticketFeeders'] as const;
export type HotspotLevel = (typeof HOTSPOT_LEVELS)[number];

/** The address of Hotspots with one level on and one of its places chosen. */
export const hotspotPath = (level: HotspotLevel, id: string) => `${threatPagePath('animal', 'hotspots')}?${new URLSearchParams({ level, zone: id })}`;

/** The level and place an address asks for, or null when it names no known level. */
export function parseHotspotTarget(params: URLSearchParams): { level: HotspotLevel; id: string | null } | null {
  const level = HOTSPOT_LEVELS.find((item) => item === params.get('level'));
  return level ? { level, id: params.get('zone') } : null;
}

/** Event days of a zone: the most at the site, two or more, or one. */
export type DayTone = 'most' | 'several' | 'one';

export interface ZoneRow {
  id: string;
  label: string;
  /** Cabinet of an area or a street box. */
  cabinet: string | null;
  days: number;
  events: number;
  high: number;
  medium: number;
  low: number;
  repeats: number;
  /** Median days between event days, null with fewer than two. */
  gap: number | null;
  /** Last event day, YYYY-MM-DD in MYT. */
  last: string | null;
}

export interface ZoneTable {
  rows: ZoneRow[];
  unassigned: ZoneRow;
  assigned: number;
  total: number;
}

export type ZonePoint = [lng: number, lat: number];

/** The named streets the events sit on. Centre lines © OpenStreetMap contributors. */
export const NAMED_STREETS: ReadonlyArray<{ id: string; name: string; line: ZonePoint[] }> = [
  { id: 'jalan-manggis', name: 'Jalan Manggis', line: [[101.4462, 2.9236], [101.4586, 2.92365], [101.4732, 2.92366]] },
  { id: 'jalan-koko', name: 'Jalan Koko', line: [[101.45548, 2.92712], [101.45546, 2.92366], [101.45556, 2.92094]] },
];
const STREET_REACH = 40;
const BOX_REACH = 150;
const REPEAT_DAYS = 90;
/** A distribution point of a cabinet that the Overview network does not draw. */
const EXTRA_BOXES = [{ code: 'TPG_C001_DP17', lng: 101.47238, lat: 2.91838 }] as const;

const DAY_MS = 86_400_000;
const M_LAT = 110_574;
const M_LNG = 111_175;

export const metres = (a: ZonePoint, b: ZonePoint) => Math.hypot((a[0] - b[0]) * M_LNG, (a[1] - b[1]) * M_LAT);

function metresToLine(point: ZonePoint, line: readonly ZonePoint[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = [(line[i - 1][0] - point[0]) * M_LNG, (line[i - 1][1] - point[1]) * M_LAT];
    const [bx, by] = [(line[i][0] - point[0]) * M_LNG, (line[i][1] - point[1]) * M_LAT];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

export interface StreetBox {
  code: string;
  cabinet: string;
  lng: number;
  lat: number;
}

let boxes: StreetBox[] | null = null;
/** Every distribution point with its cabinet. */
export function streetBoxes(): readonly StreetBox[] {
  boxes ??= [...getOverviewNetwork().assets.filter((asset) => asset.kind === 'fdp'), ...EXTRA_BOXES].map(({ code, lng, lat }) => ({ code, lng, lat, cabinet: code.replace(/_DP\d+$/, '') }));
  return boxes;
}

function nearest<T>(items: readonly T[], distance: (item: T) => number, reach: number): T | null {
  let best: T | null = null;
  let within = reach;
  for (const item of items) {
    const value = distance(item);
    if (value <= within) [best, within] = [item, value];
  }
  return best;
}

/** Calendar day in MYT. */
const dayOf = (iso: string) => Math.floor((Date.parse(iso) + 8 * 3_600_000) / DAY_MS);

function zoneRow(id: string, label: string, cabinet: string | null, events: readonly FalconEvent[]): ZoneRow {
  const days = [...new Set(events.map((event) => dayOf(event.captured)))].sort((a, b) => a - b);
  const gaps = days.slice(1).map((day, i) => day - days[i]);
  const sorted = [...gaps].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  const count = (priority: string) => events.filter((event) => event.priority === priority).length;
  return {
    id,
    label,
    cabinet,
    days: days.length,
    events: events.length,
    high: count('High'),
    medium: count('Medium'),
    low: count('Low'),
    repeats: gaps.filter((gap) => gap <= REPEAT_DAYS).length,
    gap: sorted.length ? Math.round(sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2) : null,
    last: days.length ? new Date(days[days.length - 1] * DAY_MS).toISOString().slice(0, 10) : null,
  };
}

/** Street zones, event areas and street boxes, ranked by distinct event days, then count. */
export function zoneTables(events: readonly FalconEvent[]): Record<'streets' | 'areas' | 'boxes', ZoneTable> {
  // Events of one camera share a place, so each place is looked up once.
  const places = new Map<string, { street: string | null; box: StreetBox | null }>();
  const placeOf = (event: FalconEvent) => {
    if (!event.location) return { street: null, box: null };
    const point: ZonePoint = [event.location.lng, event.location.lat];
    const key = point.join();
    let place = places.get(key);
    if (!place) {
      place = {
        street: nearest(NAMED_STREETS, (street) => metresToLine(point, street.line), STREET_REACH)?.id ?? null,
        box: nearest(streetBoxes(), (box) => metres(point, [box.lng, box.lat]), BOX_REACH),
      };
      places.set(key, place);
    }
    return place;
  };
  const table = (keyOf: (place: ReturnType<typeof placeOf>) => string | null, labelOf: (key: string) => string, cabinetOf: (key: string) => string | null): ZoneTable => {
    const groups = new Map<string, FalconEvent[]>();
    const none: FalconEvent[] = [];
    for (const event of events) {
      const key = keyOf(placeOf(event));
      if (!key) none.push(event);
      else if (groups.has(key)) groups.get(key)!.push(event);
      else groups.set(key, [event]);
    }
    const rows = [...groups]
      .map(([key, own]) => zoneRow(key, labelOf(key), cabinetOf(key), own))
      .sort((a, b) => b.days - a.days || b.events - a.events || (b.last ?? '').localeCompare(a.last ?? ''));
    return { rows, unassigned: zoneRow('', 'Unassigned', null, none), assigned: events.length - none.length, total: events.length };
  };
  return {
    streets: table((place) => place.street, (id) => NAMED_STREETS.find((street) => street.id === id)!.name, () => null),
    areas: table((place) => place.box?.cabinet ?? null, (id) => id, (id) => id),
    boxes: table((place) => place.box?.code ?? null, (id) => id, (id) => id.replace(/_DP\d+$/, '')),
  };
}

/** The colour step of a row within its own table. */
export const dayTone = (days: number, most: number): DayTone => (days > 1 && days === most ? 'most' : days > 1 ? 'several' : 'one');

/** "1 d", or a dash when there is no gap. */
export const gapText = (gap: number | null) => (gap === null ? '—' : `${gap} d`);

/** A cabinet opens on the Overview map, where its record is. */
export const cabinetPath = (code: string) => `/overview?selected=${code}`;

export const EVENT_PERIODS = [
  { value: 'all', label: 'All time', days: null },
  { value: '30d', label: 'Last 30 days', days: 30 },
  { value: '7d', label: 'Last 7 days', days: 7 },
  { value: '24h', label: 'Last 24 hours', days: 1 },
] as const;
export type EventPeriod = (typeof EVENT_PERIODS)[number]['value'];
export const EVENT_LEVELS = [
  { value: 'all', label: 'Every risk level' },
  { value: 'High', label: 'High' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Low', label: 'Low' },
] as const;
export type EventLevel = (typeof EVENT_LEVELS)[number]['value'];

/** The events of a period and risk level. The level is the priority the markers and tables count. */
export function hotspotEvents(events: readonly FalconEvent[], period: EventPeriod, level: EventLevel, now: Date): readonly FalconEvent[] {
  const days = EVENT_PERIODS.find((item) => item.value === period)!.days;
  if (days === null && level === 'all') return events;
  const since = days === null ? -Infinity : now.getTime() - days * DAY_MS;
  return events.filter((event) => Date.parse(event.captured) >= since && (level === 'all' || event.priority === level));
}
