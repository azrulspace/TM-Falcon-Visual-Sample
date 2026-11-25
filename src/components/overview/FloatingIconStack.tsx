import React, { useEffect } from 'react';
import { Bell, Layers } from 'lucide-react';
import { useOverview } from '@/contexts/OverviewContext';
import { useUiMode } from '@/hooks/useUiMode';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { NeedsAttentionPanel } from '@/components/overview/panels/NeedsAttentionPanel';
import { AssetsAndDevicesPanel } from '@/components/overview/panels/AssetsAndDevicesPanel';
import { OVERVIEW_Z_INDEX } from '@/components/overview/overviewLayers';
import {
  Sheet,
  SheetContent,
} from '@/components/ui/sheet';

export interface FloatingIconStackProps {
  className?: string;
  renderAttentionPanel?: () => React.ReactNode;
  renderAssetsPanel?: () => React.ReactNode;
}

export const FloatingIconStack: React.FC<FloatingIconStackProps> = ({
  className = '',
  renderAttentionPanel,
  renderAssetsPanel,
}) => {
  const {
    activePanel,
    setActivePanel,
    bellBadgeCount,
    totalFeaturesCount,
    activePopup,
    closePopup,
    setSummaryFilter,
  } = useOverview();

  const { resolvedMode, orientation } = useUiMode();
  const isTablet = resolvedMode === 'tablet';
  const isTabletPortrait = isTablet && orientation === 'portrait';

  // Escape key handler: closes active panel only if popup is NOT currently active
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!activePopup && activePanel) {
          setActivePanel(null);
          setSummaryFilter(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePopup, activePanel, setActivePanel, setSummaryFilter]);

  const attentionCount = bellBadgeCount; // 33 (30 events + 3 cases + 0 devices)
  const assetsCount = totalFeaturesCount; // 60 (8 RT + 50 FDC + 2 devices)
  const buttonSizeClass = isTablet ? 'size-12' : 'size-10';

  const isAttentionActive = activePanel === 'attention';
  const isAssetsActive = activePanel === 'assets';

  const handleCloseAttention = () => {
    setActivePanel(null);
    setSummaryFilter(null);
  };

  const handleCloseAssets = () => {
    setActivePanel(null);
  };

  return (
    <>
      <div
        style={{ zIndex: OVERVIEW_Z_INDEX.rightPanelsAndFloatingIcons }}
        className={`pointer-events-none flex flex-col items-end gap-2.5 h-full min-h-0 ${className}`}
        data-testid="floating-icon-stack"
      >
        {/* ================= SLOT 1: Needs Attention ================= */}
        {activePanel === 'attention' && !isTabletPortrait ? (
          <div className="pointer-events-auto w-[320px] max-w-[calc(100vw-32px)] min-h-0 max-h-[calc(100%-52px)] flex flex-col animate-in fade-in-50 zoom-in-95 duration-180 motion-reduce:duration-0 shadow-2xl rounded-xl overflow-hidden border border-border bg-popover">
            {renderAttentionPanel ? (
              renderAttentionPanel()
            ) : (
              <NeedsAttentionPanel onClose={handleCloseAttention} />
            )}
          </div>
        ) : (
          /* Collapsed Icon Button 1: Alerts / Needs attention */
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={() => {
                    if (activePanel === 'attention') {
                      setActivePanel(null);
                      setSummaryFilter(null);
                    } else {
                      closePopup();
                      setActivePanel('attention');
                      setSummaryFilter(null); // Unfiltered mode from Bell icon
                    }
                  }}
                  aria-expanded={isAttentionActive}
                  aria-controls="needs-attention-panel"
                  aria-label={`Needs attention (${attentionCount})`}
                  className={`pointer-events-auto relative shrink-0 ${buttonSizeClass} rounded-xl border border-border bg-popover shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all duration-180 cursor-pointer ${
                    isAttentionActive
                      ? 'ring-2 ring-amber-500/80 border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.25)]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Bell
                    className={`${isTablet ? 'size-5' : 'size-4'} ${
                      isAttentionActive
                        ? 'text-amber-500 dark:text-amber-400'
                        : 'text-muted-foreground'
                    }`}
                  />
                  {attentionCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e33f50] text-white text-[10px] font-bold font-mono flex items-center justify-center shadow-md border-2 border-background">
                      {attentionCount}
                    </span>
                  )}
                </button>
              }
            />
            <TooltipContent side="left" className="text-xs font-medium">
              Needs attention ({attentionCount})
            </TooltipContent>
          </Tooltip>
        )}

        {/* ================= SLOT 2: Assets and Devices ================= */}
        {activePanel === 'assets' && !isTabletPortrait ? (
          <div className="pointer-events-auto w-[320px] max-w-[calc(100vw-32px)] min-h-0 max-h-[calc(100%-52px)] flex flex-col animate-in fade-in-50 zoom-in-95 duration-180 motion-reduce:duration-0 shadow-2xl rounded-xl overflow-hidden border border-border bg-popover">
            {renderAssetsPanel ? (
              renderAssetsPanel()
            ) : (
              <AssetsAndDevicesPanel onClose={handleCloseAssets} />
            )}
          </div>
        ) : (
          /* Collapsed Icon Button 2: Assets and devices */
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={() => {
                    if (activePanel === 'assets') {
                      setActivePanel(null);
                    } else {
                      closePopup();
                      setSummaryFilter(null);
                      setActivePanel('assets');
                    }
                  }}
                  aria-expanded={isAssetsActive}
                  aria-controls="assets-and-devices-panel"
                  aria-label={`Assets and devices (${assetsCount})`}
                  className={`pointer-events-auto relative shrink-0 ${buttonSizeClass} rounded-xl border border-border bg-popover shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all duration-180 cursor-pointer ${
                    isAssetsActive
                      ? 'ring-2 ring-primary/80 border-primary/50 shadow-[0_0_15px_rgba(59,130,246,0.25)]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Layers className={`${isTablet ? 'size-5' : 'size-4'} text-primary`} />
                  <span className="absolute -top-1.5 -right-2 min-w-[20px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold font-mono flex items-center justify-center shadow-md border-2 border-background">
                    {assetsCount}
                  </span>
                </button>
              }
            />
            <TooltipContent side="left" className="text-xs font-medium">
              Assets and devices ({assetsCount})
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* Portrait Tablet Drawer Mode for Active Panel */}
      {isTabletPortrait && activePanel === 'attention' && (
        <Sheet open={true} onOpenChange={(open) => { if (!open) handleCloseAttention(); }}>
          <SheetContent side="bottom" className="p-0 max-h-[75vh] flex flex-col rounded-t-2xl overflow-hidden border-t border-border shadow-2xl">
            <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30 mx-auto my-2.5 shrink-0" />
            <div className="flex-1 overflow-y-auto min-h-0">
              {renderAttentionPanel ? (
                renderAttentionPanel()
              ) : (
                <NeedsAttentionPanel onClose={handleCloseAttention} />
              )}
            </div>
          </SheetContent>
        </Sheet>
      )}

      {isTabletPortrait && activePanel === 'assets' && (
        <Sheet open={true} onOpenChange={(open) => { if (!open) handleCloseAssets(); }}>
          <SheetContent side="bottom" className="p-0 max-h-[75vh] flex flex-col rounded-t-2xl overflow-hidden border-t border-border shadow-2xl">
            <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30 mx-auto my-2.5 shrink-0" />
            <div className="flex-1 overflow-y-auto min-h-0">
              {renderAssetsPanel ? (
                renderAssetsPanel()
              ) : (
                <AssetsAndDevicesPanel onClose={handleCloseAssets} />
              )}
            </div>
          </SheetContent>
        </Sheet>
      )}
    </>
  );
};
