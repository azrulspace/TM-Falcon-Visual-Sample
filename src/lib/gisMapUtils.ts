import { ASSET_KIND_LABELS, CABLE_KIND_LABELS, type NetworkAsset, type NetworkAssetKind, type NetworkCable } from '@/data/overviewNetwork';
import type { StagingDevice } from '@/data/overviewStagingFixtures';

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    id?: number | string;
    geometry: any;
    properties: Record<string, any>;
  }>;
}

/** Radius of the signal circle around an online camera. */
export const SIGNAL_RADIUS_METERS = 100;

/**
 * Generates a geodesic circle polygon in [lng, lat] coordinates for a given radius in meters.
 */
export function createGeodesicCircleRing(
  lng: number,
  lat: number,
  radiusMeters: number,
  steps = 64
): Array<[number, number]> {
  const coords: Array<[number, number]> = [];
  const earthRadius = 6371008.8;
  const latRad = (lat * Math.PI) / 180;
  const dLat = (radiusMeters / earthRadius) * (180 / Math.PI);
  const dLng = dLat / Math.cos(latRad);

  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    const ptLng = lng + dLng * Math.cos(angle);
    const ptLat = lat + dLat * Math.sin(angle);
    coords.push([ptLng, ptLat]);
  }
  return coords;
}

/** The distribution assets as points. Numeric feature ids allow `setFeatureState` for hover and selection. */
export function buildNetworkAssetsGeoJson(assets: NetworkAsset[]): GeoJsonFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: assets.map((asset, index) => ({
      type: 'Feature' as const,
      id: index + 1,
      geometry: { type: 'Point', coordinates: [asset.lng, asset.lat] },
      properties: { id: asset.id, title: asset.code, kind: asset.kind, category: ASSET_KIND_LABELS[asset.kind].category, icon: `falcon-${asset.kind}-icon` },
    })),
  };
}

/** The cables as lines, with the same numeric feature ids. */
export function buildNetworkCablesGeoJson(cables: NetworkCable[]): GeoJsonFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: cables.map((cable, index) => ({
      type: 'Feature' as const,
      id: index + 1,
      geometry: { type: 'LineString', coordinates: cable.path },
      properties: { id: cable.id, title: cable.code, kind: cable.kind, category: CABLE_KIND_LABELS[cable.kind].category },
    })),
  };
}

/**
 * Builds GeoJSON Point FeatureCollection for Camera Activity purple glow.
 */
export function buildCameraActivityGeoJson(devices: StagingDevice[]): GeoJsonFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: devices
      .filter((d) => d.hasLocation && d.eventCount > 0)
      .map((d, idx) => ({
        type: 'Feature' as const,
        id: idx + 1,
        geometry: {
          type: 'Point',
          coordinates: [d.coordinates.lng, d.coordinates.lat],
        },
        properties: {
          id: d.id,
          eventCount: d.eventCount,
          weight: Math.min(1, d.eventCount / 100),
        },
      })),
  };
}

/**
 * Builds GeoJSON Polygon FeatureCollection for device connectivity / signal coverage circles.
 */
export function buildSignalRangeGeoJson(devices: StagingDevice[]): GeoJsonFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: devices
      .filter((d) => d.hasLocation && d.connectivity === 'Online')
      .map((d, idx) => ({
        type: 'Feature' as const,
        id: idx + 1,
        geometry: {
          type: 'Polygon',
          coordinates: [createGeodesicCircleRing(d.coordinates.lng, d.coordinates.lat, SIGNAL_RADIUS_METERS)],
        },
        properties: {
          id: d.id,
          status: d.status,
        },
      })),
  };
}

/**
 * MapLibre GL fallback style JSON when VITE_MAPBOX_TOKEN is not configured.
 * Uses high-res Esri World Imagery + Reference Transportation & Places labels (Satellite),
 * or CARTO Voyager @2x retina tiles (Street), with full attribution.
 */
export function createMapLibreFallbackStyle(mode: 'satellite' | 'street'): any {
  if (mode === 'street') {
    return {
      version: 8,
      sources: {
        'osm-street': {
          type: 'raster',
          tiles: [
            'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
            'https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
            'https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
          ],
          tileSize: 256,
          maxzoom: 20,
          attribution: '© OpenStreetMap contributors · © CARTO',
        },
      },
      layers: [
        {
          id: 'osm-street-layer',
          type: 'raster',
          source: 'osm-street',
          minzoom: 0,
          maxzoom: 22,
        },
      ],
    };
  }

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
        paint: {
          'raster-opacity': 0.9,
        },
      },
      {
        id: 'esri-reference-places-layer',
        type: 'raster',
        source: 'esri-reference-places',
        minzoom: 0,
        maxzoom: 22,
        paint: {
          'raster-opacity': 0.95,
        },
      },
    ],
  };
}

/** The Lucide outlines of the asset icons (server, archive, circle dot), on their 24 px grid. */
const ASSET_GLYPHS: Readonly<Record<NetworkAssetKind, string>> = {
  rt: 'M4 2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z M4 14h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z M6 6h.01 M6 18h.01',
  fdc: 'M3 3h18a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8 M10 12h4',
  fdp: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0Z M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0Z',
};

const SPRITE_SIZE = 48;

/** A round 2x icon for one asset kind. The colours are resolved token values. */
export function createAssetSprite(kind: NetworkAssetKind, colour: string, ink: string): { width: number; height: number; data: Uint8Array } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.beginPath();
  ctx.arc(SPRITE_SIZE / 2, SPRITE_SIZE / 2, 20, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.translate(14, 14);
  ctx.scale(20 / 24, 20 / 24);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(ASSET_GLYPHS[kind]));
  return { width: SPRITE_SIZE, height: SPRITE_SIZE, data: new Uint8Array(ctx.getImageData(0, 0, SPRITE_SIZE, SPRITE_SIZE).data.buffer) };
}
