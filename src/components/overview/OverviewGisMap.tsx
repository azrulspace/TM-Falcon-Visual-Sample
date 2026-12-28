import React, { memo, useEffect, useRef, useState } from 'react';
import { Cctv, Cylinder, MapPinOff } from 'lucide-react';
import type { FeatureCollection, Geometry } from 'geojson';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import 'mapbox-gl/dist/mapbox-gl.css';
import { POPUP_HEIGHT_SHARE } from '@/lib/popupPlacement';
import { IS_USING_MAPLIBRE_FALLBACK, hideMapPoiLayers } from '@/components/map/mapConfig';
import { ensureMapLibreWorker } from '@/components/map/initMapLibre';
import type { StagingMapLayers, MapStyleMode } from '@/contexts/OverviewContext';
import type { MarkerTone, OverviewMarker } from '@/data/overviewMarkers';
import { getOverviewNetwork } from '@/data/overviewNetwork';
import { OVERVIEW_SITE_CENTER, stagingDevices } from '@/data/overviewStagingFixtures';
import { readCategoryColour, readImageryCategoryColour, readImageryToken } from '@/features/assets/palette';
import { THREAT_IDS } from '@/features/threats/config';
import { ThreatIcon } from '@/features/threats/ThreatIcon';
import { drawMapInfo, MAP_INFO_SOURCE, mapInfoAt, selectMapInfo, type MapInfoView } from '@/features/mapInfo/draw';
import type { MapBounds, MapInfoPick } from '@/features/mapInfo/types';
import type { EntityType, SelectedEntity } from '@/lib/selection';
import {
  buildCameraActivityGeoJson,
  buildNetworkAssetsGeoJson,
  buildNetworkCablesGeoJson,
  buildSignalRangeGeoJson,
  createAssetSprite,
  createMapLibreFallbackStyle,
} from '@/lib/gisMapUtils';
import { STACK_PX } from '@/data/overviewEvents';
import { ASSET_LAYERS, CABLE_LAYERS } from './networkLayers';
import { OVERVIEW_Z_INDEX } from './overviewLayers';

interface HoverTooltipData {
  title: string;
  subtitle: string;
  screenX: number;
  screenY: number;
}

/** Above the point, or under it near the top edge. Near a side the tooltip slides along, so it stays on the map. */
const tooltipTransform = ({ screenX, screenY, mapWidth }: HoverTooltipData & { mapWidth: number }) => `translate(${-Math.min(100, Math.max(0, (screenX / mapWidth) * 100))}%, ${screenY < 72 ? '20px' : 'calc(-100% - 20px)'})`;

export interface OverviewGisMapProps {
  stagingMapLayers: StagingMapLayers;
  mapStyle: MapStyleMode;
  /** Events, cameras and rollers, from buildOverviewMarkers. */
  markers: OverviewMarker[];
  selectedEntity: SelectedEntity | null;
  activePanel: 'attention' | 'assets' | 'field' | null;
  popupCoordinates: { lat?: number; lng?: number } | null;
  flyToSignal: {
    id: string;
    type: EntityType;
    coordinates: { x?: number; y?: number; lat?: number; lng?: number } | null;
    timestamp: number;
  } | null;
  onSelectEntity: (type: EntityType, id: string, source: 'map') => void;
  onOpenEvent: (routeId: string) => void;
  /** A click on a marker that stands for events at several places. */
  onOpenList?: (eventIds: string[]) => void;
  /** The events listed beside the map. Their marker shows as selected until one event is picked. */
  listedIds?: readonly string[] | null;
  onEmptyMapClick: () => void;
  onAnchorScreenPosChange: (pos: { x: number; y: number } | null) => void;
  onContainerSizeChange: (size: { width: number; height: number }) => void;
  /** Shapes drawn with the network: areas and lines under the cables, dots and rings above them. */
  overlay?: FeatureCollection<Geometry, MapOverlayShape>;
  /** Where the map opens. Default: the site view of the Overview. */
  initialView?: { lng: number; lat: number; zoom: number };
  /** The map moves to this box when it changes. */
  fitTo?: [west: number, south: number, east: number, north: number] | null;
  /** The popup is a sheet at the bottom of the map, so a picked record stands in the part above it. */
  popupAtBottom?: boolean;
  /** The map information layer that is on, drawn under the network. */
  info?: MapInfoView | null;
  /** The picked place of that layer. */
  infoSelectedId?: number | null;
  onPickInfo?: (pick: MapInfoPick) => void;
  /** Tiles of the map information layer did not load. */
  onInfoError?: () => void;
  /** The visible part of the map, after every move. */
  onBoundsChange?: (bounds: MapBounds, zoom: number) => void;
}

