/**
 * The round markers of the Overview map: the latest event of each camera, every located manual
 * event, the cameras without events and the rollers. Pure, reached by tests.
 */
import type { StagingDevice, StagingEvent, StagingRoller } from './overviewStagingFixtures.ts';

export type MarkerTone = 'high' | 'medium' | 'low' | 'online' | 'offline' | 'stale' | 'roller';

export interface OverviewMarker {
  id: string;
  tone: MarkerTone;
  /** "!" for events, "D" for devices, null for a roller, which shows its icon. */
  glyph: '!' | 'D' | null;
  /** The layer that shows it. Rollers belong to the assets, everything else to the devices. */
  layer: 'assets' | 'devices';
  lat: number;
  lng: number;
  title: string;
  subtitle: string;
  /** What a click opens. `route` opens the event page instead of the popup. */
  target: { type: 'event' | 'device' | 'asset'; id: string } | { route: string };
  /** Every record this marker stands for, so it stays selected for each of them. */
  memberIds: string[];
}

export interface ManualPin {
  id: string;
  routeId: string;
  title: string;
  priority: string;
  lat: number;
  lng: number;
}

const toneOf = (severity: string): MarkerTone => (severity === 'high' || severity === 'critical' ? 'high' : severity === 'medium' ? 'medium' : 'low');

export function buildOverviewMarkers({ events, devices, rollers, manual = [] }: { events: StagingEvent[]; devices: StagingDevice[]; rollers: StagingRoller[]; manual?: ManualPin[] }): OverviewMarker[] {
  const located = events.filter((event) => event.hasLocation);
  const cameras = devices.map((device): OverviewMarker => {
    const own = located.filter((event) => event.deviceId === device.id);
    const place = { id: device.id, layer: 'devices' as const, lat: device.coordinates.lat, lng: device.coordinates.lng };
    const [latest] = own;
    if (!latest) {
      return { ...place, tone: device.status, glyph: 'D', title: device.id, subtitle: `Device · ${device.connectivity}`, target: { type: 'device', id: device.id }, memberIds: [device.id] };
    }
    return {
      ...place,
      tone: toneOf(latest.severity),
      glyph: '!',
      title: latest.id,
      subtitle: own.length === 1 ? `${device.id} · 1 event` : `${device.id} · ${own.length} events`,
      target: { type: 'event', id: latest.id },
      memberIds: [device.id, ...own.map((event) => event.id)],
    };
  });
  const reported = located
    .filter((event) => !devices.some((device) => device.id === event.deviceId))
    .map((event): OverviewMarker => ({
      id: event.id,
      tone: toneOf(event.severity),
      glyph: '!',
      layer: 'devices',
      lat: event.location.lat,
      lng: event.location.lng,
      title: event.id,
      subtitle: event.title,
      target: { type: 'event', id: event.id },
      memberIds: [event.id],
    }));
  const added = manual.map((pin): OverviewMarker => ({
    id: pin.id,
    tone: toneOf(pin.priority.toLowerCase()),
    glyph: '!',
    layer: 'devices',
    lat: pin.lat,
    lng: pin.lng,
    title: pin.id,
    subtitle: pin.title,
    target: { route: pin.routeId },
    memberIds: [pin.id],
  }));
  const rollerMarkers = rollers.map((roller): OverviewMarker => ({
    id: roller.id,
    tone: 'roller',
    glyph: null,
    layer: 'assets',
    lat: roller.coordinates.lat,
    lng: roller.coordinates.lng,
    title: roller.code,
    subtitle: roller.category,
    target: { type: 'asset', id: roller.code },
    memberIds: [roller.id],
  }));
  return [...rollerMarkers, ...cameras, ...reported, ...added];
}
