import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { TILE_ERROR_CONFIG } from '@/components/map/mapConfig';
import { OverviewGisMap } from '@/components/overview/OverviewGisMap';
import { OverviewMapPopup } from '@/components/overview/popups/OverviewMapPopup';
import { MapLegendOverlays } from '@/components/overview/MapLegendOverlays';
import { NotLiveNotice, PastEventsStrip } from '@/components/overview/PastEvents';
import { FloatingIconStack } from '@/components/overview/FloatingIconStack';
import { LayersControl } from '@/components/overview/LayersControl';
import { ThreatBar } from '@/components/overview/ThreatBar';
import { OVERVIEW_Z_INDEX } from '@/components/overview/overviewLayers';
import { useOverview } from '@/contexts/OverviewContext';
import { useUiMode } from '@/hooks/useUiMode';
import { useMapInfo } from '@/features/mapInfo/hooks';
import { MapInfoPanel } from '@/features/mapInfo/MapInfoPanel';
import { MapInfoPopup } from '@/features/mapInfo/MapInfoPopup';
import type { MapBounds, MapInfoKey, MapInfoPick } from '@/features/mapInfo/types';
import type { AttentionList, AttentionOrder } from '@/components/overview/panels/NeedsAttentionPanel';
import { opensOwnPage, useOverviewEvents } from '@/components/overview/useOverviewEvents';
import { joinRepeats, newestFirst, placesOf } from '@/data/overviewEvents';
import { buildOverviewMarkers } from '@/data/overviewMarkers';
import { OVERVIEW_SITE_CENTER, stagingDevices, stagingRollers } from '@/data/overviewStagingFixtures';
import { threatById } from '@/features/threats/rules';
import type { EntityType } from '@/lib/selection';

export default function Overview() {
  const {
    selectedEntity,
    selectEntity,
    pastRange,
    activePopup,
    closePopup,
    activePanel,
    setActivePanel,
    setSummaryFilter,
    flyToSignal,
    stagingMapLayers,
    threatsOff,
    mapInfoLayer,
    setMapInfoLayer,
    mapStyle,
    toastNotification,
    setToastNotification,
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

  // The hidden threats stay in the address, so a view can be shared and survives a reload.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (threatsOff.length) url.searchParams.set('off', threatsOff.join(','));
    else url.searchParams.delete('off');
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
  }, [threatsOff]);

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
  // The map opens on every event that shows, unless a link picks a record.
  const feed = useOverviewEvents();
  const [fitTo, setFitTo] = useState<MapBounds | null>(() => (/[?&](selected|id|asset|pole|event|device)=/.test(window.location.search) || sessionStorage.getItem('falcon_return_to_map') ? null : placesOf(feed.shown)));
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
  // Half zoom steps: a small pan or zoom does not draw the markers again.
  const zoomStep = Math.round((mapView?.zoom ?? OVERVIEW_SITE_CENTER.zoom) * 2) / 2;
  const markers = useMemo(() => buildOverviewMarkers({ events: feed.shown, devices: stagingDevices, rollers: stagingRollers, zoom: zoomStep, threatName: (id) => threatById(id).name, opensPage: opensOwnPage }), [feed.shown, zoomStep]);
  // The events of the marker or repeated alert that was clicked, listed in Needs attention. One that is acknowledged leaves the list.
  const [listedIds, setListedIds] = useState<string[] | null>(null);
  // Other dates, another list.
  const [listedRange, setListedRange] = useState(pastRange);
  if (listedRange !== pastRange) {
    setListedRange(pastRange);
    setListedIds(null);
  }
  const listed = useMemo(() => {
    const ids = new Set(listedIds);
    const list = feed.shown.filter((event) => ids.has(event.id));
    return list.length ? list : null;
  }, [feed.shown, listedIds]);
  const openList = useCallback(
    (ids: string[]) => {
      closePopup();
      setSummaryFilter(null);
      setListedIds(ids);
      setActivePanel('attention');
    },
    [closePopup, setSummaryFilter, setActivePanel]
  );
  const clearListed = useCallback(() => setListedIds(null), []);
  const [order, setOrder] = useState<AttentionOrder>('urgent');
  const rows = useMemo(() => {
    const events = order === 'newest' ? newestFirst(listed ?? feed.shown) : (listed ?? feed.shown);
    return listed ? events.map((event) => [event]) : joinRepeats(events);
  }, [listed, feed.shown, order]);
  const list: AttentionList = { rows, isListed: listed !== null, order, onOrderChange: setOrder, onOpenList: openList, onClearListed: clearListed };
  // The popup points at the marker where it is drawn in its stack. An event acknowledged just now has left its
  // marker, so the marker of its threat at the same place keeps the popup still.
  const atPopup = markers.filter((marker) => activePopup && marker.lat === popupCoordinates?.lat && marker.lng === popupCoordinates.lng);
  const own = atPopup.find((marker) => marker.memberIds.includes(activePopup!.id) || ('id' in marker.target && marker.target.id === activePopup!.id));
  const stackShift = (own ?? atPopup.find((marker) => marker.mark === activePopup!.data.event?.threatId))?.shift ?? 0;
  const popupAnchor = anchorScreenPos && { x: anchorScreenPos.x, y: anchorScreenPos.y + stackShift };
  const { isTablet, orientation, viewportWidth } = useUiMode();
  const openEvent = useCallback((routeId: string) => navigate(`/events/${routeId}`), [navigate]);

  return (
    <div
      className="w-full h-full min-h-0 flex flex-col relative overflow-hidden select-none font-sans bg-background text-foreground transition-colors"
      data-testid="overview-page-root"
    >
      <h1 className="sr-only">Overview</h1>
      {/* 1. Threat switches */}
      <ThreatBar feed={feed} />
      <PastEventsStrip />

      {/* 2. Map Workspace (fills exact remaining viewport height under the threat bar) */}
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
            onOpenList={openList}
            listedIds={listedIds}
            fitTo={fitTo}
            info={info.view}
            infoSelectedId={shownPick?.id ?? null}
            onPickInfo={handlePickInfo}
            onInfoError={handleInfoError}
            onBoundsChange={handleBoundsChange}
          />
        </div>

        {/* 2b. Map information panel and Camera activity legend, above the Layers button (zIndex: 20) */}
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
          anchorScreenPos={popupAnchor}
          containerSize={mapContainerSize}
          activePanel={activePanel}
          onClose={closePopup}
        />
        {shownPick && <MapInfoPopup pick={shownPick} info={info} dayIndex={infoDay} anchorScreenPos={anchorScreenPos} containerSize={mapContainerSize} panelOpen={Boolean(activePanel)} onClose={closeInfoPopup} />}

        {/* 2d. Right-side Floating Panels & Icons (zIndex: 40, clear of zoom controls and map credit) */}
        <div
          style={{ zIndex: OVERVIEW_Z_INDEX.rightPanelsAndFloatingIcons }}
          className="absolute top-3 right-14 bottom-16 pointer-events-none flex flex-col items-end max-h-[calc(100%-76px)]"
        >
          <FloatingIconStack feed={feed} list={list} />
        </div>

        {/* 2e. Layers and the notice that the map is not live (always visible, zIndex: 20) */}
        <div
          style={{ zIndex: OVERVIEW_Z_INDEX.toolbarAndLegend }}
          className="pointer-events-none absolute bottom-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-wrap-reverse items-center gap-2"
        >
          <LayersControl infoLayer={mapInfoLayer} onInfoLayerChange={handleInfoLayerChange} maxPanelHeight={mapContainerSize.height - 72} />
          <NotLiveNotice />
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
    </div>
  );
}
