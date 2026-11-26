import {
  stagingAssets,
  stagingDevices,
  stagingAttentionEvents,
} from './overviewStagingFixtures.ts';
import {
  POINT_ASSET_META,
  CABLE_TYPE_META,
  type PointAssetCode,
  type CableTypeCode,
} from '../components/map/mapConfig.ts';
import { normalizeConnectivityState } from './deviceSelectors.ts';
import type { DeviceConnectivityState } from '../types/devices.ts';

export interface BaseAssetMapFeature {
  id: string;
  code: string;
  name: string;
  category: string;
  site: string;
  hasLocation: boolean;
  isPreviewSample?: boolean;
}

export interface PointAssetMapFeature extends BaseAssetMapFeature {
  kind: 'asset';
  assetType: PointAssetCode; // 'RT' | 'FDC' | 'FDP' | 'ROL'
  featureState: string;
  coordinates: { lat: number; lng: number } | null;
  /** Roller-to-cable relation (e.g. 'FDCBL · FD6') */
  parentCableCode?: string;
  parentCableType?: CableTypeCode;
  linkedDeviceIds?: string[];
  connectedCableCodes?: string[];
  detailRoute?: string | null;
}

export interface CableMapFeature extends BaseAssetMapFeature {
  kind: 'cable';
  cableType: CableTypeCode; // 'FCBL' | 'FDCBL' | 'JNT' | 'TRUNK'
  featureState: string;
  path: Array<[number, number]> | null; // [lng, lat][]
  fromCode?: string;
  toCode?: string;
  lengthMeters?: number;
  detailRoute?: string | null;
}

export interface DeviceMapFeature extends BaseAssetMapFeature {
  kind: 'device';
  alias?: string;
  serial: string;
  deviceType: string | null;
  model: string | null;
  manufacturer: string | null;
  installedPoleId: string | null;
  isInstalled: boolean;
  connectivityState: DeviceConnectivityState;
  lastContactAt: string | null;
  batteryPercent: number | null;
  eventCount: number;
  isCamera: boolean;
  coordinates: { lat: number; lng: number } | null;
  detailRoute: string;
}

export interface LatestEventMapFeature extends BaseAssetMapFeature {
  kind: 'event';
  title: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  severity: 'low' | 'medium' | 'high' | 'critical';
  deviceId: string;
  capturedAt: string;
  detection: string;
  snapshotUrl?: string;
  isSimulated?: boolean;
  coordinates: { lat: number; lng: number } | null;
  detailRoute: string;
}

export type AssetMapFeature =
  | PointAssetMapFeature
  | CableMapFeature
  | DeviceMapFeature
  | LatestEventMapFeature;

/**
 * Verified Bukit Raja & Klang records observed directly in Asset Maps staging screenshots
 * (BRA_F001, BRA_F002, ROL-0002 on FDCBL FD6, ROL-0003).
 */
const STAGING_BUKIT_RAJA_AND_ROLLER_RECORDS: Array<PointAssetMapFeature | CableMapFeature> = [
  {
    id: 'BRA_F001',
    kind: 'asset',
    assetType: 'RT',
    code: 'BRA_F001',
    name: 'BRA_F001',
    category: POINT_ASSET_META.RT.categoryLabel,
    featureState: 'As-Built / In Service',
    site: 'Bukit Raja',
    hasLocation: true,
    coordinates: { lat: 3.06318, lng: 101.44882 }, // Jalan Pulau Pinang 4 / Lebuh Pulau Pinang, Bukit Raja
    detailRoute: null,
  },
  {
    id: 'BRA_F002',
    kind: 'asset',
    assetType: 'RT',
    code: 'BRA_F002',
    name: 'BRA_F002',
    category: POINT_ASSET_META.RT.categoryLabel,
    featureState: 'As-Built / In Service',
    site: 'Bukit Raja',
    hasLocation: true,
    coordinates: { lat: 3.06235, lng: 101.44945 },
    detailRoute: null,
  },
  {
    id: 'FD6',
    kind: 'cable',
    cableType: 'FDCBL',
    code: 'FD6',
    name: 'FDCBL · FD6',
    category: CABLE_TYPE_META.FDCBL.categoryLabel,
    featureState: 'As-Built / In Service',
    site: 'Bukit Raja',
    hasLocation: true,
    path: [
      [101.4342, 3.0768],
      [101.4368, 3.0742],
      [101.4405, 3.0715],
      [101.44882, 3.06318],
    ],
    fromCode: 'BRA_F001',
    toCode: 'BRA_F002',
    detailRoute: null,
  },
  {
    id: 'ROL-0002',
    kind: 'asset',
    assetType: 'ROL',
    code: 'ROL-0002',
    name: 'ROL-0002',
    category: POINT_ASSET_META.ROL.categoryLabel,
    featureState: 'As-Built / In Service',
    site: 'Bukit Raja',
    hasLocation: true,
    coordinates: { lat: 3.0762, lng: 101.4348 },
    parentCableCode: 'FD6',
    parentCableType: 'FDCBL',
    connectedCableCodes: ['FD6'],
    detailRoute: null,
  },
  {
    id: 'ROL-0003',
    kind: 'asset',
    assetType: 'ROL',
    code: 'ROL-0003',
    name: 'ROL-0003',
    category: POINT_ASSET_META.ROL.categoryLabel,
    featureState: 'As-Built / In Service',
    site: 'Bukit Raja',
    hasLocation: true,
    coordinates: { lat: 3.0738, lng: 101.4364 },
    parentCableCode: 'FD6',
    parentCableType: 'FDCBL',
    connectedCableCodes: ['FD6'],
    detailRoute: null,
  },
];

