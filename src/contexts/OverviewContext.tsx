import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { formatId } from '@/lib/utils';
import {
  type EntityType,
  type SelectedEntity,
  type ResolvedEntityData,
  resolveEntityData,
  parseSelectionFromUrl,
} from '@/lib/selection';
import { events as seedEvents } from '@/data/events';
import { getOverviewMetrics } from '@/data/overviewStagingFixtures';
import { THREAT_IDS } from '@/features/threats/config';
import { threatById } from '@/features/threats/rules';
import type { ThreatId } from '@/features/threats/types';
import type { DateRange } from '@/lib/calendar';
import type { MapInfoKey } from '@/features/mapInfo/types';

export interface StagingMapLayers {
  /** Cameras. Events are not a map layer of devices: each threat has its own switch (`threatsOff`). */
  devices: boolean;
  rollers: boolean;
  signal: boolean;
  cameraActivity: boolean;
  // Assets
  rt: boolean;
  fdc: boolean;
  fdp: boolean;
  // Cables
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

  // Panel state: one at a time. Needs attention is open from the start on a wide screen
  activePanel: 'attention' | 'assets' | 'field' | null;
  setActivePanel: React.Dispatch<React.SetStateAction<'attention' | 'assets' | 'field' | null>>;

  // Map layers
  stagingMapLayers: StagingMapLayers;
  setMapLayer: (key: keyof StagingMapLayers, on: boolean) => void;
  /** The threats whose events are hidden, on the map and in the Needs attention list. */
  threatsOff: readonly ThreatId[];
  setThreatOn: (id: ThreatId, on: boolean) => void;
  showAllThreats: () => void;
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

  // The chip that opens a tab of the Needs attention panel
  summaryFilter: SummaryFilter | null;
  setSummaryFilter: React.Dispatch<React.SetStateAction<SummaryFilter | null>>;
  toggleSummaryFilter: (filter: SummaryFilter) => void;
  needingAttentionCount: number;
  cableSpansCount: number;
  devicesCount: number;

  // Calculated single source of truth counts
  onlineDevices: number;
  offlineDevices: number;

  // Asset counts
  polesCount: number;

  // Time & Live simulation state
  /** The dates of the past events that show, or null for the events that wait now. */
  pastRange: DateRange | null;
  setPastRange: (range: DateRange | null) => void;

  // Live data feed
  liveState: 'live' | 'paused';
  setLiveState: (state: 'live' | 'paused') => void;
  refreshInterval: number; // in seconds
}

/** Seconds between two refreshes of the live feed. */
const REFRESH_INTERVAL_SECONDS = 15;

