import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TILE_ERROR_CONFIG } from '@/components/map/mapConfig';
import { OverviewGisMap } from '@/components/overview/OverviewGisMap';
import { OverviewMapPopup } from '@/components/overview/popups/OverviewMapPopup';
import { MapLegendOverlays } from '@/components/overview/MapLegendOverlays';
import { TimeBar } from '@/components/overview/TimeBar';
import { FloatingIconStack } from '@/components/overview/FloatingIconStack';
import { MapLayersToolbar } from '@/components/overview/MapLayersToolbar';
import { NetworkSummaryRow } from '@/components/overview/NetworkSummaryRow';
import { OVERVIEW_Z_INDEX } from '@/components/overview/overviewLayers';
import { useOverview } from '@/contexts/OverviewContext';
import { useUiMode } from '@/hooks/useUiMode';
import { useMapInfo } from '@/features/mapInfo/hooks';
import { MapInfoPanel } from '@/features/mapInfo/MapInfoPanel';
import { MapInfoPopup } from '@/features/mapInfo/MapInfoPopup';
import type { MapBounds, MapInfoKey, MapInfoPick } from '@/features/mapInfo/types';
import { opensOwnPage, useOverviewEvents } from '@/components/overview/useOverviewEvents';
import { buildOverviewMarkers } from '@/data/overviewMarkers';
import { stagingDevices, stagingRollers } from '@/data/overviewStagingFixtures';
import type { EntityType } from '@/lib/selection';

