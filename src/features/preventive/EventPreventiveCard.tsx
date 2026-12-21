import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, ListChecks, Plus } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { canThreat, hasWorkflow, threatPage, threatPath } from '@/features/threats/rules';
import type { CameFrom } from '@/features/threats/ThreatPageBar';
import type { ThreatId } from '@/features/threats/types';
import type { UserRole } from '@/lib/permissions';
import { requestPath } from './paths';
import { StageBadge } from './StageBadge';
import { usePreventive } from './store';
import type { InstallationRequest, WorkflowItem } from './types';

interface Entry {
  id: string;
  title: string;
  stage: InstallationRequest['stage'] | WorkflowItem['stage'];
  to: string;
}

/**
 * Preventive work of one event: the installation requests (Animal and rodent) or the workflow items
 * (Theft and vandalism) that came from it, and the action to start one.
 */
export function EventPreventiveCard({ eventId, threatId, role }: { eventId: string; threatId: ThreatId; role: UserRole }) {
  const preventive = usePreventive();
  const { pathname } = useLocation();
  const byRequest = Boolean(threatPage(threatId, 'preventive', 'requests'));
  if ((!byRequest && !hasWorkflow(threatId)) || !canThreat(role, threatId, 'preventive.view')) return null;
  const list = threatPath(threatId, 'preventive', byRequest ? 'requests' : 'workflow');
  const items: Entry[] = byRequest
    ? preventive.requests.filter((item) => item.event.id === eventId).map((item) => ({ id: item.id, title: item.reason, stage: item.stage, to: requestPath(item.id) }))
    : preventive.workflow.filter((item) => item.sourceEventId === eventId).map((item) => ({ id: item.id, title: item.title, stage: item.stage, to: list }));
  const canStart = canThreat(role, threatId, byRequest ? 'preventive.request' : 'preventive.manage');
  // The way back to this event, shown at the top of the page that opens.
  const state: CameFrom = { from: { label: eventId, to: pathname } };

  return (
    <section aria-labelledby="event-preventive-heading" className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ListChecks className="size-4 text-primary" strokeWidth={1.5} />
          <h2 id="event-preventive-heading" className="text-sm font-semibold text-foreground">
            {byRequest ? 'Protection for this place' : 'Preventive work'}
          </h2>
        </div>
        <Link to={list} state={state} className="flex items-center gap-0.5 text-xs font-medium text-link hover:underline">
          {byRequest ? 'All requests' : 'Open board'}
          <ChevronRight className="size-3.5" />
        </Link>
      </div>
      <div className="flex flex-col gap-3 p-4 text-xs">
        {items.length === 0 ? (
          <p className="text-muted-foreground">{byRequest ? 'Nobody asked for rollers because of this event yet.' : 'No preventive work started from this event yet.'}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li key={item.id}>
                <Link to={item.to} state={state} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 hover:border-primary">
                  <span className="min-w-0">
                    <span className="block font-mono text-muted-foreground">{item.id}</span>
                    <span className="block truncate text-foreground">{item.title}</span>
                  </span>
                  <StageBadge stage={item.stage} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {canStart && (
          <Link to={`${list}?${byRequest ? 'new=1&' : ''}event=${eventId}`} state={state} className={cn(buttonVariants({ size: 'sm', variant: byRequest ? 'outline' : 'default' }), 'h-8 w-fit gap-1.5 px-3 text-xs')}>
            <Plus className="size-3.5" />
            {byRequest ? 'Request rollers here' : 'Start workflow'}
          </Link>
        )}
      </div>
    </section>
  );
}
