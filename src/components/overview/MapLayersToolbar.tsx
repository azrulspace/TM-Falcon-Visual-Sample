import React, { useEffect, useRef, useState } from 'react';
import { Activity, Building2, Car, CloudLightning, Cylinder, Database, Info, Layers, Radio, Router, Trees, TriangleAlert, Waves, X, type LucideIcon } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { AssetLayerKey, CableLayerKey, MapStyleMode, StagingMapLayers } from '@/contexts/OverviewContext';
import { CategoryAvatar } from '@/features/assets/CategoryBadge';
import { MAP_INFO_LAYERS, MAP_INFO_ORDER } from '@/features/mapInfo/config';
import type { MapInfoKey } from '@/features/mapInfo/types';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { ASSET_LAYERS, CABLE_LAYERS } from './networkLayers';
import { OVERVIEW_Z_INDEX } from './overviewLayers';

export interface MapLayersToolbarProps {
  stagingMapLayers: StagingMapLayers;
  onToggleStagingLayer: (key: keyof StagingMapLayers) => void;
  onSetAssetSubLayer: (key: AssetLayerKey, checked: boolean) => void;
  onSetCableSubLayer: (key: CableLayerKey, checked: boolean) => void;
  /** The map information layer that is on. One at a time. */
  infoLayer: MapInfoKey | null;
  onInfoLayerChange: (layer: MapInfoKey | null) => void;
  mapStyle: MapStyleMode;
  onMapStyleChange: (style: MapStyleMode) => void;
  maxPanelHeight?: number;
}

const LAYER_BUTTONS: { key: 'assets' | 'devices' | 'signal' | 'cameraActivity'; label: string; icon: LucideIcon }[] = [
  { key: 'assets', label: 'Assets', icon: Database },
  { key: 'devices', label: 'Devices', icon: Router },
  { key: 'signal', label: 'Signal', icon: Radio },
  { key: 'cameraActivity', label: 'Camera activity', icon: Activity },
];

const INFO_ICONS: Record<MapInfoKey, LucideIcon> = { forecast: CloudLightning, warnings: TriangleAlert, trees: Trees, floods: Waves, buildings: Building2, traffic: Car };

const MAP_STYLES: { key: MapStyleMode; label: string }[] = [
  { key: 'street', label: 'Street' },
  { key: 'satellite', label: 'Satellite' },
];

const MARKS: { glyph: string; tone: string; label: string }[] = [
  { glyph: '!', tone: 'bg-destructive', label: 'Event, high priority' },
  { glyph: '!', tone: 'bg-severity-high', label: 'Event, medium priority' },
  { glyph: '!', tone: 'bg-primary', label: 'Event, low priority' },
  { glyph: '!', tone: 'bg-status-stale', label: 'Event, not rated' },
  { glyph: 'D', tone: 'bg-status-online', label: 'Device without events' },
];

/** Round layer icon in the colour of its layer. */
function LayerIcon({ code, colour, icon }: { code: string; colour: string; icon: string }) {
  return <CategoryAvatar code={code} colour={colour} icon={icon} className="size-5 [&_svg]:size-3" />;
}

