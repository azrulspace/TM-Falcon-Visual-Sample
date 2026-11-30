import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldOff,
  ArrowLeft,
  PanelLeftOpen,
  AlertTriangle,
  RefreshCw,
  MapPinOff,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useAppContext } from '@/contexts/AppContext';
import { useUiMode } from '@/hooks/useUiMode';
import { getRoleFromAccountLabel, getAssetMapPermissions } from '@/lib/permissions';
import {
  ASSET_MAP_OVERLAY_CONFIG,
  MAP_Z_INDEX,
  shouldAutoCollapseFeatures,
  type BasemapMode,
} from '@/components/map/mapConfig';
import {
  getStagingAssetMapFeatures,
  getPreviewBenchmarkAssetMapFeatures,
  type AssetMapFeature,
} from '@/data/assetMapData';
import {
  buildAssetMapUrlParams,
  parseAssetMapUrlParams,
  selectAssetMapData,
  type AssetMapLayerState,
} from '@/data/assetMapSelectors';
import { AssetMapCanvas } from '@/components/asset-maps/AssetMapCanvas';
import { AssetMapToolbar } from '@/components/asset-maps/AssetMapToolbar';
import { AssetMapFeaturesPanel } from '@/components/asset-maps/AssetMapFeaturesPanel';
import { AssetMapInspector } from '@/components/asset-maps/AssetMapInspector';
import { TagFilterPanel } from '@/features/tags/TagFilter';
import { useTagFilter } from '@/features/tags/hooks';
import { tagsPreview } from '@/features/tags/store';
import { withRegisterFeatures } from '@/features/assets/mapFeatures';
import { applyMapCategories } from '@/features/assets/mapMeta';
import { assetsPreview, useAssetsSnapshot } from '@/features/assets/store';
import { renameBySeededName } from '@/features/sites/rules';
import { seededSiteNames } from '@/features/sites/seed';
import { useSitesState } from '@/features/sites/store';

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

function getFeatureTypeAnnouncement(feature: AssetMapFeature): string {
  if (feature.kind === 'asset') return feature.assetType;
  if (feature.kind === 'cable') return feature.cableType;
  if (feature.kind === 'device') return 'Device';
  return 'Event';
}