export interface MapOverlayShape {
  shape: 'fill' | 'line' | 'dot' | 'ring';
  tone: 'most' | 'several' | 'one' | 'selected';
  /** Opacity of a fill. Default: one light step. */
  strength?: number;
}

const EMPTY_OVERLAY: FeatureCollection<Geometry, MapOverlayShape> = { type: 'FeatureCollection', features: [] };

const MAPBOX_TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined)?.trim() || '';

const MAPBOX_STYLES: Record<MapStyleMode, string> = {
  street: 'mapbox://styles/mapbox/streets-v12',
  satellite: 'mapbox://styles/mapbox/satellite-streets-v12',
};

/** Zoom a selected record is shown at, close enough to read the points around it. */
const SELECTED_ZOOM = 17.2;

const ASSETS = 'falcon-assets';
const CABLES = 'falcon-cables';
const SIGNAL = 'falcon-signal-range';
const ACTIVITY = 'falcon-camera-activity';
const OVERLAY = 'falcon-overlay';

/** The same colours as PriorityBadge and the key in the Layers panel. Red stays free for what is offline. */
const TONE_CLASS: Record<MarkerTone, string> = {
  high: 'bg-severity-high',
  medium: 'bg-severity-medium',
  low: 'bg-severity-low',
  none: 'bg-status-stale',
  online: 'bg-status-online',
  offline: 'bg-status-offline',
  stale: 'bg-status-stale',
  roller: 'bg-category-green',
};

const readToken = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** The network never changes while the app runs, so its map data is built once. */
let networkData: { assets: ReturnType<typeof buildNetworkAssetsGeoJson>; cables: ReturnType<typeof buildNetworkCablesGeoJson>; ids: Map<string, { source: string; feature: number }> } | null = null;
function getNetworkData() {
  if (networkData) return networkData;
  const network = getOverviewNetwork();
  const assets = buildNetworkAssetsGeoJson(network.assets);
  const cables = buildNetworkCablesGeoJson(network.cables);
  const ids = new Map<string, { source: string; feature: number }>();
  assets.features.forEach((feature) => ids.set(feature.properties.id, { source: ASSETS, feature: Number(feature.id) }));
  cables.features.forEach((feature) => ids.set(feature.properties.id, { source: CABLES, feature: Number(feature.id) }));
  return (networkData = { assets, cables, ids });
}

/** The element of one marker: a 44 px hit box around a round mark, in the tone of its record. */
function createMarkerElement(marker: OverviewMarker, icons: HTMLElement | null, onImagery: boolean): HTMLDivElement {
  const hit = document.createElement('div');
  hit.className = 'falcon-marker-hit group rounded-full focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary';
  hit.dataset.markerId = marker.id;
  hit.setAttribute('role', 'button');
  hit.setAttribute('tabindex', '0');
  hit.setAttribute('aria-label', `${marker.title}, ${marker.subtitle}`);
  const visual = document.createElement('div');
  const isCamera = marker.mark === 'camera';
  // A camera is neutral with a status dot, so an offline one never looks like a high priority event.
  visual.className = `falcon-marker-visual ${marker.tone === 'high' ? 'h-8 min-w-8' : 'h-7 min-w-7'} shrink-0 gap-1 rounded-full border-2 text-xs font-bold tabular-nums group-data-[selected=true]:ring-4 group-data-[selected=true]:ring-primary ${isCamera ? 'border-border-strong bg-popover text-foreground' : `border-current text-background ${TONE_CLASS[marker.tone]}`}`;
  // Satellite imagery is dark in both themes. The bright colours stand out on it and High and Medium differ more.
  if (onImagery && !isCamera) visual.classList.add('theme_dark');
  const icon = icons?.querySelector(`[data-mark="${marker.mark}"]`)?.firstElementChild;
  if (icon) {
    const copy = icon.cloneNode(true) as Element;
    copy.classList.add('shrink-0');
    visual.appendChild(copy);
  } else {
    visual.classList.replace('text-xs', 'text-sm');
    visual.textContent = marker.mark;
  }
  if ((marker.count ?? 1) > 1) {
    visual.classList.add('px-2');
    visual.append(marker.count!.toLocaleString('en-US'));
  }
  if (isCamera) {
    const dot = document.createElement('span');
    dot.className = `absolute -right-1 -top-1 size-3 rounded-full border-2 border-popover ${TONE_CLASS[marker.tone]}`;
    visual.appendChild(dot);
  }
  hit.appendChild(visual);
  return hit;
}

