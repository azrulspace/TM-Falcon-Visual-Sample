import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { formatId } from '@/lib/utils';
import {
  type EntityType,
  type SelectedEntity,
  type ResolvedEntityData,
  resolveEntityData,
  parseSelectionFromUrl,
} from '@/lib/selection';
import type { LayerVisibility } from '@/components/overview/LayerRail';
import { getOverviewMetrics, CHIP_COUNT_MODE } from '@/data/overviewStagingFixtures';

export type KpiFilter = 'all' | 'online' | 'offline' | 'stale' | 'attention';

export interface StagingMapLayers {
  assets: boolean;
  devices: boolean;
  signal: boolean;
  cameraActivity: boolean;
  cases: boolean;
  risk: boolean;
  // Asset sub-layers (Map controls)
  rt: boolean;
  fdc: boolean;
  fdp: boolean;
  // Cable sub-layers (Map controls, 0 cables at site)
  fcbl: boolean;
  fdcbl: boolean;
  jnt: boolean;
  trunk: boolean;
}

export type MapStyleMode = 'satellite' | 'street';

export interface OverviewContextType {
  // Device & KPI filters
  kpiFilter: KpiFilter;
  setKpiFilter: (filter: KpiFilter) => void;
  clearKpiFilters: () => void;

  // Selection (Backward compatible + Rich Entity Controller)
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  selectedEntity: SelectedEntity | null;
  resolvedEntity: ResolvedEntityData | null;
  selectEntity: (
    type: EntityType,
    id: string | null,
    options?: { fly?: boolean; source?: 'panel' | 'map' | 'url' | 'search'; openPanel?: boolean }
  ) => void;
  clearSelection: () => void;

  // Popup state
  activePopup: {
    type: EntityType;
    id: string;
    unlocated?: boolean;
    data: ResolvedEntityData;
  } | null;
  setActivePopup: (popup: { type: EntityType; id: string; unlocated?: boolean; data: ResolvedEntityData } | null) => void;
  closePopup: () => void;

  // Panel state: 'attention' | 'assets' | null (One at a time, collapsed by default)
  activePanel: 'attention' | 'assets' | null;
  setActivePanel: React.Dispatch<React.SetStateAction<'attention' | 'assets' | null>>;
  togglePanel: (panel: 'attention' | 'assets') => void;

  // Map layers (Legacy + Staging GIS Map Layers)
  activeLayers: LayerVisibility;
  setActiveLayers: React.Dispatch<React.SetStateAction<LayerVisibility>>;
  toggleLayer: (key: keyof LayerVisibility) => void;
  resetLayers: () => void;

  stagingMapLayers: StagingMapLayers;
  toggleStagingLayer: (key: keyof StagingMapLayers) => void;
  setAssetSubLayer: (key: 'rt' | 'fdc' | 'fdp', checked: boolean) => void;
  setCableSubLayer: (key: 'fcbl' | 'fdcbl' | 'jnt' | 'trunk', checked: boolean) => void;
  mapStyle: MapStyleMode;
  setMapStyle: (style: MapStyleMode) => void;
  is3dEnabled: boolean;
  setIs3dEnabled: (enabled: boolean) => void;

  // Notifications/Toasts (e.g. "Devices layer turned on to show DEV-001")
  toastNotification: string | null;
  setToastNotification: (msg: string | null) => void;

  // Fly-to camera signal
  flyToSignal: {
    id: string;
    type: EntityType;
    coordinates: { x: number; y: number; lat?: number; lng?: number } | null;
    timestamp: number;
  } | null;

  // Asset class pulse (Poles, Cable routes, Cameras, Sites)
  activeAssetPulse: string | null;
  triggerAssetPulse: (assetClass: 'poles' | 'cables' | 'cameras' | 'sites') => void;

