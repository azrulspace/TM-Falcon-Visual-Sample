/**
 * Overview records of Teluk Panglima Garang, aligned to staging (17 Dec 2026): three devices and two sample cameras, the
 * newest unacknowledged events and the network totals. The events on the page: data/overviewEvents.ts.
 * Events come from data/events.ts and the network from data/overviewNetwork.ts, so the Overview
 * never becomes a second source for them. Times are relative to load time.
 */
import { formatOverviewPopupMYT, getServerNow } from '../lib/dateTime.ts';
import { STAGING_EVENTS, events, type FalconEvent } from './events.ts';
import { CAMERA_PLACES } from './eventSeed.ts';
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

/** How many events the Needs attention list shows. The rest is behind View all events. */
export const ATTENTION_PAGE_SIZE = 30;

const loadedAt = getServerNow();
const minutesAgo = (minutes: number) => new Date(loadedAt.getTime() - minutes * 60_000).toISOString();
const eventsOf = (deviceId: string) => events.filter((event) => event.device === deviceId).length;

interface DeviceSeed extends Pick<StagingDevice, 'id' | 'rawId' | 'alias' | 'serial' | 'type' | 'model' | 'manufacturer' | 'installedPoleId' | 'batteryPercent' | 'lastContactMinutesAgo'> {
  x: number;
  y: number;
  place: { lat: number; lng: number };
  /** Still reports now and then, so it is not offline. */
  stale?: boolean;
}

const device = ({ x, y, place, stale, ...seed }: DeviceSeed): StagingDevice => {
  const connectivity = seed.lastContactMinutesAgo <= HEARTBEAT_THRESHOLD_MINUTES ? 'Online' : stale ? 'Stale' : 'Offline';
  return {
    ...seed,
    name: seed.id,
    site: NETWORK_SITE,
    connectivity,
    status: connectivity.toLowerCase() as StagingDevice['status'],
    registryStatus: connectivity,
    lastContactAt: minutesAgo(seed.lastContactMinutesAgo),
    eventCount: eventsOf(seed.id),
    hasLocation: true,
    coordinates: { x, y, lat: place.lat, lng: place.lng },
  };
};

/** The three cameras of the staging snapshot. Asset maps shows only these. */
export const snapshotDevices: StagingDevice[] = [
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

/** The cameras of the Overview: staging, and the two that raise the construction events of the sample data. */
export const stagingDevices: StagingDevice[] = [
  ...snapshotDevices,
  device({
    id: 'DEV-003', rawId: 'DEV_003', serial: 'SN_DEV_003', type: 'Camera', model: 'DS-2CFSP4/4G', manufacturer: 'Hikvision',
    installedPoleId: 'TGP_P004', batteryPercent: 79, lastContactMinutesAgo: 190, stale: true, x: 120, y: 390, place: CAMERA_PLACES['DEV-003'],
  }),
  device({
    id: 'DEV-005', rawId: 'DEV_005', serial: 'SN_DEV_005', type: 'Camera', model: 'DS-2CFSP4/4G', manufacturer: 'Hikvision',
    installedPoleId: 'TGP_P005', batteryPercent: 77, lastContactMinutesAgo: 6, x: 252, y: 312, place: CAMERA_PLACES['DEV-005'],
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

/** Every network and device count of the Overview, from the records above. */
export function getOverviewMetrics() {
  const { rt, fdc, fdp, fcbl, fdcbl, jnt } = NETWORK_TOTALS;
  const onlineDevicesCount = stagingDevices.filter((item) => item.connectivity === 'Online').length;
  const assetsCount = rt + fdc + fdp;
  const cablesCount = fcbl + fdcbl + jnt;
  return {
    attentionDevicesCount: attentionDevices.length,
    assetsCount,
    cablesCount,
    devicesCount: stagingDevices.length,
    onlineDevicesCount,
    offlineDevicesCount: stagingDevices.length - onlineDevicesCount,
    /** Assets and devices badge: every record of the site. */
    totalAssetsBadgeCount: assetsCount + cablesCount + stagingDevices.length,
  };
}
