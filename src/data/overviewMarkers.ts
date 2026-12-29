/**
 * The round markers of the Overview map: the most urgent event of each camera, every manual event,
 * the cameras without events and the rollers. Pure, reached by tests.
 */
import type { FalconEvent } from './events.ts';
import { effectiveRiskKey } from './eventSelectors.ts';
import { urgentFirst } from './overviewEvents.ts';
import type { StagingDevice, StagingRoller } from './overviewStagingFixtures.ts';

export type MarkerTone = 'high' | 'medium' | 'low' | 'none' | 'online' | 'offline' | 'stale' | 'roller';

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

export interface MarkerInput {
  events: readonly FalconEvent[];
  devices: readonly StagingDevice[];
  rollers: readonly StagingRoller[];
  /** True for an event the popup cannot read. It opens its own page. */
  opensPage?: (event: FalconEvent) => boolean;
}

export function buildOverviewMarkers({ events, devices, rollers, opensPage = () => false }: MarkerInput): OverviewMarker[] {
  const located = urgentFirst(events.filter((event) => event.location));
  const targetOf = (event: FalconEvent): OverviewMarker['target'] => (opensPage(event) ? { route: event.uuid ?? event.id } : { type: 'event', id: event.id });
  const cameras = devices.map((device): OverviewMarker => {
    const own = located.filter((event) => event.device === device.id);
    const place = { id: device.id, layer: 'devices' as const, lat: device.coordinates.lat, lng: device.coordinates.lng };
    const [first] = own;
    if (!first) {
      return { ...place, tone: device.status, glyph: 'D', title: device.id, subtitle: `Device · ${device.connectivity}`, target: { type: 'device', id: device.id }, memberIds: [device.id] };
    }
    return {
      ...place,
      tone: effectiveRiskKey(first),
      glyph: '!',
      title: first.id,
      subtitle: `${device.id} · ${own.length.toLocaleString('en-US')} ${own.length === 1 ? 'event' : 'events'}`,
      target: targetOf(first),
      memberIds: [device.id, ...own.map((event) => event.id)],
    };
  });
  const cameraIds = new Set(devices.map((device) => device.id));
  const reported = located
    .filter((event) => !event.device || !cameraIds.has(event.device))
    .map((event): OverviewMarker => ({
      id: event.id,
      tone: effectiveRiskKey(event),
      glyph: '!',
      layer: 'devices',
      lat: event.location!.lat,
      lng: event.location!.lng,
      title: event.id,
      subtitle: event.type,
      target: targetOf(event),
      memberIds: [event.id],
    }));
  const rollerMarkers = rollers.map((roller): OverviewMarker => ({
    id: roller.id,
    tone: 'roller',
    glyph: null,
    layer: 'assets',
    lat: roller.coordinates.lat,
    lng: roller.coordinates.lng,
    title: roller.code,
    subtitle: 'ROL · Roller',
    target: { type: 'asset', id: roller.code },
    memberIds: [roller.id],
  }));
  // The last one draws on top: the most urgent event.
  return [...rollerMarkers, ...cameras, ...reported.reverse()];
}
