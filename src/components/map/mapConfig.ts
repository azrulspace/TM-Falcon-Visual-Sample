/**
 * Shared Map Module Configuration (reused by both Overview and Asset Maps).
 * Centralizes z-index stacking, basemap styles with POI hiding, cluster config,
 * debounce timings, and collision-free categorical symbology.
 */
import type { ComponentType } from 'react';

export const MAP_Z_INDEX = {
  map: 0,
  markers: 10,
  markerHoverTooltip: 15,
  toolbarAndLegend: 20,
  mapControlsPanel: 25,
  markerPopup: 30,
  rightPanelsAndFloatingIcons: 40,
  headerAndBars: 50,
} as const;

export type MapZIndexKey = keyof typeof MAP_Z_INDEX;

export const ASSET_MAP_CLUSTER_CONFIG = {
  /** Zoom level at which point clusters break apart into individual asset symbols */
  clusterMaxZoom: 15,
  /** Cluster radius in pixels */
  clusterRadius: 48,
} as const;

export const ASSET_MAP_SEARCH_DEBOUNCE_MS = 200;

export const TILE_ERROR_CONFIG = {
  /** Sliding window (ms) for counting repeated basemap tile failures (W3) */
  windowMs: 10_000,
  /** Minimum tile failures inside window before surfacing the tile alert */
  thresholdCount: 3,
} as const;

export const ASSET_MAP_OVERLAY_CONFIG = {
  /** Uniform overlay margin in px (Section 4.1) */
  marginPx: 16,
  /** Left Features panel width in px */
  featuresPanelWidth: 360,
  /** Right compact Inspector width in px */
  inspectorWidth: 360,
  /** Maximum fraction of map width that open overlays may cover before auto-collapsing Features */
  maxOverlayCoverageRatio: 0.45,
} as const;

export interface CameraOverlayPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export function computeCameraOverlayPadding(opts: {
  leftPanelOpen: boolean;
  rightInspectorOpen: boolean;
  isTablet?: boolean;
}): CameraOverlayPadding {
  const m = ASSET_MAP_OVERLAY_CONFIG.marginPx;
  return {
    top: m + 8,
    bottom: 76,
    left: !opts.isTablet && opts.leftPanelOpen ? ASSET_MAP_OVERLAY_CONFIG.featuresPanelWidth + m * 2 : m + 8,
    right: !opts.isTablet && opts.rightInspectorOpen ? ASSET_MAP_OVERLAY_CONFIG.inspectorWidth + m * 2 : m + 48,
  };
}

/**
 * Returns true when having both the left Features panel and right compact Inspector open
 * would cover more than 45% of the map viewport width (Section 4.2 / W5).
 */
export function shouldAutoCollapseFeatures(mapWidth: number): boolean {
  if (mapWidth <= 0) return false;
  const { featuresPanelWidth, inspectorWidth, marginPx, maxOverlayCoverageRatio } =
    ASSET_MAP_OVERLAY_CONFIG;
  const coveredWidth = featuresPanelWidth + inspectorWidth + marginPx * 3;
  return coveredWidth / mapWidth > maxOverlayCoverageRatio;
}

export const MAPBOX_TOKEN =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_MAPBOX_TOKEN?.trim()) || '';

export const IS_USING_MAPLIBRE_FALLBACK = !MAPBOX_TOKEN;

export type BasemapMode = 'satellite' | 'street';

/**
 * Resolves basemap style URL (Mapbox) or clean MapLibre raster style JSON.
 * Business POIs (shops, banks, fuel stations) are excluded on fallback Street
 * via CARTO Positron/Dark Matter no-POI tiles and hidden via hideMapPoiLayers on Mapbox.
 */
