import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapPinOff } from 'lucide-react';
import { ensureMapLibreWorker } from '@/components/map/initMapLibre';
import { getSatelliteRasterStyle } from '@/components/map/mapConfig';
import { cn } from '@/lib/utils';
import type { LinePoint } from './geometry';

export interface MapLine {
  id: string;
  points: LinePoint[];
  /** A resolved colour value. Read category colours with readCategoryColour. */
  colour: string;
  width?: number;
}

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  /** A resolved colour value. */
  colour: string;
  /** Circle radius in pixels. */
  radius: number;
  /** Short text on the circle, such as a count. */
  label: string;
  /** Colour of the short text, a resolved value. White when left out. */
  ink?: string;
  /** Read out by screen readers, for example "Hotspot 1, 25 events". */
  name?: string;
}

/** A round dot with its code beside it, such as a roller that stands here. */
export interface MapChip {
  id: string;
  lat: number;
  lng: number;
  text: string;
  /** A resolved colour value. */
  colour: string;
}

/** A dashed circle of a real distance round a place. */
export interface MapRange {
  lat: number;
  lng: number;
  metres: number;
  /** A resolved colour value. */
  colour: string;
}

const M_LAT = 110_574;

function rangeLine({ lat, lng, metres }: MapRange): LinePoint[] {
  const mLng = M_LAT * Math.cos((lat * Math.PI) / 180);
  return Array.from({ length: 65 }, (_, index) => {
    const angle = (index / 64) * 2 * Math.PI;
    return [lng + (metres * Math.cos(angle)) / mLng, lat + (metres * Math.sin(angle)) / M_LAT];
  });
}

/** Where a selected circle sits on the map, so a popup can point at it. */
export interface PointAnchor {
  x: number;
  y: number;
  radius: number;
  width: number;
  height: number;
}

/**
 * Satellite map that draws cable lines with zoom controls and fits them in view. It can show one
 * marker and report clicks on a line.
 */
