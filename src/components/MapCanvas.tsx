import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { mapMarkers, mapClusters, mapRoutes, mapPoles, mapCameras } from '@/data/map';
import { devices } from '@/data/devices';
import { events } from '@/data/events';
import { formatId } from '@/lib/utils';
import type { LayerVisibility } from '@/components/overview/LayerRail';
import { useOverview } from '@/contexts/OverviewContext';
import { computePopupPlacement, type PlacementResult } from '@/lib/popupPlacement';
import { MapPopupShell } from '@/components/overview/popups/MapPopupShell';
import { EventPopupContent, EventPopupFooter } from '@/components/overview/popups/EventPopupContent';
import { DevicePopupContent } from '@/components/overview/popups/DevicePopupContent';
import { PolePopupContent } from '@/components/overview/popups/PolePopupContent';
import { CableSpanPopupContent } from '@/components/overview/popups/CableSpanPopupContent';
import { CasePopupContent } from '@/components/overview/popups/CasePopupContent';

export interface MapCanvasProps {
  selectedId: string | null;
  onMarkerClick: (id: string) => void;
  timeMode?: string;
  basemap?: 'satellite' | 'dark' | 'terrain' | 'streets';
  activeLayers?: Partial<LayerVisibility> & { clusters?: boolean };
  className?: string;
  onMouseMoveCoords?: (coords: { lat: number; lon: number }) => void;
  onZoomChange?: (scale: number) => void;
  zoomInSignal?: number;
  zoomOutSignal?: number;
  centerOffsetX?: number;
  centerOffsetY?: number;
  embedded?: boolean;
  fitEntity?: boolean;
}

