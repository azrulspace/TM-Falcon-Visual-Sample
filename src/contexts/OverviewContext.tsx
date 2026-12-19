import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { formatId } from '@/lib/utils';
import {
  type EntityType,
  type SelectedEntity,
  type ResolvedEntityData,
  resolveEntityData,
  parseSelectionFromUrl,
} from '@/lib/selection';
import { getOverviewEvents, getOverviewMapEvents, getOverviewMetrics, type StagingEvent } from '@/data/overviewStagingFixtures';
import type { DateRange } from '@/lib/calendar';
import type { MapInfoKey } from '@/features/mapInfo/types';

export interface StagingMapLayers {
  assets: boolean;
  devices: boolean;
  signal: boolean;
  cameraActivity: boolean;
  // Asset sub-layers (Map controls)
  rt: boolean;
  fdc: boolean;
  fdp: boolean;
  // Cable sub-layers (Map controls)
  fcbl: boolean;
  fdcbl: boolean;
  jnt: boolean;
  trunk: boolean;
}

export type MapStyleMode = 'satellite' | 'street';
export type AssetLayerKey = 'rt' | 'fdc' | 'fdp';
export type CableLayerKey = 'fcbl' | 'fdcbl' | 'jnt' | 'trunk';
/** The stats bar chips that open the Needs attention panel. */
export type SummaryFilter = 'events' | 'attention';

export interface OverviewContextType {
  // Selection
  selectedEntity: SelectedEntity | null;
  resolvedEntity: ResolvedEntityData | null;
  selectEntity: (
    type: EntityType,
    id: string | null,
    options?: { fly?: boolean; source?: 'panel' | 'map' | 'url' | 'search'; openPanel?: boolean }
  ) => void;

  // Popup state
  activePopup: {
    type: EntityType;
    id: string;
    unlocated?: boolean;
    data: ResolvedEntityData;
  } | null;
  closePopup: () => void;

  // Panel state: 'attention' | 'assets' | 'field' | null (One at a time, collapsed by default)
  activePanel: 'attention' | 'assets' | 'field' | null;
  setActivePanel: React.Dispatch<React.SetStateAction<'attention' | 'assets' | 'field' | null>>;

  // Map layers
  stagingMapLayers: StagingMapLayers;
  toggleStagingLayer: (key: keyof StagingMapLayers) => void;
  setAssetSubLayer: (key: AssetLayerKey, checked: boolean) => void;
  setCableSubLayer: (key: CableLayerKey, checked: boolean) => void;
  /** The map information layer that is on (weather, trees, floods, buildings or traffic). */
  mapInfoLayer: MapInfoKey | null;
  setMapInfoLayer: (layer: MapInfoKey | null) => void;
  mapStyle: MapStyleMode;
  setMapStyle: (style: MapStyleMode) => void;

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

  // Summary row filter & staging metric counts
  summaryFilter: SummaryFilter | null;
  setSummaryFilter: React.Dispatch<React.SetStateAction<SummaryFilter | null>>;
  toggleSummaryFilter: (filter: SummaryFilter) => void;
  /** Loaded events, with a plus when more are waiting ("30+"). */
  eventsCountLabel: string;
  /** The loaded events of the list: waiting now, or captured in the picked History dates. */
  overviewEvents: StagingEvent[];
  /** Every event of that window, for the map markers. */
  overviewMapEvents: StagingEvent[];
  needingAttentionCount: number;
  cableSpansCount: number;
  devicesCount: number;

  // Calculated single source of truth counts
  /** Bell badge text, with a plus when more events are waiting ("32+"). */
  bellBadgeLabel: string;
  onlineDevices: number;
  offlineDevices: number;

  // Asset counts
  polesCount: number;
  /** Assets, cables and devices together. */
  totalFeaturesCount: number;

  // Time & Live simulation state
  timeMode: 'Active now' | 'History';
  setTimeMode: (mode: 'Active now' | 'History') => void;
  /** The picked dates of History, or null until dates are picked. */
  historyRange: DateRange | null;
  setHistoryRange: (range: DateRange | null) => void;

  // Live data feed
  liveState: 'live' | 'paused';
  setLiveState: (state: 'live' | 'paused') => void;
  refreshInterval: number; // in seconds
}

/** Seconds between two refreshes of the live feed. */
const REFRESH_INTERVAL_SECONDS = 15;

const OverviewContext = createContext<OverviewContextType | undefined>(undefined);

