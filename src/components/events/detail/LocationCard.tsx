import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  MapPin,
  Copy,
  Check,
  Plus,
  Minus,
  RotateCcw,
  ArrowUpRight,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/contexts/ToastContext';
import { ensureMapLibreWorker } from '@/components/map/initMapLibre';
import { getSharedMapStyle } from '@/components/map/mapConfig';
import { stagingDevices } from '@/data/overviewStagingFixtures';
import { cn, formatId } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';

export interface LocationCardProps {
  event: FalconEvent | EventDetailViewModel;
  defaultCollapsed?: boolean;
}

const DEFAULT_EVENT_ZOOM = 15.5;

function getDocumentTheme(): 'dark' | 'light' {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export const LocationCard: React.FC<LocationCardProps> = ({
  event,
  defaultCollapsed,
}) => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { isTablet, orientation } = useUiMode();
  const isPortrait = isTablet && orientation === 'portrait';

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  const [isExpanded, setIsExpanded] = useState<boolean>(() => {
    if (defaultCollapsed !== undefined) return !defaultCollapsed;
    return !isPortrait;
  });
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const vm = event as EventDetailViewModel;
  const affectedAsset = vm.affectedAsset || null;
  const poles = affectedAsset?.connectingAssets || null;
  const referencePole =
    poles && poles.length >= 2
      ? formatId(poles[1])
      : poles && poles.length > 0
      ? formatId(poles[0])
      : null;

  // Truthful GPS coordinates ONLY (zero fabricated fallback coordinates)
  const lat: number | null =
    vm.locationCoords?.lat ??
    (event as FalconEvent).location?.lat ??
    vm.sourceDevice?.lat ??
    null;
  const lng: number | null =
    vm.locationCoords?.lng ??
    (event as FalconEvent).location?.lng ??
    vm.sourceDevice?.lng ??
    null;

  const hasValidCoords = lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng);
  const gpsFormatted = hasValidCoords ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : '';
  // R11: Location label ONLY shown when explicitly supplied by the event API
  const locationChipLabel = vm.locationLabel || null;

  // Initialize real MapLibre map centered on event GPS at zoom ~17
  useEffect(() => {
    if (!isExpanded || !hasValidCoords || !mapContainerRef.current) return;
    if (lat === null || lng === null) return;

    ensureMapLibreWorker();

    const style = getSharedMapStyle('satellite', getDocumentTheme());
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: style as maplibregl.StyleSpecification | string,
      center: [lng, lat],
      zoom: DEFAULT_EVENT_ZOOM,
      minZoom: 12,
      maxZoom: 19,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });

    mapRef.current = map;

    const addMarkers = () => {
      // Muted nearby devices (no labels)
      const nearbyFeatures = stagingDevices
        .filter((d) => {
          const dist = Math.hypot(d.coordinates.lat - lat, d.coordinates.lng - lng);
          return dist > 0.0002;
        })
        .map((d) => ({
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [d.coordinates.lng, d.coordinates.lat],
          },
          properties: { id: d.id },
        }));

      if (!map.getSource('nearby-devices')) {
        map.addSource('nearby-devices', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: nearbyFeatures },
        });
        map.addLayer({
          id: 'nearby-devices-dots',
          type: 'circle',
          source: 'nearby-devices',
          paint: {
            'circle-radius': 5,
            'circle-color': '#64748b',
            'circle-opacity': 0.65,
            'circle-stroke-width': 1.5,
            'circle-stroke-color': '#ffffff',
            'circle-stroke-opacity': 0.7,
          },
        });
      }

      // Primary event marker (blue circle with crisp white ring)
      if (!map.getSource('event-point')) {
        map.addSource('event-point', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [lng, lat] },
                properties: { id: event.id },
              },
            ],
          },
        });
        map.addLayer({
          id: 'event-point-halo',
          type: 'circle',
          source: 'event-point',
          paint: {
            'circle-radius': 18,
            'circle-color': '#2563eb',
            'circle-opacity': 0.25,
          },
        });
        map.addLayer({
          id: 'event-point-core',
          type: 'circle',
          source: 'event-point',
          paint: {
            'circle-radius': 10,
            'circle-color': '#2563eb',
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#ffffff',
          },
        });
      }
    };

    // DOM exclamation badge on the exact marker coordinate for sharp staging parity
    const markerEl = document.createElement('div');
    markerEl.setAttribute('aria-label', `Event ${formatId(event.id)} location`);
    markerEl.style.width = '24px';
    markerEl.style.height = '24px';
    markerEl.style.borderRadius = '9999px';
    markerEl.style.backgroundColor = '#2563eb';
    markerEl.style.border = '2px solid #ffffff';
    markerEl.style.color = '#ffffff';
    markerEl.style.display = 'flex';
    markerEl.style.alignItems = 'center';
    markerEl.style.justifyContent = 'center';
    markerEl.style.fontWeight = '700';
    markerEl.style.fontSize = '13px';
    markerEl.style.lineHeight = '1';
    markerEl.style.pointerEvents = 'none';
    markerEl.textContent = '!';

    const domMarker = new maplibregl.Marker({ element: markerEl, anchor: 'center' })
      .setLngLat([lng, lat])
      .addTo(map);

    map.on('load', () => {
      addMarkers();
      setMapReady(true);
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      setMapReady(false);
      resizeObserver.disconnect();
      domMarker.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [isExpanded, hasValidCoords, lat, lng, event.id]);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn({ duration: 180 });
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut({ duration: 180 });
  };

  const handleResetView = () => {
    if (!mapRef.current || lat === null || lng === null) return;
    mapRef.current.flyTo({ center: [lng, lat], zoom: DEFAULT_EVENT_ZOOM, duration: 250 });
  };

  const handleCopyCoords = () => {
    if (!gpsFormatted) return;
    navigator.clipboard.writeText(gpsFormatted);
    setCopiedCoords(true);
    addToast('info', 'Coordinates copied to clipboard');
    setTimeout(() => setCopiedCoords(false), 1800);
  };

  const handleOpenOnOverview = () => {
    navigate(`/overview?selected=${encodeURIComponent(formatId(event.id))}`);
  };

  // Hide card cleanly when no coordinates exist
  if (!hasValidCoords) {
    return null;
  }

  return (
    <section
      aria-labelledby="location-card-heading"
      data-testid="location-card"
      className="flex flex-col rounded-xl border border-border bg-card overflow-hidden"
    >
      {/* 1. Card Header: Unified 48px anatomy */}
      <div
        className={cn(
          'h-12 px-4 flex items-center justify-between border-b border-border bg-card select-none',
          (isPortrait || isTablet) && 'cursor-pointer'
        )}
        onClick={() => {
          if (isPortrait) setIsExpanded((prev) => !prev);
        }}
      >
        <div className="flex items-center gap-2">
          <MapPin className="size-4 text-primary shrink-0 stroke-[1.5]" />
          <h2 id="location-card-heading" className="text-sm font-semibold text-foreground">
            Event location
          </h2>
        </div>

        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsExpanded((prev) => !prev)}
            className={cn(
              'text-xs gap-1 text-muted-foreground hover:text-foreground cursor-pointer',
              isTablet ? 'h-11 px-3 min-w-[44px]' : 'h-8 px-2 md:hidden'
            )}
            title="Toggle map view"
          >
            <span>{isExpanded ? 'Hide map' : 'Show map'}</span>
            <ChevronDown
              className={cn('size-4 transition-transform duration-200 stroke-[1.5]', isExpanded && 'rotate-180')}
            />
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenOnOverview}
            className={cn(
              'gap-1.5 border-border text-foreground hover:bg-muted cursor-pointer font-medium',
              isTablet ? 'h-11 px-3 text-xs' : 'h-8 px-2.5 text-xs'
            )}
            title="Open event on Overview map"
          >
            <span>Overview map</span>
            <ArrowUpRight className="size-3.5 stroke-[1.5]" />
          </Button>
        </div>
      </div>

      {/* 2. Real MapLibre Viewport */}
      {isExpanded && (
        <div className="relative w-full h-56 bg-background overflow-hidden">
          {!mapReady && (
            <div className="absolute inset-0 z-10 bg-muted flex items-center justify-center pointer-events-none">
              <span className="text-xs text-muted-foreground font-sans">Loading map...</span>
            </div>
          )}

          <div
            ref={mapContainerRef}
            data-testid="event-location-map"
            className="w-full h-full"
          />

          {/* R11: Label chip ONLY when explicitly supplied by event API */}
          {locationChipLabel && (
            <div className="absolute top-2.5 left-2.5 z-10 max-w-[calc(100%-56px)] pointer-events-none">
              <span className="h-6 px-2 rounded-md bg-popover border border-border text-xs font-medium text-foreground inline-flex items-center truncate max-w-full">
                {locationChipLabel}
              </span>
            </div>
          )}

          {/* Map Zoom & Reset Controls (solid popover token) */}
          <div className="absolute top-2.5 right-2.5 z-10 flex flex-col gap-1">
            <button
              type="button"
              onClick={handleZoomIn}
              className={cn(
                'rounded-lg bg-popover hover:bg-muted text-foreground flex items-center justify-center border border-border transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary',
                isTablet ? 'size-11' : 'size-8'
              )}
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus className="size-4 stroke-[1.5]" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              className={cn(
                'rounded-lg bg-popover hover:bg-muted text-foreground flex items-center justify-center border border-border transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary',
                isTablet ? 'size-11' : 'size-8'
              )}
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus className="size-4 stroke-[1.5]" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className={cn(
                'rounded-lg bg-popover hover:bg-muted text-foreground flex items-center justify-center border border-border transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary',
                isTablet ? 'size-11' : 'size-8'
              )}
              title="Center on event"
              aria-label="Center on event"
            >
              <RotateCcw className="size-3.5 stroke-[1.5]" />
            </button>
          </div>

          {/* Compact Attribution */}
          <div className="absolute bottom-1.5 left-2 z-10 px-1.5 py-0.5 rounded bg-popover border border-border text-[11px] text-muted-foreground font-sans pointer-events-none select-none">
            Esri Imagery · OpenStreetMap
          </div>
        </div>
      )}

      {/* 3. Footer below map: ONLY real asset/pole rows when present + GPS with Copy */}
      <div className="px-5 py-3.5 bg-card border-t border-border flex flex-col gap-2 text-xs font-sans">
        {affectedAsset && (
          <div className="font-semibold text-foreground text-xs font-mono">
            {formatId(affectedAsset.id)}
          </div>
        )}
        {referencePole && (
          <div className="text-muted-foreground text-xs font-sans">
            Reference pole:{' '}
            <span className="font-mono text-foreground font-medium">{referencePole}</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-xs font-sans">
            GPS:{' '}
            <span className="font-mono text-foreground font-medium tabular-nums">
              {gpsFormatted}
            </span>
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopyCoords}
            className={cn(
              'gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer shrink-0',
              isTablet ? 'h-11 px-3 text-xs' : 'h-8 px-2 text-xs'
            )}
            title="Copy coordinates"
          >
            {copiedCoords ? (
              <Check className="size-3.5 text-emerald-500 stroke-[1.5]" />
            ) : (
              <Copy className="size-3.5 stroke-[1.5]" />
            )}
            <span>Copy</span>
          </Button>
        </div>
      </div>
    </section>
  );
};