/**
 * Builds the canonical staging Asset Maps dataset from verified Teluk Panglima Garang
 * fixtures + verified Bukit Raja & Roller records from staging. Zero fabricated features.
 */
export function getStagingAssetMapFeatures(): AssetMapFeature[] {
  const tpgAssets: PointAssetMapFeature[] = stagingAssets.map((a) => {
    const assetType: PointAssetCode = a.type === 'rt' ? 'RT' : 'FDC';
    return {
      id: a.code,
      kind: 'asset',
      assetType,
      code: a.code,
      name: a.name,
      category: POINT_ASSET_META[assetType].categoryLabel,
      featureState: a.featureState,
      site: a.site,
      hasLocation: a.hasLocation,
      coordinates: a.hasLocation ? { lat: a.coordinates.lat, lng: a.coordinates.lng } : null,
      detailRoute: null,
    };
  });

  const tpgDevices: DeviceMapFeature[] = stagingDevices.map((d) => ({
    id: d.id,
    kind: 'device',
    code: d.id,
    name: d.name,
    alias: d.alias,
    serial: d.serial,
    category: d.type ? `Device · ${d.type}` : 'Device',
    deviceType: d.type ?? null,
    model: d.model ?? null,
    manufacturer: d.manufacturer ?? null,
    installedPoleId: d.installedPoleId ?? null,
    isInstalled: Boolean(d.installedPoleId || d.hasLocation),
    connectivityState: normalizeConnectivityState(d.status),
    lastContactAt: d.lastContactAt,
    batteryPercent: d.batteryPercent ?? null,
    eventCount: d.eventCount,
    isCamera: (d.type || '').toLowerCase() === 'camera',
    site: d.site,
    hasLocation: d.hasLocation,
    coordinates: d.hasLocation ? { lat: d.coordinates.lat, lng: d.coordinates.lng } : null,
    detailRoute: `/assets/inventory/devices/${encodeURIComponent(d.id)}`,
  }));

  // Latest event per device (any age) for the optional Events layer
  const latestEvtDev001 = stagingAttentionEvents[0];
  const latestEvents: LatestEventMapFeature[] = latestEvtDev001
    ? [
        {
          id: latestEvtDev001.id,
          kind: 'event',
          code: latestEvtDev001.id,
          name: latestEvtDev001.title,
          title: latestEvtDev001.title,
          category: 'Event · Latest per device',
          priority: latestEvtDev001.priority,
          severity: latestEvtDev001.severity,
          deviceId: latestEvtDev001.deviceId,
          capturedAt: latestEvtDev001.capturedAt,
          detection: latestEvtDev001.detection,
          snapshotUrl: latestEvtDev001.snapshotUrl,
          isSimulated: false,
          site: 'Teluk Panglima Garang',
          hasLocation: latestEvtDev001.hasLocation,
          coordinates: latestEvtDev001.hasLocation
            ? { lat: latestEvtDev001.location.lat, lng: latestEvtDev001.location.lng }
            : null,
          detailRoute: `/events/${encodeURIComponent(latestEvtDev001.id)}?source=asset-maps`,
        },
      ]
    : [];

  return [
    ...tpgAssets,
    ...STAGING_BUKIT_RAJA_AND_ROLLER_RECORDS,
    ...tpgDevices,
    ...latestEvents,
  ];
}

/**
 * Explicit Preview Data benchmark dataset (ONLY active when previewDataMode === true,
 * always flagged with `isPreviewSample: true` and visible "Preview data" chip).
 * Mirrors staging scale: 47 RT, 269 FDC, 2 ROL, 3 Devices (318 assets/rollers + 3 devices = 321),
 * plus sample cables (FCBL, FDCBL, JNT, TRUNK) and unlocated records to verify virtualization & clustering.
 */
