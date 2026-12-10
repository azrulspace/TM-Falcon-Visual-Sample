/**
 * Observed animal analysis (Animal and rodent, Analysis section): behaviour, group size, cable
 * interaction, peak hours and hotspots. Every value is read from events that already happened.
 * Behaviour comes from the activity text and group size from the camera object count, so a person
 * confirms them with the snapshot. No React, testable.
 */
import { capturedMinutesAgo, effectiveRiskKey } from '../../data/eventSelectors.ts';
import type { FalconEvent } from '../../data/events.ts';
import { haversineDistanceMeters } from '../../lib/geo.ts';

export const BEHAVIOURS = ['On the cable', 'Climbing the pole', 'On the ground', 'Not classified'] as const;
export type Behaviour = (typeof BEHAVIOURS)[number];

export const INTERACTIONS = ['Touched the cable', 'Approached the cable', 'No contact', 'Not classified'] as const;
export type Interaction = (typeof INTERACTIONS)[number];

const INTERACTION_OF: Record<Behaviour, Interaction> = {
  'On the cable': 'Touched the cable',
  'Climbing the pole': 'Approached the cable',
  'On the ground': 'No contact',
  'Not classified': 'Not classified',
};

export const GROUP_BANDS = ['One animal', '2 to 3 animals', '4 or more animals', 'Not counted'] as const;

export function speciesOf(event: Pick<FalconEvent, 'type'>): 'Monkey' | 'Bird' | 'Rodent' | 'Not identified' {
  const text = event.type.toLowerCase();
  if (/monkey/.test(text)) return 'Monkey';
  if (/bird/.test(text)) return 'Bird';
  if (/squirrel|rodent|\brats?\b/.test(text)) return 'Rodent';
  return 'Not identified';
}

export function behaviourOf(event: Pick<FalconEvent, 'type'>): Behaviour {
  const text = event.type.toLowerCase();
  if (/on the (power )?cable/.test(text)) return 'On the cable';
  if (/climbing/.test(text)) return 'Climbing the pole';
  if (/on the ground/.test(text)) return 'On the ground';
  return 'Not classified';
}

export const interactionOf = (event: Pick<FalconEvent, 'type'>): Interaction => INTERACTION_OF[behaviourOf(event)];

/** Animals counted by the camera, or null when the event carries no count (manual events). */
export function groupSizeOf(event: Pick<FalconEvent, 'attributes'>): number | null {
  const raw = event.attributes?.['detector.counts'];
  if (!raw) return null;
  try {
    const count = (JSON.parse(raw) as Record<string, number>).animal;
    return Number.isFinite(count) && count > 0 ? count : null;
  } catch {
    return null;
  }
}

const bandOf = (size: number | null) => GROUP_BANDS[size === null ? 3 : size === 1 ? 0 : size <= 3 ? 1 : 2];

const countBy = <T extends string>(labels: readonly T[], values: T[]) => labels.map((label) => ({ label, count: values.filter((value) => value === label).length }));

export function behaviourSummary(events: FalconEvent[]) {
  const sizes = events.map(groupSizeOf);
  const counted = sizes.filter((size): size is number => size !== null);
  const devices = [...new Set(events.map((event) => event.device ?? 'No device'))];
  return {
    total: events.length,
    counted: counted.length,
    largestGroup: counted.length ? Math.max(...counted) : null,
    averageGroup: counted.length ? counted.reduce((sum, size) => sum + size, 0) / counted.length : null,
    behaviours: countBy(BEHAVIOURS, events.map(behaviourOf)),
    species: countBy(['Monkey', 'Bird', 'Rodent', 'Not identified'] as const, events.map(speciesOf)),
    groups: countBy(GROUP_BANDS, sizes.map(bandOf)),
    interactions: countBy(INTERACTIONS, events.map(interactionOf)),
    byDevice: devices
      .map((device) => {
        const own = events.filter((event) => (event.device ?? 'No device') === device);
        const touched = own.filter((event) => interactionOf(event) === 'Touched the cable').length;
        const approached = own.filter((event) => interactionOf(event) === 'Approached the cable').length;
        return { device, total: own.length, touched, approached };
      })
      .sort((a, b) => b.touched + b.approached - (a.touched + a.approached) || b.total - a.total),
  };
}

