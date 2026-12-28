import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Layers, Map as MapIcon } from 'lucide-react';
import { ASSET_LAYERS, CABLE_LAYERS } from '@/components/overview/networkLayers';
import { OverviewGisMap } from '@/components/overview/OverviewGisMap';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { MapStyleMode, StagingMapLayers } from '@/contexts/OverviewContext';
import type { FalconEvent } from '@/data/events';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import type { Bounds, HotspotShapes } from './geometry';
import { hotspotMarkers } from './markers';

/** Opens on both streets and every event place. */
const VIEW = { lng: 101.4609, lat: 2.9238, zoom: 14.5 };
const BASEMAPS: ReadonlyArray<{ key: MapStyleMode; label: string }> = [
  { key: 'street', label: 'Street' },
  { key: 'satellite', label: 'Satellite' },
];
const noop = () => {};

const LEGEND = [
  { label: 'Most at the site', mark: 'border-destructive bg-status-offline-tint' },
  { label: 'Two or more', mark: 'border-severity-high bg-severity-high-tint' },
  { label: 'One', mark: 'border-status-stale bg-status-stale-tint' },
];

const NO_EVENTS: readonly FalconEvent[] = [];

export interface HotspotsMapProps {
  /** Event markers. Leave out for a map without events. */
  events?: readonly FalconEvent[];
  shapes: HotspotShapes;
  fitTo: Bounds | null;
  onPickCode: (code: string) => void;
  /** Replaces the Event days legend. */
  legend?: ReactNode;
  initialView?: { lng: number; lat: number; zoom: number };
}

/** The Hotspots map: the network of the Overview map, the event markers and the shapes of the levels that are on. */
export function HotspotsMap({ events, shapes, fitTo, onPickCode, legend, initialView = VIEW }: HotspotsMapProps) {
  const navigate = useNavigate();
  const { isTablet } = useUiMode();
  const [basemap, setBasemap] = useState<MapStyleMode>('satellite');
  const [layers, setLayers] = useState<StagingMapLayers>({ rollers: false, devices: true, signal: false, cameraActivity: false, rt: true, fdc: true, fdp: true, fcbl: true, fdcbl: true, jnt: true, trunk: false });
  const markers = useMemo(() => hotspotMarkers(events ?? NO_EVENTS), [events]);
  const item = (key: keyof StagingMapLayers, label: string) => (
    <DropdownMenuCheckboxItem key={key} checked={layers[key]} closeOnClick={false} onCheckedChange={(checked) => setLayers((current) => ({ ...current, [key]: checked }))} className={cn('text-xs', isTablet && 'min-h-11')}>
      {label}
    </DropdownMenuCheckboxItem>
  );
  const trigger = cn('gap-2 bg-background', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');
  return (
    <div className="relative h-[420px] overflow-hidden rounded-xl border border-border shadow-xs lg:h-[520px]">
      <OverviewGisMap
        stagingMapLayers={layers}
        mapStyle={basemap}
        markers={markers}
        selectedEntity={null}
        activePanel={null}
        popupCoordinates={null}
        flyToSignal={null}
        onSelectEntity={(type, id) => type === 'asset' && onPickCode(id)}
        onOpenEvent={(id) => navigate(`/events/${id}`)}
        onEmptyMapClick={noop}
        onAnchorScreenPosChange={noop}
        onContainerSizeChange={noop}
        overlay={shapes}
        initialView={initialView}
        fitTo={fitTo}
      />
      <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-3">
        <div className="pointer-events-auto flex gap-2 rounded-xl border border-border bg-card p-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="sm" className={trigger}>
                  <Layers className="size-3.5" />
                  Layers
                  <ChevronDown className="size-3.5" />
                </Button>
              }
            />
            <DropdownMenuContent className="w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Assets</DropdownMenuLabel>
                {ASSET_LAYERS.map((layer) => item(layer.key, `${layer.name} (${layer.label})`))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Cables</DropdownMenuLabel>
                {CABLE_LAYERS.filter((layer) => layer.count !== null).map((layer) => item(layer.key, `${layer.name} (${layer.label})`))}
              </DropdownMenuGroup>
              {events && (
                <>
                  <DropdownMenuSeparator />
                  {item('devices', 'Events')}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="sm" className={trigger}>
                  <MapIcon className="size-3.5" />
                  {BASEMAPS.find((entry) => entry.key === basemap)!.label}
                  <ChevronDown className="size-3.5" />
                </Button>
              }
            />
            <DropdownMenuContent>
              <DropdownMenuGroup>
                <DropdownMenuLabel>Basemap</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={basemap} onValueChange={(value) => setBasemap(value as MapStyleMode)}>
                  {BASEMAPS.map((entry) => (
                    <DropdownMenuRadioItem key={entry.key} value={entry.key} className={cn('text-xs', isTablet && 'min-h-11')}>
                      {entry.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="pointer-events-auto hidden flex-col gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-xs sm:flex">
          {legend ?? (
            <>
              <p className="font-semibold text-foreground">Event days</p>
              <ul className="flex flex-col gap-1.5 text-foreground">
                {LEGEND.map((entry) => (
                  <li key={entry.label} className="flex items-center gap-2">
                    <span aria-hidden="true" className={cn('size-3 shrink-0 rounded-full border-2', entry.mark)} />
                    {entry.label}
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground">
                Area: cabinet area or street zone · Dot: street box
                <br />
                Circle: ticket cabinet · Line: ticket feeder
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