export function LineMap({
  lines,
  fitKey,
  marker,
  onPickLine,
  focus,
  label,
  className,
  onPickPoint,
  onMoveMarker,
  points,
  selectedPointId,
  onSelectPoint,
  renderPointPopup,
  chips,
  range,
  fitPadding = 40,
}: {
  lines: MapLine[];
  /** The view fits the lines again when this changes. */
  fitKey: string;
  marker?: { lat: number; lng: number; colour: string } | null;
  /** Called with every line under the pointer, topmost first, and the clicked point. */
  onPickLine?: (ids: string[], point: { lat: number; lng: number }) => void;
  /** Centres the view here instead of fitting all lines. */
  focus?: { lat: number; lng: number; zoom: number; /** Pixels below the centre, to leave room above for a popup. */ offsetY?: number } | null;
  label: string;
  className?: string;
  /** Called with any clicked point, also away from the lines (manual event location, TFV 358). */
  onPickPoint?: (point: { lat: number; lng: number }) => void;
  /** Makes the marker draggable and reports where it was dropped. */
  onMoveMarker?: (point: { lat: number; lng: number }) => void;
  /** Sized circles with a short label, for example event hotspots. The view also fits them. */
  points?: MapPoint[];
  /** The circle whose popup is open. */
  selectedPointId?: string | null;
  /** Called with a clicked circle, or null when the map itself is clicked. */
  onSelectPoint?: (id: string | null) => void;
  /** The popup of the selected circle, placed against the circle on every move. */
  renderPointPopup?: (anchor: PointAnchor) => ReactNode;
  /** Small labelled dots next to the marker, for example protection that is already there. */
  chips?: MapChip[];
  /** A dashed circle round a place. */
  range?: MapRange | null;
  /** Room round the fitted places in pixels, for example where buttons lie over the map. */
  fitPadding?: number | { top: number; right: number; bottom: number; left: number };
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const pickRef = useRef(onPickLine);
  const pointRef = useRef(onPickPoint);
  const moveRef = useRef(onMoveMarker);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const selectRef = useRef(onSelectPoint);
  const [anchor, setAnchor] = useState<PointAnchor | null>(null);
  useEffect(() => {
    pickRef.current = onPickLine;
    pointRef.current = onPickPoint;
    moveRef.current = onMoveMarker;
    selectRef.current = onSelectPoint;
  });

  useEffect(() => {
    if (!containerRef.current) return;
    let map: maplibregl.Map;
    try {
      ensureMapLibreWorker();
      map = new maplibregl.Map({
        container: containerRef.current,
        style: getSatelliteRasterStyle() as maplibregl.StyleSpecification,
        center: [101.45, 3.0],
        zoom: 12,
        maxZoom: 19,
        attributionControl: { compact: true },
        dragRotate: false,
      });
    } catch {
      // Without WebGL the page still shows every detail as text. Set outside the effect pass.
      queueMicrotask(() => setFailed(true));
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.on('load', () => {
      map.addSource('lines', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'lines',
        type: 'line',
        source: 'lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'colour'],
          // Thinner when zoomed out, so a whole site stays readable.
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, ['*', ['get', 'width'], 0.3], 16, ['get', 'width']],
        },
      });
      map.addSource('range', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'range', type: 'line', source: 'range', paint: { 'line-color': ['get', 'colour'], 'line-width': 2, 'line-dasharray': [2, 2] } });
      // On a narrow map the open attribution hides the place. It stays one tap away behind its (i) button.
      if (map.getContainer().clientWidth < 480) {
        const credit = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
        credit?.classList.remove('maplibregl-compact-show');
        credit?.removeAttribute('open');
      }
      setReady(true);
    });
    map.on('click', (event) => {
      selectRef.current?.(null);
      pointRef.current?.({ lat: event.lngLat.lat, lng: event.lngLat.lng });
      if (!pickRef.current || !map.getLayer('lines')) return;
      const { x, y } = event.point;
      // A few pixels of slack, so thin lines are easy to hit.
      const hit = map.queryRenderedFeatures(
        [
          [x - 6, y - 6],
          [x + 6, y + 6],
        ],
        { layers: ['lines'] },
      );
      const ids = [...new Set(hit.map((feature) => String(feature.properties?.id)))];
      if (ids.length) pickRef.current(ids, { lat: event.lngLat.lat, lng: event.lngLat.lng });
    });
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      markerRef.current = null;
      mapRef.current = null;
      map.remove();
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const source = mapRef.current?.getSource('lines') as maplibregl.GeoJSONSource | undefined;
    if (!ready || !source) return;
    source.setData({
      type: 'FeatureCollection',
      features: lines.map((line) => ({
        type: 'Feature',
        properties: { id: line.id, colour: line.colour, width: line.width ?? 3 },
        geometry: { type: 'LineString', coordinates: line.points },
      })),
    });
  }, [ready, lines]);

  useEffect(() => {
    const source = mapRef.current?.getSource('range') as maplibregl.GeoJSONSource | undefined;
    if (!ready || !source) return;
    source.setData({
      type: 'FeatureCollection',
      features: range ? [{ type: 'Feature', properties: { colour: range.colour }, geometry: { type: 'LineString', coordinates: rangeLine(range) } }] : [],
    });
  }, [ready, range]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !chips) return;
    const markers = chips.map((chip) => {
      const element = document.createElement('div');
      element.className = 'flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-popover px-2 py-0.5 font-mono text-xs text-popover-foreground';
      const dot = document.createElement('span');
      dot.className = 'size-2 shrink-0 rounded-full';
      dot.style.backgroundColor = chip.colour;
      element.append(dot, chip.text);
      return new maplibregl.Marker({ element, anchor: 'top', offset: [0, 6] }).setLngLat([chip.lng, chip.lat]).addTo(map);
    });
    return () => markers.forEach((marker) => marker.remove());
  }, [ready, chips]);

  const circlesRef = useRef<maplibregl.Marker[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    circlesRef.current.forEach((circle) => circle.remove());
    circlesRef.current = [];
    if (!ready || !map || !points) return;
    circlesRef.current = points.map((point) => {
      const selected = point.id === selectedPointId;
      const element = document.createElement('div');
      element.className = `flex items-center justify-center rounded-full border-white font-mono text-xs font-bold text-white ${selected ? 'border-4' : 'border-2'} ${selectRef.current ? 'cursor-pointer' : ''}`;
      element.style.width = element.style.height = `${point.radius * 2}px`;
      element.style.backgroundColor = point.colour;
      if (point.ink) element.style.color = point.ink;
      element.textContent = point.label;
      if (selectRef.current) {
        element.setAttribute('role', 'button');
        element.setAttribute('tabindex', '0');
        element.setAttribute('aria-label', point.name ?? point.label);
        element.setAttribute('aria-pressed', String(selected));
        const choose = (event: Event) => {
          event.stopPropagation();
          selectRef.current?.(point.id);
        };
        element.addEventListener('click', choose);
        element.addEventListener('keydown', (event) => (event.key === 'Enter' || event.key === ' ') && choose(event));
      }
      return new maplibregl.Marker({ element }).setLngLat([point.lng, point.lat]).addTo(map);
    });
  }, [ready, points, selectedPointId]);

  // Keep the popup on its circle while the map pans or zooms.
  useEffect(() => {
    const map = mapRef.current;
    const point = points?.find((item) => item.id === selectedPointId);
    if (!ready || !map || !point) {
      setAnchor(null);
      return;
    }
    const place = () => {
      const { x, y } = map.project([point.lng, point.lat]);
      const box = map.getContainer();
      setAnchor({ x, y, radius: point.radius, width: box.clientWidth, height: box.clientHeight });
    };
    place();
    map.on('move', place);
    map.on('resize', place);
    return () => {
      map.off('move', place);
      map.off('resize', place);
    };
  }, [ready, points, selectedPointId]);

  const linesRef = useRef(lines);
  const pointsRef = useRef(points);
  const focusRef = useRef(focus);
  const paddingRef = useRef(fitPadding);
  useEffect(() => {
    linesRef.current = lines;
    pointsRef.current = points;
    focusRef.current = focus;
    paddingRef.current = fitPadding;
  });
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const target = focusRef.current;
    if (target) {
      map.easeTo({ center: [target.lng, target.lat], zoom: target.zoom, offset: [0, target.offsetY ?? 0], duration: 0 });
      return;
    }
    // Circles, when given, set the view; lines are only context for them.
    const shown: LinePoint[] = pointsRef.current?.length ? pointsRef.current.map((point) => [point.lng, point.lat]) : linesRef.current.flatMap((line) => line.points);
    if (!shown.length) return;
    const bounds = shown.reduce((box, point) => box.extend(point), new maplibregl.LngLatBounds(shown[0], shown[0]));
    map.fitBounds(bounds, { padding: paddingRef.current, maxZoom: 17, duration: 0 });
  }, [ready, fitKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    markerRef.current?.remove();
    if (!marker) {
      markerRef.current = null;
      return;
    }
    const draggable = Boolean(moveRef.current);
    const next = new maplibregl.Marker({ color: marker.colour, draggable }).setLngLat([marker.lng, marker.lat]).addTo(map);
    if (draggable)
      next.on('dragend', () => {
        const point = next.getLngLat();
        moveRef.current?.({ lat: point.lat, lng: point.lng });
      });
    markerRef.current = next;
  }, [ready, marker]);

  if (failed) {
    return (
      <div role="status" className={cn('flex h-80 flex-col items-center justify-center gap-2 rounded-lg border border-border bg-muted p-4 text-center text-xs text-muted-foreground', className)}>
        <MapPinOff className="size-5" />
        The map is not available right now.
      </div>
    );
  }
  return (
    <div className={cn('relative h-80 overflow-hidden rounded-lg border border-border bg-muted', className)}>
      {/* The MapLibre style sheet makes its container relative, so it needs a size of its own. */}
      <div ref={containerRef} role="region" aria-label={label} data-map-ready={ready} className="size-full" />
      {anchor && renderPointPopup?.(anchor)}
    </div>
  );
}
