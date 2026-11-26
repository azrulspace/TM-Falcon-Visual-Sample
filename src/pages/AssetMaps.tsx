import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldOff, ArrowLeft, PanelLeftOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { useUiMode } from '@/hooks/useUiMode';
import { getRoleFromAccountLabel, getAssetMapPermissions } from '@/lib/permissions';
import { MAP_Z_INDEX, type BasemapMode } from '@/components/map/mapConfig';
import {
  getStagingAssetMapFeatures,
  getPreviewBenchmarkAssetMapFeatures,
  type AssetMapFeature,
} from '@/data/assetMapData';
import {
  buildAssetMapUrlParams,
  getAvailableAssetMapSites,
  parseAssetMapUrlParams,
  selectAssetMapData,
  type AssetMapLayerState,
} from '@/data/assetMapSelectors';
import { AssetMapCanvas } from '@/components/asset-maps/AssetMapCanvas';
import { AssetMapToolbar } from '@/components/asset-maps/AssetMapToolbar';
import { AssetMapFeaturesPanel } from '@/components/asset-maps/AssetMapFeaturesPanel';
import { AssetMapPreviewCard } from '@/components/asset-maps/AssetMapPreviewCard';
import { AssetMapInspector } from '@/components/asset-maps/AssetMapInspector';

function getRequiredLayerPatch(feature: AssetMapFeature): Partial<AssetMapLayerState> {
  if (feature.kind === 'asset') {
    return { passiveProtection: true, [feature.assetType]: true };
  }
  if (feature.kind === 'cable') {
    return { passiveProtection: true, [feature.cableType]: true };
  }
  if (feature.kind === 'device') {
    return { devices: true };
  }
  return { events: true };
}

