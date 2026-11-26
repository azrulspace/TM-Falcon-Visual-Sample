import type {
  AssetMapFeature,
  PointAssetMapFeature,
  CableMapFeature,
  DeviceMapFeature,
  LatestEventMapFeature,
} from './assetMapData.ts';
import type {
  BasemapMode,
  PointAssetCode,
  CableTypeCode,
} from '../components/map/mapConfig.ts';

export interface AssetMapLayerState {
  // Group 1: Data layers
  passiveProtection: boolean;
  devices: boolean;
  events: boolean;
  // Group 2: Assets
  RT: boolean;
  FDC: boolean;
  FDP: boolean;
  ROL: boolean;
  // Group 3: Cables
  FCBL: boolean;
  FDCBL: boolean;
  JNT: boolean;
  TRUNK: boolean;
}

/**
 * Default layer state matching staging (Section 8.6):
 * - Passive protection ON, Devices ON, Events OFF
 * - RT & FDC ON, FDP OFF, ROL ON (part of passive asset set)
 * - All cables OFF (never auto-revealed by zoom)
 */
export const DEFAULT_ASSET_MAP_LAYERS: AssetMapLayerState = {
  passiveProtection: true,
  devices: true,
  events: false,
  RT: true,
  FDC: true,
  FDP: false,
  ROL: true,
  FCBL: false,
  FDCBL: false,
  JNT: false,
  TRUNK: false,
};

export interface AssetMapFilterInput {
  siteScope: string; // 'All sites' or specific site name
  layers: AssetMapLayerState;
  search: string;
  withoutLocationOnly: boolean;
  allowSimulatedEvents?: boolean;
}

export type FeatureGroupKey = 'RT' | 'FDC' | 'FDP' | 'ROL' | 'CABLES' | 'DEVICES';

export interface FeatureCountsSummary {
  /** Total features in the active site scope (excluding Events layer) */
  totalInScope: number;
  /** Visible features after applying layers, search, and withoutLocationOnly */
  visibleTotal: number;
  /** Features drawn on the map (visible with coordinates) */
  visibleLocatedCount: number;
  /** Features visible in the list without coordinates */
  visibleUnlocatedCount: number;
  /** Total features in active site scope without coordinates (for filter chip) */
  unlocatedInScopeCount: number;
  /** Per-layer counts in the active site scope (for Layers popover) */
  layerCounts: {
    passiveProtection: number;
    devices: number;
    events: number;
    RT: number;
    FDC: number;
    FDP: number;
    ROL: number;
    FCBL: number;
    FDCBL: number;
    JNT: number;
    TRUNK: number;
  };
  /** Per-group visible counts (sum MUST equal visibleTotal) */
  groupCounts: Record<FeatureGroupKey, number>;
  /** True when visibleTotal !== totalInScope */
  isFilteredSubset: boolean;
  /** Exact count of scoped features currently hidden because their layer is OFF (W10) */
  hiddenByLayersCount: number;
  /** Layer keys with count > 0 in current scope that are currently disabled (W10) */
  hiddenLayerKeys: Array<keyof AssetMapLayerState>;
  /** Human-readable reason explaining why visibleTotal < totalInScope */
  subsetReason: string | null;
}

/**
 * Computes which group header index should be pinned as a sticky overlay above a
 * virtualized list. Strictly requires `scrollTop > headerStartOffset + 2` so the
 * first visible header at scrollTop = 0 is NEVER duplicated (fixes W4).
 */
export function computePinnedStickyHeaderIndex(
  scrollTop: number,
  stickyHeaderIndices: number[],
  headerStartOffsets: Map<number, number>
): number | null {
  if (scrollTop <= 2 || stickyHeaderIndices.length === 0) return null;
  let activeIdx: number | null = null;
  for (const hIdx of stickyHeaderIndices) {
    const startPx = headerStartOffsets.get(hIdx);
    if (typeof startPx === 'number' && scrollTop > startPx + 2) {
      activeIdx = hIdx;
    } else if (typeof startPx === 'number' && startPx > scrollTop) {
      break;
    }
  }
  return activeIdx;
}

/**
 * Lists distinct site names present in the dataset.
 */
export function getAvailableAssetMapSites(features: AssetMapFeature[]): string[] {
  const sites = new Set<string>();
  for (const f of features) {
    if (f.site) sites.add(f.site);
  }
  return Array.from(sites).sort((a, b) => a.localeCompare(b));
}

/**
 * Checks whether a feature passes the current layer visibility state.
 */
export function isFeatureEnabledByLayers(
  feature: AssetMapFeature,
  layers: AssetMapLayerState,
  allowSimulatedEvents = false
): boolean {
  if (feature.kind === 'asset') {
    if (!layers.passiveProtection) return false;
    return Boolean(layers[feature.assetType]);
  }
  if (feature.kind === 'cable') {
    if (!layers.passiveProtection) return false;
    return Boolean(layers[feature.cableType]);
  }
  if (feature.kind === 'device') {
    return layers.devices;
  }
  if (feature.kind === 'event') {
    if (!layers.events) return false;
    if (feature.isSimulated && !allowSimulatedEvents) return false;
    return true;
  }
  return false;
}

