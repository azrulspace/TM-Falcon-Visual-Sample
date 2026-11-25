/**
 * Overview Staging Fixtures (Site: Teluk Panglima Garang)
 * Parity reference: falcon.krenovator.io / Overview
 *
 * NOTE ON ASSUMPTIONS & DEVELOPER CONFIRMATION:
 * - Heartbeat threshold for camera connectivity is set to 60 minutes (CONFIRM WITH DEVELOPER).
 * - Device registryStatus is set to 'Registered' (CONFIRM WITH DEVELOPER).
 * - RT (8) codes: TPG_F001..TPG_F007, TPG_F999-0033. Feature state for TPG_F001 is verified
 *   'As-Built / In Service'; RT 002..999 feature states and coordinates are marked filler.
 * - FDC (50) codes: TPG_C001 (Feature state 'Modification') and TPG_C002 visible in staging;
 *   TPG_C003..TPG_C050 and coordinates are marked sampleFiller: true.
 * - Risk zones (4 circles: 1 high/red, 2 medium/amber, 1 low/green) are marked sampleFiller: true.
 * - EVT-0386 through EVT-0365 (22 events) are filler records marked sampleFiller: true.
 * - Truncated strings ('Person on the grou', 'People on the grou', 'Two people on the',
 *   'Bird in a tree, peopl', 'Brief', 'People wal') are preserved verbatim from staging.
 */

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
  lastContactAt: string; // ISO string in MYT (+08:00)
  lastContactMinutesAgo: number;
  batteryPercent?: number | null;
  registryStatus: string; // 'Registered' (neutral tag)
  eventCount: number;
  hasLocation: boolean;
  coordinates: { x: number; y: number; lat: number; lng: number };
}

export interface StagingAsset {
  id: string;
  code: string;
  name: string;
  type: 'rt' | 'fdc';
  group: 'RT' | 'FDC';
  category: string;
  featureState: string;
  site: string;
  hasLocation: boolean;
  coordinates: { lat: number; lng: number };
  sampleFiller: boolean;
  coordinatesFiller: boolean;
  featureStateFiller: boolean;
}

export interface StagingEvent {
  id: string;
  rawId: string;
  title: string;
  capturedAt: string; // ISO string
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
  hasCase?: boolean;
  sampleFiller: boolean;
}

export interface StagingCase {
  id: string;
  title: string;
  status: 'In progress' | 'Open' | 'Closed';
  assignee: string | null; // null for Unassigned
  sourceEventId: string;
  sourceEventTitle: string;
  createdAt: string; // ISO string
  dateDisplay: string;
  deviceId: string;
  hasLocation: boolean;
  location: { lat: number; lng: number; name: string };
}

export interface StagingRiskZone {
  id: string;
  level: 'low' | 'medium' | 'high';
  label: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  sampleFiller: true;
}

/**
 * Site center for Teluk Panglima Garang, Selangor.
 * Zoom ~16 shows Jalan Manggis, Jalan Waja, and Jalan Klang Banting.
 */
export const OVERVIEW_SITE_CENTER = {
  name: 'Teluk Panglima Garang',
  lat: 2.9225,
  lng: 101.4630,
  zoom: 15.8,
} as const;

/**
 * Global constant for chip counter display mode.
 * 'list': Displays total count in list (e.g. 30 Events)
 * 'map': Displays count on map marker (e.g. 1 Events)
 */
export const CHIP_COUNT_MODE: 'list' | 'map' = 'list';

/**
 * Heartbeat threshold in minutes.
 * If last contact exceeds this threshold, connectivity degrades from Online.
 * [CONFIRM WITH DEVELOPER]
 */
export const HEARTBEAT_THRESHOLD_MINUTES = 60;

// Reference time: 25 Nov 2026 15:15:33 MYT
const REF_YEAR = 2026;
const REF_MONTH = 10; // 0-indexed November (10 = Nov)
const REF_DAY = 25;

// Exact staging GPS for DEV-001 (Jalan Manggis / Jalan Ciku intersection)
const DEV_001_LAT = 2.923637;
const DEV_001_LNG = 101.468205;

// Staging GPS approximation for GS6306423 (KT-002, along Jalan Manggis west of DEV-001)
const DEV_GS_LAT = 2.92362;
const DEV_GS_LNG = 101.4628;