  // Summary row filter & staging metric counts
  summaryFilter: 'events' | 'cases' | 'attention' | null;
  setSummaryFilter: React.Dispatch<React.SetStateAction<'events' | 'cases' | 'attention' | null>>;
  toggleSummaryFilter: (filter: 'events' | 'cases' | 'attention') => void;
  assetTypeFilter: 'all' | 'pole' | 'span' | 'device';
  setAssetTypeFilter: React.Dispatch<React.SetStateAction<'all' | 'pole' | 'span' | 'device'>>;
  chipCountMode: 'list' | 'map';
  setChipCountMode: (mode: 'list' | 'map') => void;
  eventsCount: number;
  openCasesCount: number;
  needingAttentionCount: number;
  cableSpansCount: number;
  devicesCount: number;

  // Calculated single source of truth counts
  bellBadgeCount: number;
  totalDevices: number;
  onlineDevices: number;
  offlineDevices: number;
  staleDevices: number;
  attentionDevices: number;

  // Asset counts
  polesCount: number;
  cablesLengthKm: number;
  camerasCount: number;
  sitesCount: number;
  totalFeaturesCount: number; // 60 = 8 RT + 50 FDC + 2 devices
  rtCount: number;
  fdcCount: number;
  unlocatedAssetsCount: number;

  // Time & Live simulation state
  timeMode: 'Active now' | 'History';
  setTimeMode: (mode: 'Active now' | 'History') => void;
  historyRange: string;
  setHistoryRange: (range: string) => void;
  scrubPercent: number;
  setScrubPercent: (val: number) => void;

  // Live data feed
  liveState: 'live' | 'paused';
  setLiveState: (state: 'live' | 'paused') => void;
  refreshInterval: number; // in seconds
  setRefreshInterval: (seconds: number) => void;
  lastUpdatedTime: string;
  lastFetchTimestamp: number;
  refreshNow: () => void;
  isShimmering: boolean;
}

const OverviewContext = createContext<OverviewContextType | undefined>(undefined);

