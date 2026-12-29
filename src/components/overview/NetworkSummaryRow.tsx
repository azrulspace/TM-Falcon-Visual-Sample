import React, { useEffect, useRef, useState } from 'react';
import { Network } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useOverview, type SummaryFilter } from '@/contexts/OverviewContext';
import { useUiMode } from '@/hooks/useUiMode';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { OVERVIEW_Z_INDEX } from './overviewLayers';

/** One value and its label, the shape of every number in the stats bar. */
function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <>
      <span className="text-sm font-bold tabular-nums text-foreground">{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </>
  );
}

/**
 * Stats bar above the Overview map. The left side opens the Needs attention panel, the right side
 * the Assets & devices panel. A narrow bar folds the right side into one chip.
 */
export const NetworkSummaryRow: React.FC<{ eventsCount: number | null }> = ({ eventsCount }) => {
  const { summaryFilter, toggleSummaryFilter, needingAttentionCount, polesCount, cableSpansCount, devicesCount, totalFeaturesCount, setActivePanel } = useOverview();
  const { resolvedMode, orientation } = useUiMode();
  const isTabletPortrait = resolvedMode === 'tablet' && orientation === 'portrait';
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1200);
  const [networkOpen, setNetworkOpen] = useState(false);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const filters: { key: SummaryFilter; value: React.ReactNode; label: string; dot: string; hint: string }[] = [
    { key: 'events', value: eventsCount?.toLocaleString('en-US') ?? EMPTY_VALUE, label: 'Events', dot: 'bg-status-info', hint: 'Events waiting for a review (click to open the list)' },
    { key: 'attention', value: needingAttentionCount, label: 'Devices needing attention', dot: 'bg-status-warning', hint: 'Offline or stale devices (click to open the list)' },
  ];
  const totals = [
    { label: 'Assets', value: polesCount },
    { label: 'Cables', value: cableSpansCount },
    { label: 'Devices', value: devicesCount },
  ];
  const openAssets = () => {
    setNetworkOpen(false);
    setActivePanel('assets');
  };

  const networkTrigger = (
    <button type="button" className="flex min-h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-border bg-popover px-3 text-xs font-semibold text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
      <Network className="size-4 shrink-0" />
      Assets
      <span className="rounded-full bg-primary px-1.5 font-mono font-bold tabular-nums text-primary-foreground">{totalFeaturesCount}</span>
    </button>
  );
  const networkCells = (
    <div className="grid grid-cols-3 gap-2">
      {totals.map((item) => (
        <button key={item.label} type="button" onClick={openAssets} className="flex min-h-14 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-lg border border-border bg-card px-3 hover:border-primary focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
          <Stat value={item.value} label={item.label} />
        </button>
      ))}
    </div>
  );

  return (
    <div
      ref={containerRef}
      style={{ zIndex: OVERVIEW_Z_INDEX.headerAndBars }}
      className="no-scrollbar relative flex h-11 w-full shrink-0 select-none items-center justify-between gap-4 overflow-x-auto border-b border-border bg-card px-4"
      data-testid="network-summary-row"
    >
      <div className="flex shrink-0 items-center gap-2" role="toolbar" aria-label="Summary filter controls">
        {filters.map((item) => (
          <Tooltip key={item.key}>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={() => toggleSummaryFilter(item.key)}
                  aria-pressed={summaryFilter === item.key}
                  className={cn('flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', summaryFilter === item.key && 'bg-muted ring-1 ring-inset ring-border-strong')}
                >
                  <span className={cn('size-2 shrink-0 rounded-full', item.dot)} />
                  <Stat value={item.value} label={item.label} />
                </button>
              }
            />
            <TooltipContent side="bottom" className="text-xs">
              {item.hint}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>

      {isTabletPortrait ? (
        <Sheet open={networkOpen} onOpenChange={setNetworkOpen}>
          <SheetTrigger render={networkTrigger} />
          <SheetContent side="bottom" className="p-5">
            <SheetHeader className="mb-4 p-0">
              <SheetTitle className="text-sm font-semibold">Assets & devices</SheetTitle>
            </SheetHeader>
            {networkCells}
          </SheetContent>
        </Sheet>
      ) : width < 760 ? (
        <Popover open={networkOpen} onOpenChange={setNetworkOpen}>
          <PopoverTrigger render={networkTrigger} />
          <PopoverContent align="end" className="w-80 border border-border p-3">
            {networkCells}
          </PopoverContent>
        </Popover>
      ) : (
        <div className="flex shrink-0 items-center gap-4">
          {totals.map((item) => (
            <button key={item.label} type="button" onClick={openAssets} className="flex cursor-pointer items-baseline gap-1.5 rounded-md px-1 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
              <Stat value={item.value} label={item.label} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