export const MapCanvas: React.FC<MapCanvasProps> = ({
  selectedId,
  onMarkerClick,
  timeMode = 'Active now',
  basemap = 'satellite',
  activeLayers = {
    events: true,
    devices: true,
    poles: true,
    cableRoutes: true,
    cctv: true,
    sites: true,
    clusters: true,
  },
  className = '',
  onMouseMoveCoords,
  zoomInSignal,
  zoomOutSignal,
  centerOffsetX,
  centerOffsetY,
  embedded = false,
  fitEntity = false,
}) => {
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredMarker, setHoveredMarker] = useState<any | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredRoute, setHoveredRoute] = useState<{ id: string; type: string; length: string; status: string } | null>(null);
  const [hoverRoutePos, setHoverRoutePos] = useState<{ x: number; y: number } | null>(null);
  const [, setMouseCoords] = useState<{ lat: number; lon: number }>({
    lat: 1.5535,
    lon: 110.3421,
  });
  const {
    activePopup,
    closePopup,
    selectEntity,
    selectedEntity,
    resolvedEntity,
    activePanel,
    flyToSignal,
    toastNotification,
    setToastNotification,
    summaryFilter,
  } = useOverview();

  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [containerSize, setContainerSize] = useState({ width: 1440, height: 900 });

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const mouseStartPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // ResizeObserver for dynamic viewport invalidation (Section 8.7)
  useEffect(() => {
    if (!containerRef.current) return;
    const updateSize = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setContainerSize({
            width: rect.width,
            height: rect.height,
          });
        }
      }
    };

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect && entry.contentRect.width > 0) {
          setContainerSize({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          });
        }
      }
    });
    observer.observe(containerRef.current);
    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
    };
  }, []);

  // Smooth Fly-to with overlay padding (Section 8.6) and cluster expansion
  useEffect(() => {
    let targetCoords: { x: number; y: number } | null = null;

    if (flyToSignal && flyToSignal.coordinates) {
      targetCoords = flyToSignal.coordinates;
    } else if (resolvedEntity && resolvedEntity.coordinates) {
      targetCoords = { x: resolvedEntity.coordinates.x, y: resolvedEntity.coordinates.y };
    } else if (selectedId) {
      const m = mapMarkers.find((mk) => mk.id === selectedId);
      if (m) targetCoords = { x: m.x, y: m.y };
      else {
        const evt = events.find((e) => e.id === selectedId);
        if (evt?.device) {
          const dm = mapMarkers.find((mk) => mk.id === evt.device);
          if (dm) targetCoords = { x: dm.x, y: dm.y };
        }
      }
    }

    if (!targetCoords) return;

    // Check cluster expansion level (Section 5)
    const isNearCluster = mapClusters.some((c) => {
      const dx = c.x - targetCoords!.x;
      const dy = c.y - targetCoords!.y;
      return Math.sqrt(dx * dx + dy * dy) < 45;
    });

    const targetScale = embedded || fitEntity ? 1.35 : (isNearCluster ? 1.8 : 1.45);
    const effCenterX = centerOffsetX ?? (embedded || fitEntity ? 500 : 360);
    const effCenterY = centerOffsetY ?? 350;
    // Mathematically exact transform centering: S * (targetCoords + pan) = effCenter
    const targetX = (effCenterX / targetScale) - targetCoords.x;
    const targetY = (effCenterY / targetScale) - targetCoords.y;
    setPan({ x: targetX, y: targetY });
    setScale(targetScale);
  }, [flyToSignal, resolvedEntity, selectedId, centerOffsetX, centerOffsetY, embedded, fitEntity]);

  // Convert SVG marker coordinates to viewport container pixel coordinates
  const getMarkerScreenCoords = useCallback((svgX: number, svgY: number) => {
    const svg = svgRef.current;
    const container = containerRef.current;
    if (!svg || !container) return null;
    try {
      const pt = svg.createSVGPoint();
      pt.x = svgX;
      pt.y = svgY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const screenPt = pt.matrixTransform(ctm);
      const containerRect = container.getBoundingClientRect();
      return {
        x: screenPt.x - containerRect.left,
        y: screenPt.y - containerRect.top,
      };
    } catch {
      return null;
    }
  }, []);

  const [popupPlacement, setPopupPlacement] = useState<PlacementResult | null>(null);

  // Compute collision-aware popup placement
  useEffect(() => {
    if (!activePopup) {
      setPopupPlacement(null);
      return;
    }

    const insets = {
      top: 16,
      right: activePanel ? 320 : 64,
      bottom: 104,
      left: 16,
    };

    if (activePopup.unlocated || !activePopup.data.coordinates) {
      setPopupPlacement(
        computePopupPlacement({
          marker: { x: -1, y: -1 },
          popupSize: { width: 360, height: 380 },
          containerSize,
          insets,
        })
      );
      return;
    }

    const coords = activePopup.data.coordinates;
    const screen = getMarkerScreenCoords(coords.x, coords.y);
    if (!screen) {
      setPopupPlacement(
        computePopupPlacement({
          marker: { x: containerSize.width / 2, y: containerSize.height / 2 },
          popupSize: { width: 360, height: 380 },
          containerSize,
          insets,
        })
      );
      return;
    }

    setPopupPlacement(
      computePopupPlacement({
        marker: screen,
        popupSize: { width: 360, height: 380 },
        containerSize,
        insets,
      })
    );
  }, [activePopup, pan, scale, containerSize, activePanel, getMarkerScreenCoords]);

  // Auto-dismiss layer toast notification after 3.5 seconds
  useEffect(() => {
    if (!toastNotification) return;
    const timer = setTimeout(() => {
      setToastNotification(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [toastNotification, setToastNotification]);

  // Zoom handlers
  const handleZoomIn = useCallback(() => setScale((s) => Math.min(s + 0.35, 2.8)), []);
  const handleZoomOut = useCallback(() => setScale((s) => Math.max(s - 0.35, 0.85)), []);

  // React to external Zoom In / Zoom Out controls
  useEffect(() => {
    if (zoomInSignal && zoomInSignal > 0) {
      handleZoomIn();
    }
  }, [zoomInSignal, handleZoomIn]);

  useEffect(() => {
    if (zoomOutSignal && zoomOutSignal > 0) {
      handleZoomOut();
    }
  }, [zoomOutSignal, handleZoomOut]);

  // Mouse pan and empty-map click handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only primary click
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    mouseStartPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    // Track mouse coordinates in geographic Kuching space
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const lat = 1.572 - relY * 0.038;
    const lon = 110.315 + relX * 0.055;
    const coords = { lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)) };
    setMouseCoords(coords);
    if (onMouseMoveCoords) onMouseMoveCoords(coords);

    if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    setIsDragging(false);
    // If click didn't drag (< 6px), and target was map canvas/image/rect, close popup
    const dist = Math.hypot(e.clientX - mouseStartPos.current.x, e.clientY - mouseStartPos.current.y);
    if (dist < 6) {
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'svg' ||
        target.tagName === 'rect' ||
        target.tagName === 'image' ||
        target.classList?.contains('tiles-layer')
      ) {
        closePopup();
      }
    }
  };

  // Wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomDelta = e.deltaY > 0 ? -0.15 : 0.15;
    setScale((s) => Math.min(Math.max(s + zoomDelta, 0.85), 2.8));
  };

  // Touch gestures: Pinch-to-zoom and one-finger pan
  const touchStartPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchInitialDistance = useRef<number | null>(null);
  const touchInitialScale = useRef<number>(1);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      setIsDragging(true);
      setDragStart({
        x: t.clientX - pan.x,
        y: t.clientY - pan.y,
      });
      touchStartPos.current = { x: t.clientX, y: t.clientY };
    } else if (e.touches.length === 2) {
      setIsDragging(false);
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      touchInitialDistance.current = dist;
      touchInitialScale.current = scale;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isDragging) {
      const t = e.touches[0];
      setPan({
        x: t.clientX - dragStart.x,
        y: t.clientY - dragStart.y,
      });
    } else if (e.touches.length === 2 && touchInitialDistance.current !== null) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const factor = dist / touchInitialDistance.current;
      const nextScale = Math.min(Math.max(touchInitialScale.current * factor, 0.85), 2.8);
      setScale(nextScale);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 0) {
      setIsDragging(false);
      touchInitialDistance.current = null;
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      setIsDragging(true);
      setDragStart({
        x: t.clientX - pan.x,
        y: t.clientY - pan.y,
      });
      touchInitialDistance.current = null;
    }
  };

  // Dynamic GIS tile grid calculation centered on active focus area
  const tiles = useMemo(() => {
    const list: { tx: number; ty: number; x: number; y: number }[] = [];
    let baseTx = 3303;
    let baseTy = 2030;

    if (selectedId) {
      const m = mapMarkers.find((mk) => mk.id === selectedId);
      if (m) {
        baseTx = Math.round((m.x - 372) / 256) + 3303;
        baseTy = Math.round((m.y - 222) / 256) + 2030;
      }
    }

    // Centered 7x6 tile cluster guaranteed to cover active target under any scale
    const cols = [-3, -2, -1, 0, 1, 2, 3].map((d) => baseTx + d);
    const rows = [-2, -1, 0, 1, 2, 3].map((d) => baseTy + d);

    rows.forEach((ty) => {
      cols.forEach((tx) => {
        const x = (tx - 3303) * 256 + 372;
        const y = (ty - 2030) * 256 + 222;
        list.push({ tx, ty, x, y });
      });
    });
    return list;
  }, [selectedId]);

  const getTileUrl = (tx: number, ty: number, bm: string) => {
    if (bm === 'satellite') {
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/12/${ty}/${tx}`;
    }
    if (bm === 'dark') {
      return `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/12/${ty}/${tx}`;
    }
    return `https://tile.openstreetmap.org/12/${tx}/${ty}.png`;
  };

  const getLabelTileUrl = (tx: number, ty: number, bm: string) => {
    if (bm === 'satellite') {
      return `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/12/${ty}/${tx}`;
    }
    if (bm === 'dark') {
      return `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/12/${ty}/${tx}`;
    }
    return null;
  };

  // Associate map markers with device & incident metadata
  const enrichedMarkers = useMemo(() => {
    return mapMarkers.map((m) => {
      const dev = devices.find((d) => d.id === m.id);
      const isIncidentOffline = m.status === 'offline';
      const isIncidentStale = m.status === 'stale';
      const hasActiveAttentionEvent = m.id === 'DEV_002'; // DEV_002 has high priority monkey near cable event

      return {
        ...m,
        name: dev?.name || m.id,
        type: dev?.type || 'Pole Camera',
        site: dev?.site || 'Kuching Sector',
        serial: dev?.serial || 'SN_TM_' + m.id,
        location: dev?.location || '2.9095, 101.4701',
        lastContact: dev?.lastContact || '20m ago',
        isOffline: isIncidentOffline,
        isStale: isIncidentStale,
        isAttention: hasActiveAttentionEvent,
        isOnline: !isIncidentOffline && !isIncidentStale && !hasActiveAttentionEvent,
        isNewEvent: m.id === 'DEV_002',
      };
    });
  }, []);

  // Check if a cable span route is selected or related to active entity
  const activeSelectedSpanId = useMemo(() => {
    if (resolvedEntity?.relatedSpanId) return resolvedEntity.relatedSpanId;
    if (selectedEntity?.type === 'span') return selectedEntity.id;
    if (!selectedId) return null;
    if (selectedId.startsWith('CBL_SPN_') || selectedId.startsWith('CBL-')) return selectedId;
    if (selectedId === 'EVT_0128' || selectedId === 'DEV_002' || selectedId === 'AST_003' || selectedId === 'DEV_004') {
      return 'CBL_SPN_041';
    }
    return null;
  }, [resolvedEntity, selectedEntity, selectedId]);

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      style={{ touchAction: 'none' }}
      className={`w-full h-full relative overflow-hidden select-none bg-[#08101C] cursor-grab active:cursor-grabbing ${className}`}
    >
      {/* SVG Vector & Tile Map Canvas (Fills area with zero letterbox gaps) */}
      <svg
        ref={svgRef}
        viewBox="0 0 1000 700"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full object-cover select-none"
        role="img"
        aria-label="Falcon GIS Infrastructure Satellite Map"
      >
        <defs>
          {/* Subtle grid pattern for control room feel */}
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke={basemap === 'satellite' || basemap === 'dark' ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.05)'}
              strokeWidth="0.8"
            />
          </pattern>

          {/* Glowing blue filter for fibre routes (CEO_REFERENCE) */}
          <filter id="fibreGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor="#38bdf8" floodOpacity="0.8" />
          </filter>

          {/* Thicker highlight glow for selected cable span */}
          <filter id="selectedSpanGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#00d2ff" floodOpacity="0.95" />
          </filter>

          {/* Soft glow for offline pills */}
          <filter id="offlineGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#ef4444" floodOpacity="0.75" />
          </filter>

          {/* Soft glow for stale pills */}
          <filter id="staleGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#eab308" floodOpacity="0.65" />
          </filter>

          {/* Soft glow for attention pills */}
          <filter id="attentionGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#f59e0b" floodOpacity="0.8" />
          </filter>

          {/* Satellite terrain backdrop simulation gradient */}
          <radialGradient id="satelliteGlow" cx="50%" cy="50%" r="75%">
            <stop offset="0%" stopColor="#1E3A5F" stopOpacity={basemap === 'satellite' ? 0.35 : 0.08} />
            <stop offset="100%" stopColor="#08101C" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* 1. Base Fallback Background (Spanning past all viewports) */}
        <rect x="-2000" y="-2000" width="5000" height="5000" fill={basemap === 'satellite' ? '#070f1a' : basemap === 'dark' ? '#090e17' : '#e2e8f0'} />

        {/* Viewport content group with pan and zoom transform (replaces CSS transform on svg) */}
        <g
          id="map-viewport-transform"
          className="transition-transform duration-300 ease-out"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
            transformOrigin: '500px 350px',
          }}
        >
          {/* 2. Real GIS Tile Imagery Layer (Esri World Imagery / Esri Dark Gray / OSM) */}
          <g className="tiles-layer transition-opacity duration-300">
          {tiles.map(({ tx, ty, x, y }) => (
            <image
              key={`base-${tx}-${ty}-${basemap}`}
              href={getTileUrl(tx, ty, basemap)}
              x={x}
              y={y}
              width="256"
              height="256"
              preserveAspectRatio="none"
              crossOrigin="anonymous"
            />
          ))}
        </g>

        {/* 3. Real Place Names & Boundaries Reference Tile Layer (Esri Reference Labels) */}
        {basemap !== 'streets' && basemap !== 'terrain' && (
          <g className="labels-layer transition-opacity duration-300 pointer-events-none opacity-90">
            {tiles.map(({ tx, ty, x, y }) => {
              const labelUrl = getLabelTileUrl(tx, ty, basemap);
              if (!labelUrl) return null;
              return (
                <image
                  key={`label-${tx}-${ty}-${basemap}`}
                  href={labelUrl}
                  x={x}
                  y={y}
                  width="256"
                  height="256"
                  preserveAspectRatio="none"
                  crossOrigin="anonymous"
                />
              );
            })}
          </g>
        )}

        {/* Geographic Labels & Highway Badges (Figma visual parity) */}
        <g className="geo-labels pointer-events-none select-none">
          {/* AH150 Highway Shield */}
          <g transform="translate(182, 228)">
            <rect x="0" y="0" width="46" height="20" rx="4" fill="#1e40af" stroke="#60a5fa" strokeWidth="1" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.5))" />
            <text x="23" y="14" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold" fontFamily="sans-serif">AH150</text>
          </g>

          {/* Pending */}
          <text x="55" y="390" fill="#cbd5e1" fontSize="13" fontWeight="600" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.8))">Pending</text>

          {/* Kuching International Airport */}
          <g transform="translate(65, 540)" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.8))">
            <path d="M12 2L10 8L4 10L4 12L10 11L10 16L8 18L8 20L12 19L16 20L16 18L14 16L14 11L20 12L20 10L14 8L12 2Z" fill="#e2e8f0" transform="translate(0, 0) scale(0.8)" />
            <text x="24" y="10" fill="#f1f5f9" fontSize="11" fontWeight="600">Kuching</text>
            <text x="24" y="22" fill="#cbd5e1" fontSize="10" fontWeight="500">International Airport</text>
          </g>

          {/* Satok */}
          <text x="230" y="670" fill="#f8fafc" fontSize="15" fontWeight="600" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.8))">Satok</text>

          {/* Kuching (Primary City Label) */}
          <text x="318" y="495" fill="#ffffff" fontSize="23" fontWeight="700" letterSpacing="0.5px" filter="drop-shadow(0 3px 6px rgba(0,0,0,0.9))">Kuching</text>

          {/* Sungai Sarawak (Waterway Label) */}
          <text x="540" y="350" fill="#93c5fd" fontSize="13" fontWeight="500" fontStyle="italic" opacity="0.85" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.8))">Sungai Sarawak</text>

          {/* Telaga Air */}
          <text x="615" y="165" fill="#f1f5f9" fontSize="14" fontWeight="600" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.8))">Telaga Air</text>

          {/* Batu Lintang */}
          <text x="595" y="630" fill="#f1f5f9" fontSize="14" fontWeight="600" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.8))">Batu Lintang</text>

          {/* Samarahan */}
          <text x="765" y="700" fill="#f1f5f9" fontSize="14" fontWeight="600" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.8))">Samarahan</text>
        </g>

        {/* Cable Routes: Blue network (Trunk solid 3px bright blue with soft glow, Branch dashed 2px) */}
        {activeLayers.cableRoutes &&
          mapRoutes.map((route, i) => {
            const isTrunk = i === 1 || i === 3 || i === 4 || i === 6 || i === 8 || i === 9; // Core trunk backbone
            const isSpanSelected = (activeSelectedSpanId === 'CBL_SPN_041' && i === 0) || (selectedId && selectedId.includes(String(i + 1)));
            const routeId = `CBL-KCH-${String(i + 1).padStart(2, '0')}`;
            const isHovered = hoveredRoute?.id === routeId;
            const hasHoveredOther = Boolean(hoveredRoute && hoveredRoute.id !== routeId);

            // Downstream of offline device
            const isDownstreamOffline = (selectedId === 'DEV_004' && i === 9) || (selectedId === 'DEV_011' && i === 1);
            // Stale device segment shimmer
            const isStaleSegment = (selectedId === 'DEV_003' && i === 4) || (selectedId === 'DEV_008' && i === 2);
            // Airport & Satok spur (amber dashed cable span matching Figma)
            const isAirportSpur = i === 11 || i === 12;

            let strokeColor = isAirportSpur ? '#f59e0b' : '#38bdf8';
            let strokeWidth = isTrunk ? '3' : '2';
            let strokeDash = isAirportSpur ? '5 4' : isTrunk ? 'none' : '6 4';

            if (isDownstreamOffline) {
              strokeColor = '#e33f50';
              strokeDash = '4 4';
            } else if (isStaleSegment) {
              strokeColor = '#f59e0b';
            } else if (isSpanSelected || isHovered) {
              strokeColor = '#00d2ff';
              strokeWidth = '4.5';
            }

            return (
              <g
                key={i}
                className="cursor-pointer transition-opacity duration-150"
                style={{ opacity: hasHoveredOther ? 0.55 : 1 }}
                onClick={() => {
                  if (onMarkerClick) onMarkerClick(routeId);
                }}
                onMouseEnter={(e) => {
                  const rect = containerRef.current?.getBoundingClientRect();
                  if (rect) {
                    setHoveredRoute({
                      id: routeId,
                      type: isTrunk ? 'Fibre Primary Trunk (24-Core SM)' : 'Fibre Feeder Branch Span',
                      length: `${(2.4 + (i * 0.8) % 3.6).toFixed(1)} km`,
                      status: isDownstreamOffline ? 'Fault • Signal Interrupted' : isStaleSegment ? 'Degraded • Delayed Telemetry' : 'Normal (99.98% SLA)',
                    });
                    setHoverRoutePos({
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }
                }}
                onMouseMove={(e) => {
                  const rect = containerRef.current?.getBoundingClientRect();
                  if (rect) {
                    setHoverRoutePos({
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }
                }}
                onMouseLeave={() => setHoveredRoute(null)}
              >
                {/* Soft outer glow underlay */}
                <polyline
                  points={route.map((p) => p.join(',')).join(' ')}
                  fill="none"
                  stroke={isDownstreamOffline ? '#e33f50' : isSpanSelected || isHovered ? '#00d2ff' : isAirportSpur ? '#f59e0b' : '#38bdf8'}
                  strokeWidth={isSpanSelected || isHovered ? '10' : '6'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={isSpanSelected || isHovered ? 0.85 : 0.35}
                  filter={isSpanSelected || isHovered ? 'url(#selectedSpanGlow)' : 'url(#fibreGlow)'}
                />

                {/* Main route path line */}
                <polyline
                  points={route.map((p) => p.join(',')).join(' ')}
                  fill="none"
                  stroke={isSpanSelected ? '#ffffff' : strokeColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={strokeDash}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={timeMode === 'History' ? 0.5 : 0.95}
                />

                {/* Ambient Telemetry Flow (Blue/Amber dashes marching along line, capped at 30 fps) */}
                {timeMode !== 'History' && !isDownstreamOffline && (
                  <polyline
                    points={route.map((p) => p.join(',')).join(' ')}
                    fill="none"
                    stroke={isAirportSpur ? '#fde68a' : '#93c5fd'}
                    strokeWidth={isHovered ? '2.5' : '1.5'}
                    strokeDasharray="6 6"
                    className="data-flow-active pointer-events-none"
                    opacity={isHovered ? 1 : 0.75}
                  />
                )}

                {/* Wide invisible hit target for comfortable hover */}
                <polyline
                  points={route.map((p) => p.join(',')).join(' ')}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="20"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

        {/* Circular network junction markers (22x22 halo, 20px body) */}
        {activeLayers.cableRoutes && [
          [365, 190], [345, 225], [312, 292], [295, 355], [238, 388], [272, 455],
          [442, 462], [578, 358], [742, 442], [652, 572], [615, 610], [422, 552], [178, 482]
        ].map(([nx, ny], idx) => (
          <g key={`junction-node-${idx}`} transform={`translate(${nx}, ${ny})`} className="pointer-events-none">
            <circle r="11" fill="rgba(16, 185, 129, 0.25)" />
            <circle r="8" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
          </g>
        ))}

        {/* Amber warning triangles for network warnings (vegetation / cable sag) */}
        {activeLayers.events && [
          [392, 279], [492, 183], [597, 492]
        ].map(([wx, wy], idx) => {
          const evtId = idx === 0 ? 'EVT-0010' : idx === 1 ? 'EVT-0128' : 'EVT-0004';
          const isEvtSelected = selectedEntity?.type === 'event' && selectedEntity.id === evtId;
          return (
            <g
              key={`hazard-warn-${idx}`}
              transform={`translate(${wx}, ${wy})`}
              className="cursor-pointer transition-transform hover:scale-125"
              onClick={(e) => {
                e.stopPropagation();
                selectEntity('event', evtId, { fly: true, source: 'map' });
              }}
            >
              {isEvtSelected && (
                <circle r="16" fill="none" stroke="#00d2ff" strokeWidth="2" className="animate-pulse" />
              )}
              <circle r="11" fill="rgba(245, 158, 11, 0.25)" />
              <polygon points="0,-7 7,5 -7,5" fill="#f59e0b" stroke="#ffffff" strokeWidth="0.8" />
              <text y="3.5" textAnchor="middle" fill="#000000" fontSize="7.5" fontWeight="bold">!</text>
            </g>
          );
        })}

        {/* 42 Utility Poles (Small white dots with dark outline) */}
        {activeLayers.poles &&
          mapPoles.map(([px, py], idx) => {
            const poleId = `AST-${String(idx + 1).padStart(3, '0')}`;
            const isPoleSelected =
              selectedEntity?.type === 'pole' &&
              (selectedEntity.id === poleId || selectedEntity.rawId === `AST_${String(idx + 1).padStart(3, '0')}`);
            return (
              <g
                key={idx}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  selectEntity('pole', poleId, { fly: true, source: 'map' });
                }}
              >
                {isPoleSelected && (
                  <circle cx={px} cy={py} r="8" fill="none" stroke="#00d2ff" strokeWidth="2" className="animate-pulse" />
                )}
                <circle cx={px} cy={py} r="2.5" fill="#FFFFFF" stroke="#0f172a" strokeWidth="0.8" opacity="0.95" />
              </g>
            );
          })}

        {/* 6 CCTV Surveillance Cameras (Dark navy body with thin blue ring and video icon) */}
        {activeLayers.cctv &&
          mapCameras.map((cam) => {
            const isCamSelected =
              selectedEntity &&
              (selectedEntity.id === cam.id || selectedEntity.rawId === cam.id || formatId(selectedEntity.id) === formatId(cam.id));
            return (
              <g
                key={cam.id}
                transform={`translate(${cam.x}, ${cam.y})`}
                className="cursor-pointer transition-transform hover:scale-125"
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkerClick(cam.id);
                  selectEntity('device', cam.id, { fly: true, source: 'map' });
                }}
              >
                <title>{cam.name}</title>
                {isCamSelected && (
                  <circle r="15" fill="none" stroke="#00d2ff" strokeWidth="2" className="animate-pulse" />
                )}
                <circle r="11" fill="rgba(56, 189, 248, 0.25)" />
                <circle r="8.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.2" />
                <path
                  d="M -3.5 -2.5 L 1.5 -2.5 L 1.5 2.5 L -3.5 2.5 Z M 1.5 -1 L 4 -2.5 L 4 2.5 L 1.5 1 Z"
                  fill="#ffffff"
                />
              </g>
            );
          })}

        {/* Clustered Event Badges at low zoom */}
        {activeLayers.events &&
          mapClusters.map((c) => {
            const badgeColor =
              c.severity === 'high' ? '#e33f50' : c.severity === 'medium' ? '#f59e0b' : '#1850a0';

            return (
              <g
                key={c.id}
                transform={`translate(${c.x}, ${c.y})`}
                className="cursor-pointer transition-transform hover:scale-115"
                onClick={() => {
                  handleZoomIn();
                  setPan({ x: (360 - c.x) * 0.5, y: (350 - c.y) * 0.5 });
                }}
              >
                <circle
                  r="13"
                  fill={badgeColor}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  filter="drop-shadow(0px 3px 6px rgba(0,0,0,0.6))"
                />
                <text
                  y="4"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="11"
                  fontWeight="bold"
                  fontFamily="sans-serif"
                >
                  {c.count}
                </text>
              </g>
            );
          })}

        {/* Devices & Markers (Figma Section 4.10: 81x26 pill for incident devices & DEV-002 warning) */}
        {activeLayers.devices &&
          enrichedMarkers.map((m) => {
            const isSelected =
              selectedId === m.id ||
              (selectedEntity &&
                (selectedEntity.rawId === m.id ||
                  selectedEntity.id === formatId(m.id) ||
                  (resolvedEntity?.device &&
                    (resolvedEntity.device.id === m.id || formatId(resolvedEntity.device.id) === formatId(m.id))))) ||
              (selectedId === 'EVT_0128' && m.id === 'DEV_002');

            // Incident devices & warning DEV-002 render as pills
            if (m.isOffline || m.isStale || m.id === 'DEV_002') {
              const pillWidth = 84;
              const pillHeight = 26;
              const isOffline = m.isOffline;
              const isWarning = m.id === 'DEV_002';
              const isDimmed = summaryFilter === 'events' && m.id !== 'DEV_002';

              return (
                <g
                  key={m.id}
                  transform={`translate(${m.x}, ${m.y})`}
                  opacity={isDimmed ? 0.25 : 1}
                  className="cursor-pointer transition-all duration-150 hover:scale-110 select-none"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMarkerClick(m.id);
                    selectEntity('device', m.id, { fly: true, source: 'map' });
                  }}
                  onMouseEnter={(e) => {
                    const rect = containerRef.current?.getBoundingClientRect();
                    if (rect) {
                      setHoveredMarker(m);
                      setHoverPos({
                        x: e.clientX - rect.left,
                        y: e.clientY - rect.top,
                      });
                    }
                  }}
                  onMouseLeave={() => setHoveredMarker(null)}
                >
                  {/* Selection pulse ring */}
                  {isSelected && (
                    <rect
                      x={-(pillWidth / 2) - 3}
                      y={-(pillHeight / 2) - 3}
                      width={pillWidth + 6}
                      height={pillHeight + 6}
                      rx="16"
                      fill="none"
                      stroke="#00d2ff"
                      strokeWidth="2"
                      className="animate-pulse"
                    />
                  )}

                  {/* Dark translucent background pill matching Figma */}
                  <rect
                    x={-(pillWidth / 2)}
                    y={-(pillHeight / 2)}
                    width={pillWidth}
                    height={pillHeight}
                    rx="13"
                    fill="rgba(20, 27, 35, 0.90)"
                    stroke={isOffline ? 'rgba(247, 128, 139, 0.6)' : isWarning ? 'rgba(245, 158, 11, 0.6)' : 'rgba(203, 208, 216, 0.4)'}
                    strokeWidth="1"
                    filter={isOffline ? 'url(#offlineGlow)' : isWarning ? 'url(#attentionGlow)' : undefined}
                  />

                  {/* Status Circle or Warning Triangle inset 2px on left */}
                  <g transform={`translate(${-(pillWidth / 2) + 12}, 0)`}>
                    {isWarning ? (
                      <>
                        <polygon points="0,-7 7,5 -7,5" fill="#f59e0b" stroke="#ffffff" strokeWidth="0.8" />
                        <text y="3.5" textAnchor="middle" fill="#000000" fontSize="7.5" fontWeight="bold">!</text>
                      </>
                    ) : (
                      <>
                        <circle
                          r="9"
                          fill={isOffline ? '#e33f50' : '#a5acb8'}
                          stroke={isOffline ? '#f7808b' : '#cbd0d8'}
                          strokeWidth="0.8"
                        />
                        <text
                          y="3.5"
                          textAnchor="middle"
                          fill={isOffline ? '#ffffff' : '#424a57'}
                          fontSize="11"
                          fontWeight="bold"
                          fontFamily="sans-serif"
                        >
                          !
                        </text>
                      </>
                    )}
                  </g>

                  {/* Device ID text in white 12px semibold */}
                  <text
                    x={-(pillWidth / 2) + 26}
                    y="4"
                    fill="#FFFFFF"
                    fontSize="12"
                    fontWeight="600"
                    fontFamily="sans-serif"
                    letterSpacing="0.2px"
                  >
                    {formatId(m.id)}
                  </text>
                </g>
              );
            }

            // Staging Teluk Panglima Garang parity: DEV_001 at Jalan Manggis has attention events & co-located cases
            if (m.id === 'DEV_001') {
              const isDev001Selected =
                isSelected ||
                (selectedEntity &&
                  (selectedEntity.id.startsWith('EVT') ||
                    selectedEntity.id.startsWith('CAS') ||
                    selectedEntity.id === 'DEV-001'));

              return (
                <g
                  key={m.id}
                  transform={`translate(${m.x}, ${m.y})`}
                  className="cursor-pointer transition-all duration-150 hover:scale-115"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMarkerClick('EVT-0394');
                    selectEntity('event', 'EVT-0394', { fly: true, source: 'map' });
                  }}
                  onMouseEnter={(e) => {
                    const rect = containerRef.current?.getBoundingClientRect();
                    if (rect) {
                      setHoveredMarker(m);
                      setHoverPos({
                        x: e.clientX - rect.left,
                        y: e.clientY - rect.top,
                      });
                    }
                  }}
                  onMouseLeave={() => setHoveredMarker(null)}
                >
                  {/* Selection range circle & glowing cyan pulse ring */}
                  {isDev001Selected && (
                    <>
                      <circle
                        r="48"
                        fill="rgba(0, 210, 255, 0.08)"
                        stroke="rgba(0, 210, 255, 0.35)"
                        strokeDasharray="4 4"
                      />
                      <circle
                        r="20"
                        fill="none"
                        stroke="#00d2ff"
                        strokeWidth="2.5"
                        className="animate-pulse"
                      />
                    </>
                  )}

                  {/* Outer blue circular marker with exclamation mark */}
                  <circle
                    r="13"
                    fill="#2563eb"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    filter="drop-shadow(0px 3px 6px rgba(0,0,0,0.6))"
                  />
                  <text
                    y="4.5"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="13"
                    fontWeight="bold"
                    fontFamily="sans-serif"
                  >
                    !
                  </text>

                  {/* Badge 'C' on top-right for co-located cases */}
                  <g transform="translate(10, -9)">
                    <circle
                      r="6"
                      fill="#9333ea"
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                    <text
                      y="2.5"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="7.5"
                      fontWeight="bold"
                      fontFamily="sans-serif"
                    >
                      C
                    </text>
                  </g>

                  {/* Marker label: Jalan Manggis */}
                  <text
                    x="18"
                    y="4"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="sans-serif"
                    filter="drop-shadow(0px 1px 3px rgba(0,0,0,0.9))"
                  >
                    Jalan Manggis
                  </text>
                </g>
              );
            }

            // Online devices: 22x22 halo with green body and white ring (Section 4.10)
            const isOnlineDimmed = summaryFilter === 'attention' || summaryFilter === 'events';
            return (
              <g
                key={m.id}
                transform={`translate(${m.x}, ${m.y})`}
                opacity={isOnlineDimmed ? 0.2 : 1}
                className="cursor-pointer transition-all duration-150 hover:scale-130"
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkerClick(m.id);
                  selectEntity('device', m.id, { fly: true, source: 'map' });
                }}
                onMouseEnter={(e) => {
                  const rect = containerRef.current?.getBoundingClientRect();
                  if (rect) {
                    setHoveredMarker(m);
                    setHoverPos({
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }
                }}
                onMouseLeave={() => setHoveredMarker(null)}
              >
                {isSelected && (
                  <circle
                    r="14"
                    fill="none"
                    stroke="#00d2ff"
                    strokeWidth="2"
                    className="animate-pulse"
                  />
                )}
                {/* 22px Halo */}
                <circle
                  r="11"
                  fill="rgba(16, 185, 129, 0.25)"
                />
                {/* 20px / 10px body */}
                <circle
                  r="5"
                  fill="#10b981"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                  filter="drop-shadow(0px 1px 3px rgba(0,0,0,0.6))"
                />
              </g>
            );
          })}
        </g>
      </svg>

      {/* Lightweight Hover Card Preview (Section 7.2.6: hover preview on map markers) */}
      {hoveredMarker && hoverPos && (
        <div
          style={{
            left: `${Math.min(hoverPos.x + 14, (containerSize.width || 1200) - 260)}px`,
            top: `${Math.min(hoverPos.y - 45, (containerSize.height || 700) - 150)}px`,
          }}
          className="absolute z-40 w-60 rounded-lg border border-border bg-popover p-2.5 text-foreground shadow-2xl pointer-events-none animate-in fade-in-50 duration-150 select-none"
        >
          <div className="flex items-center justify-between border-b border-border/60 pb-1 mb-1.5">
            <span className="font-mono text-xs font-bold text-primary">{hoveredMarker.id}</span>
            <span
              className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded uppercase font-mono ${
                hoveredMarker.status === 'online'
                  ? 'bg-status-online/20 text-status-online'
                  : hoveredMarker.status === 'offline'
                  ? 'bg-status-offline/20 text-status-offline'
                  : 'bg-status-stale/20 text-status-stale'
              }`}
            >
              {hoveredMarker.status}
            </span>
          </div>

          <div className="space-y-1 text-xs font-sans">
            <div className="flex justify-between text-muted-foreground text-[11px]">
              <span>Name:</span>
              <span className="font-medium text-foreground truncate max-w-[130px]">{hoveredMarker.name}</span>
            </div>
            <div className="flex justify-between text-muted-foreground text-[11px]">
              <span>Type:</span>
              <span className="font-medium text-foreground">{hoveredMarker.type}</span>
            </div>
            <div className="flex justify-between text-muted-foreground text-[11px]">
              <span>Location:</span>
              <span className="font-medium text-foreground truncate max-w-[130px]">{hoveredMarker.site}</span>
            </div>
            <div className="flex justify-between text-muted-foreground text-[11px]">
              <span>Last seen:</span>
              <span className="font-mono text-[10.5px] text-foreground">{hoveredMarker.lastContact}</span>
            </div>
          </div>
        </div>
      )}

      {/* Cable Route Hover Tooltip (Enterprise Polish) */}
      {hoveredRoute && hoverRoutePos && (
        <div
          style={{
            left: `${Math.min(hoverRoutePos.x + 16, (containerSize.width || 1200) - 280)}px`,
            top: `${Math.min(hoverRoutePos.y - 30, (containerSize.height || 700) - 120)}px`,
          }}
          className="absolute z-40 w-64 rounded-lg border border-border bg-popover p-3 text-foreground shadow-2xl pointer-events-none animate-in fade-in-50 duration-150 select-none"
        >
          <div className="flex items-center justify-between border-b border-border pb-1.5 mb-2">
            <span className="font-mono text-xs font-bold text-sky-400">{hoveredRoute.id}</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono">
              ACTIVE
            </span>
          </div>
          <div className="space-y-1 text-xs">
            <div className="text-[11px] text-foreground/90 font-medium">{hoveredRoute.type}</div>
            <div className="flex justify-between text-muted-foreground text-[11px] pt-1">
              <span>Length:</span>
              <span className="font-mono text-foreground font-medium">{hoveredRoute.length}</span>
            </div>
            <div className="text-[10.5px] text-emerald-400 pt-0.5 flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{hoveredRoute.status}</span>
            </div>
          </div>
        </div>
      )}

      {/* Anchored Floating Collision-Aware Popup (Section 5 & 6) */}
      {activePopup && popupPlacement && (
        <MapPopupShell
          side={popupPlacement.side}
          tailOffset={popupPlacement.tailOffset}
          typeChip={activePopup.type.toUpperCase()}
          typeColor={
            activePopup.type === 'event'
              ? 'purple'
              : activePopup.type === 'device'
              ? 'blue'
              : activePopup.type === 'pole'
              ? 'emerald'
              : activePopup.type === 'case'
              ? 'purple'
              : 'amber'
          }
          id={activePopup.id}
          unlocated={activePopup.unlocated}
          onClose={closePopup}
          style={{
            left: `${popupPlacement.x}px`,
            top: `${popupPlacement.y}px`,
          }}
          badge={
            activePopup.type === 'event' && activePopup.data.event?.priority ? (
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                  activePopup.data.event.priority.toLowerCase() === 'low'
                    ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                    : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                }`}
              >
                {activePopup.data.event.priority} priority
              </span>
            ) : activePopup.type === 'device' ? (
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                  activePopup.data.deviceStatus === 'offline'
                    ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                    : activePopup.data.deviceStatus === 'stale'
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                    : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                }`}
              >
                {activePopup.data.deviceStatus || 'Online'}
              </span>
            ) : activePopup.type === 'pole' ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase">
                Active
              </span>
            ) : activePopup.type === 'span' ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30 uppercase">
                Active
              </span>
            ) : activePopup.type === 'case' ? (
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                  (activePopup.data.caseItem?.status || activePopup.data.status) === 'In progress'
                    ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30'
                    : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                }`}
              >
                {activePopup.data.caseItem?.status || activePopup.data.status || 'Open'}
              </span>
            ) : null
          }
          footerActions={
            activePopup.type === 'event' ? (
              <EventPopupFooter entity={activePopup.data} onClose={closePopup} />
            ) : undefined
          }
        >
          {activePopup.type === 'event' && (
            <EventPopupContent entity={activePopup.data} onClose={closePopup} />
          )}
          {activePopup.type === 'device' && (
            <DevicePopupContent entity={activePopup.data} onClose={closePopup} />
          )}
          {activePopup.type === 'pole' && (
            <PolePopupContent entity={activePopup.data} onClose={closePopup} />
          )}
          {activePopup.type === 'span' && (
            <CableSpanPopupContent entity={activePopup.data} onClose={closePopup} />
          )}
          {activePopup.type === 'case' && (
            <CasePopupContent entity={activePopup.data} onClose={closePopup} />
          )}
        </MapPopupShell>
      )}

      {/* Layer Auto-On Toast Notification */}
      {toastNotification && (
        <div className="absolute top-6 left-6 z-50 bg-popover border border-primary/40 text-foreground px-4 py-2.5 rounded-lg shadow-2xl text-xs font-medium flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200 pointer-events-none">
          <span className="size-2 rounded-full bg-primary animate-pulse" />
          <span>{toastNotification}</span>
        </div>
      )}
    </div>
  );
};

export default MapCanvas;
