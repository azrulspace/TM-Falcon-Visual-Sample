import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { canCreateManualEvent } from '@/features/manualEvents/rules';
import { manualEventsStore } from '@/features/manualEvents/store';
import { useAppContext } from '@/contexts/AppContext';
import { usePreventive } from '@/features/preventive/store';
import { isOpenRequest } from '@/features/preventive/rules';
import { useEvents } from '@/contexts/EventsContext';
import { effectiveRiskKey } from '@/data/eventSelectors';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { canThreat, visibleThreats } from './rules';
import { ThreatIcon } from './ThreatIcon';

/**
 * Overview row: one card per threat the role may see, consolidated in one place, with its open
 * preventive work and a link to the consolidated event view.
 */
export function ThreatOverviewRow() {
  const { accountLabel } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const { events } = useEvents();
  const preventive = usePreventive();
  const threats = visibleThreats(role);
  const canCreate = canCreateManualEvent(role) && manualEventsStore.available;
  const stats = useMemo(
    () =>
      Object.fromEntries(
        threats.map((threat) => {
          const own = events.filter((event) => event.threatId === threat.id);
          return [
            threat.id,
            {
              pending: own.filter((event) => event.state === 'New').length,
              high: own.filter((event) => effectiveRiskKey(event) === 'high').length,
              openWork:
                preventive.requests.filter((item) => item.threatId === threat.id && isOpenRequest(item)).length +
                preventive.workflow.filter((item) => item.threatId === threat.id && item.stage !== 'Done').length,
            },
          ];
        }),
      ),
    [threats, events, preventive],
  );
  if (!threats.length) return null;

  return (
    <div className="flex shrink-0 items-stretch gap-2 overflow-x-auto border-b border-border bg-card px-3 py-2 no-scrollbar" aria-label="Threats">
      {threats.map((threat) => {
        const item = stats[threat.id];
        const canEvents = canThreat(role, threat.id, 'events.view');
        const canWork = canThreat(role, threat.id, 'preventive.view') && threat.id !== 'construction';
        return (
          <Link
            key={threat.id}
            to={canEvents ? `/threats/${threat.id}/analysis/events` : `/threats/${threat.id}`}
            className="group flex min-w-[260px] flex-1 items-center gap-3 rounded-lg border border-border bg-background px-3 py-2 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-primary">
              <ThreatIcon threatId={threat.id} className="size-4" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-xs font-semibold text-foreground">{threat.name}</span>
              <span className="truncate text-xs text-muted-foreground">
                {canEvents ? (
                  <>
                    <span className="font-mono tabular-nums text-foreground">{item.pending}</span> not acknowledged · <span className="font-mono tabular-nums text-foreground">{item.high}</span> high risk
                  </>
                ) : (
                  'Events not available for your role'
                )}
                {canWork && (
                  <>
                    {' '}
                    · <span className="font-mono tabular-nums text-foreground">{item.openWork}</span> open preventive
                  </>
                )}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
          </Link>
        );
      })}
      {canCreate && (
        <Link
          to="/events/new"
          className="flex shrink-0 items-center gap-1.5 self-center rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Plus className="size-3.5" />
          Create event
        </Link>
      )}
      <div className="flex shrink-0 flex-col justify-center gap-1 px-2 text-xs">
        <Link to="/events" className="font-medium text-primary hover:underline">
          All events
        </Link>
      </div>
    </div>
  );
}