const threatOfEvent = (id: string) => seedEvents.find((event) => formatId(event.id) === id)?.threatId;
/** The network and the devices do not change while the app runs. */
const METRICS = getOverviewMetrics();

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

  // The command center opens with its urgent list, unless the screen is too narrow to keep the map useful
  const [activePanel, setActivePanel] = useState<'attention' | 'assets' | 'field' | null>(() => (typeof window !== 'undefined' && window.innerWidth >= 1280 ? 'attention' : null));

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

  // Events come first: the map opens with cameras, main cabinets and rollers. The 2,539 distribution
  // points and the cables between them are one switch away in Layers.
  const [stagingMapLayers, setStagingMapLayers] = useState<StagingMapLayers>({
    devices: true,
    rollers: true,
    signal: false,
    cameraActivity: false,
    rt: true,
    fdc: true,
    fdp: false,
    fcbl: false,
    fdcbl: false,
    jnt: false,
    trunk: false,
  });
  // Read by selectEntity, which must not change with every switch.
  const layersRef = useRef(stagingMapLayers);
  layersRef.current = stagingMapLayers;
  const setMapLayer = useCallback((key: keyof StagingMapLayers, on: boolean) => setStagingMapLayers((prev) => ({ ...prev, [key]: on })), []);

  // "?off=theft" hides a threat, so a view can be shared and survives a reload.
  const [threatsOff, setThreatsOff] = useState<readonly ThreatId[]>(() => {
    const off = typeof window === 'undefined' ? [] : (new URLSearchParams(window.location.search).get('off') ?? '').split(',');
    return THREAT_IDS.filter((id) => off.includes(id));
  });
  const threatsOffRef = useRef(threatsOff);
  threatsOffRef.current = threatsOff;
  const showAllThreats = useCallback(() => setThreatsOff([]), []);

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

  /** Shows or hides the events of a threat. A popup of a hidden event closes with it. */
  const setThreatOn = useCallback(
    (id: ThreatId, on: boolean) => {
      setThreatsOff((prev) => THREAT_IDS.filter((item) => (item === id ? !on : prev.includes(item))));
      if (!on && activePopup?.type === 'event' && threatOfEvent(activePopup.id) === id) closePopup();
    },
    [activePopup, closePopup],
  );

  const [toastNotification, setToastNotification] = useState<string | null>(null);
  const [flyToSignal, setFlyToSignal] = useState<{
    id: string;
    type: EntityType;
    coordinates: { x: number; y: number; lat?: number; lng?: number } | null;
    timestamp: number;
  } | null>(null);

  const [pastRange, setPastDates] = useState<DateRange | null>(null);

  const [liveState, setLiveState] = useState<'live' | 'paused'>('live');
  const [summaryFilter, setSummaryFilter] = useState<SummaryFilter | null>(null);

  /** Other events come up, so what was open about the ones before closes. */
  const setPastRange = useCallback(
    (range: DateRange | null) => {
      closePopup();
      setSummaryFilter(null);
      setPastDates(range);
    },
    [closePopup],
  );

  /** Turns a stats bar chip on, with the Needs attention panel, or off again. */
  const toggleSummaryFilter = useCallback((filter: SummaryFilter) => {
    const next = summaryFilter === filter ? null : filter;
    setSummaryFilter(next);
    setActivePanel(next ? 'attention' : null);
  }, [summaryFilter]);

  const onlineDevices = METRICS.onlineDevicesCount;
  const offlineDevices = METRICS.offlineDevicesCount;
  const needingAttentionCount = METRICS.attentionDevicesCount;
  const polesCount = METRICS.assetsCount;
  const cableSpansCount = METRICS.cablesCount;
  const devicesCount = METRICS.devicesCount;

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

      // A picked record is always visible: its layer or threat turns on, with a notice.
      const layers = layersRef.current;
      const reveal = (key: keyof StagingMapLayers | undefined, name: string) => {
        if (!key || layers[key]) return;
        setMapLayer(key, true);
        setToastNotification(`${name} turned on to show ${resolved.data?.code ?? formattedId}`);
      };
      if (type === 'event') {
        const threatId = threatOfEvent(formattedId);
        if (threatId && threatsOffRef.current.includes(threatId)) {
          setThreatsOff((prev) => prev.filter((item) => item !== threatId));
          setToastNotification(`${threatById(threatId).name} turned on to show ${formattedId}`);
        }
      } else if (type === 'device') {
        reveal('devices', 'Cameras');
      } else if (type === 'asset' || type === 'pole') {
        const kind = resolved.data?.assetType as AssetLayerKey | undefined;
        // Assets without a kind are the rollers. A pole of the older register has no layer.
        reveal(kind ?? (type === 'asset' ? 'rollers' : undefined), kind ? kind.toUpperCase() : 'Rollers');
      } else if (type === 'span') {
        const kind = resolved.data?.cableType as CableLayerKey | undefined;
        reveal(kind, (kind ?? '').toUpperCase());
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
    [setMapLayer]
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
    needingAttentionCount,
    cableSpansCount,
    devicesCount,
    selectedEntity,
    resolvedEntity,
    selectEntity,
    activePopup,
    closePopup,
    activePanel,
    setActivePanel,
    stagingMapLayers,
    setMapLayer,
    threatsOff,
    setThreatOn,
    showAllThreats,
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
    pastRange,
    setPastRange,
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