export const OverviewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [kpiFilter, setKpiFilterState] = useState<KpiFilter>('all');
  const [selectedId, setSelectedIdState] = useState<string | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity | null>(null);
  const [resolvedEntity, setResolvedEntity] = useState<ResolvedEntityData | null>(null);
  const [activePopup, setActivePopup] = useState<{
    type: EntityType;
    id: string;
    unlocated?: boolean;
    data: ResolvedEntityData;
  } | null>(null);

  // Floating Icon Stack Panel State: Default collapsed (null), remembered in localStorage
  const [activePanel, setActivePanelState] = useState<'attention' | 'assets' | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('falcon_overview_active_panel');
      if (saved === 'attention' || saved === 'assets') {
        // Return null for initial load per prompt: "a first visit starts collapsed"
        // But if explicitly saved and needed:
        return null;
      }
    }
    return null;
  });

  const setActivePanel: React.Dispatch<React.SetStateAction<'attention' | 'assets' | null>> = useCallback(
    (action) => {
      setActivePanelState((prev) => {
        const next = typeof action === 'function' ? action(prev) : action;
        if (typeof window !== 'undefined') {
          if (next) localStorage.setItem('falcon_overview_active_panel', next);
          else localStorage.removeItem('falcon_overview_active_panel');
        }
        return next;
      });
    },
    []
  );

  const closePopup = useCallback(() => {
    setActivePopup(null);
    setSelectedIdState(null);
    setSelectedEntity(null);
    setResolvedEntity(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('type');
      url.searchParams.delete('id');
      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
    }
  }, []);

  const togglePanel = useCallback(
    (panel: 'attention' | 'assets') => {
      setActivePanel((current) => {
        const next = current === panel ? null : panel;
        if (next && next !== current) {
          closePopup();
        }
        return next;
      });
    },
    [setActivePanel, closePopup]
  );

  // Active layers (legacy compat)
  const [activeLayers, setActiveLayers] = useState<LayerVisibility>({
    events: true,
    devices: true,
    poles: true,
    cableRoutes: true,
    cctv: true,
    sites: true,
  });

  // Staging GIS Map Layers (Section 6 defaults: Devices, Signal, Cases ON; Assets, Camera activity, Risk OFF)
  const [stagingMapLayers, setStagingMapLayers] = useState<StagingMapLayers>({
    assets: false,
    devices: true,
    signal: true,
    cameraActivity: false,
    cases: true,
    risk: false,
    // Map controls defaults: RT and FDC checked, FDP unchecked
    rt: true,
    fdc: true,
    fdp: false,
    // Cable layers: all unchecked (0 cables at site)
    fcbl: false,
    fdcbl: false,
    jnt: false,
    trunk: false,
  });

  const [mapStyle, setMapStyleState] = useState<MapStyleMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('falcon_overview_map_style');
      if (saved === 'street' || saved === 'satellite') return saved;
    }
    return 'satellite';
  });

  const setMapStyle = useCallback((style: MapStyleMode) => {
    setMapStyleState(style);
    if (typeof window !== 'undefined') {
      localStorage.setItem('falcon_overview_map_style', style);
    }
  }, []);

  const [is3dEnabled, setIs3dEnabled] = useState<boolean>(false);

  const toggleStagingLayer = useCallback((key: keyof StagingMapLayers) => {
    setStagingMapLayers((prev) => {
      if (key === 'assets') {
        const nextAssets = !prev.assets;
        // If turning Assets ON when both RT and FDC were unchecked, turn both back ON
        if (nextAssets && !prev.rt && !prev.fdc) {
          return { ...prev, assets: true, rt: true, fdc: true };
        }
        return { ...prev, assets: nextAssets };
      }
      return { ...prev, [key]: !prev[key] };
    });
  }, []);

  const setAssetSubLayer = useCallback((key: 'rt' | 'fdc' | 'fdp', checked: boolean) => {
    setStagingMapLayers((prev) => {
      const next = { ...prev, [key]: checked };
      // If both RT and FDC are unchecked, Assets toolbar toggle becomes inactive
      if (!next.rt && !next.fdc) {
        next.assets = false;
      } else if (checked && (key === 'rt' || key === 'fdc')) {
        next.assets = true;
      }
      return next;
    });
  }, []);

  const setCableSubLayer = useCallback((key: 'fcbl' | 'fdcbl' | 'jnt' | 'trunk', checked: boolean) => {
    setStagingMapLayers((prev) => ({ ...prev, [key]: checked }));
  }, []);

  const toggleLayer = useCallback((key: keyof LayerVisibility) => {
    setActiveLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const resetLayers = useCallback(() => {
    setActiveLayers({
      events: true,
      devices: true,
      poles: true,
      cableRoutes: true,
      cctv: true,
      sites: true,
    });
  }, []);

  const [toastNotification, setToastNotification] = useState<string | null>(null);
  const [flyToSignal, setFlyToSignal] = useState<{
    id: string;
    type: EntityType;
    coordinates: { x: number; y: number; lat?: number; lng?: number } | null;
    timestamp: number;
  } | null>(null);

  const [activeAssetPulse, setActiveAssetPulse] = useState<string | null>(null);
  const [timeMode, setTimeMode] = useState<'Active now' | 'History'>('Active now');
  const [historyRange, setHistoryRange] = useState<string>('Last 24 hours');
  const [scrubPercent, setScrubPercent] = useState<number>(100);

  const [liveState, setLiveState] = useState<'live' | 'paused'>('live');
  const [refreshInterval, setRefreshInterval] = useState<number>(15);
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string>('5 min ago');
  const [lastFetchTimestamp, setLastFetchTimestamp] = useState<number>(() => Date.now() - 5000);
  const [isShimmering, setIsShimmering] = useState<boolean>(false);

  const [summaryFilter, setSummaryFilterState] = useState<'events' | 'cases' | 'attention' | null>(null);
  const [assetTypeFilter, setAssetTypeFilter] = useState<'all' | 'pole' | 'span' | 'device'>('all');

  const setSummaryFilter: React.Dispatch<React.SetStateAction<'events' | 'cases' | 'attention' | null>> = useCallback(
    (action) => {
      setSummaryFilterState(action);
    },
    []
  );

  const toggleSummaryFilter = useCallback(
    (filter: 'events' | 'cases' | 'attention') => {
      setSummaryFilterState((prev) => {
        if (prev === filter) {
          // Deactivate
          setActivePanelState(null);
          setKpiFilterState('all');
          return null;
        }
        // Activate
        setActivePanelState('attention');
        if (filter === 'attention') {
          setKpiFilterState('attention');
        } else {
          setKpiFilterState('all');
        }
        return filter;
      });
    },
    []
  );

  const [chipCountMode, setChipCountMode] = useState<'list' | 'map'>(CHIP_COUNT_MODE);
  const metrics = useMemo(() => getOverviewMetrics(chipCountMode), [chipCountMode]);

  // Single source of truth counts derived from staging fixtures
  const totalDevices = metrics.devicesCount; // 2
  const onlineDevices = metrics.onlineDevicesCount; // 2
  const offlineDevices = 0;
  const staleDevices = 0;
  const needingAttentionCount = metrics.attentionDevicesCount; // 0 Devices needing attention
  const bellBadgeCount = metrics.bellBadgeCount; // 33
  const attentionDevices = metrics.bellBadgeCount; // 33 for bell button badge

  // Events & Cases counts matching staging target
  const eventsCount = metrics.eventsChipCount; // 30 in list mode, 1 in map mode
  const openCasesCount = metrics.openCasesCount; // 3

  // Asset counts matching staging
  const polesCount = metrics.unlocatedAssetsCount; // 58 Assets
  const cableSpansCount = metrics.cablesCount; // 0 Cables
  const cablesLengthKm = 0;
  const devicesCount = metrics.devicesCount; // 2 Devices
  const camerasCount = 2;
  const sitesCount = 1;
  const totalFeaturesCount = metrics.totalAssetsBadgeCount; // 60 = 58 unlocated + 0 cables + 2 devices
  const rtCount = metrics.rtCount; // 8
  const fdcCount = metrics.fdcCount; // 50
  const unlocatedAssetsCount = metrics.unlocatedAssetsCount; // 58

  const setKpiFilter = useCallback((filter: KpiFilter) => {
    setKpiFilterState((prev) => (prev === filter ? 'all' : filter));
  }, []);

  const clearKpiFilters = useCallback(() => {
    setKpiFilterState('all');
  }, []);

  // Shared selectEntity implementation
  const selectEntity = useCallback(
    (
      type: EntityType,
      id: string | null,
      options?: { fly?: boolean; source?: 'panel' | 'map' | 'url' | 'search'; openPanel?: boolean }
    ) => {
      if (!id) {
        setSelectedIdState(null);
        setSelectedEntity(null);
        setResolvedEntity(null);
        setActivePopup(null);
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.delete('type');
          url.searchParams.delete('id');
          window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
        }
        return;
      }

      const formattedId = formatId(id);
      const rawId = /^(TPG|TGP)_/i.test(id) ? id : id.replace(/-/g, '_');
      const resolved = resolveEntityData(type, id);

      setSelectedIdState(rawId);
      setSelectedEntity({ type, id: formattedId, rawId });
      setResolvedEntity(resolved);

      // Ensure relevant GIS layer is visible when selecting an entity
      if (type === 'device') {
        if (!stagingMapLayers.devices) {
          setStagingMapLayers((prev) => ({ ...prev, devices: true }));
          setToastNotification(`Devices layer turned on to show ${formattedId}`);
        }
      } else if (type === 'asset' || type === 'pole') {
        const assetGroup = resolved.data?.assetType as 'rt' | 'fdc' | undefined;
        if (!stagingMapLayers.assets || (assetGroup && !stagingMapLayers[assetGroup])) {
          setStagingMapLayers((prev) => ({
            ...prev,
            assets: true,
            ...(assetGroup ? { [assetGroup]: true } : {}),
          }));
          setToastNotification(`Assets layer turned on to show ${formattedId}`);
        }
      } else if (type === 'case') {
        if (!stagingMapLayers.cases) {
          setStagingMapLayers((prev) => ({ ...prev, cases: true }));
          setToastNotification(`Cases layer turned on to show ${formattedId}`);
        }
      }

      // Update URL deep link
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.set('type', type);
        url.searchParams.set('id', formattedId);
        window.history.replaceState({}, '', url.pathname + url.search);
      }

      // Emit fly-to signal if item has location and fly option not disabled
      if (resolved.hasLocation && resolved.coordinates && options?.fly !== false) {
        setFlyToSignal({
          id: formattedId,
          type,
          coordinates: {
            x: resolved.coordinates.x,
            y: resolved.coordinates.y,
            lat: resolved.coordinates.lat,
            lng: resolved.coordinates.lng,
          },
          timestamp: Date.now(),
        });
      }

      // Set active popup (unlocated records open centered card)
      setActivePopup({
        type,
        id: formattedId,
        unlocated: !resolved.hasLocation,
        data: resolved,
      });
    },
    [stagingMapLayers]
  );

  const setSelectedId = useCallback(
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
      else if (upper.startsWith('CBL')) type = 'span';
      else if (upper.startsWith('CAS')) type = 'case';
      selectEntity(type, id);
    },
    [selectEntity]
  );

  const clearSelection = useCallback(() => {
    closePopup();
  }, [closePopup]);

  // Deep Link handling on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initial = parseSelectionFromUrl(window.location.search);
    if (initial) {
      selectEntity(initial.type, initial.id, { fly: true, source: 'url' });
    }
  }, [selectEntity]);

  const triggerAssetPulse = useCallback((assetClass: 'poles' | 'cables' | 'cameras' | 'sites') => {
    setActiveAssetPulse(assetClass);
    setTimeout(() => {
      setActiveAssetPulse(null);
    }, 1500);
  }, []);

  const refreshNow = useCallback(() => {
    setIsShimmering(true);
    setLastFetchTimestamp(Date.now());
    setLastUpdatedTime('Just now');
    setTimeout(() => setIsShimmering(false), 500);
  }, []);

  const value: OverviewContextType = {
    summaryFilter,
    setSummaryFilter,
    toggleSummaryFilter,
    assetTypeFilter,
    setAssetTypeFilter,
    chipCountMode,
    setChipCountMode,
    eventsCount,
    openCasesCount,
    needingAttentionCount,
    cableSpansCount,
    devicesCount,
    bellBadgeCount,
    rtCount,
    fdcCount,
    unlocatedAssetsCount,
    kpiFilter,
    setKpiFilter,
    clearKpiFilters,
    selectedId,
    setSelectedId,
    selectedEntity,
    resolvedEntity,
    selectEntity,
    clearSelection,
    activePopup,
    setActivePopup,
    closePopup,
    activePanel,
    setActivePanel,
    togglePanel,
    activeLayers,
    setActiveLayers,
    toggleLayer,
    resetLayers,
    stagingMapLayers,
    toggleStagingLayer,
    setAssetSubLayer,
    setCableSubLayer,
    mapStyle,
    setMapStyle,
    is3dEnabled,
    setIs3dEnabled,
    toastNotification,
    setToastNotification,
    flyToSignal,
    activeAssetPulse,
    triggerAssetPulse,
    totalDevices,
    onlineDevices,
    offlineDevices,
    staleDevices,
    attentionDevices,
    polesCount,
    cablesLengthKm,
    camerasCount,
    sitesCount,
    totalFeaturesCount,
    timeMode,
    setTimeMode,
    historyRange,
    setHistoryRange,
    scrubPercent,
    setScrubPercent,
    liveState,
    setLiveState,
    refreshInterval,
    setRefreshInterval,
    lastUpdatedTime,
    lastFetchTimestamp,
    refreshNow,
    isShimmering,
  };

  return <OverviewContext.Provider value={value}>{children}</OverviewContext.Provider>;
};

export const useOverview = () => {
  const context = useContext(OverviewContext);
  if (!context) {
    throw new Error('useOverview must be used within an OverviewProvider');
  }
  return context;
};