/**
 * The Overview map: network points and cables, signal and camera activity around the cameras, and
 * one marker per group of events, camera and roller. The map is created once; every later change goes
 * through refs and effects, so it never flickers.
 */
const OverviewGisMapInner: React.FC<OverviewGisMapProps> = (props) => {
  const { stagingMapLayers, mapStyle, markers, selectedEntity, popupCoordinates, flyToSignal } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markerCtorRef = useRef<any>(null);
  const styleRef = useRef<MapStyleMode>(mapStyle);
  const propsRef = useRef(props);
  propsRef.current = props;

  const domMarkersRef = useRef(new Map<string, { marker: any; element: HTMLDivElement; data: OverviewMarker }>());
  const hoveredRef = useRef<{ source: string; id: number } | null>(null);
  const selectedFeatureRef = useRef<{ source: string; id: number } | null>(null);
  const iconsRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The first fit is where the map opens, so it does not move into place. */
  const fittedRef = useRef(false);

  // A short delay on both sides, so moving across the map does not flash tooltips.
  const [tooltip, setTooltip] = useState<(HoverTooltipData & { mapWidth: number }) | null>(null);
  const tooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const planTooltip = (next: HoverTooltipData | null) => {
    if (tooltipTimerRef.current) clearTimeout(tooltipTimerRef.current);
    tooltipTimerRef.current = setTimeout(() => setTooltip(next && { ...next, mapWidth: containerRef.current?.clientWidth || 1 }), next ? 120 : 100);
  };

  const emitAnchor = () => {
    const map = mapRef.current;
    const coordinates = propsRef.current.popupCoordinates;
    if (!map || typeof coordinates?.lat !== 'number' || typeof coordinates.lng !== 'number') {
      propsRef.current.onAnchorScreenPosChange(null);
      return;
    }
    const point = map.project([coordinates.lng, coordinates.lat]);
    propsRef.current.onAnchorScreenPosChange({ x: point.x, y: point.y });
  };

  const emitBounds = () => {
    const map = mapRef.current;
    if (!map || !propsRef.current.onBoundsChange) return;
    const bounds = map.getBounds();
    propsRef.current.onBoundsChange([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()], map.getZoom());
  };

  const syncLayers = () => {
    const map = mapRef.current;
    if (!map?.getLayer(`${ASSETS}-icons`)) return;
    const layers = propsRef.current.stagingMapLayers;
    const show = (id: string, visible: boolean) => map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    show(`${SIGNAL}-fill`, layers.signal);
    show(`${SIGNAL}-outline`, layers.signal);
    show(ACTIVITY, layers.cameraActivity);
    const assetKinds = ASSET_LAYERS.map((layer) => layer.key).filter((key) => layers[key]);
    const cableKinds = CABLE_LAYERS.map((layer) => layer.key).filter((key) => layers[key]);
    for (const id of [`${ASSETS}-ring`, `${ASSETS}-icons`]) map.setFilter(id, ['in', ['get', 'kind'], ['literal', assetKinds]]);
    for (const id of [`${CABLES}-line`, `${CABLES}-hit`]) map.setFilter(id, ['in', ['get', 'kind'], ['literal', cableKinds]]);
    domMarkersRef.current.forEach(({ element, data }) => {
      element.style.display = data.layer === 'events' || layers[data.layer] ? '' : 'none';
    });
  };

  const syncSelection = () => {
    const map = mapRef.current;
    const { selectedEntity: selected, listedIds } = propsRef.current;
    const picked = new Set(selected ? [selected.id] : listedIds);
    domMarkersRef.current.forEach(({ element, data }) => {
      element.dataset.selected = String(data.memberIds.some((id) => picked.has(id)));
    });
    if (!map?.getSource(ASSETS)) return;
    if (selectedFeatureRef.current) map.setFeatureState(selectedFeatureRef.current, { selected: false });
    const target = selected ? getNetworkData().ids.get(selected.id) : undefined;
    selectedFeatureRef.current = target ? { source: target.source, id: target.feature } : null;
    if (selectedFeatureRef.current) map.setFeatureState(selectedFeatureRef.current, { selected: true });
  };

  /** The map information layer in the colours of the basemap it lies on. */
  const syncInfo = () => {
    const map = mapRef.current;
    if (!map?.getLayer(`${ASSETS}-ring`)) return;
    drawMapInfo(map, propsRef.current.info ?? null, styleRef.current === 'satellite' ? readImageryToken : readToken, { areas: `${SIGNAL}-fill`, streets: `${ASSETS}-ring` });
    selectMapInfo(map, propsRef.current.infoSelectedId ?? null);
  };

  /** Sources, sprites and layers in the colours of the active theme. Runs after every style load. */
  const attachLayers = () => {
    const map = mapRef.current;
    if (!map || map.getSource(ASSETS)) return;
    const data = getNetworkData();
    const ink = readToken('--primary-foreground');
        // Lines and areas lie straight on the basemap: satellite imagery is dark in both themes.
    const onImagery = styleRef.current === 'satellite';
    const groundToken = onImagery ? readImageryToken : readToken;
    const groundColour = onImagery ? readImageryCategoryColour : readCategoryColour;
    const byKind = (layers: readonly { key: string; colour: string }[], read = readCategoryColour) => ['match', ['get', 'kind'], ...layers.flatMap((layer) => [layer.key, read(layer.colour)]), ink];
    const state = (name: string) => ['boolean', ['feature-state', name], false];

    for (const layer of ASSET_LAYERS) {
      const sprite = createAssetSprite(layer.key, readCategoryColour(layer.colour), ink);
      const name = `falcon-${layer.key}-icon`;
      if (sprite && !map.hasImage(name)) map.addImage(name, sprite, { pixelRatio: 2 });
    }

    const purple = groundColour('purple');
    map.addSource(SIGNAL, { type: 'geojson', data: buildSignalRangeGeoJson(stagingDevices) });
    map.addLayer({ id: `${SIGNAL}-fill`, type: 'fill', source: SIGNAL, paint: { 'fill-color': purple, 'fill-opacity': 0.24 } });
    map.addLayer({ id: `${SIGNAL}-outline`, type: 'line', source: SIGNAL, paint: { 'line-color': purple, 'line-width': 1.5, 'line-opacity': 0.9 } });
    map.addSource(ACTIVITY, { type: 'geojson', data: buildCameraActivityGeoJson(stagingDevices) });
    map.addLayer({
      id: ACTIVITY,
      type: 'circle',
      source: ACTIVITY,
      paint: {
        // Grows with the zoom, so the glow keeps covering the same ground around the camera.
        'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 12, 8, 14, 18, 17, 90, 19, 320],
        'circle-color': purple,
        'circle-opacity': ['*', 0.75, ['get', 'weight']],
        'circle-blur': 0.9,
      },
    });

    const overlayColour = ['match', ['get', 'tone'], 'most', groundToken('--destructive'), 'several', groundToken('--severity-high'), 'selected', groundColour('amber'), groundToken('--status-stale')];
    const chosen = ['==', ['get', 'tone'], 'selected'];
    const shape = (name: MapOverlayShape['shape']) => ['==', ['get', 'shape'], name];
    map.addSource(OVERLAY, { type: 'geojson', data: propsRef.current.overlay ?? EMPTY_OVERLAY });
    map.addLayer({ id: `${OVERLAY}-fill`, type: 'fill', source: OVERLAY, filter: shape('fill'), paint: { 'fill-color': overlayColour, 'fill-opacity': ['case', chosen, 0.25, ['coalesce', ['get', 'strength'], 0.14]] } });

    map.addSource(CABLES, { type: 'geojson', data: data.cables });
    map.addLayer({
      id: `${CABLES}-line`,
      type: 'line',
      source: CABLES,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': byKind(CABLE_LAYERS, groundColour),
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 15, ['case', state('selected'), 4, 1.4], 18, ['case', state('selected'), 7, state('hover'), 4.5, 3]],
      },
    });
    // A wide see-through line, so thin cables are easy to point at.
    map.addLayer({ id: `${CABLES}-hit`, type: 'line', source: CABLES, paint: { 'line-color': ink, 'line-opacity': 0, 'line-width': 12 } });

    map.addLayer({
      id: `${OVERLAY}-line`,
      type: 'line',
      source: OVERLAY,
      filter: shape('line'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': overlayColour, 'line-width': ['case', chosen, 3.5, 2], 'line-opacity': ['case', chosen, 1, 0.8] },
    });

    map.addSource(ASSETS, { type: 'geojson', data: data.assets });
    map.addLayer({
      id: `${ASSETS}-ring`,
      type: 'circle',
      source: ASSETS,
      paint: {
        'circle-radius': ['case', state('selected'), 18, state('hover'), 15, 0],
        'circle-color': byKind(ASSET_LAYERS),
        'circle-opacity': ['case', state('selected'), 0.35, state('hover'), 0.25, 0],
        'circle-stroke-color': byKind(ASSET_LAYERS),
        'circle-stroke-width': ['case', state('selected'), 3, state('hover'), 1.5, 0],
      },
    });
    map.addLayer({
      id: `${ASSETS}-icons`,
      type: 'symbol',
      source: ASSETS,
      layout: {
        'icon-image': ['get', 'icon'],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 13, ['match', ['get', 'kind'], 'fdp', 0.28, 0.7], 15.5, ['match', ['get', 'kind'], 'fdp', 0.6, 0.9], 17, 1],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'symbol-sort-key': ['match', ['get', 'kind'], 'rt', 2, 'fdc', 1, 0],
      },
    });
    map.addLayer({
      id: `${OVERLAY}-point`,
      type: 'circle',
      source: OVERLAY,
      filter: ['in', ['get', 'shape'], ['literal', ['dot', 'ring']]],
      paint: {
        'circle-radius': ['case', shape('dot'), 8, 14],
        'circle-color': overlayColour,
        'circle-opacity': ['case', shape('dot'), 0.9, 0.12],
        'circle-stroke-color': ['case', shape('dot'), ink, overlayColour],
        'circle-stroke-width': ['case', chosen, 3.5, 2],
      },
    });
    syncLayers();
    syncSelection();
    syncInfo();
  };

  // The map is created once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let themeObserver: MutationObserver | null = null;
    const domMarkers = domMarkersRef.current;

    const start = async () => {
      const open = propsRef.current.initialView ?? OVERVIEW_SITE_CENTER;
      const view = { container, center: [open.lng, open.lat] as [number, number], zoom: open.zoom, maxZoom: 20, attributionControl: false as const };
      let lib: any = maplibregl;
      let map: any;
      if (IS_USING_MAPLIBRE_FALLBACK) {
        ensureMapLibreWorker();
        map = new maplibregl.Map({ ...view, style: createMapLibreFallbackStyle(styleRef.current) });
      } else {
        const module = await import('mapbox-gl');
        if (cancelled) return;
        lib = module.default || module;
        lib.accessToken = MAPBOX_TOKEN;
        map = new lib.Map({ ...view, style: MAPBOX_STYLES[styleRef.current] });
      }
      map.addControl(new lib.NavigationControl({ showZoom: true, showCompass: true, visualizePitch: true }), 'top-right');
      map.addControl(new lib.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-right');
      // On a narrow map the credit is folded into its button, so it never lies under the map controls.
      const narrow = containerRef.current!.clientWidth < 1024;
      map.addControl(new lib.AttributionControl({ compact: narrow }), 'bottom-right');
      if (narrow) map.once('load', () => containerRef.current?.querySelector('.maplibregl-ctrl-attrib, .mapboxgl-ctrl-attrib')?.classList.remove('maplibregl-compact-show', 'mapboxgl-compact-show'));
      mapRef.current = map;
      markerCtorRef.current = lib.Marker;

      map.on('style.load', () => {
        hideMapPoiLayers(map);
        attachLayers();
        // Markers do not wait for the imagery, which can take seconds.
        setReady(true);
        emitAnchor();
        emitBounds();
      });
      map.on('error', (event: any) => {
        if (event.sourceId === MAP_INFO_SOURCE) propsRef.current.onInfoError?.();
      });

      const hitAt = (point: { x: number; y: number }) => {
        const layers = [`${ASSETS}-icons`, `${CABLES}-hit`].filter((id) => map.getLayer(id));
        return layers.length ? map.queryRenderedFeatures(point, { layers })[0] : undefined;
      };
      const clearHover = () => {
        if (hoveredRef.current) map.setFeatureState(hoveredRef.current, { hover: false });
        hoveredRef.current = null;
        map.getCanvas().style.cursor = '';
      };
      map.on('mousemove', (event: any) => {
        const feature = hitAt(event.point);
        const id = feature ? Number(feature.id) : null;
        if (hoveredRef.current && hoveredRef.current.id === id && hoveredRef.current.source === feature?.source) return;
        const wasHovering = hoveredRef.current !== null;
        clearHover();
        if (!feature || id === null) {
          if (wasHovering) planTooltip(null);
          if (mapInfoAt(map, event.point) !== null) map.getCanvas().style.cursor = 'pointer';
          return;
        }
        hoveredRef.current = { source: feature.source, id };
        map.setFeatureState(hoveredRef.current, { hover: true });
        map.getCanvas().style.cursor = 'pointer';
        planTooltip({ title: String(feature.properties.title), subtitle: String(feature.properties.category), screenX: event.point.x, screenY: event.point.y });
      });
      map.on('mouseout', () => {
        clearHover();
        planTooltip(null);
      });
      // A click selects the asset or cable under it, then a place of the information layer. A click on the empty map closes the popup.
      map.on('click', (event: any) => {
        planTooltip(null);
        const feature = hitAt(event.point);
        const place = feature ? null : mapInfoAt(map, event.point);
        const { info, onPickInfo } = propsRef.current;
        if (place !== null && info && onPickInfo) onPickInfo({ layer: info.layer, id: place, lng: event.lngLat.lng, lat: event.lngLat.lat });
        else if (!feature) propsRef.current.onEmptyMapClick();
        else propsRef.current.onSelectEntity(feature.source === CABLES ? 'span' : 'asset', String(feature.properties.id), 'map');
      });
      for (const name of ['move', 'resize']) map.on(name, emitAnchor);
      for (const name of ['moveend', 'resize']) map.on(name, emitBounds);

      const updateSize = () => {
        const { width, height } = container.getBoundingClientRect();
        if (!width || !height) return;
        propsRef.current.onContainerSizeChange({ width, height });
        map.resize();
        emitAnchor();
      };
      updateSize();
      resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(container);

      // Canvas colours are read once, so a theme switch has to draw the layers again.
      let theme = document.documentElement.dataset.theme;
      themeObserver = new MutationObserver(() => {
        if (document.documentElement.dataset.theme === theme) return;
        theme = document.documentElement.dataset.theme;
        map.setStyle(IS_USING_MAPLIBRE_FALLBACK ? createMapLibreFallbackStyle(styleRef.current) : MAPBOX_STYLES[styleRef.current], { diff: false });
      });
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    };
    // Without WebGL the map cannot start. The rest of the page still works.
    start().catch(() => !cancelled && setFailed(true));

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      themeObserver?.disconnect();
      if (tooltipTimerRef.current) clearTimeout(tooltipTimerRef.current);
      domMarkers.forEach(({ marker }) => marker.remove());
      domMarkers.clear();
      mapRef.current?.remove();
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Street and satellite. `style.load` puts the layers back.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleRef.current === mapStyle) return;
    styleRef.current = mapStyle;
    map.setStyle(IS_USING_MAPLIBRE_FALLBACK ? createMapLibreFallbackStyle(mapStyle) : MAPBOX_STYLES[mapStyle], { diff: false });
  }, [mapStyle]);

  // Markers follow the events of the active window.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const registry = domMarkersRef.current;
    registry.forEach(({ marker }) => marker.remove());
    registry.clear();
    for (const data of markers) {
      const element = createMarkerElement(data, iconsRef.current, mapStyle === 'satellite');
      const open = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        planTooltip(null);
        if ('route' in data.target) propsRef.current.onOpenEvent(data.target.route);
        else if ('list' in data.target) propsRef.current.onOpenList?.(data.memberIds);
        else propsRef.current.onSelectEntity(data.target.type, data.target.id, 'map');
      };
      element.addEventListener('click', open);
      element.addEventListener('keydown', (event) => (event.key === 'Enter' || event.key === ' ') && open(event));
      element.addEventListener('mouseenter', () => {
        const point = map.project([data.lng, data.lat]);
        planTooltip({ title: data.title, subtitle: data.subtitle, screenX: point.x, screenY: point.y + (data.shift ?? 0) });
      });
      element.addEventListener('mouseleave', () => planTooltip(null));
      const marker = new markerCtorRef.current({ element, anchor: 'center', offset: [0, data.shift ?? 0] }).setLngLat([data.lng, data.lat]).addTo(map);
      registry.set(data.id, { marker, element, data });
    }
    syncLayers();
    syncSelection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, markers, mapStyle]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(syncLayers, [stagingMapLayers]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(syncSelection, [selectedEntity, props.listedIds]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(emitAnchor, [popupCoordinates]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(syncInfo, [props.info]);
  useEffect(() => {
    if (mapRef.current) selectMapInfo(mapRef.current, props.infoSelectedId ?? null);
  }, [props.infoSelectedId]);

  useEffect(() => {
    mapRef.current?.getSource(OVERLAY)?.setData(props.overlay ?? EMPTY_OVERLAY);
  }, [props.overlay, ready]);

  useEffect(() => {
    if (!props.fitTo || !ready) return;
    const [west, south, east, north] = props.fitTo;
    mapRef.current?.fitBounds([[west, south], [east, north]], { padding: { top: 56, bottom: 56, left: 56, right: propsRef.current.activePanel ? 464 : 56 }, maxZoom: 17, duration: fittedRef.current ? 800 : 0 });
    fittedRef.current = true;
  }, [props.fitTo, ready]);

  // Fly to a picked record, with room above it for the popup and clear of the open panel.
  useEffect(() => {
    const map = mapRef.current;
    const coordinates = flyToSignal?.coordinates;
    if (!map || typeof coordinates?.lat !== 'number' || typeof coordinates.lng !== 'number') return;
    // The centre between the paddings lands just under the tallest popup, also for the second mark of a stack.
    const height = map.getContainer().clientHeight;
    map.flyTo({
      center: [coordinates.lng, coordinates.lat],
      zoom: Math.max(map.getZoom(), SELECTED_ZOOM),
      duration: 1200,
      padding: propsRef.current.popupAtBottom ? { top: 40, bottom: height * 0.6, left: 40, right: 40 } : { top: Math.min(height - 160, (2 * POPUP_HEIGHT_SHARE - 1) * height + 160 + 4 * STACK_PX), bottom: 60, left: 60, right: propsRef.current.activePanel ? 392 : 64 },
    });
  }, [flyToSignal]);

  return (
    <div className="falcon-gis-container relative h-full w-full overflow-hidden bg-background" data-testid="overview-gis-map" data-map-engine={IS_USING_MAPLIBRE_FALLBACK ? 'maplibre-esri-fallback' : 'mapbox-gl'} data-map-ready={ready}>
      <div ref={containerRef} className="h-full w-full" />
      {/* The marks of the markers, copied into each marker element. */}
      <div ref={iconsRef} hidden>
        {THREAT_IDS.map((id) => (
          <span key={id} data-mark={id}>
            <ThreatIcon threatId={id} className="size-4" />
          </span>
        ))}
        <span data-mark="camera">
          <Cctv className="size-4" strokeWidth={1.5} />
        </span>
        <span data-mark="roller">
          <Cylinder className="size-4" />
        </span>
      </div>
      {failed && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-6 text-center text-xs text-muted-foreground">
          <MapPinOff className="size-5" />
          <p className="text-sm font-semibold text-foreground">The map could not load</p>
          <p>This browser cannot draw it. Everything outside the map still works.</p>
        </div>
      )}
      {tooltip && (
        <div
          role="tooltip"
          style={{ zIndex: OVERVIEW_Z_INDEX.markerHoverTooltip, left: tooltip.screenX, top: tooltip.screenY, transform: tooltipTransform(tooltip) }}
          className="pointer-events-none absolute select-none whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs text-foreground"
        >
          <div className="font-mono font-semibold">{tooltip.title}</div>
          <div className="mt-0.5 text-muted-foreground">{tooltip.subtitle}</div>
        </div>
      )}
    </div>
  );
};

export const OverviewGisMap = memo(OverviewGisMapInner);
