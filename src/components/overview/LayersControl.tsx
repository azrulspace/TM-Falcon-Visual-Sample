import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Cctv, ChevronDown, Cylinder, Layers, X } from 'lucide-react';
import { CardSelect } from '@/components/common/CardSelect';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useOverview, type MapStyleMode } from '@/contexts/OverviewContext';
import { stagingDevices, stagingRollers } from '@/data/overviewStagingFixtures';
import { CategoryAvatar } from '@/features/assets/CategoryBadge';
import { MAP_INFO_LAYERS, MAP_INFO_ORDER } from '@/features/mapInfo/config';
import type { MapInfoKey } from '@/features/mapInfo/types';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { ASSET_LAYERS, CABLE_LAYERS } from './networkLayers';
import { OVERVIEW_Z_INDEX } from './overviewLayers';

const MAP_STYLES: ReadonlyArray<{ key: MapStyleMode; label: string }> = [
  { key: 'street', label: 'Street' },
  { key: 'satellite', label: 'Satellite' },
];
const INFO_OPTIONS: ReadonlyArray<{ value: MapInfoKey | 'none'; label: string }> = [{ value: 'none', label: 'None' }, ...MAP_INFO_ORDER.map((key) => ({ value: key, label: MAP_INFO_LAYERS[key].label }))];

const PRIORITY_KEY = [
  { label: 'High', dot: 'bg-severity-high' },
  { label: 'Medium', dot: 'bg-severity-medium' },
  { label: 'Low', dot: 'bg-severity-low' },
  { label: 'Not rated', dot: 'bg-status-stale' },
];
const STATUS_KEY = [
  { label: 'Online', dot: 'bg-status-online' },
  { label: 'Offline', dot: 'bg-status-offline' },
  { label: 'Stale', dot: 'bg-status-stale' },
];

function Key({ items, onImagery = false }: { items: ReadonlyArray<{ label: string; dot: string }>; onImagery?: boolean }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cn('size-2 rounded-full', onImagery && 'theme_dark', item.dot)} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2 border-t border-border p-3.5 first:border-t-0">
      <legend className="sr-only">{title}</legend>
      <p aria-hidden="true" className="font-semibold text-muted-foreground">
        {title}
      </p>
      {children}
    </fieldset>
  );
}

const CLOSED_KEY = 'falcon_overview_layers_closed';

function readClosed(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}

/** A long section that can close. Closed, it still says how many of its layers are on. The choice is kept in this browser. */
function ClosableGroup({ title, on, children }: { title: string; on: number; children: ReactNode }) {
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState(() => !readClosed().includes(title));
  const change = (next: boolean) => {
    setOpen(next);
    localStorage.setItem(CLOSED_KEY, JSON.stringify([...readClosed().filter((item) => item !== title), ...(next ? [] : [title])]));
  };
  return (
    <Collapsible open={open} onOpenChange={change} render={<section aria-label={title} />} className="border-t border-border first:border-t-0">
      <CollapsibleTrigger className={cn('group flex w-full cursor-pointer items-center gap-2 px-3.5 font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', isTablet ? 'h-11' : 'h-10')}>
        {title}
        {!open && <span className="font-normal">{on ? `${on} on` : 'All off'}</span>}
        <ChevronDown aria-hidden="true" className="ml-auto size-3.5 transition-transform group-data-panel-open:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-2 px-3.5 pb-3.5">{children}</CollapsibleContent>
    </Collapsible>
  );
}

function Row({ label, icon, count, checked, onChange }: { label: string; icon?: ReactNode; count?: number | null; checked: boolean; onChange: (on: boolean) => void }) {
  const { isTablet } = useUiMode();
  return (
    <label className={cn('flex cursor-pointer items-center gap-2.5 text-foreground', isTablet ? 'min-h-11' : 'min-h-6')}>
      <Checkbox checked={checked} onCheckedChange={(next) => onChange(Boolean(next))} />
      {icon && <span className="flex w-5 shrink-0 justify-center">{icon}</span>}
      {label}
      {typeof count === 'number' && <span className="ml-auto font-mono tabular-nums text-muted-foreground">{count.toLocaleString('en-US')}</span>}
    </label>
  );
}