function StatusLegend() {
  return (
    <div className="flex items-center justify-between border-t border-border pt-3 text-muted-foreground">
      {[
        { label: 'Online', dot: 'bg-status-online' },
        { label: 'Offline', dot: 'bg-status-offline' },
        { label: 'Stale', dot: 'bg-status-stale' },
      ].map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className={cn('size-2 rounded-full', item.dot)} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return <p className="font-semibold text-muted-foreground">{children}</p>;
}

/** One toolbar button with its tooltip. Blue while its layer or panel is on. */
function ToolbarButton({ label, icon: Icon, active, onClick, isTablet, ...aria }: { label: string; icon: LucideIcon; active: boolean; onClick: () => void; isTablet: boolean } & React.AriaAttributes) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={onClick}
            aria-label={label}
            className={cn(
              'flex shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
              isTablet ? 'size-11' : 'size-8',
              active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
            {...aria}
          >
            <Icon className="size-4 shrink-0" />
          </button>
        }
      />
      <TooltipContent side="top" className="text-xs">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

/** A panel above the toolbar with a fixed title row. */
function ToolbarPanel({ title, maxHeight, onClose, children, testId }: { title: string; maxHeight: string; onClose: () => void; children: React.ReactNode; testId: string }) {
  return (
    <div role="dialog" aria-label={title} data-testid={testId} style={{ zIndex: OVERVIEW_Z_INDEX.mapControlsPanel, maxHeight }} className="absolute bottom-full left-0 mb-2.5 flex w-64 flex-col overflow-hidden rounded-xl border border-border bg-popover text-xs">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3.5">
        <span className="font-semibold text-foreground">{title}</span>
        <button type="button" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`} className="cursor-pointer rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
          <X className="size-3.5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5">{children}</div>
    </div>
  );
}

/** Bottom left toolbar of the Overview map: the legend, the four layers, the map information layers and the Map controls. */
export const MapLayersToolbar: React.FC<MapLayersToolbarProps> = ({ stagingMapLayers, onToggleStagingLayer, onSetAssetSubLayer, onSetCableSubLayer, infoLayer, onInfoLayerChange, mapStyle, onMapStyleChange, maxPanelHeight }) => {
  const isTablet = useUiMode().resolvedMode === 'tablet';
  const [panel, setPanel] = useState<'info' | 'controls' | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const close = () => setPanel(null);

  useEffect(() => {
    if (!panel) return;
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && setPanel(null);
    const onPointerDown = (event: PointerEvent) => !containerRef.current?.contains(event.target as Node) && setPanel(null);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [panel]);

  const maxHeight = maxPanelHeight ? `${Math.max(220, Math.min(540, maxPanelHeight))}px` : 'calc(100vh - 240px)';
  const rowClass = cn('flex cursor-pointer items-center gap-2.5 font-semibold text-foreground', isTablet && 'min-h-11');

  return (
    <div ref={containerRef} className="pointer-events-auto relative select-none">
      {panel === 'info' && (
        <ToolbarPanel title="Map legend" maxHeight={maxHeight} onClose={close} testId="map-info-legend-panel">
          <div className="space-y-2">
            <GroupLabel>Assets</GroupLabel>
            {ASSET_LAYERS.map((layer) => (
              <div key={layer.key} className="flex items-center gap-2.5 text-foreground">
                <LayerIcon code={layer.label} colour={layer.colour} icon={layer.icon} />
                {layer.label} · {layer.name}
              </div>
            ))}
            <div className="flex items-center gap-2.5 text-foreground">
              <span className="flex size-5 items-center justify-center rounded-full bg-category-green text-primary-foreground">
                <Cylinder className="size-3" />
              </span>
              ROL · Roller
            </div>
          </div>
          <div className="space-y-2 border-t border-border pt-3">
            <GroupLabel>Cables</GroupLabel>
            {CABLE_LAYERS.map((layer) => (
              <div key={layer.key} className="flex items-center gap-2.5 text-foreground">
                <span className={cn('h-0.5 w-5 rounded-full', layer.swatch)} />
                {layer.label} · {layer.name}
              </div>
            ))}
          </div>
          <div className="space-y-2 border-t border-border pt-3">
            <GroupLabel>Events and devices</GroupLabel>
            {MARKS.map((mark) => (
              <div key={mark.label} className="flex items-center gap-2.5 text-foreground">
                <span className={cn('flex size-5 items-center justify-center rounded-full font-bold text-primary-foreground', mark.tone)}>{mark.glyph}</span>
                {mark.label}
              </div>
            ))}
          </div>
          <StatusLegend />
        </ToolbarPanel>
      )}

      {panel === 'controls' && (
        <ToolbarPanel title="Map controls" maxHeight={maxHeight} onClose={close} testId="map-controls-panel">
          <div className="space-y-2.5">
            <GroupLabel>Asset layers</GroupLabel>
            {ASSET_LAYERS.map((layer) => (
              <label key={layer.key} className={rowClass}>
                <Checkbox checked={stagingMapLayers[layer.key]} onCheckedChange={(checked) => onSetAssetSubLayer(layer.key, Boolean(checked))} />
                <LayerIcon code={layer.label} colour={layer.colour} icon={layer.icon} />
                {layer.label}
                <span className="ml-auto font-mono font-normal tabular-nums text-muted-foreground">{layer.count}</span>
              </label>
            ))}
          </div>
          <div className="space-y-2.5">
            <GroupLabel>Cable layers</GroupLabel>
            {CABLE_LAYERS.map((layer) => (
              <label key={layer.key} className={rowClass}>
                <Checkbox checked={stagingMapLayers[layer.key]} onCheckedChange={(checked) => onSetCableSubLayer(layer.key, Boolean(checked))} />
                <span className={cn('h-0.5 w-5 shrink-0 rounded-full', layer.swatch)} />
                {layer.label}
                {layer.count !== null && <span className="ml-auto font-mono font-normal tabular-nums text-muted-foreground">{layer.count}</span>}
              </label>
            ))}
          </div>
          <div className="space-y-2">
            <GroupLabel>Map style</GroupLabel>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-0.5">
              {MAP_STYLES.map((style) => (
                <button
                  key={style.key}
                  type="button"
                  onClick={() => onMapStyleChange(style.key)}
                  aria-pressed={mapStyle === style.key}
                  className={cn(
                    'cursor-pointer rounded-md font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                    isTablet ? 'h-11' : 'h-8',
                    mapStyle === style.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {style.label}
                </button>
              ))}
            </div>
          </div>
          <StatusLegend />
        </ToolbarPanel>
      )}

      <div role="toolbar" aria-label="Map layers and controls" data-testid="map-layers-toolbar" className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-border bg-popover p-1">
        <ToolbarButton label="Info" icon={Info} isTablet={isTablet} active={panel === 'info'} aria-expanded={panel === 'info'} onClick={() => setPanel((open) => (open === 'info' ? null : 'info'))} />
        <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
        {LAYER_BUTTONS.map((button) => (
          <ToolbarButton key={button.key} label={button.label} icon={button.icon} isTablet={isTablet} active={stagingMapLayers[button.key]} aria-pressed={stagingMapLayers[button.key]} onClick={() => onToggleStagingLayer(button.key)} />
        ))}
        <span className="mx-0.5 h-5 w-px shrink-0 bg-border" aria-hidden="true" />
        {MAP_INFO_ORDER.map((key) => (
          <ToolbarButton key={key} label={MAP_INFO_LAYERS[key].label} icon={INFO_ICONS[key]} isTablet={isTablet} active={infoLayer === key} aria-pressed={infoLayer === key} onClick={() => onInfoLayerChange(infoLayer === key ? null : key)} />
        ))}
        <span className="mx-0.5 h-5 w-px shrink-0 bg-border" aria-hidden="true" />
        <ToolbarButton label="Map controls" icon={Layers} isTablet={isTablet} active={panel === 'controls'} aria-expanded={panel === 'controls'} onClick={() => setPanel((open) => (open === 'controls' ? null : 'controls'))} />
      </div>
    </div>
  );
};
