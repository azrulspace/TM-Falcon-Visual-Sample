import { stagingDevices, stagingAssets } from './overviewStagingFixtures.ts';
import { formatId } from '../lib/utils.ts';

export interface FeatureItem {
  id: string; // e.g. TPG_F001, TPG_C001, DEV-001, GS6306423
  rawId: string;
  type: 'rt' | 'fdc' | 'device' | 'pole' | 'span';
  name: string;
  alias?: string;
  serial?: string;
  status?: 'active' | 'offline' | 'stale' | 'online' | 'maintenance' | 'planned';
  site: string;
  hasLocation: boolean;
  coordinates?: { x?: number; y?: number; lat: number; lng: number } | null;
  detail?: string;
  category?: string;
  featureState?: string;
}

// 1. RT Features (8 records: TPG_F001..TPG_F007, TPG_F999-0033)
const rtFeatures: FeatureItem[] = stagingAssets
  .filter((a) => a.type === 'rt')
  .map((a) => ({
    id: a.code,
    rawId: a.code,
    type: 'rt',
    name: a.name,
    site: a.site,
    hasLocation: a.hasLocation,
    coordinates: a.hasLocation ? { lat: a.coordinates.lat, lng: a.coordinates.lng } : null,
    detail: a.category,
    category: a.category,
    featureState: a.featureState,
  }));

// 2. FDC Features (50 records: TPG_C001..TPG_C050)
const fdcFeatures: FeatureItem[] = stagingAssets
  .filter((a) => a.type === 'fdc')
  .map((a) => ({
    id: a.code,
    rawId: a.code,
    type: 'fdc',
    name: a.name,
    site: a.site,
    hasLocation: a.hasLocation,
    coordinates: a.hasLocation ? { lat: a.coordinates.lat, lng: a.coordinates.lng } : null,
    detail: a.category,
    category: a.category,
    featureState: a.featureState,
  }));

// 3. Devices of the site: DEV-001, GS6306385 and GS6306423
const deviceFeatures: FeatureItem[] = stagingDevices.map((d) => ({
  id: formatId(d.id),
  rawId: d.rawId,
  type: 'device',
  name: d.name,
  alias: d.alias,
  serial: d.serial,
  status: d.status,
  site: d.site,
  hasLocation: d.hasLocation,
  coordinates: { x: d.coordinates.x, y: d.coordinates.y, lat: d.coordinates.lat, lng: d.coordinates.lng },
  detail: d.type ? `${d.type} • ${d.connectivity}` : d.connectivity,
}));

// 8 RT, 50 FDC and 3 devices. Distribution points and cables stay in data/overviewNetwork.ts.
export const allFeatures: FeatureItem[] = [
  ...rtFeatures,
  ...fdcFeatures,
  ...deviceFeatures,
];

export const featureCounts = {
  total: allFeatures.length,
  rt: rtFeatures.length, // 8
  fdc: fdcFeatures.length, // 50
  devices: deviceFeatures.length,
  onlineDevices: deviceFeatures.filter((d) => d.status === 'online').length,
  poles: 0,
  spans: 0,
  attentionDevices: deviceFeatures.filter((d) => d.status !== 'online').length,
};