export function getSharedMapStyle(
  mode: BasemapMode,
  theme: 'dark' | 'light' = 'dark'
): string | Record<string, any> {
  if (!IS_USING_MAPLIBRE_FALLBACK) {
    if (mode === 'street') {
      return theme === 'dark'
        ? 'mapbox://styles/mapbox/dark-v11'
        : 'mapbox://styles/mapbox/streets-v12';
    }
    return 'mapbox://styles/mapbox/satellite-streets-v12';
  }

  if (mode === 'street') {
    const cartoVariant = theme === 'dark' ? 'dark_all' : 'light_all';
    return {
      version: 8,
      sources: {
        'carto-street': {
          type: 'raster',
          tiles: [
            `https://a.basemaps.cartocdn.com/${cartoVariant}/{z}/{x}/{y}@2x.png`,
            `https://b.basemaps.cartocdn.com/${cartoVariant}/{z}/{x}/{y}@2x.png`,
            `https://c.basemaps.cartocdn.com/${cartoVariant}/{z}/{x}/{y}@2x.png`,
          ],
          tileSize: 256,
          maxzoom: 20,
          attribution: '© OpenStreetMap contributors · © CARTO',
        },
      },
      layers: [
        {
          id: 'carto-street-layer',
          type: 'raster',
          source: 'carto-street',
          minzoom: 0,
          maxzoom: 22,
        },
      ],
    };
  }

  return getSatelliteRasterStyle();
}

/** The keyless satellite style with road and place names, for MapLibre maps. */
export function getSatelliteRasterStyle(): Record<string, any> {
  return {
    version: 8,
    sources: {
      'esri-world-imagery': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Esri, Maxar, Earthstar Geographics · © OpenStreetMap contributors',
      },
      'esri-reference-transportation': {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
      },
      'esri-reference-places': {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
      },
    },
    layers: [
      {
        id: 'esri-world-imagery-layer',
        type: 'raster',
        source: 'esri-world-imagery',
        minzoom: 0,
        maxzoom: 22,
      },
      {
        id: 'esri-reference-transportation-layer',
        type: 'raster',
        source: 'esri-reference-transportation',
        minzoom: 0,
        maxzoom: 22,
        paint: { 'raster-opacity': 0.88 },
      },
      {
        id: 'esri-reference-places-layer',
        type: 'raster',
        source: 'esri-reference-places',
        minzoom: 0,
        maxzoom: 22,
        paint: { 'raster-opacity': 0.92 },
      },
    ],
  };
}

/**
 * Hides competing business/POI icons and labels (shops, banks, fuel stations)
 * on Mapbox vector basemaps while preserving roads, areas, and place names (F7).
 */
export function hideMapPoiLayers(map: any) {
  if (!map || typeof map.getStyle !== 'function') return;
  try {
    const style = map.getStyle();
    if (!style?.layers) return;
    for (const layer of style.layers) {
      const id = String(layer.id || '').toLowerCase();
      if (
        id.includes('poi') ||
        id.includes('business') ||
        id.includes('shop') ||
        id.includes('airport-label')
      ) {
        if (map.getLayer(layer.id)) {
          map.setLayoutProperty(layer.id, 'visibility', 'none');
        }
      }
    }
  } catch {
    // Ignore on pure raster fallback styles
  }
}

/**
 * Collision-free categorical asset & cable symbology (resolves F9):
 * - Avoids status colors (green Online, red Offline, amber Warning, grey Stale)
 * - Avoids severity colors (red Critical, orange High, amber Medium, sky-blue Low)
 */
export type PointAssetCode = 'RT' | 'FDC' | 'FDP' | 'ROL';
export type CableTypeCode = 'FCBL' | 'FDCBL' | 'JNT' | 'TRUNK';

export interface AssetSymbolMeta {
  code: PointAssetCode;
  fullName: string;
  categoryLabel: string;
  canvasColor: string;
  canvasRingColor: string;
  spriteId: string;
  /** Tailwind token classes for UI badges/icons (strictly existing scale) */
  badgeClass: string;
  dotClass: string;
  /** Set from the Categories tab. Without it the default glyph of the code shows. */
  icon?: ComponentType<{ className?: string }>;
}

