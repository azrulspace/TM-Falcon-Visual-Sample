import type {
  StagingAsset,
  StagingDevice,
  StagingRiskZone,
} from '@/data/overviewStagingFixtures';

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    id?: number | string;
    geometry: any;
    properties: Record<string, any>;
  }>;
}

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

/**
 * Builds GeoJSON FeatureCollection for the 58 staging assets (8 RT + 50 FDC).
 * Numeric feature IDs allow Mapbox/MapLibre `setFeatureState` for hover & selection.
 */
export function buildAssetsGeoJson(assets: StagingAsset[]): GeoJsonFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: assets
      .filter((a) => a.hasLocation && a.coordinates)
      .map((asset, index) => ({
        type: 'Feature' as const,
        id: index + 1,
        geometry: {
          type: 'Point',
          coordinates: [asset.coordinates.lng, asset.coordinates.lat],
        },
        properties: {
          featureId: index + 1,
          id: asset.code,
          code: asset.code,
          name: asset.name,
          assetType: asset.type, // 'rt' | 'fdc'
          group: asset.group, // 'RT' | 'FDC'
          category: asset.category,
          featureState: asset.featureState,
          site: asset.site,
          icon: asset.type === 'rt' ? 'falcon-rt-icon' : 'falcon-fdc-icon',
        },
      })),
  };
}

/**
 * Builds GeoJSON FeatureCollection for Risk Zones (4 geodesic circles around site).
 */
export function buildRiskZonesGeoJson(zones: StagingRiskZone[]): GeoJsonFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: zones.map((zone, idx) => ({
      type: 'Feature' as const,
      id: idx + 1,
      geometry: {
        type: 'Polygon',
        coordinates: [createGeodesicCircleRing(zone.lng, zone.lat, zone.radiusMeters)],
      },
      properties: {
        id: zone.id,
        level: zone.level,
        label: zone.label,
        sampleFiller: zone.sampleFiller,
      },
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
          weight: Math.min(1, d.eventCount / 150),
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
          coordinates: [createGeodesicCircleRing(d.coordinates.lng, d.coordinates.lat, 95)],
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

/**
 * Generates crisp 2x retina icon sprite ImageData for GeoJSON RT (purple) and FDC (blue) markers.
 */
export function createAssetSpriteImageData(kind: 'rt' | 'fdc'): {
  width: number;
  height: number;
  data: Uint8Array;
} | null {
  if (typeof document === 'undefined') return null;
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const r = 18;

  // Circle fill
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = kind === 'rt' ? '#7c3aed' : '#2563eb';
  ctx.fill();

  // Crisp white border
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // Inner minimalist vector symbol (cylinder/server for RT, cabinet for FDC)
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'rt') {
    // Stacked server / RT glyph
    ctx.beginPath();
    ctx.rect(cx - 6, cy - 6, 12, 5);
    ctx.rect(cx - 6, cy + 1, 12, 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 3.5, 1, 0, Math.PI * 2);
    ctx.arc(cx - 3, cy + 3.5, 1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Cabinet / FDC glyph
    ctx.beginPath();
    ctx.rect(cx - 6, cy - 7, 12, 14);
    ctx.moveTo(cx - 6, cy - 2);
    ctx.lineTo(cx + 6, cy - 2);
    ctx.moveTo(cx, cy - 2);
    ctx.lineTo(cx, cy + 7);
    ctx.stroke();
  }

  const imgData = ctx.getImageData(0, 0, size, size);
  return {
    width: size,
    height: size,
    data: new Uint8Array(imgData.data.buffer),
  };
}
