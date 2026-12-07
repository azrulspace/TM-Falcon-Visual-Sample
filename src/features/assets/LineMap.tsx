import { useEffect, useRef, useState } from 'react';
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
}: {
  lines: MapLine[];
  /** The view fits the lines again when this changes. */
  fitKey: string;
  marker?: { lat: number; lng: number; colour: string } | null;
  /** Called with every line under the pointer, topmost first, and the clicked point. */
  onPickLine?: (ids: string[], point: { lat: number; lng: number }) => void;
  /** Centres the view here instead of fitting all lines. */
  focus?: { lat: number; lng: number; zoom: number } | null;
  label: string;
  className?: string;
  /** Called with any clicked point, also away from the lines (manual event location, TFV 358). */
  onPickPoint?: (point: { lat: number; lng: number }) => void;
  /** Makes the marker draggable and reports where it was dropped. */
  onMoveMarker?: (point: { lat: number; lng: number }) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const pickRef = useRef(onPickLine);
  const pointRef = useRef(onPickPoint);
  const moveRef = useRef(onMoveMarker);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    pickRef.current = onPickLine;
    pointRef.current = onPickPoint;
    moveRef.current = onMoveMarker;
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
      setReady(true);
    });
    map.on('click', (event) => {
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

  const linesRef = useRef(lines);
  const focusRef = useRef(focus);
  useEffect(() => {
    linesRef.current = lines;
    focusRef.current = focus;
  });
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const target = focusRef.current;
    if (target) {
      map.jumpTo({ center: [target.lng, target.lat], zoom: target.zoom });
      return;
    }
    const points = linesRef.current.flatMap((line) => line.points);
    if (!points.length) return;
    const bounds = points.reduce((box, point) => box.extend(point), new maplibregl.LngLatBounds(points[0], points[0]));
    map.fitBounds(bounds, { padding: 40, maxZoom: 17, duration: 0 });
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
      <div ref={containerRef} role="region" aria-label={label} data-map-ready={ready} className="absolute inset-0" />
    </div>
  );
}
