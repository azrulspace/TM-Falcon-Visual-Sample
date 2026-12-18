/** Cable line shapes. They are generated from the cable id, so a shape never changes. */
import { haversineDistanceMeters } from '../../lib/geo.ts';
import { hashText, seededRandom } from './mockData.ts';
import type { Cable } from './types.ts';

export type LinePoint = [lng: number, lat: number];

export function lineLengthM(line: LinePoint[]): number {
  let total = 0;
  for (let index = 1; index < line.length; index += 1) {
    total += haversineDistanceMeters({ lat: line[index - 1][1], lng: line[index - 1][0] }, { lat: line[index][1], lng: line[index][0] });
  }
  return total;
}

/** Spacing of the imagined street grid, in degrees (about seventy metres). */
const STREET = 0.00065;

/**
 * The line of a cable around its home site, following a street like grid. The shape depends on
 * the cable id only (or is the known route of the cable), so moving the record to another site never changes it.
 */
export function cableLine(cable: Pick<Cable, 'id' | 'lengthM' | 'path'>, home: { lat: number; lng: number }): LinePoint[] {
  if (cable.path) return cable.path;
  const random = seededRandom(hashText(cable.id));
  const snap = (offset: number) => Math.round(offset / STREET) * STREET;
  const start: LinePoint = [home.lng + snap((random() - 0.5) * 0.06), home.lat + snap((random() - 0.5) * 0.048)];
  const points: LinePoint[] = [start];
  let eastward = random() < 0.5;
  const direction = [random() < 0.5 ? 1 : -1, random() < 0.5 ? 1 : -1];
  const steps = 1 + Math.floor(random() * 3);
  for (let index = 0; index < steps; index += 1) {
    const [lng, lat] = points[points.length - 1];
    const reach = STREET * (1 + Math.floor(random() * 2));
    points.push(eastward ? [lng + direction[0] * reach, lat] : [lng, lat + direction[1] * reach]);
    eastward = !eastward;
  }
  if (!cable.lengthM) return points;
  // Stretch or shrink around the start so the line measures the recorded length.
  const factor = cable.lengthM / lineLengthM(points);
  return points.map(([lng, lat]) => [start[0] + (lng - start[0]) * factor, start[1] + (lat - start[1]) * factor]);
}

export function lineMidpoint(line: LinePoint[]): { lat: number; lng: number } {
  const half = lineLengthM(line) / 2;
  let walked = 0;
  for (let index = 1; index < line.length; index += 1) {
    const part = lineLengthM([line[index - 1], line[index]]);
    if (walked + part >= half && part > 0) {
      const share = (half - walked) / part;
      return {
        lng: line[index - 1][0] + (line[index][0] - line[index - 1][0]) * share,
        lat: line[index - 1][1] + (line[index][1] - line[index - 1][1]) * share,
      };
    }
    walked += part;
  }
  return { lng: line[0][0], lat: line[0][1] };
}

/** The point of a line that is closest to a place, with the distance in metres. */
export function closestOnLine(line: LinePoint[], place: { lat: number; lng: number }): { lat: number; lng: number; metres: number } {
  // Flat metres round the place are exact enough over the length of a cable span.
  const mLat = 110_574;
  const mLng = mLat * Math.cos((place.lat * Math.PI) / 180);
  let best = { lat: line[0][1], lng: line[0][0], metres: Infinity };
  for (let index = 0; index < line.length; index += 1) {
    const [lngA, latA] = line[Math.max(0, index - 1)];
    const [lngB, latB] = line[index];
    const [ax, ay] = [(lngA - place.lng) * mLng, (latA - place.lat) * mLat];
    const [dx, dy] = [(lngB - lngA) * mLng, (latB - latA) * mLat];
    const size = dx * dx + dy * dy;
    const share = size ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / size)) : 0;
    const metres = Math.hypot(ax + dx * share, ay + dy * share);
    if (metres < best.metres) best = { lat: latA + (latB - latA) * share, lng: lngA + (lngB - lngA) * share, metres };
  }
  return best;
}