// ==========================================
// 1. DEVICES (Strictly 2 Records in Teluk Panglima Garang)
// ==========================================
export const stagingDevices: StagingDevice[] = [
  {
    id: 'DEV-001',
    rawId: 'DEV_001',
    name: 'DEV-001',
    alias: 'KT-001',
    serial: 'SN_DEV_001',
    type: 'Camera',
    model: 'DS-2CFSP4/4G',
    manufacturer: 'Hikvision',
    installedPoleId: 'TGP_P010',
    site: 'Teluk Panglima Garang',
    connectivity: 'Online',
    status: 'online',
    lastContactAt: '2026-11-25T15:02:00+08:00',
    lastContactMinutesAgo: 13,
    batteryPercent: 58,
    registryStatus: 'Registered', // assumption: CONFIRM WITH DEVELOPER
    eventCount: 149,
    hasLocation: true,
    coordinates: { x: 260, y: 310, lat: DEV_001_LAT, lng: DEV_001_LNG },
  },
  {
    id: 'GS6306423',
    rawId: 'GS6306423',
    name: 'GS6306423',
    alias: 'KT-002',
    serial: 'GS6306423',
    type: null,
    model: null,
    manufacturer: null,
    installedPoleId: null,
    site: 'Teluk Panglima Garang',
    connectivity: 'Online',
    status: 'online',
    lastContactAt: '2026-11-25T15:00:00+08:00',
    lastContactMinutesAgo: 15,
    batteryPercent: null,
    registryStatus: 'Registered', // assumption: CONFIRM WITH DEVELOPER
    eventCount: 0,
    hasLocation: true,
    coordinates: { x: 238, y: 388, lat: DEV_GS_LAT, lng: DEV_GS_LNG },
  },
];

// ==========================================
// 2. ASSETS (58 Records: 8 RT + 50 FDC, all located in Teluk Panglima Garang)
// ==========================================
const RT_CODES = [
  'TPG_F001',
  'TPG_F002',
  'TPG_F003',
  'TPG_F004',
  'TPG_F005',
  'TPG_F006',
  'TPG_F007',
  'TPG_F999-0033',
] as const;

// Deterministic RT coordinates spread across Jalan Waja / Jalan Klang Banting / industrial zone
// TPG_F001 placed near Renesas Semiconductor KL / Jalan Waja matching staging screenshot
const RT_COORDS: Array<{ lat: number; lng: number }> = [
  { lat: 2.91955, lng: 101.45670 }, // TPG_F001 (Renesas / Jalan Waja / Jalan Klang Banting)
  { lat: 2.92040, lng: 101.45785 }, // TPG_F002
  { lat: 2.92125, lng: 101.45890 }, // TPG_F003
  { lat: 2.92210, lng: 101.46010 }, // TPG_F004
  { lat: 2.92015, lng: 101.46220 }, // TPG_F005
  { lat: 2.91960, lng: 101.46510 }, // TPG_F006
  { lat: 2.92165, lng: 101.46640 }, // TPG_F007
  { lat: 2.92455, lng: 101.46115 }, // TPG_F999-0033
];

const rtAssets: StagingAsset[] = RT_CODES.map((code, idx) => ({
  id: code,
  code,
  name: code,
  type: 'rt',
  group: 'RT',
  category: 'RT · Remote Terminal',
  featureState: 'As-Built / In Service',
  site: 'Teluk Panglima Garang',
  hasLocation: true,
  coordinates: RT_COORDS[idx],
  sampleFiller: idx > 0, // TPG_F001 verified in staging; others have filler featureState/coords
  coordinatesFiller: true,
  featureStateFiller: idx > 0,
}));

// Deterministic FDC coordinates spread across Teluk Panglima Garang site
// TPG_C001 placed near Lorong Perak / Emery Oleochemicals matching staging screenshot
const fdcAssets: StagingAsset[] = Array.from({ length: 50 }, (_, i) => {
  const num = i + 1;
  const code = `TPG_C${String(num).padStart(3, '0')}`;
  let lat: number;
  let lng: number;

  if (num === 1) {
    // TPG_C001 (Lorong Perak / Emery Oleochemicals)
    lat = 2.92095;
    lng = 101.45960;
  } else if (num === 2) {
    // TPG_C002 (Jalan Perak / Jalan Gangsa)
    lat = 2.92160;
    lng = 101.45830;
  } else {
    // Spread deterministically across site corridor (Jalan Waja, Jalan Manggis, Jalan Koko, Jalan Klang Banting)
    const col = (num - 3) % 10;
    const row = Math.floor((num - 3) / 10);
    const jitterLat = (((num * 37) % 11) - 5) * 0.00014;
    const jitterLng = (((num * 53) % 11) - 5) * 0.00018;
    lat = Number((2.9188 + row * 0.00155 + jitterLat).toFixed(6));
    lng = Number((101.4556 + col * 0.00145 + jitterLng).toFixed(6));
  }

  return {
    id: code,
    code,
    name: code,
    type: 'fdc' as const,
    group: 'FDC' as const,
    category: 'FDC · Fiber Distribution Cabinet',
    featureState: num === 1 ? 'Modification' : 'As-Built / In Service',
    site: 'Teluk Panglima Garang',
    hasLocation: true,
    coordinates: { lat, lng },
    sampleFiller: num > 2, // TPG_C001 & TPG_C002 visible in staging; C003..C050 filler
    coordinatesFiller: true,
    featureStateFiller: num > 1,
  };
});