export default function Overview() {
  const {
    selectedEntity,
    selectEntity,
    activePopup,
    closePopup,
    activePanel,
    flyToSignal,
    stagingMapLayers,
    toggleStagingLayer,
    setAssetSubLayer,
    setCableSubLayer,
    mapInfoLayer,
    setMapInfoLayer,
    mapStyle,
    setMapStyle,
    toastNotification,
    setToastNotification,
    timeMode,
    setTimeMode,
    historyRange,
    setHistoryRange,
  } = useOverview();

  const [anchorScreenPos, setAnchorScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [mapContainerSize, setMapContainerSize] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 700,
  });

  // Lock document scroll while on Overview so viewport stays strictly 100dvh (Section 1.1)
  useEffect(() => {
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, []);

  // Auto-dismiss layer toast notification
  useEffect(() => {
    if (!toastNotification) return;
    const timer = setTimeout(() => setToastNotification(null), 3500);
    return () => clearTimeout(timer);
  }, [toastNotification, setToastNotification]);

  // Handle selecting an item from URL deep link or return-to-map session state
  const handleSelectItem = useCallback(
    (id: string | null) => {
      if (!id) {
        selectEntity('device', null);
        return;
      }
      let type: EntityType = 'device';
      const upper = id.toUpperCase();
      if (upper.startsWith('EVT')) type = 'event';
      else if (upper.startsWith('TPG_')) type = 'asset';
      else if (upper.startsWith('AST') || upper.startsWith('POL')) type = 'pole';
      else if (/^(CBL|SEG|FCBL|FDCBL|JNT)/.test(upper)) type = 'span';
      else if (upper.startsWith('CAS')) type = 'case';
      selectEntity(type, id, { fly: true, source: 'url' });
    },
    [selectEntity]
  );

  const [searchParams] = useSearchParams();

  useEffect(() => {
    const selectedParam = searchParams.get('selected');
    if (selectedParam) {
      handleSelectItem(selectedParam);
    } else {
      const returnToMap = sessionStorage.getItem('falcon_return_to_map');
      if (returnToMap) {
        try {
          const parsed = JSON.parse(returnToMap);
          if (parsed.entityId) {
            handleSelectItem(parsed.entityId);
          }
        } catch {
          // ignore
        }
        sessionStorage.removeItem('falcon_return_to_map');
      }
    }
  }, [searchParams, handleSelectItem]);

  // Stable callbacks passed to memoized OverviewGisMap so map never re-renders unnecessarily
  const handleMapSelectEntity = useCallback(
    (type: EntityType, id: string, source: 'map') => {
      selectEntity(type, id, { fly: false, source });
    },
    [selectEntity]
  );

  // Map information layers: the picked day and place, and what the panel needs to know of the map.
  const [infoDay, setInfoDay] = useState(0);
  const [infoPick, setInfoPick] = useState<MapInfoPick | null>(null);
  const [fitTo, setFitTo] = useState<MapBounds | null>(null);
  const [mapView, setMapView] = useState<{ bounds: MapBounds; zoom: number } | null>(null);
  const [tilesFailed, setTilesFailed] = useState(false);
  const info = useMapInfo(mapInfoLayer, infoDay);
  // One popup at a time: a record wins over a place of the information layer.
  const shownPick = activePopup || infoPick?.layer !== mapInfoLayer ? null : infoPick;

  const handleInfoLayerChange = useCallback(
    (layer: MapInfoKey | null) => {
      setMapInfoLayer(layer);
      setInfoPick(null);
      setTilesFailed(false);
      tileErrorsRef.current = [];
    },
    [setMapInfoLayer]
  );
  const handlePickInfo = useCallback(
    (pick: MapInfoPick) => {
      closePopup();
      setInfoPick(pick);
    },
    [closePopup]
  );
  const closeInfoPopup = useCallback(() => setInfoPick(null), []);
  // One missing tile is normal. Several in a short time mean the source does not answer.
  const tileErrorsRef = useRef<number[]>([]);
  const handleInfoError = useCallback(() => {
    const now = Date.now();
    tileErrorsRef.current = [...tileErrorsRef.current.filter((time) => now - time < TILE_ERROR_CONFIG.windowMs), now];
    if (tileErrorsRef.current.length >= TILE_ERROR_CONFIG.thresholdCount) setTilesFailed(true);
  }, []);
  const handleBoundsChange = useCallback((bounds: MapBounds, zoom: number) => setMapView({ bounds, zoom }), []);
  const retryInfo = () => {
    setTilesFailed(false);
    tileErrorsRef.current = [];
    info.retry();
  };

  const handleEmptyMapClick = useCallback(() => {
    closePopup();
    setInfoPick(null);
  }, [closePopup]);

  const popupCoordinates = useMemo(() => {
    if (shownPick) return { lat: shownPick.lat, lng: shownPick.lng };
    if (!activePopup?.data?.coordinates) return null;
    return {
      lat: activePopup.data.coordinates.lat,
      lng: activePopup.data.coordinates.lng,
    };
  }, [shownPick, activePopup?.data?.coordinates?.lat, activePopup?.data?.coordinates?.lng]);

  const navigate = useNavigate();
  const events = useOverviewEvents();
  const { isTablet, orientation, viewportWidth } = useUiMode();
  const markers = useMemo(() => buildOverviewMarkers({ events, devices: stagingDevices, rollers: stagingRollers, opensPage: opensOwnPage }), [events]);
  const openEvent = useCallback((routeId: string) => navigate(`/events/${routeId}`), [navigate]);

  return (
    <div
      className="w-full h-full min-h-0 flex flex-col relative overflow-hidden select-none font-sans bg-background text-foreground transition-colors"
      data-testid="overview-page-root"
    >
      {/* 1. Network Summary Row (Stats Bar) */}
      <h1 className="sr-only">Overview</h1>
      <NetworkSummaryRow eventsCount={timeMode === 'History' && !historyRange ? null : events.length} />

      {/* 2. Map Workspace (fills exact remaining viewport height between stats bar and bottom bar) */}
      <div className="flex-1 min-h-0 w-full relative overflow-hidden">
        {/* 2a. Full-bleed GIS Map Engine (zIndex: 0) */}
        <div style={{ zIndex: OVERVIEW_Z_INDEX.map }} className="absolute inset-0 w-full h-full">
          <OverviewGisMap
            stagingMapLayers={stagingMapLayers}
            mapStyle={mapStyle}
            markers={markers}
            selectedEntity={selectedEntity}
            activePanel={activePanel}
            popupCoordinates={popupCoordinates}
            flyToSignal={flyToSignal}
            popupAtBottom={(isTablet && orientation === 'portrait') || viewportWidth < 640}
            onSelectEntity={handleMapSelectEntity}
            onEmptyMapClick={handleEmptyMapClick}
            onAnchorScreenPosChange={setAnchorScreenPos}
            onContainerSizeChange={setMapContainerSize}
            onOpenEvent={openEvent}
            fitTo={fitTo}
            info={info.view}
            infoSelectedId={shownPick?.id ?? null}
            onPickInfo={handlePickInfo}
            onInfoError={handleInfoError}
            onBoundsChange={handleBoundsChange}
          />
        </div>

        {/* 2b. Map information panel and Camera activity legend, above the toolbar (zIndex: 20) */}
        <div style={{ zIndex: OVERVIEW_Z_INDEX.toolbarAndLegend }} className="pointer-events-none absolute bottom-20 left-3 top-3 flex max-w-[calc(100%-7.5rem)] flex-col items-start gap-2">
          {mapInfoLayer && (
            <MapInfoPanel
              key={mapInfoLayer}
              layer={mapInfoLayer}
              info={info}
              failed={info.status === 'error' || tilesFailed}
              dayIndex={infoDay}
              onDayChange={setInfoDay}
              view={mapView}
              onImagery={mapStyle === 'satellite'}
              onMoveTo={(bounds) => setFitTo([...bounds])}
              onRetry={retryInfo}
              onClose={() => handleInfoLayerChange(null)}
            />
          )}
          <MapLegendOverlays showCameraActivityLegend={stagingMapLayers.cameraActivity} />
        </div>

        {/* A cable has no marker of its own, so a ring shows where its popup points. */}
        {activePopup?.type === 'span' && anchorScreenPos && (
          <span
            style={{ zIndex: OVERVIEW_Z_INDEX.markers, left: anchorScreenPos.x, top: anchorScreenPos.y }}
            className="pointer-events-none absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-primary"
            aria-hidden="true"
          />
        )}

        {/* 2c. Unified Anchored MapPopup (zIndex: 30) */}
        <OverviewMapPopup
          activePopup={activePopup}
          anchorScreenPos={anchorScreenPos}
          containerSize={mapContainerSize}
          activePanel={activePanel}
          onClose={closePopup}
        />
        {shownPick && <MapInfoPopup pick={shownPick} info={info} dayIndex={infoDay} anchorScreenPos={anchorScreenPos} containerSize={mapContainerSize} panelOpen={Boolean(activePanel)} onClose={closeInfoPopup} />}

        {/* 2d. Right-side Floating Panels & Icons (zIndex: 40, clear of zoom controls & bottom bar) */}
        <div
          style={{ zIndex: OVERVIEW_Z_INDEX.rightPanelsAndFloatingIcons }}
          className="absolute top-3 right-14 bottom-12 pointer-events-none flex flex-col items-end max-h-[calc(100%-60px)]"
        >
          <FloatingIconStack events={events} />
        </div>

        {/* 2e. Bottom-Left Toolbar & Map Controls (ALWAYS visible in all states, zIndex: 20) */}
        <div
          style={{ zIndex: OVERVIEW_Z_INDEX.toolbarAndLegend }}
          className="absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] pointer-events-none"
        >
          <MapLayersToolbar
            stagingMapLayers={stagingMapLayers}
            onToggleStagingLayer={toggleStagingLayer}
            onSetAssetSubLayer={setAssetSubLayer}
            onSetCableSubLayer={setCableSubLayer}
            infoLayer={mapInfoLayer}
            onInfoLayerChange={handleInfoLayerChange}
            mapStyle={mapStyle}
            onMapStyleChange={setMapStyle}
            maxPanelHeight={mapContainerSize.height - 88}
          />
        </div>

        {/* 2f. Session Layer Toast Notification */}
        {toastNotification && (
          <div
            style={{ zIndex: OVERVIEW_Z_INDEX.rightPanelsAndFloatingIcons }}
            className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-popover border border-border shadow-xl text-xs font-medium text-foreground animate-in fade-in-50 slide-in-from-top-2 duration-150"
          >
            {toastNotification}
          </div>
        )}
      </div>

      {/* 3. Time bar: Active now or History */}
      <TimeBar timeMode={timeMode} onTimeModeChange={setTimeMode} historyRange={historyRange} onHistoryRangeChange={setHistoryRange} />
    </div>
  );
}
