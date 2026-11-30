import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Layers,
  Map as MapIcon,
  BookOpen,
  Info,
  X,
  Globe,
  MapPin,
} from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useUiMode } from '@/hooks/useUiMode';
import { MAP_Z_INDEX, type BasemapMode } from '@/components/map/mapConfig';
import type {
  AssetMapLayerState,
  FeatureCountsSummary,
} from '@/data/assetMapSelectors';
import { AssetMapLayersContent } from './AssetMapLayersPopover';
import { AssetMapLegendContent } from './AssetMapLegendPopover';

type ActivePopoverKey = 'layers' | 'basemap' | 'legend' | 'about' | null;

export interface AssetMapToolbarProps {
  layers: AssetMapLayerState;
  layerCounts: FeatureCountsSummary['layerCounts'];
  hiddenLayerKeys?: Array<keyof AssetMapLayerState>;
  openLayersSignal?: {
    layerKey?: keyof AssetMapLayerState | null;
    timestamp: number;
  } | null;
  basemap: BasemapMode;
  maxPopoverHeight?: number;
  onToggleLayer: (key: keyof AssetMapLayerState) => void;
  onSetGroupLayers: (group: 'data' | 'assets' | 'cables', visible: boolean) => void;
  onBasemapChange: (mode: BasemapMode) => void;
  /** Extra filter group inside the Layers panel. */
  layersFooter?: React.ReactNode;
}

/**
 * Bottom-left map tools toolbar matching Overview overlay component & tokens:
 * Layers, Basemap, Legend, About.
 * Opens upward scrollable popovers on desktop/tablet landscape, and bottom Sheets on tablet portrait.
 */
