/**
 * Overview records of Teluk Panglima Garang, aligned to staging (17 Dec 2026): three devices, the
 * newest unacknowledged events, the network totals and the counts of the stats bar and badges.
 * Events come from data/events.ts and the network from data/overviewNetwork.ts, so the Overview
 * never becomes a second source for them. Times are relative to load time.
 */
import { isInRange, mytDay, type DateRange } from '../lib/calendar.ts';
import { formatOverviewPopupMYT, getServerNow, parseDate } from '../lib/dateTime.ts';
import { EMPTY_VALUE } from '../lib/utils.ts';
import { STAGING_EVENTS, type FalconEvent } from './events.ts';
import { ASSET_KIND_LABELS, NETWORK_SITE, NETWORK_TOTALS, getOverviewNetwork, type NetworkAssetKind } from './overviewNetwork.ts';
import { LAST_CONTACT_MINUTES, SNAPSHOT_PLACES } from './stagingAnimalEvents.ts';

export interface StagingDevice {
  id: string;
  rawId: string;
  name: string;
  alias?: string;
  serial: string;
  type?: string | null;
  model?: string | null;
  manufacturer?: string | null;
  installedPoleId?: string | null;
  site: string;
  connectivity: 'Online' | 'Offline' | 'Stale';
  status: 'online' | 'offline' | 'stale';
  lastContactAt: string;
  lastContactMinutesAgo: number;
  batteryPercent?: number | null;
  /** The status the device register holds, shown as a neutral tag. */
  registryStatus: string;
  eventCount: number;
  hasLocation: boolean;
  coordinates: { x: number; y: number; lat: number; lng: number };
}

export interface StagingAsset {
  id: string;
  code: string;
  name: string;
  type: NetworkAssetKind;
  group: string;
  category: string;
  featureState: string;
  site: string;
  hasLocation: boolean;
  coordinates: { lat: number; lng: number };
}

export interface StagingEvent {
  id: string;
  rawId: string;
  title: string;
  capturedAt: string;
  capturedDisplayMYT: string;
  detection: string;
  deviceId: string;
  deviceName: string;
  deviceAlias?: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  severity: 'low' | 'medium' | 'high' | 'critical';
  hasLocation: boolean;
  location: { lat: number; lng: number; name: string };
  snapshotUrl?: string;
  clipState: 'not_requested' | 'requesting' | 'ready' | 'not_available' | 'expired' | 'failed';
}

/** A roller marker of the Deterrent module, drawn with the assets. */
export interface StagingRoller {
  id: string;
  code: string;
  name: string;
  category: string;
  featureState: string;
  site: string;
  coordinates: { lat: number; lng: number };
}

/** Default view of the site, the same extent as staging. */
export const OVERVIEW_SITE_CENTER = {
  name: NETWORK_SITE,
  lat: 2.9224,
  lng: 101.4571,
  zoom: 14.3,
} as const;

/** If the last contact is older than this many minutes, a camera is no longer Online. */
export const HEARTBEAT_THRESHOLD_MINUTES = 60;

/** How many events the Needs attention list loads. More are waiting, so the counts show a plus. */
export const ATTENTION_PAGE_SIZE = 30;

const loadedAt = getServerNow();
const minutesAgo = (minutes: number) => new Date(loadedAt.getTime() - minutes * 60_000).toISOString();
const eventsOf = (deviceId: string) => STAGING_EVENTS.filter((event) => event.device === deviceId).length;

interface DeviceSeed extends Pick<StagingDevice, 'id' | 'rawId' | 'alias' | 'serial' | 'type' | 'model' | 'manufacturer' | 'installedPoleId' | 'batteryPercent' | 'lastContactMinutesAgo'> {
  x: number;
  y: number;
  place: { lat: number; lng: number };
}

const device = ({ x, y, place, ...seed }: DeviceSeed): StagingDevice => {
  const online = seed.lastContactMinutesAgo <= HEARTBEAT_THRESHOLD_MINUTES;
  return {
    ...seed,
    name: seed.id,
    site: NETWORK_SITE,
    connectivity: online ? 'Online' : 'Offline',
    status: online ? 'online' : 'offline',
    registryStatus: online ? 'Online' : 'Offline',
    lastContactAt: minutesAgo(seed.lastContactMinutesAgo),
    eventCount: eventsOf(seed.id),
    hasLocation: true,
    coordinates: { x, y, lat: place.lat, lng: place.lng },
  };
};

export const stagingDevices: StagingDevice[] = [
  device({
    id: 'DEV-001', rawId: 'DEV_001', alias: 'KT-01-GQ7752681', serial: 'GQ7752681', type: 'Camera', model: 'DS-2CFSP4/4G', manufacturer: 'Hikvision',
    installedPoleId: 'TGP_P010', batteryPercent: null, lastContactMinutesAgo: 4, x: 260, y: 310, place: SNAPSHOT_PLACES.jalanManggis,
  }),
  device({
    id: 'GS6306385', rawId: 'GS6306385', alias: 'SEL-01-GS6306385', serial: 'GS6306385', type: 'Camera', model: 'DS-2CFSP4/4G', manufacturer: 'Hikvision',
    installedPoleId: null, batteryPercent: null, lastContactMinutesAgo: LAST_CONTACT_MINUTES.GS6306385, x: 250, y: 350, place: SNAPSHOT_PLACES.jalanKokoCamera,
  }),
  device({
    id: 'GS6306423', rawId: 'GS6306423', alias: 'KT-002', serial: 'GS6306423', type: 'Camera', model: 'DS-2CFSP4/4G', manufacturer: 'Hikvision',
    installedPoleId: null, batteryPercent: null, lastContactMinutesAgo: LAST_CONTACT_MINUTES.GS6306423, x: 238, y: 388, place: SNAPSHOT_PLACES.jalanManggisKt002,
  }),
];

