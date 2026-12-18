/**
 * The zone of an event: the cabinet area, street and cables it most likely belongs to. Staging works
 * this out from the cable plan, which this prototype does not hold, so the values of the one camera
 * on site are kept as staging shows them. An event at another place has no zone. Reached by tests.
 */
import { haversineDistanceMeters } from '../../lib/geo.ts';

export interface EventZone {
  match: 'Likely';
  reason: string;
  cabinets: ReadonlyArray<{ code: string; metres: number }>;
  nearestPoint: { code: string; metres: number };
  street: { name: string; metres: number };
  likelyOn: string;
  fibres: ReadonlyArray<{ label: string; value: string; likely?: boolean }>;
  notes: readonly string[];
}

const CAMERA_PLACE = { lat: 2.923637, lng: 101.468205 };
/** An event within this distance of the camera shares its zone, in metres. */
const SAME_PLACE_M = 5;

const CAMERA_ZONE: EventZone = {
  match: 'Likely',
  reason: 'The nearest distribution point is 50–150 m away.',
  cabinets: [
    { code: 'TPG_C016', metres: 75 },
    { code: 'TPG_C030', metres: 90 },
  ],
  nearestPoint: { code: 'TPG_C016_DP0095', metres: 75 },
  street: { name: 'Jalan Manggis', metres: 0 },
  likelyOn: 'Distribution fibre',
  fibres: [
    { label: 'Feeder fibre', value: 'None within 200 m' },
    { label: 'Distribution fibre', value: 'FD4 · 0 m', likely: true },
    { label: 'Drop fibre', value: 'Not in NEPS' },
  ],
  notes: [
    'On a distribution cable (within 15 m): the cut is on the span between distribution points.',
    'On a boundary: TPG_C030 has a point 90 m away, within 20 m of the nearest. Check the cabinet if it matters.',
  ],
};

/** The zone of a place, or null when it is not known. */
export function zoneOfPlace(place: { lat: number; lng: number } | null | undefined): EventZone | null {
  return place && haversineDistanceMeters(place, CAMERA_PLACE) <= SAME_PLACE_M ? CAMERA_ZONE : null;
}
