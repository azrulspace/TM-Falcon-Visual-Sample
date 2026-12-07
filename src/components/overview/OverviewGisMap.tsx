import React, { useEffect, useRef, useState, memo } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import 'mapbox-gl/dist/mapbox-gl.css';
import {
  OVERVIEW_SITE_CENTER,
  stagingAssets,
  stagingDevices,
  stagingRiskZones,
} from '@/data/overviewStagingFixtures';
import type { StagingMapLayers, MapStyleMode } from '@/contexts/OverviewContext';
import type { EntityType, SelectedEntity } from '@/lib/selection';
import {
  buildAssetsGeoJson,
  buildCameraActivityGeoJson,
  buildRiskZonesGeoJson,
  buildSignalRangeGeoJson,
  createAssetSpriteImageData,
  createMapLibreFallbackStyle,
} from '@/lib/gisMapUtils';
import { OVERVIEW_Z_INDEX } from './overviewLayers';
import { hideMapPoiLayers } from '@/components/map/mapConfig';
import { ensureMapLibreWorker } from '@/components/map/initMapLibre';

export interface HoverTooltipData {
  id: string;
  title: string;
  subtitle: string;
  screenX: number;
  screenY: number;
}

export interface OverviewGisMapProps {
  stagingMapLayers: StagingMapLayers;
  mapStyle: MapStyleMode;
  is3dEnabled: boolean;
  selectedEntity: SelectedEntity | null;
  activePanel: 'attention' | 'assets' | null;
  popupCoordinates: { lat?: number; lng?: number } | null;
  flyToSignal: {
    id: string;
    type: EntityType;
    coordinates: { x?: number; y?: number; lat?: number; lng?: number } | null;
    timestamp: number;
  } | null;
  onSelectEntity: (type: EntityType, id: string, source: 'map') => void;
  onEmptyMapClick: () => void;
  onAnchorScreenPosChange: (pos: { x: number; y: number } | null) => void;
  onContainerSizeChange: (size: { width: number; height: number }) => void;
  /** Manual events drawn as pins (TFV 358 FR 10). Clicking one opens its event. */
  manualEvents?: Array<{ id: string; routeId: string; lat: number; lng: number; label: string }>;
  onOpenEvent?: (routeId: string) => void;
}

const MAPBOX_TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined)?.trim() || '';
export const IS_USING_MAPLIBRE_FALLBACK = !MAPBOX_TOKEN;