export const AssetMapToolbar: React.FC<AssetMapToolbarProps> = ({
  layers,
  layerCounts,
  hiddenLayerKeys = [],
  openLayersSignal = null,
  basemap,
  maxPopoverHeight,
  onToggleLayer,
  onSetGroupLayers,
  onBasemapChange,
  layersFooter,
}) => {
  const { resolvedMode, orientation, viewportWidth } = useUiMode();
  const isTablet = resolvedMode === 'tablet' || viewportWidth < 1280;
  const isTabletPortrait = (isTablet && orientation === 'portrait') || viewportWidth < 900;

  const [openKey, setOpenKey] = useState<ActivePopoverKey>(null);
  const [highlightedLayerKey, setHighlightedLayerKey] = useState<keyof AssetMapLayerState | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Actionable "Show" link from Features panel opens Layers popover focused on the hiding layer (W10)
  useEffect(() => {
    if (!openLayersSignal) return;
    setOpenKey('layers');
    setHighlightedLayerKey(openLayersSignal.layerKey ?? null);
  }, [openLayersSignal]);

  const closeAndReturnFocus = useCallback((keyToFocus?: ActivePopoverKey) => {
    const returnKey = keyToFocus ?? openKey;
    setOpenKey(null);
    if (returnKey && triggerRefs.current[returnKey]) {
      requestAnimationFrame(() => triggerRefs.current[returnKey]?.focus());
    }
  }, [openKey]);

  useEffect(() => {
    if (!openKey || isTabletPortrait) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeAndReturnFocus(openKey);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenKey(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [openKey, isTabletPortrait, closeAndReturnFocus]);

  const toggle = (key: Exclude<ActivePopoverKey, null>) => {
    setOpenKey((prev) => (prev === key ? null : key));
  };

  const popoverMaxH = maxPopoverHeight
    ? `${Math.max(220, Math.min(520, maxPopoverHeight))}px`
    : 'calc(100vh - 180px)';

  const btnHeightClass = isTablet ? 'h-11 px-3 gap-2' : 'h-8 px-2.5 gap-1.5';
  const iconClass = isTablet ? 'size-4 shrink-0' : 'size-3.5 shrink-0';

  const basemapContent = (
    <div className="p-3.5 space-y-2 bg-popover">
      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted border border-border">
        <button
          type="button"
          onClick={() => onBasemapChange('street')}
          aria-pressed={basemap === 'street'}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            basemap === 'street'
              ? 'bg-primary text-primary-foreground font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <MapPin className="size-3.5 shrink-0" />
          <span>Street</span>
        </button>
        <button
          type="button"
          onClick={() => onBasemapChange('satellite')}
          aria-pressed={basemap === 'satellite'}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            basemap === 'satellite'
              ? 'bg-primary text-primary-foreground font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Globe className="size-3.5 shrink-0" />
          <span>Satellite</span>
        </button>
      </div>
    </div>
  );

  const aboutContent = (
    <div className="p-3.5 text-xs text-muted-foreground leading-relaxed bg-popover">
      Browse assets, cables, rollers and installed devices. When the Events layer is on, it shows
      the latest event of each device, whatever its age.
    </div>
  );

  return (
    <div ref={containerRef} className="relative pointer-events-auto select-none">
      {/* ================= DESKTOP / TABLET LANDSCAPE UPWARD POPOVERS ================= */}
      {!isTabletPortrait && openKey === 'layers' && (
        <div
          style={{ zIndex: MAP_Z_INDEX.mapControlsPanel, maxHeight: popoverMaxH }}
          className="absolute bottom-[calc(100%+10px)] left-0 w-[280px] flex flex-col rounded-xl border border-border bg-popover overflow-hidden"
          role="dialog"
          aria-label="Layers"
          data-testid="asset-map-layers-popover"
        >
          <AssetMapLayersContent
            layers={layers}
            layerCounts={layerCounts}
            highlightedLayerKey={highlightedLayerKey}
            hiddenLayerKeys={hiddenLayerKeys}
            onToggleLayer={onToggleLayer}
            onSetGroupLayers={onSetGroupLayers}
            onClose={() => closeAndReturnFocus('layers')}
            footer={layersFooter}
          />
        </div>
      )}

      {!isTabletPortrait && openKey === 'basemap' && (
        <div
          style={{ zIndex: MAP_Z_INDEX.mapControlsPanel, maxHeight: popoverMaxH }}
          className="absolute bottom-[calc(100%+10px)] left-0 w-[240px] flex flex-col rounded-xl border border-border bg-popover overflow-hidden"
          role="dialog"
          aria-label="Basemap"
          data-testid="asset-map-basemap-popover"
        >
          <div className="flex items-center justify-between h-10 px-3.5 border-b border-border bg-card shrink-0">
            <span className="text-xs font-semibold text-foreground">Basemap</span>
            <button
              type="button"
              onClick={() => closeAndReturnFocus('basemap')}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Close basemap"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {basemapContent}
        </div>
      )}

      {!isTabletPortrait && openKey === 'legend' && (
        <div
          style={{ zIndex: MAP_Z_INDEX.mapControlsPanel, maxHeight: popoverMaxH }}
          className="absolute bottom-[calc(100%+10px)] left-0 w-[280px] flex flex-col rounded-xl border border-border bg-popover overflow-hidden"
          role="dialog"
          aria-label="Legend"
          data-testid="asset-map-legend-popover"
        >
          <AssetMapLegendContent
            eventsLayerEnabled={layers.events}
            onClose={() => closeAndReturnFocus('legend')}
          />
        </div>
      )}

      {!isTabletPortrait && openKey === 'about' && (
        <div
          style={{ zIndex: MAP_Z_INDEX.mapControlsPanel, maxHeight: popoverMaxH }}
          className="absolute bottom-[calc(100%+10px)] left-0 w-[296px] flex flex-col rounded-xl border border-border bg-popover overflow-hidden"
          role="dialog"
          aria-label="About this map"
          data-testid="asset-map-about-popover"
        >
          <div className="flex items-center justify-between h-10 px-3.5 border-b border-border bg-card shrink-0">
            <span className="text-xs font-semibold text-foreground">About this map</span>
            <button
              type="button"
              onClick={() => closeAndReturnFocus('about')}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Close about this map"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {aboutContent}
        </div>
      )}

      {/* ================= TABLET PORTRAIT BOTTOM SHEETS (Section 14.3) ================= */}
      {isTabletPortrait && openKey === 'layers' && (
        <Sheet open onOpenChange={(open) => { if (!open) closeAndReturnFocus('layers'); }}>
          <SheetContent side="bottom" className="p-0 max-h-[75vh] flex flex-col rounded-t-2xl overflow-hidden bg-popover">
            <SheetHeader className="px-4 py-3 border-b border-border bg-card text-left">
              <SheetTitle className="text-sm font-semibold">Layers</SheetTitle>
            </SheetHeader>
            <div className="flex-1 min-h-0 overflow-y-auto">
              <AssetMapLayersContent
                layers={layers}
                layerCounts={layerCounts}
                highlightedLayerKey={highlightedLayerKey}
                hiddenLayerKeys={hiddenLayerKeys}
                onToggleLayer={onToggleLayer}
                onSetGroupLayers={onSetGroupLayers}
                showHeader={false}
                footer={layersFooter}
              />
            </div>
          </SheetContent>
        </Sheet>
      )}

      {isTabletPortrait && openKey === 'legend' && (
        <Sheet open onOpenChange={(open) => { if (!open) closeAndReturnFocus('legend'); }}>
          <SheetContent side="bottom" className="p-0 max-h-[75vh] flex flex-col rounded-t-2xl overflow-hidden bg-popover">
            <SheetHeader className="px-4 py-3 border-b border-border bg-card text-left">
              <SheetTitle className="text-sm font-semibold">Legend</SheetTitle>
            </SheetHeader>
            <div className="flex-1 min-h-0 overflow-y-auto">
              <AssetMapLegendContent
                eventsLayerEnabled={layers.events}
                showHeader={false}
              />
            </div>
          </SheetContent>
        </Sheet>
      )}

      {isTabletPortrait && openKey === 'basemap' && (
        <Sheet open onOpenChange={(open) => { if (!open) closeAndReturnFocus('basemap'); }}>
          <SheetContent side="bottom" className="p-0 rounded-t-2xl overflow-hidden bg-popover">
            <SheetHeader className="px-4 py-3 border-b border-border bg-card text-left">
              <SheetTitle className="text-sm font-semibold">Basemap</SheetTitle>
            </SheetHeader>
            {basemapContent}
          </SheetContent>
        </Sheet>
      )}

      {isTabletPortrait && openKey === 'about' && (
        <Sheet open onOpenChange={(open) => { if (!open) closeAndReturnFocus('about'); }}>
          <SheetContent side="bottom" className="p-0 rounded-t-2xl overflow-hidden bg-popover">
            <SheetHeader className="px-4 py-3 border-b border-border bg-card text-left">
              <SheetTitle className="text-sm font-semibold">About this map</SheetTitle>
            </SheetHeader>
            {aboutContent}
          </SheetContent>
        </Sheet>
      )}

      {/* ================= BOTTOM-LEFT TOOLBAR BAR ================= */}
      <div
        className={`flex items-center ${
          isTablet ? 'h-[52px] px-1.5 py-1 gap-1.5' : 'h-[42px] px-1.5 py-1 gap-1'
        } rounded-xl border border-border bg-popover transition-colors`}
        role="toolbar"
        aria-label="Asset map tools"
        data-testid="asset-map-toolbar"
      >
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                ref={(el) => { triggerRefs.current.layers = el; }}
                type="button"
                onClick={() => toggle('layers')}
                aria-expanded={openKey === 'layers'}
                aria-label="Layers"
                className={`flex items-center justify-center rounded-lg text-xs font-medium transition-colors cursor-pointer ${btnHeightClass} ${
                  openKey === 'layers'
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Layers className={iconClass} />
                <span>Layers</span>
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Layers
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <button
                ref={(el) => { triggerRefs.current.basemap = el; }}
                type="button"
                onClick={() => toggle('basemap')}
                aria-expanded={openKey === 'basemap'}
                aria-label="Basemap"
                className={`flex items-center justify-center rounded-lg text-xs font-medium transition-colors cursor-pointer ${btnHeightClass} ${
                  openKey === 'basemap'
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <MapIcon className={iconClass} />
                <span>{basemap === 'satellite' ? 'Satellite' : 'Street'}</span>
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Basemap
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <button
                ref={(el) => { triggerRefs.current.legend = el; }}
                type="button"
                onClick={() => toggle('legend')}
                aria-expanded={openKey === 'legend'}
                aria-label="Legend"
                className={`flex items-center justify-center rounded-lg text-xs font-medium transition-colors cursor-pointer ${btnHeightClass} ${
                  openKey === 'legend'
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <BookOpen className={iconClass} />
                <span>Legend</span>
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            Legend
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <button
                ref={(el) => { triggerRefs.current.about = el; }}
                type="button"
                onClick={() => toggle('about')}
                aria-expanded={openKey === 'about'}
                aria-label="About this map"
                className={`flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  isTablet ? 'size-11' : 'size-8'
                } ${
                  openKey === 'about'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Info className={iconClass} />
              </button>
            }
          />
          <TooltipContent side="top" className="text-xs">
            About this map
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
};
