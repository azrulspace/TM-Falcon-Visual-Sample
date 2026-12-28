import React, { useEffect } from 'react';
import { Bell, HardHat, Router, type LucideIcon } from 'lucide-react';
import { AssetsAndDevicesPanel } from '@/components/overview/panels/AssetsAndDevicesPanel';
import { NeedsAttentionPanel, type AttentionList } from '@/components/overview/panels/NeedsAttentionPanel';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { FieldActivityPanel } from '@/features/field/FieldActivityPanel';
import { useTasks } from '@/features/field/hooks';
import { canThreat } from '@/features/threats/rules';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAppContext } from '@/contexts/AppContext';
import { useOverview } from '@/contexts/OverviewContext';
import { useUiMode } from '@/hooks/useUiMode';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { OverviewEvents } from './useOverviewEvents';

type PanelKey = 'attention' | 'assets' | 'field';

const iconButton = 'pointer-events-auto relative flex shrink-0 items-center justify-center rounded-xl border focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary';

/**
 * Right side of the Overview map: Needs attention, Assets & devices and Field activity. An open panel
 * takes the place of its icon, and the other icons stay around it.
 */
export const FloatingIconStack: React.FC<{ feed: OverviewEvents; list: AttentionList }> = ({ feed, list }) => {
  const { isListed, onClearListed } = list;
  const { activePanel, setActivePanel, pastRange, needingAttentionCount, activePopup, closePopup, setSummaryFilter } = useOverview();
  const { accountLabel } = useAppContext();
  const { resolvedMode, orientation, viewportWidth } = useUiMode();
  const isTablet = resolvedMode === 'tablet';
  const asSheet = (isTablet && orientation === 'portrait') || viewportWidth < 640;
  const role = getRoleFromAccountLabel(accountLabel);
  const fieldRunning = useTasks(null).filter((task) => task.status === 'in_progress').length;

  const close = () => {
    setActivePanel(null);
    setSummaryFilter(null);
    onClearListed();
  };
  const open = (panel: PanelKey) => {
    closePopup();
    setSummaryFilter(null);
    onClearListed();
    setActivePanel(panel);
  };

  // Escape closes the popup first, then the list of one marker, then the panel.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || activePopup || !activePanel) return;
      if (isListed) return onClearListed();
      setActivePanel(null);
      setSummaryFilter(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePopup, activePanel, isListed, onClearListed, setActivePanel, setSummaryFilter]);

  const panels: { key: PanelKey; label: string; icon: LucideIcon; badge?: number; badgeClass?: string; content: React.ReactNode }[] = [
    { key: 'attention', label: pastRange ? 'Past events' : 'Needs attention', icon: Bell, badge: feed.shown.length + (pastRange ? 0 : needingAttentionCount), badgeClass: pastRange ? 'bg-muted text-foreground' : 'bg-destructive text-destructive-foreground', content: <NeedsAttentionPanel feed={feed} list={list} onClose={close} /> },
    { key: 'assets', label: 'Assets & devices', icon: Router, content: <AssetsAndDevicesPanel onClose={close} /> },
    ...(canThreat(role, 'animal', 'preventive.view')
      ? [{ key: 'field' as const, label: 'Field activity', icon: HardHat, badge: fieldRunning, badgeClass: 'bg-primary text-primary-foreground', content: <FieldActivityPanel onClose={close} /> }]
      : []),
  ];

  return (
    <div className="pointer-events-none flex h-full min-h-0 flex-col items-end gap-3" data-testid="floating-icon-stack">
      {panels.map(({ key, label, icon: Icon, badge, badgeClass, content }) =>
        activePanel === key && !asSheet ? (
          <div key={key} className="pointer-events-auto flex min-h-0 w-[22rem] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-xl border border-border bg-popover">
            {content}
          </div>
        ) : (
          <Tooltip key={key}>
            <TooltipTrigger
              render={
                <button type="button" onClick={() => (activePanel === key ? close() : open(key))} aria-expanded={activePanel === key} aria-label={badge ? `${label} (${badge})` : label} className={cn(iconButton, 'cursor-pointer border-border bg-popover text-foreground hover:bg-muted', isTablet ? 'size-12' : 'size-10')}>
                  <Icon className="size-4" />
                  {Boolean(badge) && <span className={cn('absolute -right-2 -top-2 rounded-full px-1.5 font-mono text-xs font-bold tabular-nums', badgeClass)}>{badge! > 99 ? '99+' : badge}</span>}
                </button>
              }
            />
            <TooltipContent side="left" className="text-xs">
              {label}
            </TooltipContent>
          </Tooltip>
        ),
      )}
      {asSheet &&
        panels.map(({ key, label, content }) => (
          // Steps aside for the popup of a picked record and comes back when that closes. Its header has the close button.
          <Sheet key={key} open={activePanel === key && !activePopup} onOpenChange={(next) => !next && close()}>
            <SheetContent side="bottom" className="max-h-[75vh] overflow-hidden p-0 *:data-[slot=sheet-close]:hidden">
              <SheetTitle className="sr-only">{label}</SheetTitle>
              {content}
            </SheetContent>
          </Sheet>
        ))}
    </div>
  );
};
