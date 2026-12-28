/**
 * The round markers of the Overview map: the events of each threat, the cameras and the rollers.
 * Events never depend on the cameras. Pure, reached by tests.
 */
import type { ThreatId } from '../features/threats/types.ts';
import type { FalconEvent } from './events.ts';
import { effectiveRiskKey } from './eventSelectors.ts';
import { groupEvents, spreadMarks } from './overviewEvents.ts';
import type { StagingDevice, StagingRoller } from './overviewStagingFixtures.ts';

export type MarkerTone = 'high' | 'medium' | 'low' | 'none' | 'online' | 'offline' | 'stale' | 'roller';

export interface OverviewMarker {
  id: string;
  tone: MarkerTone;
  /** The mark inside: the icon of a threat, a camera, a roller, or "!" for an event without a threat icon. */
  mark: ThreatId | 'camera' | 'roller' | '!';
  /** How many events it stands for. Shown from two. */
  count?: number;
  /** The layer that shows it. Overview events have no layer here: the page passes only the threats that are on. */
  layer: 'rollers' | 'devices' | 'events';
  lat: number;
  lng: number;
  /** Pixels to the side, so it does not cover another marker. */
  shift?: number;
  title: string;
  subtitle: string;
  /** What a click opens: a popup, a page (`route`), or the list of its events (`list`). */
  target: { type: 'event' | 'device' | 'asset'; id: string } | { route: string } | { list: true };
  /** Every record this marker stands for, so it stays selected for each of them. */
  memberIds: string[];
}

export interface MarkerInput {
  /** The events to draw, only of the threats that are on. */
  events: readonly FalconEvent[];
  devices: readonly StagingDevice[];
  rollers: readonly StagingRoller[];
  zoom: number;
  threatName: (id: ThreatId) => string;
  /** True for an event the popup cannot read. It opens its own page. */
  opensPage?: (event: FalconEvent) => boolean;
}

export function buildOverviewMarkers({ events, devices, rollers, zoom, threatName, opensPage = () => false }: MarkerInput): OverviewMarker[] {
  const groups = groupEvents(events, zoom).map(({ threatId, events: own, lat, lng }): OverviewMarker => {
    const [first] = own;
    const level = effectiveRiskKey(first);
    return {
      id: `${threatId}:${first.id}`,
      tone: level,
      mark: threatId,
      count: own.length,
      layer: 'events',
      lat,
      lng,
      title: own.length === 1 ? first.id : `${own.length.toLocaleString('en-US')} events`,
      subtitle: own.length === 1 ? first.type : `${threatName(threatId)} · ${level === 'none' ? 'not rated' : `highest priority ${level}`}`,
      target: own.length > 1 ? { list: true } : opensPage(first) ? { route: first.uuid ?? first.id } : { type: 'event', id: first.id },
      memberIds: own.map((event) => event.id),
    };
  });
  const cameras = devices.map((device): OverviewMarker => ({
    id: device.id,
    tone: device.status,
    mark: 'camera',
    layer: 'devices',
    lat: device.coordinates.lat,
    lng: device.coordinates.lng,
    title: device.id,
    subtitle: `Camera · ${device.connectivity}`,
    target: { type: 'device', id: device.id },
    memberIds: [device.id],
  }));
  const rollerMarks = rollers.map((roller): OverviewMarker => ({
    id: roller.id,
    tone: 'roller',
    mark: 'roller',
    layer: 'rollers',
    lat: roller.coordinates.lat,
    lng: roller.coordinates.lng,
    title: roller.code,
    subtitle: roller.category,
    target: { type: 'asset', id: roller.code },
    memberIds: [roller.id],
  }));
  // Events keep their place and cameras and rollers move. The last one draws on top, so the most urgent comes last.
  return spreadMarks([...groups, ...cameras, ...rollerMarks], zoom).reverse();
}