export const OverviewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity | null>(null);
  const [resolvedEntity, setResolvedEntity] = useState<ResolvedEntityData | null>(null);
  const [activePopup, setActivePopup] = useState<{
    type: EntityType;
    id: string;
    unlocated?: boolean;
    data: ResolvedEntityData;
  } | null>(null);

  // Overview panel, collapsed by default
  const [activePanel, setActivePanel] = useState<'attention' | 'assets' | 'field' | null>(null);

  const closePopup = useCallback(() => {
    setActivePopup(null);
    setSelectedEntity(null);
    setResolvedEntity(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('type');
      url.searchParams.delete('id');
      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
    }
  }, []);

  // Every layer starts on, as in staging. Trunk cables start off: the site has none.
  const [stagingMapLayers, setStagingMapLayers] = useState<StagingMapLayers>({
    assets: true,
    devices: true,
    signal: true,
    cameraActivity: true,
    rt: true,
    fdc: true,
    fdp: true,
    fcbl: true,
    fdcbl: true,
    jnt: true,
    trunk: false,
  });

  const [mapInfoLayer, setMapInfoLayer] = useState<MapInfoKey | null>(null);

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

  const toggleStagingLayer = useCallback((key: keyof StagingMapLayers) => {
    setStagingMapLayers((prev) => {
      if (key === 'assets') {
        const nextAssets = !prev.assets;
        // Turning Assets on with every asset layer unchecked checks them all again.
        if (nextAssets && !prev.rt && !prev.fdc && !prev.fdp) {
          return { ...prev, assets: true, rt: true, fdc: true, fdp: true };
        }
        return { ...prev, assets: nextAssets };
      }
      return { ...prev, [key]: !prev[key] };
    });
  }, []);

  const setAssetSubLayer = useCallback((key: AssetLayerKey, checked: boolean) => {
    setStagingMapLayers((prev) => {
      const next = { ...prev, [key]: checked };
      // The Assets toggle is off when no asset layer is checked.
      if (!next.rt && !next.fdc && !next.fdp) next.assets = false;
      else if (checked) next.assets = true;
      return next;
    });
  }, []);

  const setCableSubLayer = useCallback((key: CableLayerKey, checked: boolean) => {
    setStagingMapLayers((prev) => ({ ...prev, [key]: checked }));
  }, []);

  const [toastNotification, setToastNotification] = useState<string | null>(null);
  const [flyToSignal, setFlyToSignal] = useState<{
    id: string;
    type: EntityType;
    coordinates: { x: number; y: number; lat?: number; lng?: number } | null;
    timestamp: number;
  } | null>(null);

  const [timeMode, setTimeMode] = useState<'Active now' | 'History'>('Active now');
  const [historyRange, setHistoryRange] = useState<DateRange | null>(null);

  const [liveState, setLiveState] = useState<'live' | 'paused'>('live');
  const [summaryFilter, setSummaryFilter] = useState<SummaryFilter | null>(null);

  /** Turns a stats bar chip on, with the Needs attention panel, or off again. */
  const toggleSummaryFilter = useCallback((filter: SummaryFilter) => {
    const next = summaryFilter === filter ? null : filter;
    setSummaryFilter(next);
    setActivePanel(next ? 'attention' : null);
  }, [summaryFilter]);

  const metrics = useMemo(() => getOverviewMetrics({ mode: timeMode, range: historyRange }), [timeMode, historyRange]);
  const overviewEvents = useMemo(() => getOverviewEvents({ mode: timeMode, range: historyRange }).list, [timeMode, historyRange]);
  const overviewMapEvents = useMemo(() => getOverviewMapEvents({ mode: timeMode, range: historyRange }), [timeMode, historyRange]);

  const onlineDevices = metrics.onlineDevicesCount;
  const offlineDevices = metrics.offlineDevicesCount;
  const needingAttentionCount = metrics.attentionDevicesCount;
  const bellBadgeLabel = metrics.bellBadgeLabel;
  const eventsCountLabel = metrics.eventsLabel;
  const polesCount = metrics.assetsCount;
  const cableSpansCount = metrics.cablesCount;
  const devicesCount = metrics.devicesCount;
  const totalFeaturesCount = metrics.totalAssetsBadgeCount;

  // Shared selectEntity implementation
  const selectEntity = useCallback(
    (
      type: EntityType,
      id: string | null,
      options?: { fly?: boolean; source?: 'panel' | 'map' | 'url' | 'search'; openPanel?: boolean }
    ) => {
      if (!id) {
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

      setSelectedEntity({ type, id: formattedId, rawId });
      setResolvedEntity(resolved);

      // Ensure relevant GIS layer is visible when selecting an entity
      if (type === 'device') {
        if (!stagingMapLayers.devices) {
          setStagingMapLayers((prev) => ({ ...prev, devices: true }));
          setToastNotification(`Devices layer turned on to show ${formattedId}`);
        }
      } else if (type === 'asset' || type === 'pole') {
        const assetGroup = resolved.data?.assetType as AssetLayerKey | undefined;
        if (!stagingMapLayers.assets || (assetGroup && !stagingMapLayers[assetGroup])) {
          setStagingMapLayers((prev) => ({
            ...prev,
            assets: true,
            ...(assetGroup ? { [assetGroup]: true } : {}),
          }));
          setToastNotification(`Assets layer turned on to show ${formattedId}`);
        }
      } else if (type === 'span') {
        const cableGroup = resolved.data?.cableType as CableLayerKey | undefined;
        if (cableGroup && !stagingMapLayers[cableGroup]) {
          setStagingMapLayers((prev) => ({ ...prev, [cableGroup]: true }));
          setToastNotification(`${cableGroup.toUpperCase()} layer turned on to show ${resolved.title}`);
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

  // Deep Link handling on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initial = parseSelectionFromUrl(window.location.search);
    if (initial) {
      selectEntity(initial.type, initial.id, { fly: true, source: 'url' });
    }
  }, [selectEntity]);

  const value: OverviewContextType = {
    summaryFilter,
    setSummaryFilter,
    toggleSummaryFilter,
    eventsCountLabel,
    overviewEvents,
    overviewMapEvents,
    needingAttentionCount,
    cableSpansCount,
    devicesCount,
    bellBadgeLabel,
    selectedEntity,
    resolvedEntity,
    selectEntity,
    activePopup,
    closePopup,
    activePanel,
    setActivePanel,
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
    flyToSignal,
    onlineDevices,
    offlineDevices,
    polesCount,
    totalFeaturesCount,
    timeMode,
    setTimeMode,
    historyRange,
    setHistoryRange,
    liveState,
    setLiveState,
    refreshInterval: REFRESH_INTERVAL_SECONDS,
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
