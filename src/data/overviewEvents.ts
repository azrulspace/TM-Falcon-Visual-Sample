/**
 * The events of the Overview: which ones a time window holds, how many wait per threat, the order of
 * the Needs attention list, and which events share one marker at a zoom level. Pure, reached by tests.
 */
import type { ThreatId } from '../features/threats/types.ts';
import { isInRange, mytDay, type DateRange } from '../lib/calendar.ts';
import { getCapturedInstant } from '../lib/dateTime.ts';
import { effectiveRiskKey } from './eventSelectors.ts';
import type { FalconEvent } from './events.ts';

/** What the Overview shows: the events waiting now, or those of the picked History dates. */
export interface OverviewWindow {
  mode: 'Waiting' | 'History';
  range: DateRange | null;
}

/** Events of one threat that share a marker, the most urgent first. */
export interface EventGroup {
  threatId: ThreatId;
  events: FalconEvent[];
  lat: number;
  lng: number;
}

type Point = { lat: number; lng: number };

const LEVELS = ['high', 'medium', 'low', 'none'];
const levelRank = (event: FalconEvent) => LEVELS.indexOf(effectiveRiskKey(event));
const capturedTime = (event: FalconEvent) => getCapturedInstant(event.captured)?.date.getTime() ?? 0;

/** The highest priority first, then the newest. An event without a level comes last. */
export function urgentFirst(events: readonly FalconEvent[]): FalconEvent[] {
  return events
    .map((event) => ({ event, rank: levelRank(event), time: capturedTime(event) }))
    .sort((a, b) => a.rank - b.rank || b.time - a.time)
    .map(({ event }) => event);
}

/** The newest first. */
export function newestFirst(events: readonly FalconEvent[]): FalconEvent[] {
  return events
    .map((event) => ({ event, time: capturedTime(event) }))
    .sort((a, b) => b.time - a.time)
    .map(({ event }) => event);
}

/**
 * One row per kind of alert: the same camera, threat, text and level again and again is one row with a
 * number. A manual report always has its own. The order of the rows is the order of their first event.
 */
export function joinRepeats(events: readonly FalconEvent[]): FalconEvent[][] {
  const rows = new Map<string, FalconEvent[]>();
  for (const event of events) {
    const key = event.device ? [event.device, event.threatId, event.type, effectiveRiskKey(event)].join('|') : event.id;
    const row = rows.get(key);
    if (row) row.push(event);
    else rows.set(key, [event]);
  }
  return [...rows.values()];
}

/** The events of a window that the role may see, the most urgent first. Null in History until dates are picked. */
export function eventsInWindow(events: readonly FalconEvent[], { mode, range }: OverviewWindow, threats: readonly ThreatId[]): FalconEvent[] | null {
  if (mode === 'History' && !range) return null;
  return urgentFirst(
    events.filter((event) => {
      if (!event.threatId || !threats.includes(event.threatId)) return false;
      if (mode === 'Waiting') return event.state === 'New';
      const captured = getCapturedInstant(event.captured)?.date;
      return captured !== undefined && isInRange(mytDay(captured), range);
    }),
  );
}

/** How many of the events belong to each threat. */
export function countByThreat(events: readonly FalconEvent[]): Record<ThreatId, number> {
  const counts: Record<ThreatId, number> = { animal: 0, construction: 0, theft: 0 };
  for (const event of events) if (event.threatId) counts[event.threatId] += 1;
  return counts;
}

/** From this zoom every place has its own marker. */
export const SEPARATE_ZOOM = 16.5;
/** Events of one threat closer than this on screen share a marker. */
const JOIN_PX = 80;
/** Size of a mark on screen. One with a number is wider. */
const MARK_PX = 30;
const markWidth = (count = 1) => (count > 1 ? 38 + 8 * String(count).length : MARK_PX);
/** Height of one place in a stack, so the touch area of a mark never covers its neighbour. */
export const STACK_PX = 36;
/** Where a mark may stand, in steps from its true place. Cameras never move, so an event is always read from its camera. */
const STEPS = { devices: [0], rollers: [0, 1, 2, 3], events: [0, -1, -2, -3, -4, 1, 2, -5] };

/** Position on screen in pixels at a zoom level (web mercator, 512 px tiles as in the map). */
export function project({ lat, lng }: Point, zoom: number): [x: number, y: number] {
  const world = 512 * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return [((lng + 180) / 360) * world, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world];
}

/** Joins events of the same threat that lie close together at this zoom. Different threats never join. */
export function groupEvents(events: readonly FalconEvent[], zoom: number): EventGroup[] {
  const reach = zoom >= SEPARATE_ZOOM ? 0 : JOIN_PX;
  const groups: { threatId: ThreatId; at: [number, number]; events: FalconEvent[] }[] = [];
  for (const event of urgentFirst(events)) {
    if (!event.location || !event.threatId) continue;
    const at = project(event.location, zoom);
    const near = groups.find((group) => group.threatId === event.threatId && Math.hypot(group.at[0] - at[0], group.at[1] - at[1]) <= reach);
    if (near) near.events.push(event);
    else groups.push({ threatId: event.threatId, at, events: [event] });
  }
  // The marker stands on its most urgent event, so it is always a real place.
  return groups.map(({ threatId, events: own }) => ({ threatId, events: own, lat: own[0].location!.lat, lng: own[0].location!.lng }));
}

/**
 * Stacks marks that share a place: events above the camera, rollers under it. `shift` is in pixels, down is
 * positive. A mark never covers one that comes before it in the list, as long as a step is free.
 */
export function stackMarks<T extends Point & { count?: number; layer: keyof typeof STEPS }>(marks: readonly T[], zoom: number): (T & { shift: number })[] {
  const placed: { x: number; y: number; width: number }[] = [];
  return marks.map((mark) => {
    const [x, y] = project(mark, zoom);
    const width = markWidth(mark.count);
    const free = (shift: number) => placed.every((other) => Math.abs(other.y - y - shift) >= MARK_PX || Math.abs(other.x - x) >= (other.width + width) / 2);
    const shift = STEPS[mark.layer].map((step) => step * STACK_PX).find(free) ?? 0;
    placed.push({ x, y: y + shift, width });
    return { ...mark, shift };
  });
}

/** West, south, east, north of the events that have a place, or null when none has. */
export function placesOf(events: readonly FalconEvent[]): [number, number, number, number] | null {
  const places = events.flatMap((event) => event.location ?? []);
  if (!places.length) return null;
  const lats = places.map((place) => place.lat);
  const lngs = places.map((place) => place.lng);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}

/** Who raised the events of one marker: "Camera DEV-001", "2 cameras", "Manual reports" or both. */
export function raisedBy(events: readonly FalconEvent[]): string {
  const cameras = [...new Set(events.flatMap((event) => event.device ?? []))];
  const parts = [cameras.length === 1 ? `Camera ${cameras[0]}` : cameras.length > 1 ? `${cameras.length} cameras` : null, events.some((event) => !event.device) ? 'Manual reports' : null].filter(Boolean);
  return parts.length === 2 ? `${parts[0]} and manual reports` : (parts[0] ?? '');
}

/** The camera whose waiting events are exactly these, so the inbox can list the same ones. Null when it cannot. */
export function onlyCameraOf(events: readonly FalconEvent[], shown: readonly FalconEvent[]): string | null {
  const device = events[0]?.device;
  if (!device || events.some((event) => event.device !== device || event.state !== 'New')) return null;
  const same = shown.filter((event) => event.device === device && event.threatId === events[0].threatId && event.state === 'New');
  return same.length === events.length ? device : null;
}
