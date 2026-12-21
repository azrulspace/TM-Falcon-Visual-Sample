import { useMemo, useState, type ReactNode } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Info, Maximize2, Minimize2, RotateCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { OVERVIEW_SITE_CENTER } from '@/data/overviewStagingFixtures';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { MALAYSIA_BOUNDS, MAP_INFO_CFG, MAP_INFO_LAYERS, REGION_BOUNDS, SITE_BOUNDS, type LegendRow } from './config';
import type { MapInfoData } from './hooks';
import { boxesOverlap, countBuildings, coversDistrict, dayLabel, findDistrict, formatClock, formatPeriod, hasEnded, warningTone } from './rules';
import type { MapBounds, MapInfoKey } from './types';

export interface MapInfoPanelProps {
  layer: MapInfoKey;
  info: MapInfoData;
  failed: boolean;
  dayIndex: number;
  onDayChange: (index: number) => void;
  /** The visible part of the map. */
  view: { bounds: MapBounds; zoom: number } | null;
  /** The satellite map is on. Its layers use the dark colours in both themes, and so do the legend dots. */
  onImagery: boolean;
  onMoveTo: (bounds: MapBounds) => void;
  onRetry: () => void;
  onClose: () => void;
}

const dotOf = (rows: readonly LegendRow[], key: string) => rows.find((row) => row.key === key)?.dot ?? 'bg-category-slate';

function Dot({ className, onImagery }: { className: string; onImagery: boolean }) {
  return <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', onImagery && 'theme_dark', className)} />;
}