/**
 * Checks whether a feature matches the search string across code, name, category, site, and relations.
 */
export function matchesFeatureSearch(feature: AssetMapFeature, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  if (feature.code.toLowerCase().includes(q)) return true;
  if (feature.name.toLowerCase().includes(q)) return true;
  if (feature.category.toLowerCase().includes(q)) return true;
  if (feature.site.toLowerCase().includes(q)) return true;
  if (feature.kind === 'asset' && feature.parentCableCode?.toLowerCase().includes(q)) return true;
  if (feature.kind === 'device') {
    if (feature.alias?.toLowerCase().includes(q)) return true;
    if (feature.serial.toLowerCase().includes(q)) return true;
  }
  return false;
}

/**
 * Filters features and computes single-source-of-truth reconciled counts.
 * Guarantees that the Features panel list and the map canvas ALWAYS agree.
 */
export function selectAssetMapData(
  allFeatures: AssetMapFeature[],
  filter: AssetMapFilterInput
) {
  const isAllSites = !filter.siteScope || filter.siteScope === 'All sites';

  // 1. Scope by site
  const scopedFeatures = isAllSites
    ? allFeatures
    : allFeatures.filter((f) => f.site === filter.siteScope);

  // Separate inventory features (assets, cables, devices) from optional Events overlay
  const scopedInventory = scopedFeatures.filter((f) => f.kind !== 'event');
  const scopedEvents = scopedFeatures.filter(
    (f): f is LatestEventMapFeature =>
      f.kind === 'event' && (!f.isSimulated || Boolean(filter.allowSimulatedEvents))
  );

  // Per-layer counts in current scope (for Layers popover)
  const layerCounts = {
    passiveProtection: scopedInventory.filter((f) => f.kind === 'asset' || f.kind === 'cable').length,
    devices: scopedInventory.filter((f) => f.kind === 'device').length,
    events: scopedEvents.length,
    RT: scopedInventory.filter((f) => f.kind === 'asset' && f.assetType === 'RT').length,
    FDC: scopedInventory.filter((f) => f.kind === 'asset' && f.assetType === 'FDC').length,
    FDP: scopedInventory.filter((f) => f.kind === 'asset' && f.assetType === 'FDP').length,
    ROL: scopedInventory.filter((f) => f.kind === 'asset' && f.assetType === 'ROL').length,
    FCBL: scopedInventory.filter((f) => f.kind === 'cable' && f.cableType === 'FCBL').length,
    FDCBL: scopedInventory.filter((f) => f.kind === 'cable' && f.cableType === 'FDCBL').length,
    JNT: scopedInventory.filter((f) => f.kind === 'cable' && f.cableType === 'JNT').length,
    TRUNK: scopedInventory.filter((f) => f.kind === 'cable' && f.cableType === 'TRUNK').length,
  };

  const unlocatedInScopeCount = scopedInventory.filter((f) => !f.hasLocation).length;

  // 2. Apply layer toggles
  const layerFilteredInventory = scopedInventory.filter((f) =>
    isFeatureEnabledByLayers(f, filter.layers, filter.allowSimulatedEvents)
  );
  const visibleEvents = filter.layers.events
    ? scopedEvents.filter((e) => matchesFeatureSearch(e, filter.search))
    : [];

  // 3. Apply Without location chip & search query
  const visibleInventory = layerFilteredInventory.filter((f) => {
    if (filter.withoutLocationOnly && f.hasLocation) return false;
    return matchesFeatureSearch(f, filter.search);
  });

  // 4. Partition visible inventory into groups (sum strictly equals visibleInventory.length)
  const groups: {
    RT: PointAssetMapFeature[];
    FDC: PointAssetMapFeature[];
    FDP: PointAssetMapFeature[];
    ROL: PointAssetMapFeature[];
    CABLES: CableMapFeature[];
    DEVICES: DeviceMapFeature[];
  } = {
    RT: [],
    FDC: [],
    FDP: [],
    ROL: [],
    CABLES: [],
    DEVICES: [],
  };

  for (const f of visibleInventory) {
    if (f.kind === 'asset') {
      groups[f.assetType].push(f);
    } else if (f.kind === 'cable') {
      groups.CABLES.push(f);
    } else if (f.kind === 'device') {
      groups.DEVICES.push(f);
    }
  }

  const groupCounts: Record<FeatureGroupKey, number> = {
    RT: groups.RT.length,
    FDC: groups.FDC.length,
    FDP: groups.FDP.length,
    ROL: groups.ROL.length,
    CABLES: groups.CABLES.length,
    DEVICES: groups.DEVICES.length,
  };

  const visibleLocatedCount = visibleInventory.filter((f) => f.hasLocation).length;
  const visibleUnlocatedCount = visibleInventory.filter((f) => !f.hasLocation).length;

  // Determine exact hidden-by-layers count & which specific layers hide features (W10)
  const hiddenByLayersCount = Math.max(0, scopedInventory.length - layerFilteredInventory.length);
  const hiddenLayerKeys: Array<keyof AssetMapLayerState> = [];
  if (hiddenByLayersCount > 0) {
    if (!filter.layers.passiveProtection && layerCounts.passiveProtection > 0) {
      hiddenLayerKeys.push('passiveProtection');
    } else {
      const subKeys: Array<'RT' | 'FDC' | 'FDP' | 'ROL' | 'FCBL' | 'FDCBL' | 'JNT' | 'TRUNK'> = [
        'RT',
        'FDC',
        'FDP',
        'ROL',
        'FCBL',
        'FDCBL',
        'JNT',
        'TRUNK',
      ];
      for (const k of subKeys) {
        if (!filter.layers[k] && layerCounts[k] > 0) hiddenLayerKeys.push(k);
      }
    }
    if (!filter.layers.devices && layerCounts.devices > 0) {
      hiddenLayerKeys.push('devices');
    }
  }

  // Determine exact subset explanation when visibleTotal < totalInScope
  const reasons: string[] = [];
  if (hiddenByLayersCount > 0) {
    reasons.push('hidden by layers');
  }
  if (filter.withoutLocationOnly) {
    reasons.push('without location filter');
  }
  if (filter.search.trim().length > 0) {
    reasons.push('filtered by search');
  }

  const counts: FeatureCountsSummary = {
    totalInScope: scopedInventory.length,
    visibleTotal: visibleInventory.length,
    visibleLocatedCount,
    visibleUnlocatedCount,
    unlocatedInScopeCount,
    layerCounts,
    groupCounts,
    isFilteredSubset: visibleInventory.length !== scopedInventory.length,
    hiddenByLayersCount,
    hiddenLayerKeys,
    subsetReason: reasons.length > 0 ? reasons.join(', ') : null,
  };

  return {
    scopedInventory,
    visibleInventory,
    visibleEvents,
    groups,
    counts,
  };
}

