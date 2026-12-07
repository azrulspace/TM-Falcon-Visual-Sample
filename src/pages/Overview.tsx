import { useEvents } from '@/contexts/EventsContext';
import { useAppContext } from '@/contexts/AppContext';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { canThreat } from '@/features/threats/rules';
import { ThreatOverviewRow } from '@/features/threats/ThreatOverviewRow';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { OverviewGisMap } from '@/components/overview/OverviewGisMap';
import { OverviewMapPopup } from '@/components/overview/popups/OverviewMapPopup';
import { MapLegendOverlays } from '@/components/overview/MapLegendOverlays';
import { TimeBar } from '@/components/overview/TimeBar';
import { FloatingIconStack } from '@/components/overview/FloatingIconStack';
import { MapLayersToolbar } from '@/components/overview/MapLayersToolbar';
import { NetworkSummaryRow } from '@/components/overview/NetworkSummaryRow';
import { OVERVIEW_Z_INDEX } from '@/components/overview/overviewLayers';
import { useOverview } from '@/contexts/OverviewContext';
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
    mapStyle,
    setMapStyle,
    is3dEnabled,
    setIs3dEnabled,
    rtCount,
    fdcCount,
    toastNotification,
    setToastNotification,
    timeMode,
    setTimeMode,
    historyRange,
    setHistoryRange,
    setScrubPercent,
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
      else if (upper.startsWith('CBL') || upper.startsWith('SEG')) type = 'span';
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

  const handleEmptyMapClick = useCallback(() => {
    closePopup();
  }, [closePopup]);

  const popupCoordinates = useMemo(() => {
    if (!activePopup?.data?.coordinates) return null;
    return {
      lat: activePopup.data.coordinates.lat,
      lng: activePopup.data.coordinates.lng,
    };
  }, [activePopup?.data?.coordinates?.lat, activePopup?.data?.coordinates?.lng]);

  // Manual events of the threats the role may see, as map pins (TFV 358 FR 10).
  const { events: allEvents } = useEvents();
  const { accountLabel } = useAppContext();
  const navigate = useNavigate();
  const manualPins = useMemo(() => {
    const role = getRoleFromAccountLabel(accountLabel);
    return allEvents
      .filter((event) => event.origin === 'manual' && event.location && (!event.threatId || canThreat(role, event.threatId, 'events.view')))
      .map((event) => ({ id: event.id, routeId: event.uuid ?? event.id, lat: event.location!.lat, lng: event.location!.lng, label: `Manual event ${event.id}: ${event.type}` }));
  }, [allEvents, accountLabel]);
  const openEvent = useCallback((routeId: string) => navigate(`/events/${routeId}`), [navigate]);

  return (
    <div
      className="w-full h-full min-h-0 flex flex-col relative overflow-hidden select-none font-sans bg-background text-foreground transition-colors"
      data-testid="overview-page-root"
    >
      {/* 1. Network Summary Row (Stats Bar) */}
      <NetworkSummaryRow />

      {/* 1b. Threats the role may see, consolidated (TFV 357) */}
      <ThreatOverviewRow />

      {/* 2. Map Workspace (fills exact remaining viewport height between stats bar and bottom bar) */}
      <div className="flex-1 min-h-0 w-full relative overflow-hidden">
        {/* 2a. Full-bleed GIS Map Engine (zIndex: 0) */}
        <div style={{ zIndex: OVERVIEW_Z_INDEX.map }} className="absolute inset-0 w-full h-full">
          <OverviewGisMap
            stagingMapLayers={stagingMapLayers}
            mapStyle={mapStyle}
            is3dEnabled={is3dEnabled}
            selectedEntity={selectedEntity}
            activePanel={activePanel}
            popupCoordinates={popupCoordinates}
            flyToSignal={flyToSignal}
            onSelectEntity={handleMapSelectEntity}
            onEmptyMapClick={handleEmptyMapClick}
            onAnchorScreenPosChange={setAnchorScreenPos}
            onContainerSizeChange={setMapContainerSize}
            manualEvents={manualPins}
            onOpenEvent={openEvent}
          />
        </div>

        {/* 2b. Top-Left Map Legend Overlays (Risk & Camera Activity, zIndex: 20) */}
        <MapLegendOverlays
          showRiskLegend={stagingMapLayers.risk}
          showCameraActivityLegend={stagingMapLayers.cameraActivity}
        />

        {/* 2c. Unified Anchored MapPopup (zIndex: 30) */}
        <OverviewMapPopup
          activePopup={activePopup}
          anchorScreenPos={anchorScreenPos}
          containerSize={mapContainerSize}
          activePanel={activePanel}
          onClose={closePopup}
        />

        {/* 2d. Right-side Floating Panels & Icons (zIndex: 40, clear of zoom controls & bottom bar) */}
        <div
          style={{ zIndex: OVERVIEW_Z_INDEX.rightPanelsAndFloatingIcons }}
          className="absolute top-3 right-14 bottom-12 pointer-events-none flex flex-col items-end max-h-[calc(100%-60px)]"
        >
          <FloatingIconStack />
        </div>

        {/* 2e. Bottom-Left 8-Button Toolbar & Map Controls (ALWAYS visible in all states, zIndex: 20) */}
        <div
          style={{ zIndex: OVERVIEW_Z_INDEX.toolbarAndLegend }}
          className="absolute bottom-3 left-3 pointer-events-none"
        >
          <MapLayersToolbar
            stagingMapLayers={stagingMapLayers}
            onToggleStagingLayer={toggleStagingLayer}
            onSetAssetSubLayer={setAssetSubLayer}
            onSetCableSubLayer={setCableSubLayer}
            mapStyle={mapStyle}
            onMapStyleChange={setMapStyle}
            is3dEnabled={is3dEnabled}
            on3dEnabledChange={setIs3dEnabled}
            rtCount={rtCount}
            fdcCount={fdcCount}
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

      {/* 3. Docked Activity Timeline / TimeBar */}
      <TimeBar
        timeMode={timeMode}
        onTimeModeChange={setTimeMode}
        historyRange={historyRange}
        onHistoryRangeChange={setHistoryRange}
        onScrubTime={setScrubPercent}
      />
    </div>
  );
}
