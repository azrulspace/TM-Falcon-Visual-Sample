import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useAppContext } from '@/contexts/AppContext';
import { useOverview } from '@/contexts/OverviewContext';
import { attentionDevices } from '@/data/overviewStagingFixtures';
import { canCreateManualEvent } from '@/features/manualEvents/rules';
import { manualEventsStore } from '@/features/manualEvents/store';
import { ThreatIcon } from '@/features/threats/ThreatIcon';
import { useUiMode } from '@/hooks/useUiMode';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { OVERVIEW_Z_INDEX } from './overviewLayers';
import { PastEventsButton } from './PastEvents';
import type { OverviewEvents } from './useOverviewEvents';

/**
 * Bar above the Overview map, for what the page shows: one checkbox per threat with its number of events, and
 * past dates. Then the cameras that are offline or stale, and Create event. A checkbox works on the map and on the
 * list. Its count stays when it is off, so waiting work is never forgotten.
 */
export function ThreatBar({ feed }: { feed: OverviewEvents }) {
  const { setThreatOn, pastRange, summaryFilter, toggleSummaryFilter } = useOverview();
  const { accountLabel } = useAppContext();
  const { isTablet } = useUiMode();
  const canCreate = canCreateManualEvent(getRoleFromAccountLabel(accountLabel)) && manualEventsStore.available;
  // Offline and stale are two states, on the map too. One without cameras is left out.
  const cameraTrouble = (['offline', 'stale'] as const)
    .map((status) => ({ status, count: attentionDevices.filter((device) => device.status === status).length }))
    .filter(({ count }) => count > 0)
    .map(({ status, count }) => `${count} ${status}`)
    .join(', ');
  const control = isTablet ? 'h-11 px-3.5 text-sm' : 'h-8 px-3 text-xs';
  return (
    <div style={{ zIndex: OVERVIEW_Z_INDEX.headerAndBars }} className={cn('relative flex w-full shrink-0 select-none items-center gap-2 border-b border-border bg-card px-3 lg:gap-3 lg:px-4', isTablet ? 'h-16' : 'h-12')} data-testid="overview-threat-bar">
      <div role="group" aria-label="Events shown by threat" className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1">
        {feed.threats.map(({ threat, count, on }) => {
          return (
            <label
              key={threat.id}
              className={cn('flex shrink-0 cursor-pointer items-center rounded-lg border font-semibold transition-colors hover:bg-muted', control, 'gap-1.5 max-sm:px-2 sm:gap-2', on ? 'border-border-strong bg-muted text-foreground' : 'border-border bg-card text-muted-foreground')}
            >
              <Checkbox checked={on} onCheckedChange={(next) => setThreatOn(threat.id, Boolean(next))} aria-label={`Show ${threat.name}, ${count} ${pastRange ? 'in these dates' : 'not acknowledged'}`} />
              <ThreatIcon threatId={threat.id} className="size-4 shrink-0" />
              <span className="hidden whitespace-nowrap sm:inline">{threat.name}</span>
              <span className="font-mono tabular-nums">{count.toLocaleString('en-US')}</span>
            </label>
          );
        })}
        <PastEventsButton />
      </div>
      {!pastRange && cameraTrouble && (
        <button
          type="button"
          onClick={() => toggleSummaryFilter('attention')}
          aria-pressed={summaryFilter === 'attention'}
          className={cn('hidden shrink-0 cursor-pointer items-center gap-2 rounded-lg text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary xl:flex', control, summaryFilter === 'attention' && 'bg-muted')}
        >
          <span aria-hidden="true" className="size-2 rounded-full bg-status-offline" />
          Cameras: {cameraTrouble}
        </button>
      )}
      {/* The main button, as on the other pages. With past dates on, Back to now takes that place. */}
      {canCreate && (
        <Link to="/events/new" aria-label="Create event" className={cn(buttonVariants({ variant: pastRange ? 'outline' : 'default' }), 'shrink-0 gap-1.5 font-semibold', pastRange && 'border-border-strong', isTablet ? 'size-11 p-0 text-sm xl:w-auto xl:px-3.5' : 'size-8 p-0 text-xs lg:w-auto lg:px-3')}>
          <Plus className="size-3.5" />
          <span className={isTablet ? 'hidden xl:inline' : 'hidden lg:inline'}>Create event</span>
        </Link>
      )}
    </div>
  );
}