const OverviewGisMapInner: React.FC<OverviewGisMapProps> = ({
  stagingMapLayers,
  mapStyle,
  is3dEnabled,
  selectedEntity,
  activePanel,
  popupCoordinates,
  flyToSignal,
  onSelectEntity,
  onEmptyMapClick,
  onAnchorScreenPosChange,
  onContainerSizeChange,
  manualEvents = [],
  onOpenEvent,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const mapReadyRef = useRef(false);
  const currentStyleRef = useRef<MapStyleMode>(mapStyle);

  // Refs for latest props so map event listeners never require map recreation (Section 7.8)
  const layersRef = useRef(stagingMapLayers);
  layersRef.current = stagingMapLayers;

  const selectedEntityRef = useRef(selectedEntity);
  selectedEntityRef.current = selectedEntity;

  const activePanelRef = useRef(activePanel);
  activePanelRef.current = activePanel;

  const is3dRef = useRef(is3dEnabled);
  is3dRef.current = is3dEnabled;

  const popupCoordsRef = useRef(popupCoordinates);
  popupCoordsRef.current = popupCoordinates;

  const onSelectRef = useRef(onSelectEntity);
  onSelectRef.current = onSelectEntity;

  const onEmptyClickRef = useRef(onEmptyMapClick);
  onEmptyClickRef.current = onEmptyMapClick;

  const onAnchorChangeRef = useRef(onAnchorScreenPosChange);
  onAnchorChangeRef.current = onAnchorScreenPosChange;

  const onContainerSizeRef = useRef(onContainerSizeChange);
  onContainerSizeRef.current = onContainerSizeChange;

  // Stable DOM marker registry (created once per feature, never unmounted on hover/state changes)
  const domMarkersRef = useRef<Map<string, { marker: any; el: HTMLDivElement; badgeEl?: HTMLSpanElement | null }>>(
    new Map()
  );

  // Feature-state tracking for GeoJSON assets hover & selection
  const hoveredAssetFeatureIdRef = useRef<number | null>(null);
  const selectedAssetFeatureIdRef = useRef<number | null>(null);

  // Debounced hover tooltip state (120ms open delay, 100ms close delay per Section 5.3)
  const [hoverTooltip, setHoverTooltip] = useState<HoverTooltipData | null>(null);
  const hoverOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleShowTooltip = (data: HoverTooltipData) => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (hoverOpenTimerRef.current) {
      clearTimeout(hoverOpenTimerRef.current);
    }
    hoverOpenTimerRef.current = setTimeout(() => {
      setHoverTooltip(data);
    }, 120);
  };

  const scheduleHideTooltip = () => {
    if (hoverOpenTimerRef.current) {
      clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
    }
    hoverCloseTimerRef.current = setTimeout(() => {
      setHoverTooltip(null);
    }, 100);
  };

  // Precomputed GeoJSON data (memoized via refs since staging fixtures are static)
  const assetsGeoJsonRef = useRef(buildAssetsGeoJson(stagingAssets));
  const riskGeoJsonRef = useRef(buildRiskZonesGeoJson(stagingRiskZones));
  const cameraActivityGeoJsonRef = useRef(buildCameraActivityGeoJson(stagingDevices));
  const signalRangeGeoJsonRef = useRef(buildSignalRangeGeoJson(stagingDevices));

  // Lookup numeric feature ID for asset code
  const assetCodeToFeatureIdRef = useRef<Map<string, number>>(
    new Map(
      assetsGeoJsonRef.current.features.map((f) => [String(f.properties.code), Number(f.id)])
    )
  );

  // Helper to project active popup lat/lng to screen coordinates
  const emitAnchorPosition = () => {
    const map = mapRef.current;
    const coords = popupCoordsRef.current;
    if (!map || !coords || typeof coords.lat !== 'number' || typeof coords.lng !== 'number') {
      onAnchorChangeRef.current(null);
      return;
    }
    try {
      const pt = map.project([coords.lng, coords.lat]);
      onAnchorChangeRef.current({ x: pt.x, y: pt.y });
    } catch {
      onAnchorChangeRef.current(null);
    }
  };

  // Apply visibility & filters to GeoJSON layers without re-creating the map
  const syncGeoJsonLayerVisibility = (map: any, layers: StagingMapLayers) => {
    if (!map || !map.isStyleLoaded?.()) return;

    const setVis = (layerId: string, visible: boolean) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
      }
    };

    // Risk zones
    setVis('falcon-risk-zones-fill', layers.risk);
    setVis('falcon-risk-zones-outline', layers.risk);

    // Signal range
    setVis('falcon-signal-range-fill', layers.signal);
    setVis('falcon-signal-range-outline', layers.signal);

    // Camera activity glow
    setVis('falcon-camera-activity-outer', layers.cameraActivity);
    setVis('falcon-camera-activity-inner', layers.cameraActivity);

    // Assets (58 RT + FDC GeoJSON layer)
    const allowedTypes: string[] = [];
    if (layers.assets && layers.rt) allowedTypes.push('rt');
    if (layers.assets && layers.fdc) allowedTypes.push('fdc');
    const showAssets = allowedTypes.length > 0;

    setVis('falcon-assets-ring', showAssets);
    setVis('falcon-assets-icons', showAssets);

    if (showAssets) {
      const filterExpr: any = ['in', ['get', 'assetType'], ['literal', allowedTypes]];
      if (map.getLayer('falcon-assets-ring')) {
        map.setFilter('falcon-assets-ring', filterExpr);
      }
      if (map.getLayer('falcon-assets-icons')) {
        map.setFilter('falcon-assets-icons', filterExpr);
      }
    }
  };

  // Apply 3D terrain & sky settings (Section 7.3)
  const sync3dTerrain = (map: any, enabled: boolean, animateCamera: boolean) => {
    if (!map) return;
    try {
      if (enabled) {
        if (!IS_USING_MAPLIBRE_FALLBACK) {
          // Mapbox GL Terrain DEM v1
          if (!map.getSource('mapbox-dem')) {
            map.addSource('mapbox-dem', {
              type: 'raster-dem',
              url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
              tileSize: 512,
              maxzoom: 14,
            });
          }
          map.setTerrain({ source: 'mapbox-dem', exaggeration: 1.2 });
          if (!map.getLayer('sky')) {
            map.addLayer({
              id: 'sky',
              type: 'sky',
              paint: {
                'sky-type': 'atmosphere',
                'sky-atmosphere-sun': [0.0, 0.0],
                'sky-atmosphere-sun-intensity': 15,
              },
            });
          }
        } else {
          // MapLibre GL Terrain DEM fallback (AWS Terrarium)
          if (!map.getSource('terrarium-dem')) {
            map.addSource('terrarium-dem', {
              type: 'raster-dem',
              tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
              encoding: 'terrarium',
              tileSize: 256,
              maxzoom: 14,
            });
          }
          map.setTerrain({ source: 'terrarium-dem', exaggeration: 1.2 });
          if (typeof map.setSky === 'function') {
            map.setSky({
              'sky-color': '#1e293b',
              'horizon-color': '#334155',
              'fog-color': '#0f172a',
              'sky-horizon-blend': 0.5,
            });
          }
        }
        if (animateCamera) {
          map.easeTo({ pitch: 52, bearing: -15, duration: 900 });
        }
      } else {
        map.setTerrain(null);
        if (map.getLayer('sky')) {
          map.removeLayer('sky');
        }
        if (animateCamera) {
          map.easeTo({ pitch: 0, bearing: 0, duration: 700 });
        }
      }
    } catch {
      // Gracefully degrade if WebGL terrain extension is unavailable
    }
  };

  // Attach all GeoJSON sources, sprite icons, and layers (called on load and after every style switch)
  const attachCustomLayers = (map: any) => {
    if (!map) return;

    // 1. Register 2x retina asset marker sprites (RT purple, FDC blue)
    const rtImg = createAssetSpriteImageData('rt');
    if (rtImg && !map.hasImage('falcon-rt-icon')) {
      map.addImage('falcon-rt-icon', rtImg, { pixelRatio: 2 });
    }
    const fdcImg = createAssetSpriteImageData('fdc');
    if (fdcImg && !map.hasImage('falcon-fdc-icon')) {
      map.addImage('falcon-fdc-icon', fdcImg, { pixelRatio: 2 });
    }

    // 2. Risk zones source & layers
    if (!map.getSource('falcon-risk-zones')) {
      map.addSource('falcon-risk-zones', {
        type: 'geojson',
        data: riskGeoJsonRef.current,
      });
    }
    if (!map.getLayer('falcon-risk-zones-fill')) {
      map.addLayer({
        id: 'falcon-risk-zones-fill',
        type: 'fill',
        source: 'falcon-risk-zones',
        paint: {
          'fill-color': [
            'match',
            ['get', 'level'],
            'high',
            '#ef4444',
            'medium',
            '#eab308',
            'low',
            '#22c55e',
            '#38bdf8',
          ],
          'fill-opacity': 0.28,
        },
      });
    }
    if (!map.getLayer('falcon-risk-zones-outline')) {
      map.addLayer({
        id: 'falcon-risk-zones-outline',
        type: 'line',
        source: 'falcon-risk-zones',
        paint: {
          'line-color': [
            'match',
            ['get', 'level'],
            'high',
            '#f87171',
            'medium',
            '#facc15',
            'low',
            '#4ade80',
            '#38bdf8',
          ],
          'line-width': 1.5,
          'line-opacity': 0.78,
        },
      });
    }

    // 3. Signal / connectivity radius source & layers
    if (!map.getSource('falcon-signal-range')) {
      map.addSource('falcon-signal-range', {
        type: 'geojson',
        data: signalRangeGeoJsonRef.current,
      });
    }
    if (!map.getLayer('falcon-signal-range-fill')) {
      map.addLayer({
        id: 'falcon-signal-range-fill',
        type: 'fill',
        source: 'falcon-signal-range',
        paint: {
          'fill-color': '#38bdf8',
          'fill-opacity': 0.08,
        },
      });
    }
    if (!map.getLayer('falcon-signal-range-outline')) {
      map.addLayer({
        id: 'falcon-signal-range-outline',
        type: 'line',
        source: 'falcon-signal-range',
        paint: {
          'line-color': '#38bdf8',
          'line-width': 1.25,
          'line-dasharray': [3, 3],
          'line-opacity': 0.55,
        },
      });
    }

    // 4. Camera activity purple glow (last 7 days)
    if (!map.getSource('falcon-camera-activity')) {
      map.addSource('falcon-camera-activity', {
        type: 'geojson',
        data: cameraActivityGeoJsonRef.current,
      });
    }
    if (!map.getLayer('falcon-camera-activity-outer')) {
      map.addLayer({
        id: 'falcon-camera-activity-outer',
        type: 'circle',
        source: 'falcon-camera-activity',
        paint: {
          'circle-radius': 46,
          'circle-color': '#a855f7',
          'circle-opacity': 0.32,
          'circle-blur': 0.75,
        },
      });
    }
    if (!map.getLayer('falcon-camera-activity-inner')) {
      map.addLayer({
        id: 'falcon-camera-activity-inner',
        type: 'circle',
        source: 'falcon-camera-activity',
        paint: {
          'circle-radius': 24,
          'circle-color': '#c084fc',
          'circle-opacity': 0.48,
          'circle-blur': 0.35,
        },
      });
    }

    // 5. 58 Assets GeoJSON Source + Hover/Selection Feature-State Ring + Icon Symbol Layer
    if (!map.getSource('falcon-assets')) {
      map.addSource('falcon-assets', {
        type: 'geojson',
        data: assetsGeoJsonRef.current,
      });
    }
    if (!map.getLayer('falcon-assets-ring')) {
      map.addLayer({
        id: 'falcon-assets-ring',
        type: 'circle',
        source: 'falcon-assets',
        paint: {
          'circle-radius': [
            'case',
            ['boolean', ['feature-state', 'selected'], false],
            18,
            ['boolean', ['feature-state', 'hover'], false],
            16,
            0,
          ],
          'circle-color': [
            'match',
            ['get', 'assetType'],
            'rt',
            '#7c3aed',
            'fdc',
            '#2563eb',
            '#3b82f6',
          ],
          'circle-opacity': [
            'case',
            ['boolean', ['feature-state', 'selected'], false],
            0.3,
            ['boolean', ['feature-state', 'hover'], false],
            0.22,
            0,
          ],
          'circle-stroke-width': [
            'case',
            ['boolean', ['feature-state', 'selected'], false],
            2.5,
            ['boolean', ['feature-state', 'hover'], false],
            1.5,
            0,
          ],
          'circle-stroke-color': [
            'match',
            ['get', 'assetType'],
            'rt',
            '#a78bfa',
            'fdc',
            '#60a5fa',
            '#93c5fd',
          ],
        },
      });
    }
    if (!map.getLayer('falcon-assets-icons')) {
      map.addLayer({
        id: 'falcon-assets-icons',
        type: 'symbol',
        source: 'falcon-assets',
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-size': 1,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });
    }

    // Restore feature-state selection if an asset is currently selected
    const sel = selectedEntityRef.current;
    if (sel && (sel.type === 'asset' || sel.type === 'pole')) {
      const fid = assetCodeToFeatureIdRef.current.get(sel.id);
      if (fid) {
        selectedAssetFeatureIdRef.current = fid;
        map.setFeatureState({ source: 'falcon-assets', id: fid }, { selected: true });
      }
    }

    syncGeoJsonLayerVisibility(map, layersRef.current);
    if (is3dRef.current) {
      sync3dTerrain(map, true, false);
    }
  };

  // Create stable DOM markers ONCE per feature (Section 5: anti-flicker outer hit box + inner visual)
  const attachStableDomMarkers = (map: any, MarkerCtor: any) => {
    // 1. DEV-001 (Jalan Manggis): single grouped marker for DEV-001 + 30 events + 3 cases ('C' badge)
    const dev001 = stagingDevices[0];
    if (dev001 && !domMarkersRef.current.has('DEV-001')) {
      const hitEl = document.createElement('div');
      hitEl.className = 'falcon-marker-hit';
      hitEl.setAttribute('data-marker-id', 'DEV-001');
      hitEl.setAttribute('role', 'button');
      hitEl.setAttribute('tabindex', '0');
      hitEl.setAttribute('aria-label', 'DEV-001 at Jalan Manggis (30 events, 3 open cases)');

      // Independent pulse layer (never resets on hover)
      const pulseEl = document.createElement('span');
      pulseEl.className = 'falcon-marker-pulse';
      pulseEl.style.border = '2px solid rgba(59, 130, 246, 0.75)';
      hitEl.appendChild(pulseEl);

      // Visual child with pointer-events: none
      const visualEl = document.createElement('div');
      visualEl.className = 'falcon-marker-visual';
      visualEl.style.width = '30px';
      visualEl.style.height = '30px';
      visualEl.style.borderRadius = '9999px';
      visualEl.style.backgroundColor = '#2563eb';
      visualEl.style.border = '2.5px solid #ffffff';
      visualEl.style.boxShadow = '0 3px 10px rgba(0,0,0,0.45)';
      visualEl.style.color = '#ffffff';
      visualEl.style.fontWeight = '800';
      visualEl.style.fontSize = '15px';
      visualEl.textContent = '!';

      // Purple 'C' case badge on top-right
      const caseBadgeEl = document.createElement('span');
      caseBadgeEl.style.position = 'absolute';
      caseBadgeEl.style.top = '-5px';
      caseBadgeEl.style.right = '-5px';
      caseBadgeEl.style.width = '16px';
      caseBadgeEl.style.height = '16px';
      caseBadgeEl.style.borderRadius = '9999px';
      caseBadgeEl.style.backgroundColor = '#9333ea';
      caseBadgeEl.style.border = '1.5px solid #ffffff';
      caseBadgeEl.style.color = '#ffffff';
      caseBadgeEl.style.fontSize = '9px';
      caseBadgeEl.style.fontWeight = '700';
      caseBadgeEl.style.display = 'flex';
      caseBadgeEl.style.alignItems = 'center';
      caseBadgeEl.style.justifyContent = 'center';
      caseBadgeEl.style.pointerEvents = 'none';
      caseBadgeEl.textContent = 'C';
      visualEl.appendChild(caseBadgeEl);

      hitEl.appendChild(visualEl);

      // Road label
      const labelEl = document.createElement('span');
      labelEl.className = 'falcon-marker-label';
      labelEl.textContent = 'Jalan Manggis';
      hitEl.appendChild(labelEl);

      // Stable event listeners (no React state flicker on marker itself)
      hitEl.addEventListener('click', (e) => {
        e.stopPropagation();
        scheduleHideTooltip();
        onSelectRef.current('event', 'EVT-0394', 'map');
      });
      hitEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onSelectRef.current('event', 'EVT-0394', 'map');
        }
      });
      hitEl.addEventListener('mouseenter', () => {
        const pt = map.project([dev001.coordinates.lng, dev001.coordinates.lat]);
        scheduleShowTooltip({
          id: 'DEV-001',
          title: 'DEV-001 (KT-001) · Jalan Manggis',
          subtitle: '30 events · 3 open cases · Online',
          screenX: pt.x,
          screenY: pt.y,
        });
      });
      hitEl.addEventListener('mouseleave', () => {
        scheduleHideTooltip();
      });

      const marker = new MarkerCtor({ element: hitEl, anchor: 'center' })
        .setLngLat([dev001.coordinates.lng, dev001.coordinates.lat])
        .addTo(map);

      domMarkersRef.current.set('DEV-001', { marker, el: hitEl, badgeEl: caseBadgeEl });
    }

    // 2. GS6306423 (KT-002): Online device marker ('D' green circle matching Staging Screenshot 6)
    const devGs = stagingDevices[1];
    if (devGs && !domMarkersRef.current.has('GS6306423')) {
      const hitEl = document.createElement('div');
      hitEl.className = 'falcon-marker-hit';
      hitEl.setAttribute('data-marker-id', 'GS6306423');
      hitEl.setAttribute('role', 'button');
      hitEl.setAttribute('tabindex', '0');
      hitEl.setAttribute('aria-label', 'Device GS6306423 (KT-002) Online');

      const visualEl = document.createElement('div');
      visualEl.className = 'falcon-marker-visual';
      visualEl.style.width = '24px';
      visualEl.style.height = '24px';
      visualEl.style.borderRadius = '9999px';
      visualEl.style.backgroundColor = '#16a34a';
      visualEl.style.border = '2px solid #ffffff';
      visualEl.style.boxShadow = '0 2px 8px rgba(0,0,0,0.45)';
      visualEl.style.color = '#ffffff';
      visualEl.style.fontWeight = '700';
      visualEl.style.fontSize = '11px';
      visualEl.textContent = 'D';
      hitEl.appendChild(visualEl);

      hitEl.addEventListener('click', (e) => {
        e.stopPropagation();
        scheduleHideTooltip();
        onSelectRef.current('device', 'GS6306423', 'map');
      });
      hitEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onSelectRef.current('device', 'GS6306423', 'map');
        }
      });
      hitEl.addEventListener('mouseenter', () => {
        const pt = map.project([devGs.coordinates.lng, devGs.coordinates.lat]);
        scheduleShowTooltip({
          id: 'GS6306423',
          title: 'GS6306423 (KT-002)',
          subtitle: 'Device · Online',
          screenX: pt.x,
          screenY: pt.y,
        });
      });
      hitEl.addEventListener('mouseleave', () => {
        scheduleHideTooltip();
      });

      const marker = new MarkerCtor({ element: hitEl, anchor: 'center' })
        .setLngLat([devGs.coordinates.lng, devGs.coordinates.lat])
        .addTo(map);

      domMarkersRef.current.set('GS6306423', { marker, el: hitEl });
    }
  };

  // =========================================================================
  // 1. INITIALIZE MAP ONCE (Section 7.8 — never recreated on state changes)
  // =========================================================================
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    const initMap = async () => {
      let mapInstance: any;
      let MarkerCtor: any;

      if (!IS_USING_MAPLIBRE_FALLBACK) {
        const mapboxMod = await import('mapbox-gl');
        const mapboxgl = mapboxMod.default || mapboxMod;
        if (cancelled) return;
        mapboxgl.accessToken = MAPBOX_TOKEN;
        MarkerCtor = mapboxgl.Marker;

        mapInstance = new mapboxgl.Map({
          container,
          style:
            currentStyleRef.current === 'street'
              ? 'mapbox://styles/mapbox/streets-v12'
              : 'mapbox://styles/mapbox/satellite-streets-v12',
          center: [OVERVIEW_SITE_CENTER.lng, OVERVIEW_SITE_CENTER.lat],
          zoom: OVERVIEW_SITE_CENTER.zoom,
          maxZoom: 20,
          maxPitch: 60,
          pitch: 0,
          bearing: 0,
          attributionControl: false,
        });

        mapInstance.addControl(
          new mapboxgl.NavigationControl({
            showZoom: true,
            showCompass: true,
            visualizePitch: true,
          }),
          'top-right'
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
        ensureMapLibreWorker();
        MarkerCtor = maplibregl.Marker;
        mapInstance = new maplibregl.Map({
          container,
          style: createMapLibreFallbackStyle(currentStyleRef.current),
          center: [OVERVIEW_SITE_CENTER.lng, OVERVIEW_SITE_CENTER.lat],
          zoom: OVERVIEW_SITE_CENTER.zoom,
          maxZoom: 20,
          maxPitch: 60,
          pitch: 0,
          bearing: 0,
          attributionControl: false,
        });

        mapInstance.addControl(
          new maplibregl.NavigationControl({
            showZoom: true,
            showCompass: true,
            visualizePitch: true,
          }),
          'top-right'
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

      // Re-attach custom GeoJSON layers on initial load and every style switch
      mapInstance.on('style.load', () => {
        mapReadyRef.current = true;
        hideMapPoiLayers(mapInstance);
        attachCustomLayers(mapInstance);
      });

      mapInstance.on('load', () => {
        mapReadyRef.current = true;
        attachCustomLayers(mapInstance);
        attachStableDomMarkers(mapInstance, MarkerCtor);
        // Sync initial DOM marker visibility & selection state
        const dev001Entry = domMarkersRef.current.get('DEV-001');
        if (dev001Entry) {
          dev001Entry.el.style.display =
            layersRef.current.devices || layersRef.current.cases ? 'flex' : 'none';
          if (dev001Entry.badgeEl) {
            dev001Entry.badgeEl.style.display = layersRef.current.cases ? 'flex' : 'none';
          }
        }
        const devGsEntry = domMarkersRef.current.get('GS6306423');
        if (devGsEntry) {
          devGsEntry.el.style.display = layersRef.current.devices ? 'flex' : 'none';
        }
        emitAnchorPosition();
      });

      // GeoJSON Asset interactions (hover feature-state + click selection)
      mapInstance.on('mousemove', 'falcon-assets-icons', (e: any) => {
        const feature = e.features?.[0];
        if (!feature) return;
        mapInstance.getCanvas().style.cursor = 'pointer';

        const fid = Number(feature.id);
        if (hoveredAssetFeatureIdRef.current !== null && hoveredAssetFeatureIdRef.current !== fid) {
          mapInstance.setFeatureState(
            { source: 'falcon-assets', id: hoveredAssetFeatureIdRef.current },
            { hover: false }
          );
        }
        hoveredAssetFeatureIdRef.current = fid;
        mapInstance.setFeatureState({ source: 'falcon-assets', id: fid }, { hover: true });

        const coords = feature.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          const pt = mapInstance.project(coords);
          scheduleShowTooltip({
            id: String(feature.properties?.code || ''),
            title: String(feature.properties?.code || ''),
            subtitle: String(feature.properties?.category || feature.properties?.group || ''),
            screenX: pt.x,
            screenY: pt.y,
          });
        }
      });

      mapInstance.on('mouseleave', 'falcon-assets-icons', () => {
        mapInstance.getCanvas().style.cursor = '';
        if (hoveredAssetFeatureIdRef.current !== null) {
          mapInstance.setFeatureState(
            { source: 'falcon-assets', id: hoveredAssetFeatureIdRef.current },
            { hover: false }
          );
          hoveredAssetFeatureIdRef.current = null;
        }
        scheduleHideTooltip();
      });

      mapInstance.on('click', 'falcon-assets-icons', (e: any) => {
        const feature = e.features?.[0];
        if (!feature) return;
        e.originalEvent?.stopPropagation?.();
        scheduleHideTooltip();
        const code = String(feature.properties?.code || '');
        if (code) {
          onSelectRef.current('asset', code, 'map');
        }
      });

      // Empty map click closes active popup & clears selection (Section 2.5)
      mapInstance.on('click', (e: any) => {
        const hitFeatures = mapInstance.queryRenderedFeatures(e.point, {
          layers: mapInstance.getLayer('falcon-assets-icons') ? ['falcon-assets-icons'] : [],
        });
        if (hitFeatures && hitFeatures.length > 0) return;
        onEmptyClickRef.current();
      });

      // Keep anchored popup synced with map pan/zoom/rotate/pitch
      const handleCameraMove = () => {
        emitAnchorPosition();
      };
      mapInstance.on('move', handleCameraMove);
      mapInstance.on('zoom', handleCameraMove);
      mapInstance.on('rotate', handleCameraMove);
      mapInstance.on('pitch', handleCameraMove);
      mapInstance.on('resize', handleCameraMove);

      // Observe container size for popup safe-area calculations
      const updateSize = () => {
        const rect = container.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          onContainerSizeRef.current({ width: rect.width, height: rect.height });
          mapInstance.resize();
          emitAnchorPosition();
        }
      };
      updateSize();
      resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(container);
    };

    initMap();

    return () => {
      cancelled = true;
      if (resizeObserver) resizeObserver.disconnect();
      if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
      if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
      domMarkersRef.current.forEach(({ marker }) => marker.remove());
      domMarkersRef.current.clear();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      mapReadyRef.current = false;
    };
  }, []);

  // =========================================================================
  // 2. SYNC MAP STYLE (Street <-> Satellite without losing layers/markers)
  // =========================================================================
  useEffect(() => {
    const map = mapRef.current;
    if (!map || currentStyleRef.current === mapStyle) return;
    currentStyleRef.current = mapStyle;

    if (!IS_USING_MAPLIBRE_FALLBACK) {
      map.setStyle(
        mapStyle === 'street'
          ? 'mapbox://styles/mapbox/streets-v12'
          : 'mapbox://styles/mapbox/satellite-streets-v12'
      );
    } else {
      map.setStyle(createMapLibreFallbackStyle(mapStyle));
    }
  }, [mapStyle]);

  // =========================================================================
  // 3. SYNC 3D TERRAIN TOGGLE (Section 7.3)
  // =========================================================================
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;
    sync3dTerrain(map, is3dEnabled, true);
  }, [is3dEnabled]);

  // =========================================================================
  // 4. SYNC LAYER VISIBILITY & DOM MARKER DISPLAY
  // =========================================================================
  useEffect(() => {
    const map = mapRef.current;
    if (map && mapReadyRef.current) {
      syncGeoJsonLayerVisibility(map, stagingMapLayers);
    }

    // Update DOM markers imperatively (no remounting)
    const dev001Entry = domMarkersRef.current.get('DEV-001');
    if (dev001Entry) {
      // Visible when devices OR cases active (all events & cases are on DEV-001)
      dev001Entry.el.style.display =
        stagingMapLayers.devices || stagingMapLayers.cases ? 'flex' : 'none';
      if (dev001Entry.badgeEl) {
        dev001Entry.badgeEl.style.display = stagingMapLayers.cases ? 'flex' : 'none';
      }
    }

    const devGsEntry = domMarkersRef.current.get('GS6306423');
    if (devGsEntry) {
      devGsEntry.el.style.display = stagingMapLayers.devices ? 'flex' : 'none';
    }
  }, [stagingMapLayers]);

  // =========================================================================
  // 5. SYNC SELECTION RINGS ON GEOJSON ASSETS & DOM MARKERS
  // =========================================================================
  useEffect(() => {
    const map = mapRef.current;

    // Clear previous GeoJSON selected feature state
    if (map && mapReadyRef.current && selectedAssetFeatureIdRef.current !== null) {
      try {
        map.setFeatureState(
          { source: 'falcon-assets', id: selectedAssetFeatureIdRef.current },
          { selected: false }
        );
      } catch {
        // ignore if source not ready during style reload
      }
      selectedAssetFeatureIdRef.current = null;
    }

    // Apply new GeoJSON selected feature state
    if (map && mapReadyRef.current && selectedEntity && (selectedEntity.type === 'asset' || selectedEntity.type === 'pole')) {
      const fid = assetCodeToFeatureIdRef.current.get(selectedEntity.id);
      if (fid) {
        selectedAssetFeatureIdRef.current = fid;
        try {
          map.setFeatureState({ source: 'falcon-assets', id: fid }, { selected: true });
        } catch {
          // ignore
        }
      }
    }

    // Update DOM marker selection attribute imperatively
    const isDev001Selected = Boolean(
      selectedEntity &&
        (selectedEntity.id === 'DEV-001' ||
          selectedEntity.type === 'event' ||
          selectedEntity.type === 'case')
    );
    const isGsSelected = Boolean(
      selectedEntity &&
        (selectedEntity.id === 'GS6306423' || selectedEntity.rawId === 'GS6306423')
    );

    const dev001Entry = domMarkersRef.current.get('DEV-001');
    if (dev001Entry) {
      dev001Entry.el.setAttribute('data-selected', isDev001Selected ? 'true' : 'false');
    }
    const devGsEntry = domMarkersRef.current.get('GS6306423');
    if (devGsEntry) {
      devGsEntry.el.setAttribute('data-selected', isGsSelected ? 'true' : 'false');
    }
  }, [selectedEntity]);

  // =========================================================================
  // 6. SYNC POPUP ANCHOR SCREEN POSITION WHEN TARGET CHANGES
  // =========================================================================
  useEffect(() => {
    emitAnchorPosition();
  }, [popupCoordinates]);

  // =========================================================================
  // 7. SMOOTH FLY-TO WITH POPUP & PANEL SAFE PADDING (Section 2.4 & 7.1)
  // =========================================================================
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToSignal?.coordinates) return;
    const { lat, lng } = flyToSignal.coordinates;
    if (typeof lat !== 'number' || typeof lng !== 'number') return;

    const currentZoom = typeof map.getZoom === 'function' ? map.getZoom() : OVERVIEW_SITE_CENTER.zoom;
    const targetZoom = Math.max(currentZoom, 16.6);

    map.flyTo({
      center: [lng, lat],
      zoom: targetZoom,
      duration: 1200,
      essential: true,
      padding: {
        top: 220, // leave generous space above marker for popup
        bottom: 90, // clear of bottom-left toolbar
        left: 60,
        right: activePanelRef.current ? 360 : 64,
      },
    });
  }, [flyToSignal]);

  // Manual events (TFV 358): one pin each, labelled, opening the event on click.
  const openEventRef = useRef(onOpenEvent);
  openEventRef.current = onOpenEvent;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = manualEvents.map((item) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'flex size-6 items-center justify-center rounded-full border-2 border-background bg-primary text-[10px] font-bold text-primary-foreground shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
      element.textContent = 'M';
      element.title = item.label;
      element.setAttribute('aria-label', item.label);
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        openEventRef.current?.(item.routeId);
      });
      return new maplibregl.Marker({ element }).setLngLat([item.lng, item.lat]).addTo(map);
    });
    return () => markers.forEach((marker) => marker.remove());
  }, [manualEvents]);

  return (
    <div
      className="falcon-gis-container relative w-full h-full overflow-hidden bg-background"
      data-testid="overview-gis-map"
      data-map-engine={IS_USING_MAPLIBRE_FALLBACK ? 'maplibre-esri-fallback' : 'mapbox-gl'}
    >
      {/* Map Canvas Mount Point */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Fallback Engine Indicator Badge (bottom-left above toolbar, never covered) */}
      {IS_USING_MAPLIBRE_FALLBACK && (
        <div
          style={{ zIndex: OVERVIEW_Z_INDEX.markers }}
          className="pointer-events-none absolute left-3 bottom-[62px] px-2.5 py-1 rounded-md bg-popover border border-border text-[10px] font-medium text-foreground shadow-md"
        >
          Esri Imagery · MapLibre
        </div>
      )}

      {/* Debounced Marker Hover Tooltip (Section 5.3: pointer-events none, zIndex 15 < toolbar/popup/panels) */}
      {hoverTooltip && (
        <div
          style={{
            zIndex: OVERVIEW_Z_INDEX.markerHoverTooltip,
            left: `${hoverTooltip.screenX}px`,
            top: `${hoverTooltip.screenY}px`,
            transform: 'translate(-50%, calc(-100% - 20px))',
          }}
          className="pointer-events-none absolute px-2.5 py-1.5 rounded-lg bg-popover border border-border shadow-xl text-foreground whitespace-nowrap select-none"
          role="tooltip"
        >
          <div className="text-[11px] font-semibold font-mono leading-tight text-foreground">
            {hoverTooltip.title}
          </div>
          {hoverTooltip.subtitle && (
            <div className="text-[10px] text-muted-foreground leading-tight mt-0.5">
              {hoverTooltip.subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const OverviewGisMap = memo(OverviewGisMapInner);
export default OverviewGisMap;