/** Devices that need attention: every device that is not online, newest contact first. */
export const attentionDevices: StagingDevice[] = stagingDevices
  .filter((item) => item.connectivity !== 'Online')
  .sort((a, b) => a.lastContactMinutesAgo - b.lastContactMinutesAgo);

/** The RT and FDC of the network. Distribution points and cables are read from the network itself. */
export const stagingAssets: StagingAsset[] = getOverviewNetwork()
  .assets.filter((asset) => asset.kind !== 'fdp')
  .map((asset) => ({
    id: asset.id,
    code: asset.code,
    name: asset.name,
    type: asset.kind,
    ...ASSET_KIND_LABELS[asset.kind],
    featureState: asset.featureState,
    site: NETWORK_SITE,
    hasLocation: true,
    coordinates: { lat: asset.lat, lng: asset.lng },
  }));

/** The two rollers of the site, both on Jalan Manggis. */
export const stagingRollers: StagingRoller[] = [
  { code: 'TPG_ROL_001', lat: 2.92365, lng: 101.45324 },
  { code: 'TPG_ROL_002', lat: 2.92367, lng: 101.46858 },
].map(({ code, lat, lng }) => ({ id: code, code, name: code, category: 'ROL · Roller', featureState: 'As-Built / In Service', site: NETWORK_SITE, coordinates: { lat, lng } }));

/** Maps an event to the record the Overview popup and map read. */
export function toOverviewEvent(event: FalconEvent): StagingEvent {
  const source = stagingDevices.find((item) => item.id === event.device);
  return {
    id: event.id,
    rawId: event.id.replace(/-/g, '_'),
    title: event.type,
    capturedAt: event.captured,
    capturedDisplayMYT: formatOverviewPopupMYT(event.captured),
    detection: event.detection,
    deviceId: event.device ?? '',
    deviceName: source?.name ?? event.device ?? '',
    deviceAlias: source?.alias,
    priority: event.priority,
    severity: event.priority.toLowerCase() as StagingEvent['severity'],
    hasLocation: Boolean(event.location),
    location: { lat: event.location?.lat ?? 0, lng: event.location?.lng ?? 0, name: event.location?.label ?? 'Teluk Panglima Garang' },
    snapshotUrl: event.snapshots[0],
    clipState: 'not_requested',
  };
}

/** Every event of the staging snapshot, newest first. */
export const allOverviewEvents: StagingEvent[] = STAGING_EVENTS.map(toOverviewEvent);

/** The first page of events that nobody acknowledged yet. */
export const stagingAttentionEvents: StagingEvent[] = STAGING_EVENTS.filter((event) => event.state === 'New')
  .slice(0, ATTENTION_PAGE_SIZE)
  .map(toOverviewEvent);

/** A count that shows a plus when the list holds more than it loaded. */
export const cappedCount = (count: number, capped: boolean) => `${count}${capped ? '+' : ''}`;

/** What the Overview shows: the events waiting now, or those of the picked History dates. */
export interface OverviewWindow {
  mode: 'Active now' | 'History';
  range: DateRange | null;
}

const ACTIVE_NOW: OverviewWindow = { mode: 'Active now', range: null };

/** Every event of a window, newest first: the ones nobody acknowledged yet, or those of the picked dates. */
export function getOverviewMapEvents({ mode, range }: OverviewWindow = ACTIVE_NOW): StagingEvent[] {
  if (mode === 'History' && !range) return [];
  return STAGING_EVENTS.filter((event) => {
    if (mode === 'Active now') return event.state === 'New';
    const captured = parseDate(event.captured);
    return captured !== null && isInRange(mytDay(captured), range);
  }).map(toOverviewEvent);
}

/** The loaded events of a window. `total` is null in History until dates are picked. */
export function getOverviewEvents(window: OverviewWindow = ACTIVE_NOW): { list: StagingEvent[]; total: number | null } {
  if (window.mode === 'History' && !window.range) return { list: [], total: null };
  const all = getOverviewMapEvents(window);
  return { list: all.slice(0, ATTENTION_PAGE_SIZE), total: all.length };
}

/** Every count of the Overview, from the records above. */
export function getOverviewMetrics(window: OverviewWindow = ACTIVE_NOW) {
  const { list, total } = getOverviewEvents(window);
  const hasMoreEvents = (total ?? 0) > list.length;
  const attentionDevicesCount = attentionDevices.length;
  const { rt, fdc, fdp, fcbl, fdcbl, jnt } = NETWORK_TOTALS;
  const assetsCount = rt + fdc + fdp;
  const cablesCount = fcbl + fdcbl + jnt;
  const devicesCount = stagingDevices.length;
  const onlineDevicesCount = stagingDevices.filter((item) => item.connectivity === 'Online').length;
  return {
    eventsInList: list.length,
    eventsLabel: total === null ? EMPTY_VALUE : cappedCount(list.length, hasMoreEvents),
    attentionDevicesCount,
    /** Bell badge: the loaded events and the devices needing attention. */
    bellBadgeCount: list.length + attentionDevicesCount,
    bellBadgeLabel: cappedCount(list.length + attentionDevicesCount, hasMoreEvents),
    assetsCount,
    cablesCount,
    devicesCount,
    onlineDevicesCount,
    offlineDevicesCount: devicesCount - onlineDevicesCount,
    /** Assets and devices badge: every record of the site. */
    totalAssetsBadgeCount: assetsCount + cablesCount + devicesCount,
  };
}
