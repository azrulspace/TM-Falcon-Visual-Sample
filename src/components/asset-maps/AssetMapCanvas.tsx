import React, { useEffect, useRef, useState, memo } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import 'mapbox-gl/dist/mapbox-gl.css';
import { AlertTriangle, Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import {
  ASSET_MAP_CLUSTER_CONFIG,
  CABLE_TYPE_META,
  IS_USING_MAPLIBRE_FALLBACK,
  MAPBOX_TOKEN,
  MAP_SELECTION_RING_COLORS,
  MAP_Z_INDEX,
  NEUTRAL_CLUSTER_COLORS,
  POINT_ASSET_META,
  getSharedMapStyle,
  hideMapPoiLayers,
  type BasemapMode,
} from '@/components/map/mapConfig';
import { registerAssetMapSprites } from '@/components/map/mapSprites';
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
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const styleReadyRef = useRef(false);
  const styleKeyRef = useRef(`${basemap}:${theme}`);
  const initialFitDoneRef = useRef(false);

  const [tileWarning, setTileWarning] = useState(false);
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

    const duration = !animate || prefersReducedMotion() ? 0 : 850;
    const padding = {
      top: 48,
      bottom: 84,
      left: leftOpenRef.current ? 388 : 48,
      right: rightOpenRef.current ? 428 : 64,
    };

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
        { padding, maxZoom: 16.5, duration }
      );
    } catch {
      // ignore if map container not laid out yet
    }
  };

  // Sync paint expressions for selection ring & slight muting without re-creating layers (Section 7.7)
  const syncSelectionAndHoverPaint = (map: any) => {
    if (!map || !styleReadyRef.current) return;
    const selId = selectedIdRef.current || '';
    const hovId = hoveredIdRef.current || '';
    const hasSelection = Boolean(selId);

    // Point assets selection/hover ring + mild muting of non-selected
    if (map.getLayer('asset-unclustered-ring')) {
      map.setPaintProperty('asset-unclustered-ring', 'circle-radius', [
        'case',
        ['==', ['get', 'featureId'], selId],
        19,
        ['==', ['get', 'featureId'], hovId],
        16,
        0,
      ]);
      map.setPaintProperty('asset-unclustered-ring', 'circle-opacity', [
        'case',
        ['==', ['get', 'featureId'], selId],
        0.3,
        ['==', ['get', 'featureId'], hovId],
        0.2,
        0,
      ]);
      map.setPaintProperty('asset-unclustered-ring', 'circle-stroke-width', [
        'case',
        ['==', ['get', 'featureId'], selId],
        2.5,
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
              0.95,
              0.68,
            ]
          : 1
      );
    }

    // Cables highlight on hover & selection
    if (map.getLayer('asset-cables-line')) {
      map.setPaintProperty('asset-cables-line', 'line-width', [
        'case',
        ['==', ['get', 'featureId'], selId],
        ['+', ['get', 'lineWidth'], 2.5],
        ['==', ['get', 'featureId'], hovId],
        ['+', ['get', 'lineWidth'], 1.5],
        ['get', 'lineWidth'],
      ]);
      map.setPaintProperty(
        'asset-cables-line',
        'line-opacity',
        hasSelection
          ? [
              'case',
              ['==', ['get', 'featureId'], selId],
              1,
              ['==', ['get', 'featureId'], hovId],
              0.95,
              0.55,
            ]
          : 0.9
      );
    }

    // Device markers ring
    if (map.getLayer('asset-devices-ring')) {
      map.setPaintProperty('asset-devices-ring', 'circle-radius', [
        'case',
        ['==', ['get', 'featureId'], selId],
        22,
        ['==', ['get', 'featureId'], hovId],
        19,
        0,
      ]);
      map.setPaintProperty('asset-devices-ring', 'circle-stroke-width', [
        'case',
        ['==', ['get', 'featureId'], selId],
        2.5,
        ['==', ['get', 'featureId'], hovId],
        1.5,
        0,
      ]);
    }

    // Events markers ring
    if (map.getLayer('asset-events-ring')) {
      map.setPaintProperty('asset-events-ring', 'circle-radius', [
        'case',
        ['==', ['get', 'featureId'], selId],
        21,
        ['==', ['get', 'featureId'], hovId],
        18,
        0,
      ]);
    }
  };

  // Attach all GeoJSON sources & layers (called on load and after basemap style switches)
  const attachDataLayers = (map: any) => {
    if (!map) return;
    hideMapPoiLayers(map);
    registerAssetMapSprites(map);

    const isDark = themeRef.current === 'dark';

    // 1. Cables source & line layers (drawn UNDER points per Section 7.5)
    if (!map.getSource('asset-cables-source')) {
      map.addSource('asset-cables-source', {
        type: 'geojson',
        data: buildCablesGeoJson(inventoryRef.current),
      });
    }
    if (!map.getLayer('asset-cables-hit')) {
      // Wide invisible hit area for effortless cable hovering & clicking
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

    // 2. Clustered Point Assets source & layers (neutral cluster styling per Section 7.3)
    if (!map.getSource('asset-points-source')) {
      map.addSource('asset-points-source', {
        type: 'geojson',
        data: buildPointAssetsGeoJson(inventoryRef.current),
        cluster: true,
        clusterMaxZoom: ASSET_MAP_CLUSTER_CONFIG.clusterMaxZoom,
        clusterRadius: ASSET_MAP_CLUSTER_CONFIG.clusterRadius,
      });
    }
    if (!map.getLayer('asset-clusters-circle')) {
      map.addLayer({
        id: 'asset-clusters-circle',
        type: 'circle',
        source: 'asset-points-source',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': isDark
            ? NEUTRAL_CLUSTER_COLORS.fillDark
            : NEUTRAL_CLUSTER_COLORS.fillLight,
          'circle-stroke-color': isDark
            ? NEUTRAL_CLUSTER_COLORS.strokeDark
            : NEUTRAL_CLUSTER_COLORS.strokeLight,
          'circle-stroke-width': 2,
          'circle-radius': ['step', ['get', 'point_count'], 16, 20, 20, 100, 24],
        },
      });
    }
    if (!map.getLayer('asset-clusters-count')) {
      map.addLayer({
        id: 'asset-clusters-count',
        type: 'symbol',
        source: 'asset-points-source',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12,
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': isDark
            ? NEUTRAL_CLUSTER_COLORS.textDark
            : NEUTRAL_CLUSTER_COLORS.textLight,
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
          'circle-color': ['get', 'ringColor'],
          'circle-opacity': 0,
          'circle-stroke-width': 0,
          'circle-stroke-color': ['get', 'ringColor'],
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

    // 3. Devices GeoJSON source & symbol layer (with non-color state rings)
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
          'circle-color': MAP_SELECTION_RING_COLORS.deviceFill,
          'circle-opacity': 0.2,
          'circle-stroke-width': 0,
          'circle-stroke-color': MAP_SELECTION_RING_COLORS.deviceStroke,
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
          'circle-color': MAP_SELECTION_RING_COLORS.eventFill,
          'circle-opacity': 0.25,
          'circle-stroke-width': 2,
          'circle-stroke-color': MAP_SELECTION_RING_COLORS.eventStroke,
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
          zoom: 13.5,
          maxZoom: 20,
          attributionControl: false,
        });
        mapInstance.addControl(
          new mapboxgl.NavigationControl({ showZoom: true, showCompass: true }),
          'bottom-right'
        );
        mapInstance.addControl(
          new mapboxgl.ScaleControl({ maxWidth: 100, unit: 'metric' }),
          'bottom-right'
        );
        mapInstance.addControl(
          new mapboxgl.AttributionControl({ compact: false }),
          'bottom-right'
        );
      } else {
        mapInstance = new maplibregl.Map({
          container,
          style: getSharedMapStyle(basemap, theme) as any,
          center: [101.463, 2.9225],
          zoom: 13.5,
          maxZoom: 20,
          attributionControl: false,
        });
        mapInstance.addControl(
          new maplibregl.NavigationControl({ showZoom: true, showCompass: true }),
          'bottom-right'
        );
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

      mapInstance.on('style.load', () => {
        styleReadyRef.current = true;
        attachDataLayers(mapInstance);
      });

      mapInstance.on('load', () => {
        styleReadyRef.current = true;
        attachDataLayers(mapInstance);
        if (!initialFitDoneRef.current) {
          initialFitDoneRef.current = true;
          fitBoundsToVisible(false);
        }
        emitSelectedAnchor();
      });

      // Tile error resilience (Section 13: notice without hiding data layers)
      mapInstance.on('error', (err: any) => {
        if (err?.sourceId && String(err.sourceId).includes('asset-')) return;
        setTileWarning(true);
      });

      // Click cluster -> zoom in smoothly to expansion zoom
      mapInstance.on('click', 'asset-clusters-circle', (e: any) => {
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
          });
        };

        const maybePromise = source.getClusterExpansionZoom(clusterId, (err: any, z: number) => {
          if (!err && typeof z === 'number') zoomIn(z);
        });
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then((z: number) => zoomIn(z)).catch(() => {});
        }
      });

      mapInstance.on('mouseenter', 'asset-clusters-circle', () => {
        mapInstance.getCanvas().style.cursor = 'pointer';
      });
      mapInstance.on('mouseleave', 'asset-clusters-circle', () => {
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

      // Click empty map closes preview card / clears selection
      mapInstance.on('click', (e: any) => {
        const existingLayers = [
          'asset-clusters-circle',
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
      mapInstance.on('move', handleMove);
      mapInstance.on('zoom', handleMove);
      mapInstance.on('rotate', handleMove);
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

  // 6. Fly to selected feature (respecting reduced motion & panel padding)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    const feature = flyToTarget.feature;
    const duration = prefersReducedMotion() ? 0 : 950;
    const padding = {
      top: 120,
      bottom: 84,
      left: leftOpenRef.current ? 388 : 48,
      right: rightOpenRef.current ? 428 : 64,
    };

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
    map.flyTo({
      center,
      zoom: Math.max(map.getZoom(), ASSET_MAP_CLUSTER_CONFIG.clusterMaxZoom + 1.5),
      duration,
      padding,
      essential: true,
    });
  }, [flyToTarget]);

  return (
    <div
      className="falcon-gis-container relative w-full h-full overflow-hidden bg-background"
      role="region"
      aria-label="Asset Maps interactive network map"
      data-testid="asset-map-canvas"
      data-map-engine={IS_USING_MAPLIBRE_FALLBACK ? 'maplibre-esri-fallback' : 'mapbox-gl'}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Tile failure non-blocking notice (Section 13) */}
      {tileWarning && (
        <div
          style={{ zIndex: MAP_Z_INDEX.toolbarAndLegend }}
          className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-popover text-xs text-foreground"
          role="status"
        >
          <AlertTriangle className="size-3.5 text-amber-500 shrink-0" />
          <span>Map imagery tiles failed to load. Asset data layers remain active.</span>
          <button
            type="button"
            onClick={() => setTileWarning(false)}
            className="text-primary font-medium hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Fit to features control positioned above bottom-right native zoom/scale controls */}
      <div
        style={{ zIndex: MAP_Z_INDEX.toolbarAndLegend }}
        className="absolute right-3 bottom-[152px] pointer-events-auto"
      >
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={onFitToFeaturesClick}
                aria-label="Fit to features"
                className="size-8 rounded-lg bg-popover border border-border text-foreground hover:bg-muted cursor-pointer"
              >
                <Maximize2 className="size-3.5" />
              </Button>
            }
          />
          <TooltipContent side="left" className="text-xs">
            Fit to features
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Fallback attribution badge offset cleanly above bottom-left toolbar */}
      {IS_USING_MAPLIBRE_FALLBACK && (
        <div
          style={{ zIndex: MAP_Z_INDEX.markers }}
          className="pointer-events-none absolute left-3 bottom-[62px] px-2 py-0.5 rounded-md bg-popover border border-border text-xs text-muted-foreground"
        >
          Esri Imagery · MapLibre
        </div>
      )}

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
export default AssetMapCanvas;
