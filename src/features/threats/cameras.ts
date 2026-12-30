/** What the cameras of a threat saw: the latest event and how many events since a moment. Pure. */
import type { FalconEvent } from '../../data/events.ts';
import { CAMERA_PLACES } from '../../data/eventSeed.ts';
import { getCapturedInstant } from '../../lib/dateTime.ts';

const timeOf = (event: FalconEvent) => getCapturedInstant(event.captured)?.date.getTime() ?? 0;

/** The newest event of every camera. */
export function latestByCamera(events: readonly FalconEvent[]): Map<string, FalconEvent> {
  const latest = new Map<string, FalconEvent>();
  for (const event of events) {
    const current = event.device ? latest.get(event.device) : undefined;
    if (event.device && (!current || timeOf(event) > timeOf(current))) latest.set(event.device, event);
  }
  return latest;
}

/** Events of one camera from a moment on, in milliseconds. */
export const cameraEventsSince = (events: readonly FalconEvent[], camera: string, since: number) => events.filter((event) => event.device === camera && timeOf(event) >= since);

/** Where a camera stands: the same place as its events. */
export const placeOfCamera = (camera: { identifier: string; location?: { lat: number; lng: number } | null }) => CAMERA_PLACES[camera.identifier] ?? camera.location ?? null;