export const POINT_ASSET_META: Record<PointAssetCode, AssetSymbolMeta> = {
  RT: {
    code: 'RT',
    fullName: 'Remote Terminal',
    categoryLabel: 'RT · Remote Terminal',
    canvasColor: '#7c3aed',
    canvasRingColor: '#a78bfa',
    spriteId: 'asset-sprite-rt',
    badgeClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/45',
    dotClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/45',
  },
  FDC: {
    code: 'FDC',
    fullName: 'Fiber Distribution Cabinet',
    categoryLabel: 'FDC · Fiber Distribution Cabinet',
    canvasColor: '#4f46e5',
    canvasRingColor: '#818cf8',
    spriteId: 'asset-sprite-fdc',
    badgeClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/45',
    dotClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/45',
  },
  FDP: {
    code: 'FDP',
    fullName: 'Fiber Distribution Point',
    categoryLabel: 'FDP · Fiber Distribution Point',
    canvasColor: '#0891b2',
    canvasRingColor: '#22d3ee',
    spriteId: 'asset-sprite-fdp',
    badgeClass: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/45',
    dotClass: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/45',
  },
  ROL: {
    code: 'ROL',
    fullName: 'Roller',
    categoryLabel: 'ROL · Roller',
    // Distinct Teal hue (avoids status green Online AND avoids RT purple / pink proximity per W6)
    canvasColor: '#0d9488',
    canvasRingColor: '#2dd4bf',
    spriteId: 'asset-sprite-rol',
    badgeClass: 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/45',
    dotClass: 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/45',
  },
};

export interface CableSymbolMeta {
  code: CableTypeCode;
  fullName: string;
  categoryLabel: string;
  canvasColor: string;
  dashArray?: number[];
  lineWidth: number;
  swatchClass: string;
  /** Border colour of the legend line, set from the category records. */
  lineClass?: string;
  badgeClass: string;
  icon?: ComponentType<{ className?: string }>;
}

export const CABLE_TYPE_META: Record<CableTypeCode, CableSymbolMeta> = {
  FCBL: {
    code: 'FCBL',
    fullName: 'Feeder Cable',
    categoryLabel: 'FCBL · Feeder Cable',
    canvasColor: '#14b8a6',
    lineWidth: 3,
    swatchClass: 'bg-teal-500',
    badgeClass: 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/45',
  },
  FDCBL: {
    code: 'FDCBL',
    fullName: 'Distribution Cable',
    categoryLabel: 'FDCBL · Distribution Cable',
    // Pink dashed (avoids High severity orange per F9/W6)
    canvasColor: '#ec4899',
    dashArray: [4, 2],
    lineWidth: 2.5,
    swatchClass: 'bg-pink-500',
    badgeClass: 'bg-pink-500/15 text-pink-600 dark:text-pink-400 border-pink-500/45',
  },
  JNT: {
    code: 'JNT',
    fullName: 'Joint Cable',
    categoryLabel: 'JNT · Joint Cable',
    // Violet dotted (avoids Medium severity amber/yellow per F9/W6)
    canvasColor: '#8b5cf6',
    dashArray: [1.5, 2],
    lineWidth: 2.5,
    swatchClass: 'bg-violet-500',
    badgeClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/45',
  },
  TRUNK: {
    code: 'TRUNK',
    fullName: 'Trunk Cable',
    categoryLabel: 'TRUNK · Trunk Cable',
    canvasColor: '#94a3b8',
    lineWidth: 3.5,
    swatchClass: 'bg-slate-400',
    badgeClass: 'bg-muted text-muted-foreground border-border',
  },
};

export const NEUTRAL_CLUSTER_COLORS = {
  fillDark: '#161718',
  strokeDark: '#d0d6e0',
  textDark: '#ffffff',
  fillLight: '#ffffff',
  strokeLight: '#23252a',
  textLight: '#0f1011',
} as const;

export const MAP_SELECTION_RING_COLORS = {
  primary: '#2f6fed',
  deviceFill: '#2f6fed',
  deviceStroke: '#2f6fed',
  eventFill: '#2f6fed',
  eventStroke: '#2f6fed',
} as const;