/** Hour of day (0 to 23) and weekday (0 is Monday) in MYT. */
function mytParts(iso: string): { hour: number; weekday: number } | null {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return null;
  const myt = new Date(time + 8 * 3_600_000);
  return { hour: myt.getUTCHours(), weekday: (myt.getUTCDay() + 6) % 7 };
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

export function activityPattern(events: Pick<FalconEvent, 'captured'>[]) {
  const parts = events.flatMap((event) => mytParts(event.captured) ?? []);
  const hours = Array.from({ length: 24 }, (_, hour) => parts.filter((item) => item.hour === hour).length);
  const weekdays = WEEKDAYS.map((label, index) => ({ label, count: parts.filter((item) => item.weekday === index).length }));
  const peak = Math.max(0, ...hours);
  return { hours, weekdays, peakHour: peak ? hours.indexOf(peak) : null, peakCount: peak };
}

/** Events captured in the last `days` days. */
export const withinDays = <T extends FalconEvent>(events: T[], days: number, now: Date) =>
  events.filter((event) => {
    const age = capturedMinutesAgo(event, now);
    return age !== null && age <= days * 1440;
  });

export interface Hotspot {
  id: string;
  lat: number;
  lng: number;
  total: number;
  highRisk: number;
  touched: number;
  /** The camera that reported most of the events, or null for manual reports only. */
  device: string | null;
  lastSeen: string;
  eventIds: string[];
}

/** Groups events that happened within `radiusM` of each other, largest group first. */
export function hotspots(events: FalconEvent[], radiusM = 250): Hotspot[] {
  const groups: Array<{ lat: number; lng: number; events: FalconEvent[] }> = [];
  for (const event of events) {
    const point = event.location;
    if (!point) continue;
    const group = groups.find((item) => haversineDistanceMeters(item, point) <= radiusM);
    if (!group) {
      groups.push({ lat: point.lat, lng: point.lng, events: [event] });
      continue;
    }
    const size = group.events.length;
    group.lat = (group.lat * size + point.lat) / (size + 1);
    group.lng = (group.lng * size + point.lng) / (size + 1);
    group.events.push(event);
  }
  return groups
    .sort((a, b) => b.events.length - a.events.length)
    .map((group, index) => {
      const devices = group.events.flatMap((event) => event.device ?? []);
      const top = [...new Set(devices)].sort((a, b) => devices.filter((d) => d === b).length - devices.filter((d) => d === a).length)[0];
      return {
        id: `H${index + 1}`,
        lat: group.lat,
        lng: group.lng,
        total: group.events.length,
        highRisk: group.events.filter((event) => effectiveRiskKey(event) === 'high').length,
        touched: group.events.filter((event) => interactionOf(event) === 'Touched the cable').length,
        device: top ?? null,
        lastSeen: group.events.map((event) => event.captured).sort().at(-1)!,
        eventIds: group.events.map((event) => event.id),
      };
    });
}

/** The cable span whose line passes closest to a point, with its distance in metres. */
export function nearestCable(point: { lat: number; lng: number }, lines: Array<{ code: string; points: Array<[number, number]> }>): { code: string; distanceM: number } | null {
  let best: { code: string; distanceM: number } | null = null;
  const scale = Math.cos((point.lat * Math.PI) / 180);
  for (const line of lines) {
    for (let index = 1; index < line.points.length; index += 1) {
      const [ax, ay] = line.points[index - 1];
      const [bx, by] = line.points[index];
      const dx = (bx - ax) * scale;
      const dy = by - ay;
      const length = dx * dx + dy * dy;
      const share = length ? Math.max(0, Math.min(1, ((point.lng - ax) * scale * dx + (point.lat - ay) * dy) / length)) : 0;
      const distanceM = haversineDistanceMeters(point, { lat: ay + (by - ay) * share, lng: ax + (bx - ax) * share });
      if (!best || distanceM < best.distanceM) best = { code: line.code, distanceM };
    }
  }
  return best;
}