export const stagingAssets: StagingAsset[] = [...rtAssets, ...fdcAssets];

// ==========================================
// 3. RISK ZONES (4 Filler Circles around Teluk Panglima Garang per Section 6.3)
// ==========================================
export const stagingRiskZones: StagingRiskZone[] = [
  {
    id: 'RISK-ZONE-HIGH-01',
    level: 'high',
    label: 'High risk zone (Jalan Pisang)',
    lat: 2.92425,
    lng: 101.4562,
    radiusMeters: 230,
    sampleFiller: true,
  },
  {
    id: 'RISK-ZONE-MED-01',
    level: 'medium',
    label: 'Medium risk zone (Jalan Koko / Jalan Waja)',
    lat: 2.92235,
    lng: 101.4614,
    radiusMeters: 370,
    sampleFiller: true,
  },
  {
    id: 'RISK-ZONE-LOW-01',
    level: 'low',
    label: 'Low risk zone (Jalan Durian / Jalan Manggis)',
    lat: 2.92455,
    lng: 101.4658,
    radiusMeters: 200,
    sampleFiller: true,
  },
  {
    id: 'RISK-ZONE-MED-02',
    level: 'medium',
    label: 'Medium risk zone (Medan Selera Jalan Waja)',
    lat: 2.92125,
    lng: 101.4678,
    radiusMeters: 185,
    sampleFiller: true,
  },
];

// ==========================================
// 4. EVENTS (30 Needs Attention + 3 Case Sources)
// ==========================================
const verifiedAttentionEvents: Omit<
  StagingEvent,
  'hasLocation' | 'location' | 'deviceId' | 'deviceName' | 'deviceAlias' | 'priority' | 'severity' | 'clipState' | 'sampleFiller'
>[] = [
  {
    id: 'EVT-0394',
    rawId: 'EVT_0394',
    title: 'Person on the ground',
    capturedAt: '2026-11-25T14:49:00+08:00',
    capturedDisplayMYT: 'Nov 25, 2026, 2:49 PM MYT',
    detection: 'KT-001-Motion Detection',
    snapshotUrl: '/monkey-fiber.jpg',
  },
  {
    id: 'EVT-0393',
    rawId: 'EVT_0393',
    title: 'Person on the ground near the line',
    capturedAt: '2026-11-25T14:31:00+08:00',
    capturedDisplayMYT: 'Nov 25, 2026, 2:31 PM MYT',
    detection: 'KT-001-Motion Detection',
  },
  {
    id: 'EVT-0392',
    rawId: 'EVT_0392',
    title: 'People walking on the ground',
    capturedAt: '2026-11-25T14:28:00+08:00',
    capturedDisplayMYT: 'Nov 25, 2026, 2:28 PM MYT',
    detection: 'KT-001-Motion Detection',
  },
  {
    id: 'EVT-0391',
    rawId: 'EVT_0391',
    title: 'Person on the ground below the power lines',
    capturedAt: '2026-11-25T14:25:00+08:00',
    capturedDisplayMYT: 'Nov 25, 2026, 2:25 PM MYT',
    detection: 'KT-001-Motion Detection',
  },
  {
    id: 'EVT-0390',
    rawId: 'EVT_0390',
    title: 'Person on the grou', // verbatim truncated per rule
    capturedAt: '2026-11-25T14:22:00+08:00',
    capturedDisplayMYT: 'Nov 25, 2026, 2:22 PM MYT',
    detection: 'KT-001-Motion Detection',
  },
  {
    id: 'EVT-0389',
    rawId: 'EVT_0389',
    title: 'People on the grou', // verbatim truncated per rule
    capturedAt: '2026-11-25T14:18:00+08:00',
    capturedDisplayMYT: 'Nov 25, 2026, 2:18 PM MYT',
    detection: 'KT-001-Motion Detection',
  },
  {
    id: 'EVT-0388',
    rawId: 'EVT_0388',
    title: 'Two people on the', // verbatim truncated per rule
    capturedAt: '2026-11-25T14:16:00+08:00',
    capturedDisplayMYT: 'Nov 25, 2026, 2:16 PM MYT',
    detection: 'KT-001-Motion Detection',
  },
  {
    id: 'EVT-0387',
    rawId: 'EVT_0387',
    title: 'Bird in a tree, peopl', // verbatim truncated per rule
    capturedAt: '2026-11-25T14:13:00+08:00',
    capturedDisplayMYT: 'Nov 25, 2026, 2:13 PM MYT',
    detection: 'KT-001-Motion Detection',
  },
];