export default function AssetMaps() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { accountLabel, selectedSite, previewDataMode } = useAppContext();
  const { resolvedMode } = useUiMode();
  const isTablet = resolvedMode === 'tablet';

  const role = getRoleFromAccountLabel(accountLabel);
  const simulateNoPermission = searchParams.get('permission') === 'denied';
  const permissions = getAssetMapPermissions(role, simulateNoPermission);

  const previewQueryFlag = searchParams.get('preview') === '1';
  const isPreviewMode = previewDataMode || previewQueryFlag;

  // Source dataset (real staging by default, benchmark 321 set only in explicit Preview data mode)
  const allFeatures = useMemo(
    () => (isPreviewMode ? getPreviewBenchmarkAssetMapFeatures() : getStagingAssetMapFeatures()),
    [isPreviewMode]
  );

  const availableSites = useMemo(() => getAvailableAssetMapSites(allFeatures), [allFeatures]);

  // Initial URL state parsed once on mount
  const initialUrlRef = useRef(parseAssetMapUrlParams(searchParams.toString()));

  const [layers, setLayers] = useState<AssetMapLayerState>(() => {
    const base = initialUrlRef.current.layers;
    const initialFeatureCode = initialUrlRef.current.feature;
    if (!initialFeatureCode) return base;
    const match = allFeatures.find(
      (f) =>
        f.id === initialFeatureCode ||
        f.code === initialFeatureCode ||
        f.code.toLowerCase() === initialFeatureCode.toLowerCase()
    );
    return match ? { ...base, ...getRequiredLayerPatch(match) } : base;
  });

  const [basemap, setBasemap] = useState<BasemapMode>(() => initialUrlRef.current.basemap);
  const [searchQuery, setSearchQuery] = useState<string>(() => initialUrlRef.current.q);
  const [withoutLocationOnly, setWithoutLocationOnly] = useState<boolean>(
    () => initialUrlRef.current.unlocated
  );

  // Site scope: default to URL ?site=, else 'All sites' so multi-site Bukit Raja + TPG records
  // are never silently hidden on entry; switching the shell site selector updates scope live.
  const [siteScope, setSiteScope] = useState<string>(() => {
    if (initialUrlRef.current.site) return initialUrlRef.current.site;
    return 'All sites';
  });

  const prevShellSiteRef = useRef(selectedSite);
  useEffect(() => {
    if (prevShellSiteRef.current !== selectedSite) {
      prevShellSiteRef.current = selectedSite;
      if (selectedSite === 'All sites' || availableSites.includes(selectedSite)) {
        setSiteScope(selectedSite);
      }
    }
  }, [selectedSite, availableSites]);

  // Selection & inspector state
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(() => {
    const code = initialUrlRef.current.feature;
    if (!code) return null;
    const match = allFeatures.find(
      (f) => f.id === code || f.code === code || f.code.toLowerCase() === code.toLowerCase()
    );
    return match ? match.id : null;
  });

  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() => Boolean(initialUrlRef.current.feature));
  const [hoveredFeatureId, setHoveredFeatureId] = useState<string | null>(null);
  const [fitBoundsSignal, setFitBoundsSignal] = useState<number>(0);
  const [flyToTarget, setFlyToTarget] = useState<{
    feature: AssetMapFeature;
    timestamp: number;
  } | null>(() => {
    const code = initialUrlRef.current.feature;
    if (!code) return null;
    const match = allFeatures.find(
      (f) => f.id === code || f.code === code || f.code.toLowerCase() === code.toLowerCase()
    );
    return match && match.hasLocation ? { feature: match, timestamp: Date.now() } : null;
  });

  // Left Features panel: expanded by default on desktop >= 1280px, collapsed below
  const [leftPanelOpen, setLeftPanelOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= 1280;
  });

  const [anchorPos, setAnchorPos] = useState<{ x: number; y: number } | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 760,
  });

  // Document title
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Asset Maps · FALCON';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Reconciled selector output
  const { visibleInventory, visibleEvents, groups, counts } = useMemo(
    () =>
      selectAssetMapData(allFeatures, {
        siteScope,
        layers,
        search: searchQuery,
        withoutLocationOnly,
        allowSimulatedEvents: isPreviewMode,
      }),
    [allFeatures, siteScope, layers, searchQuery, withoutLocationOnly, isPreviewMode]
  );

  // Resolve currently selected feature
  const selectedFeature = useMemo(() => {
    if (!selectedFeatureId) return null;
    return allFeatures.find((f) => f.id === selectedFeatureId) || null;
  }, [allFeatures, selectedFeatureId]);

  // Sync bidirectional URL parameters (preserving diagnostic params like ?preview=1, ?state=, ?permission=)
  useEffect(() => {
    const next = buildAssetMapUrlParams({
      layers,
      basemap,
      feature: selectedFeature ? selectedFeature.code : null,
      site: siteScope === 'All sites' ? null : siteScope,
      unlocated: withoutLocationOnly,
      q: searchQuery,
    });

    const preserveKeys = ['preview', 'state', 'permission'];
    for (const k of preserveKeys) {
      const val = searchParams.get(k);
      if (val !== null) next.set(k, val);
    }

    const nextStr = next.toString();
    const currStr = searchParams.toString();
    if (nextStr !== currStr) {
      setSearchParams(next, { replace: true });
    }
  }, [
    layers,
    basemap,
    selectedFeature,
    siteScope,
    withoutLocationOnly,
    searchQuery,
    searchParams,
    setSearchParams,
  ]);

  // Layer toggle handlers
  const handleToggleLayer = useCallback((key: keyof AssetMapLayerState) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleSetGroupLayers = useCallback(
    (group: 'data' | 'assets' | 'cables', visible: boolean) => {
      setLayers((prev) => {
        if (group === 'data') {
          return {
            ...prev,
            passiveProtection: visible,
            devices: visible,
            events: visible,
          };
        }
        if (group === 'assets') {
          return {
            ...prev,
            passiveProtection: visible ? true : prev.passiveProtection,
            RT: visible,
            FDC: visible,
            FDP: visible,
            ROL: visible,
          };
        }
        return {
          ...prev,
          passiveProtection: visible ? true : prev.passiveProtection,
          FCBL: visible,
          FDCBL: visible,
          JNT: visible,
          TRUNK: visible,
        };
      });
    },
    []
  );

  // Selection from map canvas -> compact anchored preview card
  const handleSelectFromMap = useCallback((featureId: string) => {
    setSelectedFeatureId(featureId);
    setInspectorOpen(false);
  }, []);

  // Selection from Features panel -> fly to & open inspector
  const handleSelectFromList = useCallback((feature: AssetMapFeature) => {
    setSelectedFeatureId(feature.id);
    setInspectorOpen(true);
    if (feature.hasLocation) {
      setFlyToTarget({ feature, timestamp: Date.now() });
    }
  }, []);

  // Selection of related feature from inspector -> auto-enable layer if needed, fly & inspect
  const handleSelectRelatedFeature = useCallback(
    (featureId: string) => {
      const target = allFeatures.find((f) => f.id === featureId || f.code === featureId);
      if (!target) return;
      setLayers((prev) => ({ ...prev, ...getRequiredLayerPatch(target) }));
      if (siteScope !== 'All sites' && target.site !== siteScope) {
        setSiteScope('All sites');
      }
      setSelectedFeatureId(target.id);
      setInspectorOpen(true);
      if (target.hasLocation) {
        setFlyToTarget({ feature: target, timestamp: Date.now() });
      }
    },
    [allFeatures, siteScope]
  );

  const handleClearSelection = useCallback(() => {
    setSelectedFeatureId(null);
    setInspectorOpen(false);
  }, []);

  const handleEmptyMapClick = useCallback(() => {
    if (!inspectorOpen && selectedFeatureId) {
      setSelectedFeatureId(null);
    }
  }, [inspectorOpen, selectedFeatureId]);

  const handleFlyToFeature = useCallback((feature: AssetMapFeature) => {
    if (!feature.hasLocation) return;
    setFlyToTarget({ feature, timestamp: Date.now() });
  }, []);

  const handleFitToFeatures = useCallback(() => {
    setFitBoundsSignal((n) => n + 1);
  }, []);

  if (!permissions.canViewAssetMaps) {
    return (
      <div
        className="w-full h-full flex items-center justify-center p-6 bg-background text-foreground"
        data-testid="asset-maps-no-permission"
      >
        <h1 className="sr-only">Asset Maps</h1>
        <div className="max-w-md w-full rounded-xl border border-border bg-card p-6 text-center space-y-3">
          <div className="size-10 rounded-lg bg-muted border border-border flex items-center justify-center mx-auto text-muted-foreground">
            <ShieldOff className="size-5" />
          </div>
          <h2 className="text-sm font-semibold text-foreground">No permission to view Asset Maps</h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {permissions.viewDisabledReason}
          </p>
          <div className="pt-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/overview')}
              className="gap-1.5 text-xs cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>Return to Overview</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const desktopLeftOpen = !isTablet && leftPanelOpen;
  const desktopInspectorOpen = !isTablet && inspectorOpen && Boolean(selectedFeature);
  const toolbarLeftOffset = desktopLeftOpen ? 384 : 12;

  return (
    <div
      className="w-full h-full min-h-0 flex flex-col relative overflow-hidden bg-background text-foreground"
      data-testid="asset-maps-page"
    >
      <h1 className="sr-only">Asset Maps</h1>

      {/* Full-bleed Map Canvas */}
      <AssetMapCanvas
        visibleInventory={visibleInventory}
        visibleEvents={visibleEvents}
        basemap={basemap}
        theme="dark"
        selectedFeatureId={selectedFeatureId}
        hoveredFeatureId={hoveredFeatureId}
        fitBoundsSignal={fitBoundsSignal}
        flyToTarget={flyToTarget}
        leftPanelOpen={desktopLeftOpen}
        rightInspectorOpen={desktopInspectorOpen}
        onSelectFeature={handleSelectFromMap}
        onHoverFeatureChange={setHoveredFeatureId}
        onEmptyMapClick={handleEmptyMapClick}
        onAnchorScreenPosChange={setAnchorPos}
        onContainerSizeChange={setContainerSize}
        onFitToFeaturesClick={handleFitToFeatures}
      />

      {/* Left 360px Collapsible Features Panel (Desktop) */}
      {desktopLeftOpen ? (
        <aside
          aria-label="Features"
          style={{ zIndex: MAP_Z_INDEX.rightPanelsAndFloatingIcons }}
          className="pointer-events-auto absolute top-3 left-3 bottom-3 w-[360px] rounded-xl border border-border bg-popover overflow-hidden flex flex-col"
        >
          <AssetMapFeaturesPanel
            visibleInventory={visibleInventory}
            groups={groups}
            counts={counts}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            withoutLocationOnly={withoutLocationOnly}
            onToggleWithoutLocation={() => setWithoutLocationOnly((v) => !v)}
            availableSites={availableSites}
            activeSiteScope={siteScope}
            onSiteScopeChange={setSiteScope}
            selectedFeatureId={selectedFeatureId}
            hoveredFeatureId={hoveredFeatureId}
            onSelectFeature={handleSelectFromList}
            onClearSelection={handleClearSelection}
            onHoverFeature={setHoveredFeatureId}
            onCollapse={() => setLeftPanelOpen(false)}
            isPreviewDataMode={isPreviewMode}
          />
        </aside>
      ) : (
        <div
          style={{ zIndex: MAP_Z_INDEX.toolbarAndLegend }}
          className="pointer-events-auto absolute top-3 left-3"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLeftPanelOpen(true)}
            className="h-9 px-3 text-xs font-medium gap-2 bg-popover border-border text-foreground hover:bg-muted cursor-pointer"
            data-testid="expand-features-panel-btn"
          >
            <PanelLeftOpen className="size-4 text-muted-foreground" />
            <span>Features</span>
            <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border tabular-nums">
              {counts.visibleTotal}
            </span>
          </Button>
        </div>
      )}

      {/* Bottom-left Map Tools Toolbar (Layers, Basemap, Legend, About) */}
      <div
        style={{
          zIndex: MAP_Z_INDEX.toolbarAndLegend,
          left: `${toolbarLeftOffset}px`,
        }}
        className="pointer-events-none absolute bottom-3 transition-[left] duration-200"
      >
        <AssetMapToolbar
          layers={layers}
          layerCounts={counts.layerCounts}
          basemap={basemap}
          maxPopoverHeight={Math.max(240, containerSize.height - 96)}
          onToggleLayer={handleToggleLayer}
          onSetGroupLayers={handleSetGroupLayers}
          onBasemapChange={setBasemap}
        />
      </div>

      {/* Compact Anchored Preview Card (when marker clicked and inspector not open) */}
      {selectedFeature && !inspectorOpen && (
        <AssetMapPreviewCard
          feature={selectedFeature}
          anchorPos={anchorPos}
          containerSize={containerSize}
          leftPanelOpen={desktopLeftOpen}
          onOpenDetails={() => setInspectorOpen(true)}
          onClose={handleClearSelection}
        />
      )}

      {/* Docked Right 400px Inspector (or Right Sheet on Tablet) */}
      {selectedFeature && inspectorOpen && (
        <AssetMapInspector
          feature={selectedFeature}
          allFeatures={allFeatures}
          onClose={handleClearSelection}
          onFlyToFeature={handleFlyToFeature}
          onSelectRelatedFeature={handleSelectRelatedFeature}
        />
      )}
    </div>
  );
}
