import React, { useEffect, useRef, useState, memo } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import 'mapbox-gl/dist/mapbox-gl.css';
import {
  AlertTriangle,
  Compass,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RefreshCw,
  Scan,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { ensureMapLibreWorker } from '@/components/map/initMapLibre';
import {
  ASSET_MAP_CLUSTER_CONFIG,
  CABLE_TYPE_META,
  IS_USING_MAPLIBRE_FALLBACK,
  MAPBOX_TOKEN,
  MAP_SELECTION_RING_COLORS,
  MAP_Z_INDEX,
  POINT_ASSET_META,
  TILE_ERROR_CONFIG,
  computeCameraOverlayPadding,
  getSharedMapStyle,
  hideMapPoiLayers,
  type BasemapMode,
} from '@/components/map/mapConfig';
import {
  createClusterBadgeSprite,
  registerAssetMapSprites,
} from '@/components/map/mapSprites';
import type {
  AssetMapFeature,
  CableMapFeature,
  DeviceMapFeature,
  LatestEventMapFeature,
  PointAssetMapFeature,
} from '@/data/assetMapData';

export interface AssetMapCanvasProps {
  visibleInventory: AssetMapFeature[];
  visibleEvents: LatestEventMapFeature[];
  basemap: BasemapMode;
  theme: 'dark' | 'light';
  selectedFeatureId: string | null;
  hoveredFeatureId: string | null;
  fitBoundsSignal: number;
  flyToTarget: {
    feature: AssetMapFeature;
    timestamp: number;
  } | null;
  leftPanelOpen: boolean;
  rightInspectorOpen: boolean;
  onSelectFeature: (featureId: string) => void;
  onHoverFeatureChange: (featureId: string | null) => void;
  onEmptyMapClick: () => void;
  onAnchorScreenPosChange: (pos: { x: number; y: number } | null) => void;
  onContainerSizeChange: (size: { width: number; height: number }) => void;
  onFitToFeaturesClick: () => void;
  forceTileFailure?: boolean;
}

interface HoverTooltipState {
  code: string;
  screenX: number;
  screenY: number;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isBasemapTileError(err: any): boolean {
  if (!err) return false;
  const sourceId = String(err.sourceId || '');
  if (sourceId.startsWith('asset-')) return false;
  if (
    sourceId.startsWith('esri-') ||
    sourceId.startsWith('carto-') ||
    sourceId === 'composite' ||
    sourceId === 'mapbox-satellite'
  ) {
    return true;
  }
  const status = err?.error?.status;
  const url = String(err?.error?.url || err?.tile?.tileID || '');
  if (typeof status === 'number' && status >= 400 && url.length > 0) {
    return true;
  }
  return false;
}

function buildPointAssetsGeoJson(features: AssetMapFeature[]) {
  const points = features.filter(
    (f): f is PointAssetMapFeature => f.kind === 'asset' && f.hasLocation && Boolean(f.coordinates)
  );
  return {
    type: 'FeatureCollection' as const,
    features: points.map((p, idx) => ({
      type: 'Feature' as const,
      id: idx + 1,
      geometry: {
        type: 'Point' as const,
        // GeoJSON / MapLibre strictly require [longitude, latitude]
        coordinates: [p.coordinates!.lng, p.coordinates!.lat],
      },
      properties: {
        featureId: p.id,
        code: p.code,
        assetType: p.assetType,
        sprite: POINT_ASSET_META[p.assetType].spriteId,
        ringColor: POINT_ASSET_META[p.assetType].canvasRingColor,
      },
    })),
  };
}

function buildCablesGeoJson(features: AssetMapFeature[]) {
  const cables = features.filter(
    (f): f is CableMapFeature => f.kind === 'cable' && f.hasLocation && Boolean(f.path?.length)
  );
  return {
    type: 'FeatureCollection' as const,
    features: cables.map((c, idx) => ({
      type: 'Feature' as const,
      id: idx + 1,
      geometry: {
        type: 'LineString' as const,
        coordinates: c.path!,
      },
      properties: {
        featureId: c.id,
        code: c.code,
        cableType: c.cableType,
        color: CABLE_TYPE_META[c.cableType].canvasColor,
        lineWidth: CABLE_TYPE_META[c.cableType].lineWidth,
      },
    })),
  };
}

function buildDevicesGeoJson(features: AssetMapFeature[]) {
  const devs = features.filter(
    (f): f is DeviceMapFeature => f.kind === 'device' && f.hasLocation && Boolean(f.coordinates)
  );
  return {
    type: 'FeatureCollection' as const,
    features: devs.map((d, idx) => ({
      type: 'Feature' as const,
      id: idx + 1,
      geometry: {
        type: 'Point' as const,
        coordinates: [d.coordinates!.lng, d.coordinates!.lat],
      },
      properties: {
        featureId: d.id,
        code: d.code,
        sprite: d.isInstalled
          ? `device-sprite-${d.connectivityState}`
          : 'device-sprite-not_installed',
      },
    })),
  };
}

function buildEventsGeoJson(events: LatestEventMapFeature[]) {
  const located = events.filter((e) => e.hasLocation && Boolean(e.coordinates));
  return {
    type: 'FeatureCollection' as const,
    features: located.map((e, idx) => ({
      type: 'Feature' as const,
      id: idx + 1,
      geometry: {
        type: 'Point' as const,
        coordinates: [e.coordinates!.lng, e.coordinates!.lat],
      },
      properties: {
        featureId: e.id,
        code: e.code,
        sprite: `event-sprite-${e.severity}`,
      },
    })),
  };
}

function getFeatureCenterLngLat(feature: AssetMapFeature): [number, number] | null {
  if (feature.kind === 'cable') {
    if (!feature.path || feature.path.length === 0) return null;
    const mid = feature.path[Math.floor(feature.path.length / 2)];
    return [mid[0], mid[1]];
  }
  if (!feature.coordinates) return null;
  return [feature.coordinates.lng, feature.coordinates.lat];
}

const AssetMapCanvasInner: React.FC<AssetMapCanvasProps> = ({
  visibleInventory,
  visibleEvents,
  basemap,
  theme,
  selectedFeatureId,
  hoveredFeatureId,
  fitBoundsSignal,
  flyToTarget,
  leftPanelOpen,
  rightInspectorOpen,
  onSelectFeature,
  onHoverFeatureChange,
  onEmptyMapClick,
  onAnchorScreenPosChange,
  onContainerSizeChange,
  onFitToFeaturesClick,
  forceTileFailure = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const styleReadyRef = useRef(false);
  const styleKeyRef = useRef(`${basemap}:${theme}`);
  const initialFitDoneRef = useRef(false);
  const pendingFlyToRef = useRef<AssetMapCanvasProps['flyToTarget']>(null);
  const lastFlyToExecutedAtRef = useRef<number>(0);

  // Honest tile error tracking (sliding window + auto-recovery per W3)
  const [tileWarning, setTileWarning] = useState(false);
  const tileErrorTimestampsRef = useRef<number[]>([]);
  const basemapTilesLoadedRef = useRef(false);
  const [bearing, setBearing] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [hoverTooltip, setHoverTooltip] = useState<HoverTooltipState | null>(null);
  const hoverOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Refs for latest props so map instance never remounts
  const inventoryRef = useRef(visibleInventory);
  inventoryRef.current = visibleInventory;
  const eventsRef = useRef(visibleEvents);
  eventsRef.current = visibleEvents;
  const selectedIdRef = useRef(selectedFeatureId);
  selectedIdRef.current = selectedFeatureId;
  const hoveredIdRef = useRef(hoveredFeatureId);
  hoveredIdRef.current = hoveredFeatureId;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const basemapRef = useRef(basemap);
  basemapRef.current = basemap;
  const leftOpenRef = useRef(leftPanelOpen);
  leftOpenRef.current = leftPanelOpen;
  const rightOpenRef = useRef(rightInspectorOpen);
  rightOpenRef.current = rightInspectorOpen;

  const onSelectRef = useRef(onSelectFeature);
  onSelectRef.current = onSelectFeature;
  const onHoverRef = useRef(onHoverFeatureChange);
  onHoverRef.current = onHoverFeatureChange;
  const onEmptyClickRef = useRef(onEmptyMapClick);
  onEmptyClickRef.current = onEmptyMapClick;
  const onAnchorRef = useRef(onAnchorScreenPosChange);
  onAnchorRef.current = onAnchorScreenPosChange;
  const onSizeRef = useRef(onContainerSizeChange);
  onSizeRef.current = onContainerSizeChange;

  const scheduleShowTooltip = (data: HoverTooltipState) => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
    hoverOpenTimerRef.current = setTimeout(() => {
      setHoverTooltip(data);
    }, 110);
  };

  const scheduleHideTooltip = () => {
    if (hoverOpenTimerRef.current) {
      clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = setTimeout(() => {
      setHoverTooltip(null);
    }, 90);
  };

  const emitSelectedAnchor = () => {
    const map = mapRef.current;
    const selId = selectedIdRef.current;
    if (!map || !selId) {
      onAnchorRef.current(null);
      return;
    }
    const found =
      inventoryRef.current.find((f) => f.id === selId) ||
      eventsRef.current.find((e) => e.id === selId);
    if (!found) {
      onAnchorRef.current(null);
      return;
    }
    const lngLat = getFeatureCenterLngLat(found);
    if (!lngLat) {
      onAnchorRef.current(null);
      return;
    }
    try {
      const pt = map.project(lngLat);
      onAnchorRef.current({ x: pt.x, y: pt.y });
    } catch {
      onAnchorRef.current(null);
    }
  };

  const getCurrentPadding = () =>
    computeCameraOverlayPadding({
      leftPanelOpen: leftOpenRef.current,
      rightInspectorOpen: rightOpenRef.current,
    });

  const executeFlyTo = (map: any, feature: AssetMapFeature) => {
    if (!map || !feature) return;
    lastFlyToExecutedAtRef.current = Date.now();
    const duration = prefersReducedMotion() ? 0 : 750;
    const padding = getCurrentPadding();

    if (feature.kind === 'cable' && feature.path && feature.path.length > 0) {
      let minLng = Infinity;
      let maxLng = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;
      for (const [lng, lat] of feature.path) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding, maxZoom: 16.5, duration }
      );
      return;
    }

    const center = getFeatureCenterLngLat(feature);
    if (!center) return;
    const targetZoom = Math.max(map.getZoom(), ASSET_MAP_CLUSTER_CONFIG.clusterMaxZoom + 1.5);
    map.flyTo({
      center,
      zoom: Math.min(targetZoom, 17.5),
      duration,
      padding,
      essential: true,
    });
  };

  const fitBoundsToVisible = (animate: boolean) => {
    const map = mapRef.current;
    if (!map) return;

    const coords: Array<[number, number]> = [];
    for (const f of inventoryRef.current) {
      if (f.kind === 'cable' && f.path) {
        coords.push(...f.path);
      } else if (f.kind !== 'cable' && f.coordinates) {
        coords.push([f.coordinates.lng, f.coordinates.lat]);
      }
    }
    for (const e of eventsRef.current) {
      if (e.coordinates) coords.push([e.coordinates.lng, e.coordinates.lat]);
    }
    if (coords.length === 0) return;

    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const [lng, lat] of coords) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    const duration = !animate || prefersReducedMotion() ? 0 : 750;
    const padding = getCurrentPadding();

    if (minLng === maxLng && minLat === maxLat) {
      map.flyTo({ center: [minLng, minLat], zoom: 16.2, duration, padding });
      return;
    }

    try {
      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding, maxZoom: 16.2, duration }
      );
    } catch {
      // ignore if map container not laid out yet
    }
  };

  // Sync paint expressions for crisp 2px primary selection ring (no glow) + slight muting (W2)
  const syncSelectionAndHoverPaint = (map: any) => {
    if (!map || !styleReadyRef.current) return;
    const selId = selectedIdRef.current || '';
    const hovId = hoveredIdRef.current || '';
    const hasSelection = Boolean(selId);

    // Point assets: crisp 2px primary selection ring (no glow) + slight muting of non-selected
    if (map.getLayer('asset-unclustered-ring')) {
      map.setPaintProperty('asset-unclustered-ring', 'circle-radius', [
        'case',
        ['==', ['get', 'featureId'], selId],
        16,
        ['==', ['get', 'featureId'], hovId],
        15,
        0,
      ]);
      map.setPaintProperty('asset-unclustered-ring', 'circle-opacity', 0);
      map.setPaintProperty('asset-unclustered-ring', 'circle-stroke-color', MAP_SELECTION_RING_COLORS.primary);
      map.setPaintProperty('asset-unclustered-ring', 'circle-stroke-width', [
        'case',
        ['==', ['get', 'featureId'], selId],
        2,
        ['==', ['get', 'featureId'], hovId],
        1.5,
        0,
      ]);
    }

    if (map.getLayer('asset-unclustered-icons')) {
      map.setPaintProperty(
        'asset-unclustered-icons',
        'icon-opacity',
        hasSelection
          ? [
              'case',
              ['==', ['get', 'featureId'], selId],
              1,
              ['==', ['get', 'featureId'], hovId],
              0.92,
              0.55,
            ]
          : 1
      );
    }

    // Cables highlight on hover & selection (across solid, dashed FDCBL, and dotted JNT layers)
    for (const cableLayerId of ['asset-cables-line', 'asset-cables-dashed', 'asset-cables-dotted']) {
      if (map.getLayer(cableLayerId)) {
        map.setPaintProperty(cableLayerId, 'line-width', [
          'case',
          ['==', ['get', 'featureId'], selId],
          ['+', ['get', 'lineWidth'], 2.5],
          ['==', ['get', 'featureId'], hovId],
          ['+', ['get', 'lineWidth'], 1.5],
          ['get', 'lineWidth'],
        ]);
        map.setPaintProperty(
          cableLayerId,
          'line-opacity',
          hasSelection
            ? [
                'case',
                ['==', ['get', 'featureId'], selId],
                1,
                ['==', ['get', 'featureId'], hovId],
                0.92,
                0.48,
              ]
            : 0.9
        );
      }
    }

    // Device markers: crisp 2px primary ring (no glow)
    if (map.getLayer('asset-devices-ring')) {
      map.setPaintProperty('asset-devices-ring', 'circle-radius', [
        'case',
        ['==', ['get', 'featureId'], selId],
        20,
        ['==', ['get', 'featureId'], hovId],
        18,
        0,
      ]);
      map.setPaintProperty('asset-devices-ring', 'circle-opacity', 0);
      map.setPaintProperty('asset-devices-ring', 'circle-stroke-color', MAP_SELECTION_RING_COLORS.primary);
      map.setPaintProperty('asset-devices-ring', 'circle-stroke-width', [
        'case',
        ['==', ['get', 'featureId'], selId],
        2,
        ['==', ['get', 'featureId'], hovId],
        1.5,
        0,
      ]);
    }
    if (map.getLayer('asset-devices-icons')) {
      map.setPaintProperty(
        'asset-devices-icons',
        'icon-opacity',
        hasSelection
          ? [
              'case',
              ['==', ['get', 'featureId'], selId],
              1,
              ['==', ['get', 'featureId'], hovId],
              0.92,
              0.55,
            ]
          : 1
      );
    }

    // Events markers ring: crisp 2px primary ring (no glow)
    if (map.getLayer('asset-events-ring')) {
      map.setPaintProperty('asset-events-ring', 'circle-radius', [
        'case',
        ['==', ['get', 'featureId'], selId],
        18,
        ['==', ['get', 'featureId'], hovId],
        16,
        0,
      ]);
      map.setPaintProperty('asset-events-ring', 'circle-opacity', 0);
      map.setPaintProperty('asset-events-ring', 'circle-stroke-color', MAP_SELECTION_RING_COLORS.primary);
      map.setPaintProperty('asset-events-ring', 'circle-stroke-width', [
        'case',
        ['==', ['get', 'featureId'], selId],
        2,
        ['==', ['get', 'featureId'], hovId],
        1.5,
        0,
      ]);
    }
  };

  // Attach all GeoJSON sources & layers (called on load and after every basemap/theme style load)
  const attachDataLayers = (map: any) => {
    if (!map) return;
    hideMapPoiLayers(map);
    registerAssetMapSprites(map);

    const clusterPrefix = themeRef.current === 'dark' ? 'cluster-badge-dark-' : 'cluster-badge-light-';

    // 1. Cables source & line layers (drawn UNDER points)
    if (!map.getSource('asset-cables-source')) {
      map.addSource('asset-cables-source', {
        type: 'geojson',
        data: buildCablesGeoJson(inventoryRef.current),
      });
    }
    if (!map.getLayer('asset-cables-hit')) {
      map.addLayer({
        id: 'asset-cables-hit',
        type: 'line',
        source: 'asset-cables-source',
        paint: {
          'line-color': 'rgba(0,0,0,0)',
          'line-width': 14,
        },
      });
    }
    if (!map.getLayer('asset-cables-line')) {
      map.addLayer({
        id: 'asset-cables-line',
        type: 'line',
        source: 'asset-cables-source',
        filter: ['in', ['get', 'cableType'], ['literal', ['FCBL', 'TRUNK']]],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'lineWidth'],
          'line-opacity': 0.9,
        },
      });
    }
    if (!map.getLayer('asset-cables-dashed')) {
      map.addLayer({
        id: 'asset-cables-dashed',
        type: 'line',
        source: 'asset-cables-source',
        filter: ['==', ['get', 'cableType'], 'FDCBL'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'lineWidth'],
          'line-dasharray': [4, 2],
          'line-opacity': 0.9,
        },
      });
    }
    if (!map.getLayer('asset-cables-dotted')) {
      map.addLayer({
        id: 'asset-cables-dotted',
        type: 'line',
        source: 'asset-cables-source',
        filter: ['==', ['get', 'cableType'], 'JNT'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'lineWidth'],
          'line-dasharray': [1.5, 2],
          'line-opacity': 0.9,
        },
      });
    }

    // 2. Clustered Point Assets source & layers (canvas cluster sprites, zero `glyphs` dependency)
    if (!map.getSource('asset-points-source')) {
      map.addSource('asset-points-source', {
        type: 'geojson',
        data: buildPointAssetsGeoJson(inventoryRef.current),
        cluster: true,
        clusterMaxZoom: ASSET_MAP_CLUSTER_CONFIG.clusterMaxZoom,
        clusterRadius: ASSET_MAP_CLUSTER_CONFIG.clusterRadius,
      });
    }
    if (!map.getLayer('asset-clusters-symbol')) {
      map.addLayer({
        id: 'asset-clusters-symbol',
        type: 'symbol',
        source: 'asset-points-source',
        filter: ['has', 'point_count'],
        layout: {
          'icon-image': ['concat', clusterPrefix, ['to-string', ['get', 'point_count_abbreviated']]],
          'icon-size': 1,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }
    if (!map.getLayer('asset-unclustered-ring')) {
      map.addLayer({
        id: 'asset-unclustered-ring',
        type: 'circle',
        source: 'asset-points-source',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-radius': 0,
          'circle-color': MAP_SELECTION_RING_COLORS.primary,
          'circle-opacity': 0,
          'circle-stroke-width': 0,
          'circle-stroke-color': MAP_SELECTION_RING_COLORS.primary,
        },
      });
    }
    if (!map.getLayer('asset-unclustered-icons')) {
      map.addLayer({
        id: 'asset-unclustered-icons',
        type: 'symbol',
        source: 'asset-points-source',
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': ['get', 'sprite'],
          'icon-size': 1,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }

    // 3. Devices GeoJSON source & symbol layer
    if (!map.getSource('asset-devices-source')) {
      map.addSource('asset-devices-source', {
        type: 'geojson',
        data: buildDevicesGeoJson(inventoryRef.current),
      });
    }
    if (!map.getLayer('asset-devices-ring')) {
      map.addLayer({
        id: 'asset-devices-ring',
        type: 'circle',
        source: 'asset-devices-source',
        paint: {
          'circle-radius': 0,
          'circle-color': MAP_SELECTION_RING_COLORS.primary,
          'circle-opacity': 0,
          'circle-stroke-width': 0,
          'circle-stroke-color': MAP_SELECTION_RING_COLORS.primary,
        },
      });
    }
    if (!map.getLayer('asset-devices-icons')) {
      map.addLayer({
        id: 'asset-devices-icons',
        type: 'symbol',
        source: 'asset-devices-source',
        layout: {
          'icon-image': ['get', 'sprite'],
          'icon-size': 1,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }

    // 4. Optional Events GeoJSON layer (latest event per device, off by default)
    if (!map.getSource('asset-events-source')) {
      map.addSource('asset-events-source', {
        type: 'geojson',
        data: buildEventsGeoJson(eventsRef.current),
      });
    }
    if (!map.getLayer('asset-events-ring')) {
      map.addLayer({
        id: 'asset-events-ring',
        type: 'circle',
        source: 'asset-events-source',
        paint: {
          'circle-radius': 0,
          'circle-color': MAP_SELECTION_RING_COLORS.primary,
          'circle-opacity': 0,
          'circle-stroke-width': 0,
          'circle-stroke-color': MAP_SELECTION_RING_COLORS.primary,
        },
      });
    }
    if (!map.getLayer('asset-events-icons')) {
      map.addLayer({
        id: 'asset-events-icons',
        type: 'symbol',
        source: 'asset-events-source',
        layout: {
          'icon-image': ['get', 'sprite'],
          'icon-size': 1,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }

    syncSelectionAndHoverPaint(map);
  };

  // =========================================================================
  // 1. CREATE MAP INSTANCE ONCE (never remounted on panel/hover/data changes)
  // =========================================================================
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    const init = async () => {
      let mapInstance: any;

      if (!IS_USING_MAPLIBRE_FALLBACK) {
        const mapboxMod = await import('mapbox-gl');
        const mapboxgl = mapboxMod.default || mapboxMod;
        if (cancelled) return;
        mapboxgl.accessToken = MAPBOX_TOKEN;
        mapInstance = new mapboxgl.Map({
          container,
          style: getSharedMapStyle(basemap, theme) as string,
          center: [101.463, 2.9225],
          zoom: 14.5,
          maxZoom: 20,
          attributionControl: false,
        });
        mapInstance.addControl(
          new mapboxgl.ScaleControl({ maxWidth: 100, unit: 'metric' }),
          'bottom-right'
        );
        mapInstance.addControl(
          new mapboxgl.AttributionControl({ compact: false }),
          'bottom-right'
        );
      } else {
        ensureMapLibreWorker();
        mapInstance = new maplibregl.Map({
          container,
          style: getSharedMapStyle(basemap, theme) as any,
          center: [101.463, 2.9225],
          zoom: 14.5,
          maxZoom: 20,
          attributionControl: false,
        });
        mapInstance.addControl(
          new maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }),
          'bottom-right'
        );
        mapInstance.addControl(
          new maplibregl.AttributionControl({ compact: false }),
          'bottom-right'
        );
      }

      mapRef.current = mapInstance;
      // Expose read-only map reference for automated viewport/rendered-feature tests
      (container as any).__falconMap = mapInstance;

      // Dynamically generate crisp Retina 2x cluster count badges on demand (zero external glyphs)
      mapInstance.on('styleimagemissing', (e: any) => {
        const imageId = String(e?.id || '');
        if (imageId.startsWith('cluster-badge-dark-') || imageId.startsWith('cluster-badge-light-')) {
          const isDark = imageId.startsWith('cluster-badge-dark-');
          const label = imageId.replace(/^cluster-badge-(?:dark|light)-/, '');
          const sprite = createClusterBadgeSprite(label, isDark ? 'dark' : 'light');
          if (sprite && !mapInstance.hasImage(imageId)) {
            mapInstance.addImage(imageId, sprite, { pixelRatio: 2 });
          }
        }
      });

      mapInstance.on('style.load', () => {
        styleReadyRef.current = true;
        attachDataLayers(mapInstance);
      });

      mapInstance.on('load', () => {
        styleReadyRef.current = true;
        attachDataLayers(mapInstance);
        if (!initialFitDoneRef.current) {
          initialFitDoneRef.current = true;
          if (pendingFlyToRef.current) {
            const target = pendingFlyToRef.current;
            pendingFlyToRef.current = null;
            executeFlyTo(mapInstance, target.feature);
          } else {
            fitBoundsToVisible(false);
          }
        }
        emitSelectedAnchor();
      });

      // Auto-clear tile warning whenever basemap raster tiles recover and load cleanly (W3)
      mapInstance.on('sourcedata', (e: any) => {
        const sid = String(e?.sourceId || '');
        if (
          e?.isSourceLoaded &&
          sid &&
          !sid.startsWith('asset-') &&
          (sid.startsWith('esri-') || sid.startsWith('carto-') || sid === 'composite')
        ) {
          basemapTilesLoadedRef.current = true;
          tileErrorTimestampsRef.current = [];
          setTileWarning(false);
        }
      });

      // Honest tile failure detection: only surface alert on repeated raster tile errors (W3)
      mapInstance.on('error', (err: any) => {
        if (!isBasemapTileError(err)) return;
        const now = Date.now();
        tileErrorTimestampsRef.current = tileErrorTimestampsRef.current
          .filter((t) => now - t <= TILE_ERROR_CONFIG.windowMs)
          .concat(now);

        const failureCount = tileErrorTimestampsRef.current.length;
        const threshold = basemapTilesLoadedRef.current
          ? TILE_ERROR_CONFIG.thresholdCount * 2
          : TILE_ERROR_CONFIG.thresholdCount;

        if (failureCount >= threshold) {
          setTileWarning(true);
        }
      });

      // Click cluster -> zoom in smoothly to expansion zoom
      mapInstance.on('click', 'asset-clusters-symbol', (e: any) => {
        const feature = e.features?.[0];
        if (!feature) return;
        e.originalEvent?.stopPropagation?.();
        const clusterId = feature.properties?.cluster_id;
        const source = mapInstance.getSource('asset-points-source');
        if (!source || clusterId === undefined) return;

        const zoomIn = (zoom: number) => {
          mapInstance.easeTo({
            center: feature.geometry.coordinates,
            zoom: Math.min(zoom + 0.5, 18),
            duration: prefersReducedMotion() ? 0 : 450,
            padding: getCurrentPadding(),
          });
        };

        const maybePromise = source.getClusterExpansionZoom(clusterId, (err: any, z: number) => {
          if (!err && typeof z === 'number') zoomIn(z);
        });
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then((z: number) => zoomIn(z)).catch(() => {});
        }
      });

      mapInstance.on('mouseenter', 'asset-clusters-symbol', () => {
        mapInstance.getCanvas().style.cursor = 'pointer';
      });
      mapInstance.on('mouseleave', 'asset-clusters-symbol', () => {
        mapInstance.getCanvas().style.cursor = '';
      });

      // Unified interactive feature layers (points, cables, devices, events)
      const interactiveLayers = [
        'asset-events-icons',
        'asset-devices-icons',
        'asset-unclustered-icons',
        'asset-cables-hit',
      ];

      for (const layerId of interactiveLayers) {
        mapInstance.on('mousemove', layerId, (e: any) => {
          const feature = e.features?.[0];
          if (!feature) return;
          mapInstance.getCanvas().style.cursor = 'pointer';
          const fid = String(feature.properties?.featureId || '');
          const code = String(feature.properties?.code || fid);
          if (fid && hoveredIdRef.current !== fid) {
            onHoverRef.current(fid);
          }
          const pt =
            feature.geometry?.type === 'Point'
              ? mapInstance.project(feature.geometry.coordinates)
              : e.point;
          scheduleShowTooltip({ code, screenX: pt.x, screenY: pt.y });
        });

        mapInstance.on('mouseleave', layerId, () => {
          mapInstance.getCanvas().style.cursor = '';
          onHoverRef.current(null);
          scheduleHideTooltip();
        });

        mapInstance.on('click', layerId, (e: any) => {
          const feature = e.features?.[0];
          if (!feature) return;
          e.originalEvent?.stopPropagation?.();
          scheduleHideTooltip();
          const fid = String(feature.properties?.featureId || '');
          if (fid) onSelectRef.current(fid);
        });
      }

      // Click empty map clears selection
      mapInstance.on('click', (e: any) => {
        const existingLayers = [
          'asset-clusters-symbol',
          ...interactiveLayers,
        ].filter((id) => Boolean(mapInstance.getLayer(id)));
        const hits =
          existingLayers.length > 0
            ? mapInstance.queryRenderedFeatures(e.point, { layers: existingLayers })
            : [];
        if (hits && hits.length > 0) return;
        onEmptyClickRef.current();
      });

      const handleMove = () => emitSelectedAnchor();
      const handleRotate = () => {
        emitSelectedAnchor();
        setBearing(mapInstance.getBearing?.() || 0);
      };
      mapInstance.on('move', handleMove);
      mapInstance.on('zoom', handleMove);
      mapInstance.on('rotate', handleRotate);
      mapInstance.on('resize', handleMove);

      const updateSize = () => {
        const rect = container.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          onSizeRef.current({ width: rect.width, height: rect.height });
          mapInstance.resize();
          emitSelectedAnchor();
        }
      };
      updateSize();
      resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(container);
    };

    init();

    return () => {
      cancelled = true;
      if (resizeObserver) resizeObserver.disconnect();
      if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
      if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
      if (container) delete (container as any).__falconMap;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      styleReadyRef.current = false;
    };
  }, []);

  // 2. Sync basemap / theme switch without remounting map
  useEffect(() => {
    const map = mapRef.current;
    const nextKey = `${basemap}:${theme}`;
    if (!map || styleKeyRef.current === nextKey) return;
    styleKeyRef.current = nextKey;
    styleReadyRef.current = false;
    basemapTilesLoadedRef.current = false;
    tileErrorTimestampsRef.current = [];
    setTileWarning(false);
    map.setStyle(getSharedMapStyle(basemap, theme) as any);
  }, [basemap, theme]);

  // 3. Update GeoJSON source data smoothly (no layer recreation)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const ptsSrc = map.getSource('asset-points-source');
    if (ptsSrc) ptsSrc.setData(buildPointAssetsGeoJson(visibleInventory));
    const cblSrc = map.getSource('asset-cables-source');
    if (cblSrc) cblSrc.setData(buildCablesGeoJson(visibleInventory));
    const devSrc = map.getSource('asset-devices-source');
    if (devSrc) devSrc.setData(buildDevicesGeoJson(visibleInventory));
    const evtSrc = map.getSource('asset-events-source');
    if (evtSrc) evtSrc.setData(buildEventsGeoJson(visibleEvents));
    emitSelectedAnchor();
  }, [visibleInventory, visibleEvents]);

  // 4. Sync selection & hover visual paint expressions (zero layer re-render)
  useEffect(() => {
    const map = mapRef.current;
    if (map && styleReadyRef.current) {
      syncSelectionAndHoverPaint(map);
      emitSelectedAnchor();
    }
  }, [selectedFeatureId, hoveredFeatureId]);

  // 5. Fit to features signal (initial scope change or Fit button click)
  useEffect(() => {
    if (fitBoundsSignal > 0) {
      fitBoundsToVisible(true);
    }
  }, [fitBoundsSignal]);

  // 6. Fly to selected feature (respecting reduced motion & live overlay padding)
  useEffect(() => {
    if (!flyToTarget) return;
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) {
      pendingFlyToRef.current = flyToTarget;
      return;
    }
    executeFlyTo(map, flyToTarget.feature);
  }, [flyToTarget]);

  // 7. Keep camera padding synchronized when overlays open, close, or collapse
  //    Skip if executeFlyTo just started (flyTo already uses the updated padding and easeTo would cancel it).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    if (Date.now() - lastFlyToExecutedAtRef.current < 900) return;
    const padding = getCurrentPadding();
    try {
      map.easeTo({
        padding,
        duration: prefersReducedMotion() ? 0 : 220,
      });
    } catch {
      // ignore during teardown
    }
  }, [leftPanelOpen, rightInspectorOpen]);

  const handleRetryTiles = () => {
    const map = mapRef.current;
    tileErrorTimestampsRef.current = [];
    basemapTilesLoadedRef.current = false;
    setTileWarning(false);
    if (map) {
      styleReadyRef.current = false;
      map.setStyle(getSharedMapStyle(basemapRef.current, themeRef.current) as any);
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = () => {
    const el = containerRef.current?.parentElement;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const handleResetNorth = () => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ bearing: 0, pitch: 0, duration: prefersReducedMotion() ? 0 : 300 });
  };

  const handleZoomIn = () => {
    const map = mapRef.current;
    if (!map) return;
    map.zoomIn({ duration: prefersReducedMotion() ? 0 : 200 });
  };

  const handleZoomOut = () => {
    const map = mapRef.current;
    if (!map) return;
    map.zoomOut({ duration: prefersReducedMotion() ? 0 : 200 });
  };

  const rightControlOffsetPx = rightInspectorOpen ? 392 : 16;

  return (
    <div
      className="falcon-gis-container falcon-asset-map-canvas relative w-full h-full overflow-hidden bg-background"
      style={{ ['--asset-map-right-offset' as any]: `${rightControlOffsetPx}px` }}
      role="region"
      aria-label="Asset Maps interactive network map"
      data-testid="asset-map-canvas"
      data-map-engine={IS_USING_MAPLIBRE_FALLBACK ? 'maplibre-esri-fallback' : 'mapbox-gl'}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Honest persistent tile failure alert with Retry (W3) */}
      {(tileWarning || forceTileFailure) && (
        <div
          style={{ zIndex: MAP_Z_INDEX.toolbarAndLegend }}
          className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-2.5 px-3 py-2 rounded-lg border border-border bg-popover text-xs text-foreground"
          role="alert"
          data-testid="tile-failure-alert"
        >
          <AlertTriangle className="size-4 text-amber-500 shrink-0" />
          <span>Map imagery tiles could not load.</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRetryTiles}
            className="h-7 px-2.5 text-xs gap-1.5 bg-card border-border cursor-pointer"
          >
            <RefreshCw className="size-3" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {/* Single unobstructed bottom-right control stack (Section 5.4 / W12):
          Fullscreen -> Fit to features -> Compass (only when rotated) -> Zoom in / Zoom out.
          Stays cleanly above the dedicated attribution + scale row and shifts left when Inspector opens. */}
      <div
        style={{
          zIndex: MAP_Z_INDEX.toolbarAndLegend,
          right: `${rightControlOffsetPx}px`,
        }}
        className="pointer-events-auto absolute bottom-12 flex flex-col items-center gap-2 transition-[right] duration-200"
        data-testid="asset-map-controls-stack"
      >
        <div className="flex flex-col rounded-lg border border-border bg-popover overflow-hidden divide-y divide-border">
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  className="size-8 flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                </button>
              }
            />
            <TooltipContent side="left" className="text-xs bg-popover text-popover-foreground border border-border">
              {isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={onFitToFeaturesClick}
                  aria-label="Fit to features"
                  className="size-8 flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <Scan className="size-3.5" />
                </button>
              }
            />
            <TooltipContent side="left" className="text-xs bg-popover text-popover-foreground border border-border">
              Fit to features
            </TooltipContent>
          </Tooltip>
        </div>

        {Math.abs(bearing) > 0.5 && (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={handleResetNorth}
                  aria-label="Reset map north"
                  className="size-8 rounded-lg border border-border bg-popover flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <Compass
                    className="size-4"
                    style={{ transform: `rotate(${-bearing}deg)` }}
                  />
                </button>
              }
            />
            <TooltipContent side="left" className="text-xs bg-popover text-popover-foreground border border-border">
              Reset north
            </TooltipContent>
          </Tooltip>
        )}

        <div className="flex flex-col rounded-lg border border-border bg-popover overflow-hidden divide-y divide-border">
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={handleZoomIn}
                  aria-label="Zoom in"
                  className="size-8 flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <Plus className="size-4" />
                </button>
              }
            />
            <TooltipContent side="left" className="text-xs bg-popover text-popover-foreground border border-border">
              Zoom in
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={handleZoomOut}
                  aria-label="Zoom out"
                  className="size-8 flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <Minus className="size-4" />
                </button>
              }
            />
            <TooltipContent side="left" className="text-xs bg-popover text-popover-foreground border border-border">
              Zoom out
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Code-only hover tooltip (no popup, pointer-events: none, zIndex below overlays) */}
      {hoverTooltip && (
        <div
          style={{
            zIndex: MAP_Z_INDEX.markerHoverTooltip,
            left: `${hoverTooltip.screenX}px`,
            top: `${hoverTooltip.screenY}px`,
            transform: 'translate(-50%, calc(-100% - 16px))',
          }}
          className="pointer-events-none absolute px-2 py-1 rounded-md bg-popover border border-border font-mono text-xs font-semibold text-foreground whitespace-nowrap select-none"
          role="tooltip"
        >
          {hoverTooltip.code}
        </div>
      )}
    </div>
  );
};

export const AssetMapCanvas = memo(AssetMapCanvasInner);