// =========================================================================
// URL STATE SERIALIZATION / PARSING (Section 8.7 & Phase 7)
// =========================================================================
const LAYER_KEYS: Array<keyof AssetMapLayerState> = [
  'passiveProtection',
  'devices',
  'events',
  'RT',
  'FDC',
  'FDP',
  'ROL',
  'FCBL',
  'FDCBL',
  'JNT',
  'TRUNK',
];

export interface ParsedAssetMapUrlState {
  layers: AssetMapLayerState;
  basemap: BasemapMode;
  feature: string | null;
  site: string | null;
  unlocated: boolean;
  q: string;
}

export function parseAssetMapUrlParams(search: string): ParsedAssetMapUrlState {
  const params = new URLSearchParams(search);
  const layersParam = params.get('layers');

  let layers: AssetMapLayerState = { ...DEFAULT_ASSET_MAP_LAYERS };
  if (layersParam !== null) {
    const enabledSet = new Set(
      layersParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    layers = {
      passiveProtection: enabledSet.has('passiveProtection'),
      devices: enabledSet.has('devices'),
      events: enabledSet.has('events'),
      RT: enabledSet.has('RT'),
      FDC: enabledSet.has('FDC'),
      FDP: enabledSet.has('FDP'),
      ROL: enabledSet.has('ROL'),
      FCBL: enabledSet.has('FCBL'),
      FDCBL: enabledSet.has('FDCBL'),
      JNT: enabledSet.has('JNT'),
      TRUNK: enabledSet.has('TRUNK'),
    };
  }

  const rawBasemap = params.get('basemap');
  const basemap: BasemapMode = rawBasemap === 'street' ? 'street' : 'satellite';

  return {
    layers,
    basemap,
    feature: params.get('feature') || null,
    site: params.get('site') || null,
    unlocated: params.get('unlocated') === '1',
    q: params.get('q') || '',
  };
}

export function buildAssetMapUrlParams(state: {
  layers: AssetMapLayerState;
  basemap: BasemapMode;
  feature: string | null;
  site: string | null;
  unlocated: boolean;
  q: string;
}): URLSearchParams {
  const params = new URLSearchParams();

  // Only serialize layers if different from default (or always serialize cleanly if toggled)
  const isDefaultLayers = LAYER_KEYS.every(
    (k) => state.layers[k] === DEFAULT_ASSET_MAP_LAYERS[k]
  );
  if (!isDefaultLayers) {
    const activeKeys = LAYER_KEYS.filter((k) => state.layers[k]);
    params.set('layers', activeKeys.join(','));
  }

  if (state.basemap !== 'satellite') {
    params.set('basemap', state.basemap);
  }
  if (state.feature) {
    params.set('feature', state.feature);
  }
  if (state.site && state.site !== 'All sites') {
    params.set('site', state.site);
  }
  if (state.unlocated) {
    params.set('unlocated', '1');
  }
  if (state.q.trim()) {
    params.set('q', state.q.trim());
  }

  return params;
}

export type { PointAssetCode, CableTypeCode };
