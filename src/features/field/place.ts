/**
 * Places of the field app. A forecast street carries the cabinet areas it crosses, not a line, so its
 * place is the middle of the street boxes of its first cabinet area that the network draws. Any other
 * place is named by the street it is on, else by its nearest cabinet. Pure.
 */
import { haversineDistanceMeters } from '../../lib/geo.ts';
import { PREDICTIONS, type StreetFacts } from '../predictive/data.ts';
import { NAMED_STREETS, streetBoxes, type StreetBox } from '../threats/hotspots/zones.ts';

export interface Point {
  lat: number;
  lng: number;
}

export function streetPlace(street: Pick<StreetFacts, 'areas'>): (Point & { cabinet: string }) | null {
  for (const cabinet of street.areas) {
    const boxes = streetBoxes().filter((box) => box.cabinet === cabinet);
    if (!boxes.length) continue;
    const lat = boxes.reduce((sum, box) => sum + box.lat, 0) / boxes.length;
    const lng = boxes.reduce((sum, box) => sum + box.lng, 0) / boxes.length;
    return { lat, lng, cabinet };
  }
  return null;
}

/** The forecast row of a street of Animal and rodent, by name. */
export const forecastStreet = (name: string | null | undefined) => (name ? (PREDICTIONS.animal?.streets.find((item) => item.street.name === name) ?? null) : null);

const STREET_REACH_M = 40;
const CABINET_REACH_M = 400;

function onStreet(place: Point, line: ReadonlyArray<readonly [number, number]>): boolean {
  const mLat = 110_574;
  const mLng = mLat * Math.cos((place.lat * Math.PI) / 180);
  return line.slice(1).some((end, index) => {
    const start = line[index];
    const [ax, ay] = [(start[0] - place.lng) * mLng, (start[1] - place.lat) * mLat];
    const [dx, dy] = [(end[0] - start[0]) * mLng, (end[1] - start[1]) * mLat];
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(ax + t * dx, ay + t * dy) <= STREET_REACH_M;
  });
}

/** The nearest cabinet code, such as C016, or null when none is close. */
export function cabinetNear(place: Point): string | null {
  let nearest: { box: StreetBox; metres: number } | null = null;
  for (const box of streetBoxes()) {
    const metres = haversineDistanceMeters(place, box);
    if (metres <= CABINET_REACH_M && (!nearest || metres < nearest.metres)) nearest = { box, metres };
  }
  return nearest?.box.cabinet.replace('TPG_', '') ?? null;
}

/** The street of a place, else its nearest cabinet, for a headline. `near` is what comes after it. */
export function placeParts(place: Point | null | undefined): { title: string; near: string | null } {
  if (!place) return { title: 'Place not known', near: null };
  const street = NAMED_STREETS.find((item) => onStreet(place, item.line))?.name;
  const cabinet = cabinetNear(place);
  if (street) return { title: street, near: cabinet && `near cabinet ${cabinet}` };
  return { title: cabinet ? `Cabinet ${cabinet}` : 'Pin on the map', near: null };
}

/** What people call a place: "Jalan Manggis, near C016", "Near cabinet C022", or null when nothing is close. */
export function placeName(place: Point | null | undefined): string | null {
  if (!place) return null;
  const street = NAMED_STREETS.find((item) => onStreet(place, item.line))?.name;
  const cabinet = cabinetNear(place);
  if (street) return cabinet ? `${street}, near ${cabinet}` : street;
  return cabinet ? `Near cabinet ${cabinet}` : null;
}

/** Opens the maps app of the phone with the way to a place. */
export const directionsUrl = (place: Point) => `https://www.google.com/maps/dir/?api=1&destination=${place.lat.toFixed(6)},${place.lng.toFixed(6)}`;