function detectDocumentTheme(): 'dark' | 'light' {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

const SEEDED_SITE_NAMES = seededSiteNames();

export default function AssetMaps() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { accountLabel, selectedSite, previewDataMode } = useAppContext();
  const { resolvedMode, orientation, viewportWidth } = useUiMode();
  const isCompactLayout = resolvedMode === 'tablet' || viewportWidth < 1280;
  const isPortraitSheetLayout =
    (isCompactLayout && orientation === 'portrait') || viewportWidth < 900;

  const role = getRoleFromAccountLabel(accountLabel);
  const simulateNoPermission = searchParams.get('permission') === 'denied';
  const permissions = getAssetMapPermissions(role, simulateNoPermission);

  const stateParam = searchParams.get('state');
  const [retryNonce, setRetryNonce] = useState(0);
  const isLoadingState = stateParam === 'loading';
  const isErrorState = stateParam === 'error';
  const isForcedEmpty = stateParam === 'empty';
  const isForcedTileError = stateParam === 'tile-error';

  const previewQueryFlag = searchParams.get('preview') === '1';
  const isPreviewMode = previewDataMode || previewQueryFlag;

  // Observe document light/dark theme dynamically so basemap & clusters stay in sync
  const [theme, setTheme] = useState<'dark' | 'light'>(detectDocumentTheme);
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const syncTheme = () => setTheme(detectDocumentTheme());
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  const sitesDoc = useSitesState();
  const register = useAssetsSnapshot();
  // Applied during render, before the legend, layers and canvas below read the symbol settings.
  const categoryKey = useMemo(() => {
    applyMapCategories(register.categories);
    return register.categories.map((category) => `${category.code}:${category.name}:${category.colour}:${category.icon}`).join('|');
  }, [register.categories]);
  // Source dataset (real staging by default, benchmark 321 set only in explicit Preview data mode)
  const allFeatures = useMemo(() => {
    if (isForcedEmpty || isErrorState) return [];
    const features = isPreviewMode ? getPreviewBenchmarkAssetMapFeatures() : getStagingAssetMapFeatures();
    // Features follow the site register, so a renamed site keeps its features.
    const named = renameBySeededName(features, sitesDoc, SEEDED_SITE_NAMES);
    // The explicit preview benchmark keeps its own sample records.
    if (!assetsPreview || isPreviewMode) return named;
    const site = (id: string) => sitesDoc.sites.find((item) => item.id === id);
    return withRegisterFeatures(named, register, (id) => site(id)?.name ?? 'Deleted site', site);
  }, [isPreviewMode, isForcedEmpty, isErrorState, retryNonce, sitesDoc, register]);

  // Initial URL state parsed once on mount. A passive protection link arrives as layer and id.
  const [linkedRoller] = useState(() =>
    searchParams.get('layer') === 'rollers' ? register.protections.find((item) => item.id === searchParams.get('id') && !item.deleted) : undefined,
  );
  const initialUrlRef = useRef(
    (() => {
      const parsed = parseAssetMapUrlParams(searchParams.toString());
      if (searchParams.get('layer') !== 'rollers') return parsed;
      return { ...parsed, layers: { ...parsed.layers, passiveProtection: true, ROL: true }, feature: linkedRoller?.code ?? parsed.feature };
    })(),
  );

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

  // Scope strictly follows the shell site selector (W8), unless an explicit ?site= or deep-linked ?feature= specifies another site
  const [siteScope, setSiteScope] = useState<string>(() => {
    if (initialUrlRef.current.site) return initialUrlRef.current.site;
    const featureCode = initialUrlRef.current.feature;
    if (featureCode) {
      const match = allFeatures.find(
        (f) =>
          f.id === featureCode ||
          f.code === featureCode ||
          f.code.toLowerCase() === featureCode.toLowerCase()
      );
      if (match?.site) return match.site;
    }
    return selectedSite || 'Teluk Panglima Garang';
  });

  const prevShellSiteRef = useRef(selectedSite);
  useEffect(() => {
    if (prevShellSiteRef.current !== selectedSite) {
      prevShellSiteRef.current = selectedSite;
      setSiteScope(selectedSite || 'Teluk Panglima Garang');
    }
  }, [selectedSite]);

  const [openLayersSignal, setOpenLayersSignal] = useState<{
    layerKey?: keyof AssetMapLayerState | null;
    timestamp: number;
  } | null>(null);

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

  // Left Features panel: expanded by default on desktop >= 1280px, collapsed on tablet / <1280px,
  // and auto-collapsed on deep-linked ?feature= if both overlays would cover > 45% of map width (W5)
  const [leftPanelOpen, setLeftPanelOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (window.innerWidth < 1280) return false;
    if (initialUrlRef.current.feature && shouldAutoCollapseFeatures(window.innerWidth - 72)) {
      return false;
    }
    return true;
  });

  const [, setAnchorPos] = useState<{ x: number; y: number } | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 760,
  });

  const maybeAutoCollapseFeatures = useCallback(() => {
    if (isCompactLayout) {
      setLeftPanelOpen(false);
      return;
    }
    if (shouldAutoCollapseFeatures(containerSize.width)) {
      setLeftPanelOpen(false);
    }
  }, [isCompactLayout, containerSize.width]);

  // Document title
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Asset Maps · FALCON';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Tag filter (shared tags hook). When tags are chosen, only tagged point assets remain.
  const [mapTagIds, setMapTagIds] = useState<string[]>([]);
  const matchesMapTags = useTagFilter(mapTagIds);
  const tagFilteredFeatures = useMemo(
    () => (matchesMapTags ? allFeatures.filter((f) => f.kind === 'asset' && matchesMapTags(f.id)) : allFeatures),
    [allFeatures, matchesMapTags],
  );

  // Reconciled selector output
  const { visibleInventory, visibleEvents, groups, counts } = useMemo(
    () =>
      selectAssetMapData(tagFilteredFeatures, {
        siteScope,
        layers,
        search: searchQuery,
        withoutLocationOnly,
        allowSimulatedEvents: isPreviewMode,
      }),
    [tagFilteredFeatures, siteScope, layers, searchQuery, withoutLocationOnly, isPreviewMode]
  );

  // Resolve currently selected feature
  const selectedFeature = useMemo(() => {
    if (!selectedFeatureId) return null;
    return allFeatures.find((f) => f.id === selectedFeatureId) || null;
  }, [allFeatures, selectedFeatureId]);

  // Polite ARIA live announcement when selection changes (Section 15)
  const liveAnnouncement = useMemo(() => {
    if (!selectedFeature) return '';
    return `Selected ${getFeatureTypeAnnouncement(selectedFeature)} ${selectedFeature.code}, ${selectedFeature.site}`;
  }, [selectedFeature]);

  // Sync bidirectional URL parameters (preserving diagnostic params like ?preview=1, ?state=, ?permission=)
  useEffect(() => {
    const next = buildAssetMapUrlParams({
      layers,
      basemap,
      feature: selectedFeature ? selectedFeature.code : null,
      site: siteScope === selectedSite ? null : siteScope,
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
    selectedSite,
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

  // Selection from map canvas -> fly camera to feature & open compact inspector directly (Section 4.2)
  const handleSelectFromMap = useCallback(
    (featureId: string) => {
      const target = allFeatures.find((f) => f.id === featureId || f.code === featureId);
      setSelectedFeatureId(featureId);
      setInspectorOpen(true);
      maybeAutoCollapseFeatures();
      if (target && target.hasLocation) {
        setFlyToTarget({ feature: target, timestamp: Date.now() });
      }
    },
    [allFeatures, maybeAutoCollapseFeatures]
  );

  // Selection from Features panel -> fly to & open compact inspector (auto-collapses Features when coverage > 45%)
  const handleSelectFromList = useCallback(
    (feature: AssetMapFeature) => {
      setSelectedFeatureId(feature.id);
      setInspectorOpen(true);
      maybeAutoCollapseFeatures();
      if (feature.hasLocation) {
        setFlyToTarget({ feature, timestamp: Date.now() });
      }
    },
    [maybeAutoCollapseFeatures]
  );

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
      maybeAutoCollapseFeatures();
      if (target.hasLocation) {
        setFlyToTarget({ feature: target, timestamp: Date.now() });
      }
    },
    [allFeatures, siteScope, maybeAutoCollapseFeatures]
  );

  const handleClearSelection = useCallback(() => {
    setSelectedFeatureId(null);
    setInspectorOpen(false);
  }, []);

  const handleEmptyMapClick = useCallback(() => {
    if (selectedFeatureId || inspectorOpen) {
      setSelectedFeatureId(null);
      setInspectorOpen(false);
    }
  }, [inspectorOpen, selectedFeatureId]);

  const handleFlyToFeature = useCallback((feature: AssetMapFeature) => {
    if (!feature.hasLocation) return;
    setFlyToTarget({ feature, timestamp: Date.now() });
  }, []);

  const handleFitToFeatures = useCallback(() => {
    setFitBoundsSignal((n) => n + 1);
  }, []);

  const handleOpenLayersForHidden = useCallback((layerKey?: keyof AssetMapLayerState | null) => {
    setOpenLayersSignal({ layerKey: layerKey ?? null, timestamp: Date.now() });
  }, []);

  const handleRetryLoad = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('state');
    setSearchParams(next, { replace: true });
    setRetryNonce((n) => n + 1);
  }, [searchParams, setSearchParams]);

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

  const desktopLeftOpen = !isCompactLayout && leftPanelOpen;
  const desktopInspectorOpen = !isCompactLayout && inspectorOpen && Boolean(selectedFeature);
  const marginPx = ASSET_MAP_OVERLAY_CONFIG.marginPx;
  const toolbarLeftOffset = desktopLeftOpen
    ? ASSET_MAP_OVERLAY_CONFIG.featuresPanelWidth + marginPx * 2
    : marginPx;
  const showEmptyScopeNotice = !isLoadingState && !isErrorState && counts.totalInScope === 0;

  return (
    <div
      // A category change redraws the map symbols.
      key={categoryKey}
      className="w-full h-full min-h-0 flex flex-col relative overflow-hidden bg-background text-foreground"
      data-testid="asset-maps-page"
    >
      <h1 className="sr-only">Asset Maps</h1>

      {/* Polite screen-reader announcement on feature selection */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        data-testid="asset-map-live-region"
      >
        {liveAnnouncement}
      </div>

      {/* Full-bleed Map Canvas (always visible even while loading) */}
      <AssetMapCanvas
        visibleInventory={isLoadingState ? [] : visibleInventory}
        visibleEvents={isLoadingState ? [] : visibleEvents}
        basemap={basemap}
        theme={theme}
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
        forceTileFailure={isForcedTileError}
      />

      {/* Error State Overlay Card (Section 13) */}
      {isErrorState && (
        <div
          style={{ zIndex: MAP_Z_INDEX.rightPanelsAndFloatingIcons }}
          className="pointer-events-auto absolute inset-0 flex items-center justify-center p-6 bg-black/60"
          data-testid="asset-maps-error-state"
        >
          <div className="max-w-md w-full rounded-xl border border-border bg-card p-6 text-center space-y-3">
            <div className="size-10 rounded-lg bg-destructive/15 border border-destructive/30 flex items-center justify-center mx-auto text-destructive">
              <AlertTriangle className="size-5" />
            </div>
            <h2 className="text-sm font-semibold text-foreground">
              Could not load map features
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              The inventory data request did not complete. Retry to reload assets, cables, and
              devices for this view.
            </p>
            <div className="pt-1 flex items-center justify-center gap-2">
              <Button
                size="sm"
                onClick={handleRetryLoad}
                className="gap-1.5 text-xs cursor-pointer"
                data-testid="asset-maps-retry-btn"
              >
                <RefreshCw className="size-3.5" />
                <span>Retry</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Empty Scope Overlay Card (Section 13) */}
      {showEmptyScopeNotice && (
        <div
          style={{ zIndex: MAP_Z_INDEX.mapControlsPanel }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
          data-testid="asset-maps-empty-scope"
        >
          <div className="pointer-events-auto max-w-sm w-full rounded-xl border border-border bg-popover p-5 text-center space-y-3">
            <div className="size-9 rounded-lg bg-muted border border-border flex items-center justify-center mx-auto text-muted-foreground">
              <MapPinOff className="size-4" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-foreground">No features in this scope</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                No assets, cables, or devices are available for the selected scope.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-0.5">
              {siteScope !== 'All sites' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSiteScope('All sites')}
                  className="text-xs cursor-pointer"
                >
                  Show all sites
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate('/assets/poles')}
                className="gap-1.5 text-xs cursor-pointer"
              >
                <span>Open Assets</span>
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Left 360px Collapsible Features Panel (Desktop, 16px margin token) OR Trigger + Sheet (Tablet) */}
      {!isErrorState && desktopLeftOpen && (
        <aside
          aria-label="Features"
          style={{ zIndex: MAP_Z_INDEX.rightPanelsAndFloatingIcons }}
          className="pointer-events-auto absolute top-4 left-4 bottom-4 w-[360px] rounded-xl border border-border bg-popover overflow-hidden flex flex-col"
        >
          <AssetMapFeaturesPanel
            visibleInventory={visibleInventory}
            groups={groups}
            counts={counts}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            withoutLocationOnly={withoutLocationOnly}
            onToggleWithoutLocation={() => setWithoutLocationOnly((v) => !v)}
            activeSiteScope={siteScope}
            onOpenLayersForHidden={handleOpenLayersForHidden}
            selectedFeatureId={selectedFeatureId}
            hoveredFeatureId={hoveredFeatureId}
            onSelectFeature={handleSelectFromList}
            onClearSelection={handleClearSelection}
            onHoverFeature={setHoveredFeatureId}
            onCollapse={() => setLeftPanelOpen(false)}
            isPreviewDataMode={isPreviewMode}
            isLoading={isLoadingState}
          />
        </aside>
      )}

      {!isErrorState && !desktopLeftOpen && (
        <div
          style={{ zIndex: MAP_Z_INDEX.toolbarAndLegend }}
          className="pointer-events-auto absolute top-4 left-4"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLeftPanelOpen(true)}
            className={`${
              isCompactLayout ? 'h-11 px-3.5' : 'h-9 px-3'
            } text-xs font-medium gap-2 bg-popover border-border text-foreground hover:bg-muted cursor-pointer`}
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

      {/* Compact / Tablet Features Sheet: Left 360px Sheet in Landscape (<1280px), Bottom Sheet in Portrait */}
      {!isErrorState && isCompactLayout && (
        <Sheet open={leftPanelOpen} onOpenChange={setLeftPanelOpen}>
          <SheetContent
            side={isPortraitSheetLayout ? 'bottom' : 'left'}
            className={
              isPortraitSheetLayout
                ? 'p-0 h-[72vh] rounded-t-2xl bg-popover border-t border-border flex flex-col overflow-hidden'
                : 'p-0 w-[360px] max-w-[90vw] bg-popover border-r border-border flex flex-col overflow-hidden'
            }
            data-testid="asset-map-features-sheet"
          >
            <SheetHeader className="px-4 py-3 border-b border-border bg-card text-left pr-10 shrink-0">
              <SheetTitle className="text-sm font-semibold flex items-center gap-2">
                <span>Features</span>
                <span className="font-mono text-xs font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border tabular-nums">
                  {counts.visibleTotal}
                </span>
              </SheetTitle>
            </SheetHeader>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <AssetMapFeaturesPanel
                visibleInventory={visibleInventory}
                groups={groups}
                counts={counts}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                withoutLocationOnly={withoutLocationOnly}
                onToggleWithoutLocation={() => setWithoutLocationOnly((v) => !v)}
                activeSiteScope={siteScope}
                onOpenLayersForHidden={handleOpenLayersForHidden}
                selectedFeatureId={selectedFeatureId}
                hoveredFeatureId={hoveredFeatureId}
                onSelectFeature={handleSelectFromList}
                onClearSelection={handleClearSelection}
                onHoverFeature={setHoveredFeatureId}
                isPreviewDataMode={isPreviewMode}
                isLoading={isLoadingState}
                showHeader={false}
              />
            </div>
          </SheetContent>
        </Sheet>
      )}

      {/* Bottom-left Map Tools Toolbar (Layers, Basemap, Legend, About) + thin Loading progress bar */}
      <div
        style={{
          zIndex: MAP_Z_INDEX.toolbarAndLegend,
          left: `${toolbarLeftOffset}px`,
        }}
        className="pointer-events-none absolute bottom-4 flex flex-col gap-2 transition-[left] duration-200"
      >
        {isLoadingState && (
          <div
            className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-popover text-xs text-muted-foreground"
            role="progressbar"
            aria-label="Loading map features"
            data-testid="asset-map-loading-bar"
          >
            <div className="h-1 w-24 rounded-full bg-muted overflow-hidden">
              <div className="h-full w-1/2 rounded-full bg-primary animate-pulse" />
            </div>
            <span>Loading features…</span>
          </div>
        )}

        <AssetMapToolbar
          layersFooter={
            tagsPreview ? (
              <div className="flex flex-col gap-2">
                <TagFilterPanel place="Asset" selected={mapTagIds} onChange={setMapTagIds} />
                {mapTagIds.length > 0 && <p className="text-xs text-muted-foreground">Showing only assets with these tags.</p>}
              </div>
            ) : undefined
          }
          layers={layers}
          layerCounts={counts.layerCounts}
          hiddenLayerKeys={counts.hiddenLayerKeys}
          openLayersSignal={openLayersSignal}
          basemap={basemap}
          maxPopoverHeight={Math.max(240, containerSize.height - 96)}
          onToggleLayer={handleToggleLayer}
          onSetGroupLayers={handleSetGroupLayers}
          onBasemapChange={setBasemap}
        />
      </div>

      {/* Compact Floating 360px Inspector (Desktop) or Right Sheet (Tablet) */}
      {!isErrorState && selectedFeature && inspectorOpen && (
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
