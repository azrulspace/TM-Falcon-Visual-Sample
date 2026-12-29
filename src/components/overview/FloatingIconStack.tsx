import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bell, HardHat, Plus, Router, type LucideIcon } from 'lucide-react';
import { AssetsAndDevicesPanel } from '@/components/overview/panels/AssetsAndDevicesPanel';
import { NeedsAttentionPanel } from '@/components/overview/panels/NeedsAttentionPanel';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { FieldActivityPanel } from '@/features/field/FieldActivityPanel';
import { useTasks } from '@/features/field/hooks';
import { canThreat } from '@/features/threats/rules';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAppContext } from '@/contexts/AppContext';
import { useOverview } from '@/contexts/OverviewContext';
import type { FalconEvent } from '@/data/events';
import { canCreateManualEvent } from '@/features/manualEvents/rules';
import { manualEventsStore } from '@/features/manualEvents/store';
import { useUiMode } from '@/hooks/useUiMode';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';

type PanelKey = 'attention' | 'assets' | 'field';

const iconButton = 'pointer-events-auto relative flex shrink-0 items-center justify-center rounded-xl border focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary';

/**
 * Right side of the Overview map: Needs attention, Assets & devices, Field activity and Create event. An open panel
 * takes the place of its icon, and the other icons stay around it.
 */
export const FloatingIconStack: React.FC<{ events: readonly FalconEvent[] }> = ({ events }) => {
  const { activePanel, setActivePanel, needingAttentionCount, totalFeaturesCount, activePopup, closePopup, setSummaryFilter } = useOverview();
  const { accountLabel } = useAppContext();
  const { resolvedMode, orientation } = useUiMode();
  const isTablet = resolvedMode === 'tablet';
  const asSheet = isTablet && orientation === 'portrait';
  const role = getRoleFromAccountLabel(accountLabel);
  const canCreate = canCreateManualEvent(role) && manualEventsStore.available;
  const fieldRunning = useTasks(null).filter((task) => task.status === 'in_progress').length;

  const close = () => {
    setActivePanel(null);
    setSummaryFilter(null);
  };
  const open = (panel: PanelKey) => {
    closePopup();
    setSummaryFilter(null);
    setActivePanel(panel);
  };

  // Escape closes the popup first, then the panel.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || activePopup || !activePanel) return;
      setActivePanel(null);
      setSummaryFilter(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePopup, activePanel, setActivePanel, setSummaryFilter]);

  const panels: { key: PanelKey; label: string; icon: LucideIcon; badge: string; badgeClass: string; content: React.ReactNode }[] = [
    { key: 'attention', label: 'Needs attention', icon: Bell, badge: (events.length + needingAttentionCount).toLocaleString('en-US'), badgeClass: 'bg-destructive text-destructive-foreground', content: <NeedsAttentionPanel events={events} onClose={close} /> },
    { key: 'assets', label: 'Assets & devices', icon: Router, badge: String(totalFeaturesCount), badgeClass: 'bg-primary text-primary-foreground', content: <AssetsAndDevicesPanel onClose={close} /> },
    ...(canThreat(role, 'animal', 'preventive.view')
      ? [{ key: 'field' as const, label: 'Field activity', icon: HardHat, badge: String(fieldRunning), badgeClass: 'bg-primary text-primary-foreground', content: <FieldActivityPanel onClose={close} /> }]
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
                <button type="button" onClick={() => (activePanel === key ? close() : open(key))} aria-expanded={activePanel === key} aria-label={`${label} (${badge})`} className={cn(iconButton, 'cursor-pointer border-border bg-popover text-foreground hover:bg-muted', isTablet ? 'size-12' : 'size-10')}>
                  <Icon className="size-4" />
                  <span className={cn('absolute -right-2 -top-2 rounded-full px-1.5 font-mono text-xs font-bold tabular-nums', badgeClass)}>{badge}</span>
                </button>
              }
            />
            <TooltipContent side="left" className="text-xs">
              {label} ({badge})
            </TooltipContent>
          </Tooltip>
        ),
      )}
      {canCreate && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Link to="/events/new" aria-label="Create event" className={cn(iconButton, 'border-transparent bg-destructive text-destructive-foreground', isTablet ? 'size-12' : 'size-10')}>
                <Plus className="size-4" />
              </Link>
            }
          />
          <TooltipContent side="left" className="text-xs">
            Create event
          </TooltipContent>
        </Tooltip>
      )}
      {asSheet &&
        panels.map(({ key, label, content }) => (
          <Sheet key={key} open={activePanel === key} onOpenChange={(next) => !next && close()}>
            <SheetContent side="bottom" className="max-h-[75vh] overflow-hidden p-0 pr-8">
              <SheetTitle className="sr-only">{label}</SheetTitle>
              {content}
            </SheetContent>
          </Sheet>
        ))}
    </div>
  );
};