/** The Layers button of the Overview map and its panel: every layer of the map itself by name, with its mark. Threats are in ThreatBar. */
export function LayersControl({ infoLayer, onInfoLayerChange, maxPanelHeight }: { infoLayer: MapInfoKey | null; onInfoLayerChange: (layer: MapInfoKey | null) => void; maxPanelHeight: number }) {
  const { stagingMapLayers: layers, setMapLayer, mapStyle, setMapStyle } = useOverview();
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Stays open while the operator tries layers on the map. Escape or the button closes it.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !rootRef.current?.contains(document.activeElement)) return;
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <div ref={rootRef} className="pointer-events-auto relative">
      {open && (
        <section aria-label="Map layers" data-testid="map-layers-panel" style={{ zIndex: OVERVIEW_Z_INDEX.mapControlsPanel, maxHeight: Math.max(220, maxPanelHeight) }} className="absolute bottom-full left-0 mb-2 flex w-72 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border border-border bg-popover text-xs">
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-border pl-3.5 pr-2">
            <h2 className="text-sm font-semibold text-foreground">Layers</h2>
            <Button variant="ghost" size="icon-sm" aria-label="Close layers" onClick={() => setOpen(false)}>
              <X className="size-3.5" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ClosableGroup title="Devices" on={[layers.devices, layers.signal, layers.cameraActivity].filter(Boolean).length}>
              <Row label="Cameras" icon={<Cctv className="size-4" strokeWidth={1.5} />} count={stagingDevices.length} checked={layers.devices} onChange={(on) => setMapLayer('devices', on)} />
              <Row label="Signal range" icon={<span className="size-3.5 rounded-full border-2 border-category-purple" />} checked={layers.signal} onChange={(on) => setMapLayer('signal', on)} />
              <Row label="Camera activity" icon={<span className="size-3.5 rounded-full bg-category-purple" />} checked={layers.cameraActivity} onChange={(on) => setMapLayer('cameraActivity', on)} />
              <Key items={STATUS_KEY} />
            </ClosableGroup>
            <ClosableGroup title="Network" on={[...ASSET_LAYERS, ...CABLE_LAYERS.filter((layer) => layer.count !== null)].filter((layer) => layers[layer.key]).length + Number(layers.rollers)}>
              {ASSET_LAYERS.map((layer) => (
                <Row key={layer.key} label={`${layer.name} (${layer.label})`} icon={<CategoryAvatar code={layer.label} colour={layer.colour} icon={layer.icon} className="size-5 [&_svg]:size-3" />} count={layer.count} checked={layers[layer.key]} onChange={(on) => setMapLayer(layer.key, on)} />
              ))}
              <Row label="Rollers" icon={<Cylinder className="size-4 text-category-green" />} count={stagingRollers.length} checked={layers.rollers} onChange={(on) => setMapLayer('rollers', on)} />
              {CABLE_LAYERS.filter((layer) => layer.count !== null).map((layer) => (
                <Row key={layer.key} label={`${layer.name} (${layer.label})`} icon={<span className={cn('h-0.5 w-5 rounded-full', layer.swatch)} />} count={layer.count} checked={layers[layer.key]} onChange={(on) => setMapLayer(layer.key, on)} />
              ))}
            </ClosableGroup>
            <Group title="Event markers">
              <p className="text-muted-foreground">The number counts the events. The colour is their highest priority:</p>
              <Key items={PRIORITY_KEY} onImagery={mapStyle === 'satellite'} />
            </Group>
            <Group title="Map information">
              <CardSelect label="Map information" value={infoLayer ?? 'none'} options={INFO_OPTIONS} onChange={(value) => {
                  onInfoLayerChange(value === 'none' ? null : value);
                  // Its panel opens where this one stands.
                  if (value !== 'none') setOpen(false);
                }} className="w-full" />
            </Group>
            <Group title="Map style">
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-0.5">
                {MAP_STYLES.map((style) => (
                  <button
                    key={style.key}
                    type="button"
                    onClick={() => setMapStyle(style.key)}
                    aria-pressed={mapStyle === style.key}
                    className={cn('cursor-pointer rounded-md font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet ? 'h-11' : 'h-7', mapStyle === style.key ? 'bg-segment-active text-foreground' : 'text-muted-foreground hover:text-foreground')}
                  >
                    {style.label}
                  </button>
                ))}
              </div>
            </Group>
          </div>
        </section>
      )}
      <Button ref={buttonRef} variant="outline" aria-expanded={open} onClick={() => setOpen((now) => !now)} className={cn('gap-1.5 bg-popover font-semibold hover:bg-muted', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
        <Layers className="size-4" />
        Layers
        <ChevronDown className={cn('size-3.5 transition-transform', !open && 'rotate-180')} />
      </Button>
    </div>
  );
}