export function getPreviewBenchmarkAssetMapFeatures(): AssetMapFeature[] {
  const base = getStagingAssetMapFeatures();
  const existingCodes = new Set(base.map((f) => f.code));
  const extra: AssetMapFeature[] = [];

  // Top up RT from 10 (8 TPG + 2 BRA) to 47 RT across Bukit Raja & Klang
  const currentRtCount = base.filter((f) => f.kind === 'asset' && f.assetType === 'RT').length;
  for (let i = currentRtCount + 1; i <= 47; i++) {
    const code = `BRA_F${String(i).padStart(3, '0')}`;
    if (existingCodes.has(code)) continue;
    const isUnlocated = i % 15 === 0;
    const row = Math.floor((i - 1) / 8);
    const col = (i - 1) % 8;
    extra.push({
      id: code,
      kind: 'asset',
      assetType: 'RT',
      code,
      name: code,
      category: POINT_ASSET_META.RT.categoryLabel,
      featureState: 'As-Built / In Service',
      site: 'Bukit Raja',
      hasLocation: !isUnlocated,
      coordinates: isUnlocated
        ? null
        : {
            lat: Number((3.042 + row * 0.0065 + ((i * 19) % 7) * 0.0004).toFixed(6)),
            lng: Number((101.432 + col * 0.0052 + ((i * 23) % 7) * 0.0004).toFixed(6)),
          },
      detailRoute: null,
      isPreviewSample: true,
    });
  }

  // Top up FDC from 50 (TPG) to 269 FDC across Bukit Raja & Klang
  const currentFdcCount = base.filter((f) => f.kind === 'asset' && f.assetType === 'FDC').length;
  for (let i = currentFdcCount + 1; i <= 269; i++) {
    const code = `BRA_C${String(i).padStart(3, '0')}`;
    if (existingCodes.has(code)) continue;
    const isUnlocated = i % 30 === 0; // ~7 records without coordinates
    const row = Math.floor((i - 51) / 16);
    const col = (i - 51) % 16;
    extra.push({
      id: code,
      kind: 'asset',
      assetType: 'FDC',
      code,
      name: code,
      category: POINT_ASSET_META.FDC.categoryLabel,
      featureState: i % 11 === 0 ? 'Modification' : 'As-Built / In Service',
      site: 'Bukit Raja',
      hasLocation: !isUnlocated,
      coordinates: isUnlocated
        ? null
        : {
            lat: Number((3.028 + row * 0.0038 + ((i * 31) % 9) * 0.00025).toFixed(6)),
            lng: Number((101.425 + col * 0.0036 + ((i * 29) % 9) * 0.00025).toFixed(6)),
          },
      detailRoute: null,
      isPreviewSample: true,
    });
  }

  // Add 1 extra preview device (Stale) so Devices = 3 (318 + 3 = 321 matching staging total)
  extra.push({
    id: 'DEV-BRA-003',
    kind: 'device',
    code: 'DEV-BRA-003',
    name: 'DEV-BRA-003',
    alias: 'BR-003',
    serial: 'SN_BRA_003',
    category: 'Device · Camera',
    deviceType: 'Camera',
    model: 'DS-2CFSP4/4G',
    manufacturer: 'Hikvision',
    installedPoleId: null,
    isInstalled: false,
    connectivityState: 'stale',
    lastContactAt: '2026-11-24T09:10:00+08:00',
    batteryPercent: 42,
    eventCount: 0,
    isCamera: true,
    site: 'Bukit Raja',
    hasLocation: true,
    coordinates: { lat: 3.0585, lng: 101.4465 },
    detailRoute: '/assets/inventory/devices/DEV-BRA-003',
    isPreviewSample: true,
  });

  // Add preview cables (FCBL, JNT, TRUNK) in addition to FD6 (FDCBL)
  extra.push(
    {
      id: 'FCBL-TPG-01',
      kind: 'cable',
      cableType: 'FCBL',
      code: 'FCBL-TPG-01',
      name: 'Feeder Trunk Jalan Waja',
      category: CABLE_TYPE_META.FCBL.categoryLabel,
      featureState: 'As-Built / In Service',
      site: 'Teluk Panglima Garang',
      hasLocation: true,
      path: [
        [101.4567, 2.91955],
        [101.4596, 2.92095],
        [101.4628, 2.92362],
        [101.468205, 2.923637],
      ],
      fromCode: 'TPG_F001',
      toCode: 'TPG_C001',
      lengthMeters: 1420,
      detailRoute: null,
      isPreviewSample: true,
    },
    {
      id: 'TRUNK-KLG-01',
      kind: 'cable',
      cableType: 'TRUNK',
      code: 'TRUNK-KLG-01',
      name: 'Klang–TPG Corridor Trunk',
      category: CABLE_TYPE_META.TRUNK.categoryLabel,
      featureState: 'As-Built / In Service',
      site: 'Bukit Raja',
      hasLocation: true,
      path: [
        [101.44882, 3.06318],
        [101.4535, 3.012],
        [101.4585, 2.962],
        [101.4567, 2.91955],
      ],
      fromCode: 'BRA_F001',
      toCode: 'TPG_F001',
      lengthMeters: 16200,
      detailRoute: null,
      isPreviewSample: true,
    }
  );

  return [...base, ...extra];
}
