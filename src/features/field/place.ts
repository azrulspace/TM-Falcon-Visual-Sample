/**
 * Places of the AI assist cards. A forecast street carries the cabinet areas it crosses, not a line,
 * so its place is the middle of the street boxes of its first cabinet area that the network draws.
 * Pure.
 */
import { PREDICTIONS, type StreetFacts } from '../predictive/data.ts';
import { streetBoxes } from '../threats/hotspots/zones.ts';

export function streetPlace(street: Pick<StreetFacts, 'areas'>): { lat: number; lng: number; cabinet: string } | null {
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
export const forecastStreet = (name: string | null) => (name ? (PREDICTIONS.animal?.streets.find((item) => item.street.name === name) ?? null) : null);
