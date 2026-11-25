import React, { useState, useEffect, useRef } from 'react';
import {
  Info,
  Database,
  Router,
  Radio,
  Activity,
  Folder,
  ShieldAlert,
  Layers,
  X,
  Server,
  HardDrive,
  Disc,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { useUiMode } from '@/hooks/useUiMode';
import type { StagingMapLayers, MapStyleMode } from '@/contexts/OverviewContext';
import { OVERVIEW_Z_INDEX } from './overviewLayers';

export interface MapLayersToolbarProps {
  stagingMapLayers: StagingMapLayers;
  onToggleStagingLayer: (key: keyof StagingMapLayers) => void;
  onSetAssetSubLayer: (key: 'rt' | 'fdc' | 'fdp', checked: boolean) => void;
  onSetCableSubLayer: (key: 'fcbl' | 'fdcbl' | 'jnt' | 'trunk', checked: boolean) => void;
  mapStyle: MapStyleMode;
  onMapStyleChange: (style: MapStyleMode) => void;
  is3dEnabled: boolean;
  on3dEnabledChange: (enabled: boolean) => void;
  rtCount?: number;
  fdcCount?: number;
  maxPanelHeight?: number;
  className?: string;
}

/**
 * 8-button staging bottom-left toolbar + Info Legend + Map Controls panel (Section 6 & 7.3).
 * Always visible in all states; popovers anchor strictly above the toolbar without covering it.
 */
export const MapLayersToolbar: React.FC<MapLayersToolbarProps> = ({
  stagingMapLayers,
  onToggleStagingLayer,
  onSetAssetSubLayer,
  onSetCableSubLayer,
  mapStyle,
  onMapStyleChange,
  is3dEnabled,
  on3dEnabledChange,
  rtCount = 8,
  fdcCount = 50,
  maxPanelHeight,
  className = '',
}) => {
  const { resolvedMode } = useUiMode();
  const isTablet = resolvedMode === 'tablet';

  const [infoOpen, setInfoOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close popovers on outside click or Escape
  useEffect(() => {
    if (!infoOpen && !controlsOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInfoOpen(false);
        setControlsOpen(false);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setInfoOpen(false);
        setControlsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [infoOpen, controlsOpen]);

  const btnSizeClass = isTablet ? 'size-11' : 'size-8';
  const iconSizeClass = isTablet ? 'size-4.5 shrink-0' : 'size-4 shrink-0';

  const panelMaxH = maxPanelHeight
    ? `${Math.max(220, Math.min(480, maxPanelHeight))}px`
    : 'calc(100vh - 240px)';

  return (
    <div ref={containerRef} className={`relative pointer-events-auto select-none ${className}`}>
      {/* ================= INFO SYMBOL LEGEND POPOVER (anchored above toolbar) ================= */}
      {infoOpen && (
        <div
          style={{
            zIndex: OVERVIEW_Z_INDEX.mapControlsPanel,
            maxHeight: panelMaxH,
          }}
          className="absolute bottom-[calc(100%+10px)] left-0 w-[268px] flex flex-col rounded-xl border border-border bg-popover shadow-2xl overflow-hidden text-xs animate-in fade-in-50 slide-in-from-bottom-2 duration-150"
          role="dialog"
          aria-label="Map legend and symbols"
          data-testid="map-info-legend-panel"
        >
          <div className="flex items-center justify-between h-10 px-3.5 border-b border-border bg-card shrink-0">
            <span className="text-xs font-semibold text-foreground">Map legend</span>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Close map legend"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
            <div className="space-y-2">
              <span className="text-[11px] font-medium text-muted-foreground block">Assets</span>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="size-4 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0">
                    <Server className="size-2.5" />
                  </span>
                  <span className="text-foreground">RT · Remote Terminal</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="size-4 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <HardDrive className="size-2.5" />
                  </span>
                  <span className="text-foreground">FDC · Fiber Distribution Cabinet</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="size-4 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0">
                    <Disc className="size-2.5" />
                  </span>
                  <span className="text-foreground">FDP · Fiber Distribution Point</span>
                </div>
              </div>
            </div>

            <div className="border-t border-border/60 pt-2.5 space-y-2">
              <span className="text-[11px] font-medium text-muted-foreground block">
                Events &amp; Devices
              </span>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="size-4 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center border border-white/80 shrink-0">
                    !
                  </span>
                  <span className="text-foreground">Active events on device</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="size-4 rounded-full bg-purple-600 text-white text-[9px] font-bold flex items-center justify-center border border-white/80 shrink-0">
                    C
                  </span>
                  <span className="text-foreground">Linked open case(s)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="size-4 rounded-full bg-emerald-600 text-white text-[9px] font-bold flex items-center justify-center border border-white/80 shrink-0">
                    D
                  </span>
                  <span className="text-foreground">Online device</span>
                </div>
              </div>
            </div>

            <div className="border-t border-border/60 pt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" />
                <span>Online</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-rose-500" />
                <span>Offline</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-slate-400" />
                <span>Stale</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ================= MAP CONTROLS PANEL (anchored above toolbar, never covers toolbar) ================= */}
      {controlsOpen && (
        <div
          style={{
            zIndex: OVERVIEW_Z_INDEX.mapControlsPanel,
            maxHeight: panelMaxH,
          }}
          className="absolute bottom-[calc(100%+10px)] left-0 w-[264px] flex flex-col rounded-xl border border-border bg-popover shadow-2xl overflow-hidden text-xs animate-in fade-in-50 slide-in-from-bottom-2 duration-150"
          role="dialog"
          aria-label="Map controls"
          data-testid="map-controls-panel"
        >
          {/* Fixed Header */}
          <div className="flex items-center justify-between h-10 px-3.5 border-b border-border bg-card shrink-0">
            <span className="text-xs font-semibold text-foreground">Map controls</span>
            <button
              type="button"
              onClick={() => setControlsOpen(false)}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Close map controls"
            >
              <X className="size-3.5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
            {/* 1. Asset layers (RT 8, FDC 50, FDP) */}
            <div className="space-y-2">
              <span className="text-[11px] font-medium text-muted-foreground block">
                Asset layers
              </span>
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer text-foreground hover:text-foreground/90">
                  <span className="flex items-center gap-2.5">
                    <Checkbox
                      checked={stagingMapLayers.rt}
                      onCheckedChange={(checked) => onSetAssetSubLayer('rt', Boolean(checked))}
                    />
                    <span className="size-5 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0">
                      <Server className="size-2.5" />
                    </span>
                    <span className="text-xs font-medium">RT</span>
                  </span>
                  <span className="text-xs font-mono text-muted-foreground tabular-nums">
                    {rtCount}
                  </span>
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer text-foreground hover:text-foreground/90">
                  <span className="flex items-center gap-2.5">
                    <Checkbox
                      checked={stagingMapLayers.fdc}
                      onCheckedChange={(checked) => onSetAssetSubLayer('fdc', Boolean(checked))}
                    />
                    <span className="size-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <HardDrive className="size-2.5" />
                    </span>
                    <span className="text-xs font-medium">FDC</span>
                  </span>
                  <span className="text-xs font-mono text-muted-foreground tabular-nums">
                    {fdcCount}
                  </span>
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer text-foreground hover:text-foreground/90">
                  <span className="flex items-center gap-2.5">
                    <Checkbox
                      checked={stagingMapLayers.fdp}
                      onCheckedChange={(checked) => onSetAssetSubLayer('fdp', Boolean(checked))}
                    />
                    <span className="size-5 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0">
                      <Disc className="size-2.5" />
                    </span>
                    <span className="text-xs font-medium">FDP</span>
                  </span>
                </label>
              </div>
            </div>

            {/* 2. Cable layers (FCBL, FDCBL, JNT, TRUNK — all unchecked, 0 cables) */}
            <div className="space-y-2 border-t border-border/60 pt-3">
              <span className="text-[11px] font-medium text-muted-foreground block">
                Cable layers
              </span>
              <div className="space-y-2">
                <label className="flex items-center gap-2.5 cursor-pointer text-foreground">
                  <Checkbox
                    checked={stagingMapLayers.fcbl}
                    onCheckedChange={(checked) => onSetCableSubLayer('fcbl', Boolean(checked))}
                  />
                  <span className="w-4 h-[2px] rounded-full bg-teal-400 shrink-0" />
                  <span className="text-xs font-medium">FCBL</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-foreground">
                  <Checkbox
                    checked={stagingMapLayers.fdcbl}
                    onCheckedChange={(checked) => onSetCableSubLayer('fdcbl', Boolean(checked))}
                  />
                  <span className="w-4 h-[2px] rounded-full bg-orange-500 shrink-0" />
                  <span className="text-xs font-medium">FDCBL</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-foreground">
                  <Checkbox
                    checked={stagingMapLayers.jnt}
                    onCheckedChange={(checked) => onSetCableSubLayer('jnt', Boolean(checked))}
                  />
                  <span className="w-4 h-[2px] rounded-full bg-amber-400 shrink-0" />
                  <span className="text-xs font-medium">JNT</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-foreground">
                  <Checkbox
                    checked={stagingMapLayers.trunk}
                    onCheckedChange={(checked) => onSetCableSubLayer('trunk', Boolean(checked))}
                  />
                  <span className="w-4 h-[2px] rounded-full bg-slate-400 shrink-0" />
                  <span className="text-xs font-medium">TRUNK</span>
                </label>
              </div>
            </div>

            {/* 3. Map style (Street / Satellite) */}
            <div className="space-y-2 border-t border-border/60 pt-3">
              <span className="text-[11px] font-medium text-muted-foreground block">
                Map style
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted/60 border border-border">
                <button
                  type="button"
                  onClick={() => onMapStyleChange('street')}
                  aria-pressed={mapStyle === 'street'}
                  className={`py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    mapStyle === 'street'
                      ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Street
                </button>
                <button
                  type="button"
                  onClick={() => onMapStyleChange('satellite')}
                  aria-pressed={mapStyle === 'satellite'}
                  className={`py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    mapStyle === 'satellite'
                      ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Satellite
                </button>
              </div>

              {/* 3D Terrain & Sky Toggle (Section 7.3 — default false / flat pitch 0) */}
              <div className="flex items-center justify-between pt-2">
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-foreground">3D</span>
                  <span className="text-[10px] text-muted-foreground">
                    Terrain elevation &amp; tilt
                  </span>
                </div>
                <Switch
                  checked={is3dEnabled}
                  onCheckedChange={on3dEnabledChange}
                  aria-label="Toggle 3D terrain view"
                />
              </div>
            </div>

            {/* 4. Status legend row */}
            <div className="border-t border-border/60 pt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" />
                <span>Online</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-rose-500" />
                <span>Offline</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-slate-400" />
                <span>Stale</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ================= 8-BUTTON HORIZONTAL TOOLBAR (ALWAYS VISIBLE) ================= */}
      <div
        className={`flex items-center ${
          isTablet ? 'h-[52px] px-1.5 py-1 gap-1.5' : 'h-[42px] px-1.5 py-1 gap-1'
        } rounded-xl border border-border bg-popover/95 shadow-xl transition-colors`}
        data-testid="map-layers-toolbar"
        role="toolbar"
        aria-label="Map layers and controls toolbar"
      >
        {/* 1. Info (opens symbol legend — not a layer toggle) */}
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => {
                  setControlsOpen(false);
                  setInfoOpen((v) => !v);
                }}
                aria-label="Info"
                aria-expanded={infoOpen}
                className={`flex items-center justify-center rounded-lg transition-colors cursor-pointer ${btnSizeClass} ${
                  infoOpen
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Info className={iconSizeClass} />
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Info
          </TooltipContent>
        </Tooltip>

        {/* 2. Assets (cylinder icon — default OFF) */}
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => onToggleStagingLayer('assets')}
                aria-label="Assets"
                aria-pressed={stagingMapLayers.assets}
                className={`flex items-center justify-center rounded-lg transition-colors cursor-pointer ${btnSizeClass} ${
                  stagingMapLayers.assets
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Database className={iconSizeClass} />
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Assets
          </TooltipContent>
        </Tooltip>

        {/* 3. Devices (device icon — default ON) */}
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => onToggleStagingLayer('devices')}
                aria-label="Devices"
                aria-pressed={stagingMapLayers.devices}
                className={`flex items-center justify-center rounded-lg transition-colors cursor-pointer ${btnSizeClass} ${
                  stagingMapLayers.devices
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Router className={iconSizeClass} />
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Devices
          </TooltipContent>
        </Tooltip>

        {/* 4. Signal (radio icon — default ON) */}
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => onToggleStagingLayer('signal')}
                aria-label="Signal"
                aria-pressed={stagingMapLayers.signal}
                className={`flex items-center justify-center rounded-lg transition-colors cursor-pointer ${btnSizeClass} ${
                  stagingMapLayers.signal
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Radio className={iconSizeClass} />
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Signal
          </TooltipContent>
        </Tooltip>

        {/* 5. Camera activity (pulse icon — default OFF) */}
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => onToggleStagingLayer('cameraActivity')}
                aria-label="Camera activity"
                aria-pressed={stagingMapLayers.cameraActivity}
                className={`flex items-center justify-center rounded-lg transition-colors cursor-pointer ${btnSizeClass} ${
                  stagingMapLayers.cameraActivity
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Activity className={iconSizeClass} />
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Camera activity
          </TooltipContent>
        </Tooltip>

        {/* 6. Cases (folder icon — default ON) */}
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => onToggleStagingLayer('cases')}
                aria-label="Cases"
                aria-pressed={stagingMapLayers.cases}
                className={`flex items-center justify-center rounded-lg transition-colors cursor-pointer ${btnSizeClass} ${
                  stagingMapLayers.cases
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Folder className={iconSizeClass} />
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Cases
          </TooltipContent>
        </Tooltip>

        {/* 7. Risk (shield icon — default OFF) */}
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => onToggleStagingLayer('risk')}
                aria-label="Risk"
                aria-pressed={stagingMapLayers.risk}
                className={`flex items-center justify-center rounded-lg transition-colors cursor-pointer ${btnSizeClass} ${
                  stagingMapLayers.risk
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <ShieldAlert className={iconSizeClass} />
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Risk
          </TooltipContent>
        </Tooltip>

        {/* 8. Map controls (stacked layers icon — opens Map controls panel, not a layer toggle) */}
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => {
                  setInfoOpen(false);
                  setControlsOpen((v) => !v);
                }}
                aria-label="Map controls"
                aria-expanded={controlsOpen}
                className={`flex items-center justify-center rounded-lg transition-colors cursor-pointer ${btnSizeClass} ${
                  controlsOpen
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Layers className={iconSizeClass} />
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Map controls
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
};