// Filler events EVT-0386 down to EVT-0365 (22 records, sampleFiller: true)
const fillerAttentionEvents: StagingEvent[] = Array.from({ length: 22 }, (_, i) => {
  const num = 386 - i;
  const id = `EVT-${String(num).padStart(4, '0')}`;
  const date = new Date(Date.UTC(REF_YEAR, REF_MONTH, REF_DAY, 6, 10 - i * 4));
  const hours = date.getUTCHours() + 8;
  const mins = date.getUTCMinutes();
  const timeStr = `${hours > 12 ? hours - 12 : hours}:${String(mins).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;

  return {
    id,
    rawId: `EVT_${String(num).padStart(4, '0')}`,
    title: 'Motion detected',
    capturedAt: date.toISOString(),
    capturedDisplayMYT: `Nov 25, 2026, ${timeStr} MYT`,
    detection: 'KT-001-Motion Detection',
    deviceId: 'DEV-001',
    deviceName: 'DEV-001',
    deviceAlias: 'KT-001',
    priority: 'Low',
    severity: 'low',
    hasLocation: true,
    location: { lat: DEV_001_LAT, lng: DEV_001_LNG, name: 'Jalan Manggis' },
    clipState: 'not_requested',
    hasCase: false,
    sampleFiller: true,
  };
});

// Full 30 Attention Events (all from DEV-001 at Jalan Manggis)
export const stagingAttentionEvents: StagingEvent[] = [
  ...verifiedAttentionEvents.map((evt) => ({
    ...evt,
    deviceId: 'DEV-001',
    deviceName: 'DEV-001',
    deviceAlias: 'KT-001',
    priority: 'Low' as const,
    severity: 'low' as const,
    hasLocation: true,
    location: { lat: DEV_001_LAT, lng: DEV_001_LNG, name: 'Jalan Manggis' },
    clipState: 'not_requested' as const,
    hasCase: false,
    sampleFiller: false,
  })),
  ...fillerAttentionEvents,
];

// Case Source Events (Have case, so NOT in Needs attention)
export const stagingCaseSourceEvents: StagingEvent[] = [
  {
    id: 'EVT-0248',
    rawId: 'EVT_0248',
    title: 'Kite drifting in view, not on the line',
    capturedAt: '2026-11-23T16:58:00+08:00',
    capturedDisplayMYT: 'Nov 23, 2026, 4:58 PM MYT',
    detection: 'KT-001-Motion Detection',
    deviceId: 'DEV-001',
    deviceName: 'DEV-001',
    deviceAlias: 'KT-001',
    priority: 'Low',
    severity: 'low',
    hasLocation: true,
    location: { lat: DEV_001_LAT, lng: DEV_001_LNG, name: 'Jalan Manggis' },
    clipState: 'not_requested',
    hasCase: true,
    sampleFiller: false,
  },
  {
    id: 'EVT-0247',
    rawId: 'EVT_0247',
    title: 'Brief',
    capturedAt: '2026-11-23T15:30:00+08:00',
    capturedDisplayMYT: 'Nov 23, 2026, 3:30 PM MYT',
    detection: 'KT-001-Motion Detection',
    deviceId: 'DEV-001',
    deviceName: 'DEV-001',
    deviceAlias: 'KT-001',
    priority: 'Low',
    severity: 'low',
    hasLocation: true,
    location: { lat: DEV_001_LAT, lng: DEV_001_LNG, name: 'Jalan Manggis' },
    clipState: 'not_requested',
    hasCase: true,
    sampleFiller: false,
  },
  {
    id: 'EVT-0265',
    rawId: 'EVT_0265',
    title: 'People wal',
    capturedAt: '2026-11-24T11:15:00+08:00',
    capturedDisplayMYT: 'Nov 24, 2026, 11:15 AM MYT',
    detection: 'KT-001-Motion Detection',
    deviceId: 'DEV-001',
    deviceName: 'DEV-001',
    deviceAlias: 'KT-001',
    priority: 'Low',
    severity: 'low',
    hasLocation: true,
    location: { lat: DEV_001_LAT, lng: DEV_001_LNG, name: 'Jalan Manggis' },
    clipState: 'not_requested',
    hasCase: true,
    sampleFiller: false,
  },
];

// All overview events combined
export const allOverviewEvents: StagingEvent[] = [
  ...stagingAttentionEvents,
  ...stagingCaseSourceEvents,
];

// ==========================================
// 5. CASES (3 Records at DEV-001 location)
// ==========================================
export const stagingCases: StagingCase[] = [
  {
    id: 'CAS-0001',
    title: 'Incident on KT-001: Kite drifting in view, not on the line',
    status: 'In progress',
    assignee: 'Field Team',
    sourceEventId: 'EVT-0248',
    sourceEventTitle: 'Kite drifting in view, not on the line',
    createdAt: '2026-11-23T17:00:00+08:00',
    dateDisplay: '23 Nov',
    deviceId: 'DEV-001',
    hasLocation: true,
    location: { lat: DEV_001_LAT, lng: DEV_001_LNG, name: 'Jalan Manggis' },
  },
  {
    id: 'CAS-0002',
    title: 'Incident on KT-001: Brief',
    status: 'In progress',
    assignee: null,
    sourceEventId: 'EVT-0247',
    sourceEventTitle: 'Brief',
    createdAt: '2026-11-23T18:30:00+08:00',
    dateDisplay: '23 Nov',
    deviceId: 'DEV-001',
    hasLocation: true,
    location: { lat: DEV_001_LAT, lng: DEV_001_LNG, name: 'Jalan Manggis' },
  },
  {
    id: 'CAS-0003',
    title: 'Incident on KT-001: People wal',
    status: 'Open',
    assignee: null,
    sourceEventId: 'EVT-0265',
    sourceEventTitle: 'People wal',
    createdAt: '2026-11-24T12:00:00+08:00',
    dateDisplay: '24 Nov',
    deviceId: 'DEV-001',
    hasLocation: true,
    location: { lat: DEV_001_LAT, lng: DEV_001_LNG, name: 'Jalan Manggis' },
  },
];

// ==========================================
// 6. DYNAMIC METRIC COUNTS (Single Source of Truth)
// ==========================================
export const getOverviewMetrics = (mode: 'list' | 'map' = CHIP_COUNT_MODE) => {
  const eventsInList = stagingAttentionEvents.length; // 30
  const eventsOnMap = 1; // All 30 events originate from DEV-001
  const eventsChipCount = mode === 'map' ? eventsOnMap : eventsInList;

  const openCasesCount = stagingCases.length; // 3
  const attentionDevicesCount = 0;

  // Bell badge: 30 events + 3 cases + 0 devices = 33
  const bellBadgeCount = eventsInList + openCasesCount + attentionDevicesCount; // 33

  // Assets: 8 RT + 50 FDC = 58
  const rtCount = stagingAssets.filter((a) => a.type === 'rt').length; // 8
  const fdcCount = stagingAssets.filter((a) => a.type === 'fdc').length; // 50
  const assetsCount = rtCount + fdcCount; // 58
  const cablesCount = 0; // 0
  const devicesCount = stagingDevices.length; // 2
  // Assets icon badge: 58 assets + 0 cables + 2 devices = 60
  const totalAssetsBadgeCount = assetsCount + cablesCount + devicesCount; // 60
  const onlineDevicesCount = stagingDevices.filter((d) => d.connectivity === 'Online').length; // 2

  return {
    eventsInList,
    eventsOnMap,
    eventsChipCount,
    openCasesCount,
    attentionDevicesCount,
    bellBadgeCount,
    rtCount,
    fdcCount,
    assetsCount,
    unlocatedAssetsCount: assetsCount, // backward compatibility alias (58)
    cablesCount,
    devicesCount,
    totalAssetsBadgeCount,
    onlineDevicesCount,
  };
};