/** The part of the panel that differs per layer, above the legend. */
function LayerContent({ layer, info, dayIndex, onDayChange, view, onImagery }: Pick<MapInfoPanelProps, 'layer' | 'info' | 'dayIndex' | 'onDayChange' | 'view' | 'onImagery'>) {
  const { isTablet } = useUiMode();
  const { legend } = MAP_INFO_LAYERS[layer];
  const site = useMemo(() => findDistrict(info.districts, OVERVIEW_SITE_CENTER.lng, OVERVIEW_SITE_CENTER.lat), [info.districts]);
  const count = useMemo(() => (info.buildings && view ? countBuildings(info.buildings, view.bounds) : 0), [info.buildings, view]);

  if (layer === 'forecast') {
    const today = info.forecast?.[site?.properties.code ?? '']?.find((item) => item.date === info.days[dayIndex]);
    return (
      <>
        <div role="group" aria-label="Forecast day" className="flex flex-wrap gap-1.5">
          {info.days.map((day, index) => (
            <button
              key={day}
              type="button"
              aria-pressed={index === dayIndex}
              onClick={() => onDayChange(index)}
              className={cn(
                'cursor-pointer rounded-md border px-2 font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                isTablet ? 'h-11 px-3' : 'h-7',
                index === dayIndex ? 'border-ring bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
              )}
            >
              {dayLabel(day, index)}
            </button>
          ))}
        </div>
        {site && today && (
          <div className="flex items-start gap-2 rounded-lg bg-muted p-2.5">
            <Dot className={cn('mt-1', dotOf(legend, today.tone))} onImagery={onImagery} />
            <div className="min-w-0">
              <p className="font-semibold text-foreground">{site.properties.name}, this site</p>
              <p className="text-muted-foreground">{today.summary}</p>
            </div>
            <span className="ml-auto shrink-0 font-mono tabular-nums text-foreground">{`${today.minTemp}° to ${today.maxTemp}°`}</span>
          </div>
        )}
      </>
    );
  }

  if (layer === 'warnings') {
    if (info.warnings.length === 0) return <p className="text-foreground">No weather warnings for land right now.</p>;
    return (
      <ul className="space-y-3">
        {info.warnings.map((warning) => {
          const districts = info.districts.filter((district) => coversDistrict(warning, district.properties)).length;
          const ended = hasEnded(warning, info.now);
          return (
            <li key={warning.id} className="space-y-1">
              <p className="flex items-center gap-2 font-semibold text-foreground">
                <Dot className={dotOf(legend, warningTone(warning, info.now))} onImagery={onImagery} />
                {warning.title}
              </p>
              <p className="text-muted-foreground">
                {`${formatPeriod(warning.validFrom, warning.validTo)}, ${districts} ${districts === 1 ? 'district' : 'districts'}`}
                {ended && '. No longer in force.'}
              </p>
              {site && coversDistrict(warning, site.properties) && !ended && <p className="font-medium text-status-warning">{`Includes ${site.properties.name}, this site.`}</p>}
              <details className="group">
                <summary className={cn('flex cursor-pointer list-none items-center gap-1 rounded text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet && 'min-h-11')}>
                  <ChevronDown className="size-3.5 shrink-0 transition-transform group-open:rotate-180" />
                  {info.sample ? 'Full text' : 'Full text from MET'}
                </summary>
                <p className="mt-1 text-muted-foreground">{warning.text}</p>
              </details>
            </li>
          );
        })}
      </ul>
    );
  }

  if (layer === 'buildings' && info.buildings && view) {
    if (!boxesOverlap(view.bounds, info.buildings.bounds)) return <p className="text-foreground">Outlines are only loaded around this site.</p>;
    if (view.zoom < MAP_INFO_CFG.buildingsMinZoom) return <p className="text-foreground">Zoom in to see the building outlines.</p>;
    return (
      <p className="text-foreground" role="status">
        <span className="font-mono text-sm font-bold tabular-nums">{count.toLocaleString('en-GB')}</span> buildings in view
      </p>
    );
  }

  if (layer === 'floods' && view) {
    const near = info.floods.some((place) => {
      const points = (place.geometry.type === 'Polygon' ? [place.geometry.coordinates] : place.geometry.coordinates).flatMap((polygon) => polygon[0]);
      return points.some(([lng, lat]) => lng > view.bounds[0] && lng < view.bounds[2] && lat > view.bounds[1] && lat < view.bounds[3]);
    });
    if (!near) return <p className="text-foreground">No flood reports in this part of the map.</p>;
  }
  return null;
}

/** Wider view each layer is best read in. */
const WIDE_VIEW: Partial<Record<MapInfoKey, { label: string; bounds: MapBounds }>> = {
  forecast: { label: 'Show Malaysia', bounds: MALAYSIA_BOUNDS },
  warnings: { label: 'Show Malaysia', bounds: MALAYSIA_BOUNDS },
  floods: { label: 'Show region', bounds: REGION_BOUNDS },
};

/** Top left panel of the active map information layer: its content, legend and source. */
export function MapInfoPanel({ layer, info, failed, dayIndex, onDayChange, view, onImagery, onMoveTo, onRetry, onClose }: MapInfoPanelProps) {
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState(true);
  const config = MAP_INFO_LAYERS[layer];
  const wide = WIDE_VIEW[layer];
  const atSite = view ? view.zoom > 12.5 && boxesOverlap(view.bounds, SITE_BOUNDS) : true;
  const iconButton = cn('flex cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet ? 'size-11' : 'size-7');
  const button = cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');

  let body: ReactNode;
  if (failed) {
    body = (
      <div role="alert" className="space-y-2.5">
        <p className="flex items-start gap-2 text-foreground">
          <AlertCircle className="mt-px size-4 shrink-0 text-destructive" />
          {layer === 'traffic' ? 'Not available yet. Live traffic needs a Mapbox token.' : `${config.label} could not be loaded.`}
        </p>
        <Button variant="outline" size="sm" className={button} onClick={onRetry}>
          <RotateCw className="size-3.5" />
          Retry
        </Button>
      </div>
    );
  } else if (info.status === 'loading') {
    body = (
      <div role="status" className="space-y-2.5">
        <span className="sr-only">{`Loading ${config.label.toLowerCase()}`}</span>
        <Skeleton className="h-7 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  } else {
    body = (
      <>
        {info.sample && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-status-info-border bg-status-info-tint p-2.5 text-foreground">
            <Info className="mt-px size-3.5 shrink-0 text-status-info" />
            <p className="min-w-0">
              {layer === 'traffic' ? 'Sample data. Live traffic needs a Mapbox token.' : 'Sample data. The live weather did not answer.'}
              {layer !== 'traffic' && (
                <button type="button" onClick={onRetry} className={cn('ml-1 cursor-pointer rounded font-semibold text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet && 'min-h-11 px-2')}>
                  Retry
                </button>
              )}
            </p>
          </div>
        )}
        <LayerContent layer={layer} info={info} dayIndex={dayIndex} onDayChange={onDayChange} view={view} onImagery={onImagery} />
        <ul aria-label="Legend" className={cn('grid gap-x-3 gap-y-1.5 text-foreground', config.legend.length > 1 && 'grid-cols-2')}>
          {config.legend.map((row) => (
            <li key={row.key} className="flex items-start gap-2">
              <Dot className={cn('mt-[3px]', row.dot)} onImagery={onImagery} />
              {row.label}
            </li>
          ))}
        </ul>
        {config.hint && <p className="text-muted-foreground">{config.hint}</p>}
        {wide && (
          <Button variant="outline" size="sm" className={button} onClick={() => onMoveTo(atSite ? wide.bounds : SITE_BOUNDS)}>
            {atSite ? <Maximize2 className="size-3.5" /> : <Minimize2 className="size-3.5" />}
            {atSite ? wide.label : 'Back to site'}
          </Button>
        )}
        <p className="border-t border-border pt-2.5 text-muted-foreground">
          {info.sample && layer === 'traffic' ? 'Streets © OpenStreetMap contributors (ODbL).' : config.source}
          {info.fetchedAt !== null && ` Read at ${formatClock(info.fetchedAt)}.`}
        </p>
      </>
    );
  }

  return (
    <section aria-label={config.label} data-testid="map-info-panel" className="pointer-events-auto flex min-h-0 w-80 max-w-full select-none flex-col overflow-hidden rounded-xl border border-border bg-popover text-xs">
      <div className={cn('flex shrink-0 items-center pl-3.5 pr-1.5', isTablet ? 'h-12' : 'h-10', open && 'border-b border-border')}>
        <h2 className="text-sm font-semibold text-foreground">{config.label}</h2>
        <button type="button" onClick={() => setOpen((current) => !current)} aria-expanded={open} aria-label={open ? 'Collapse panel' : 'Expand panel'} className={cn(iconButton, 'ml-auto')}>
          {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>
        <button type="button" onClick={onClose} aria-label={`Turn off ${config.label.toLowerCase()}`} className={iconButton}>
          <X className="size-4" />
        </button>
      </div>
      {open && <div className="min-h-0 space-y-3 overflow-y-auto p-3.5">{body}</div>}
    </section>
  );
}
