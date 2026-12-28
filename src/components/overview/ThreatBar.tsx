import { Link } from 'react-router-dom';
import { Eye, EyeOff, Plus } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAppContext } from '@/contexts/AppContext';
import { useOverview } from '@/contexts/OverviewContext';
import { canCreateManualEvent } from '@/features/manualEvents/rules';
import { manualEventsStore } from '@/features/manualEvents/store';
import { ThreatIcon } from '@/features/threats/ThreatIcon';
import { useUiMode } from '@/hooks/useUiMode';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { OVERVIEW_Z_INDEX } from './overviewLayers';
import type { OverviewEvents } from './useOverviewEvents';

/**
 * Bar above the Overview map: one switch per threat with its number of events, the cameras that are
 * not online, and Create event. A switch works on the map and on the Needs attention list. Its count
 * stays when it is off, so waiting work is never forgotten.
 */
export function ThreatBar({ feed }: { feed: OverviewEvents }) {
  const { setThreatOn, timeMode, needingAttentionCount, summaryFilter, toggleSummaryFilter } = useOverview();
  const { accountLabel } = useAppContext();
  const { isTablet } = useUiMode();
  const canCreate = canCreateManualEvent(getRoleFromAccountLabel(accountLabel)) && manualEventsStore.available;
  const control = isTablet ? 'h-11 px-3.5 text-sm' : 'h-8 px-3 text-xs';
  const what = timeMode === 'Waiting' ? 'waiting' : 'in these dates';
  return (
    <div style={{ zIndex: OVERVIEW_Z_INDEX.headerAndBars }} className={cn('relative flex w-full shrink-0 select-none items-center gap-3 border-b border-border bg-card px-4', isTablet ? 'h-16' : 'h-12')} data-testid="overview-threat-bar">
      <div role="group" aria-label="Events shown by threat" className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1">
        {feed.threats.map(({ threat, count, on }) => {
          const Icon = on ? Eye : EyeOff;
          return (
            <Tooltip key={threat.id}>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={`${threat.name}, ${feed.needsDates ? 'no dates picked' : `${count} ${what}`}`}
                    onClick={() => setThreatOn(threat.id, !on)}
                    className={cn(
                      'flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                      control,
                      on ? 'border-border-strong bg-muted text-foreground' : 'border-dashed border-border bg-card text-muted-foreground hover:bg-muted',
                    )}
                  >
                    <ThreatIcon threatId={threat.id} className="size-4 shrink-0" />
                    <span className="hidden whitespace-nowrap sm:inline">{threat.name}</span>
                    <span className="font-mono tabular-nums">{feed.needsDates ? EMPTY_VALUE : count.toLocaleString('en-US')}</span>
                    <Icon aria-hidden="true" strokeWidth={1.5} className={cn('size-3.5 shrink-0 text-muted-foreground', on && 'hidden lg:block')} />
                  </button>
                }
              />
              <TooltipContent side="bottom" className="text-xs">
                {on ? 'Hide' : 'Show'} the events of {threat.name}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      {needingAttentionCount > 0 && (
        <button
          type="button"
          onClick={() => toggleSummaryFilter('attention')}
          aria-pressed={summaryFilter === 'attention'}
          className={cn('hidden shrink-0 cursor-pointer items-center gap-2 rounded-lg text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary lg:flex', control, summaryFilter === 'attention' && 'bg-muted')}
        >
          <span aria-hidden="true" className="size-2 rounded-full bg-status-offline" />
          {needingAttentionCount} {needingAttentionCount === 1 ? 'camera' : 'cameras'} not online
        </button>
      )}
      {canCreate && (
        <Link to="/events/new" aria-label="Create event" className={cn(buttonVariants(), 'shrink-0 gap-1.5 font-semibold', control)}>
          <Plus className="size-3.5" />
          <span className="hidden sm:inline">Create event</span>
        </Link>
      )}
    </div>
  );
}
