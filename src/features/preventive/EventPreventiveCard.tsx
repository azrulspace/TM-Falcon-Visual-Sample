import { Link } from 'react-router-dom';
import { ChevronRight, ListChecks, Plus } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { canThreat, hasWorkflow, threatPage, threatPath } from '@/features/threats/rules';
import type { ThreatId } from '@/features/threats/types';
import type { UserRole } from '@/lib/permissions';
import { StageBadge } from './StageBadge';
import { usePreventive } from './store';

/**
 * Preventive work of one event (Event to workflow): the workflow items and installation requests
 * started from it, and the actions to start one. Shown for threats that have preventive work.
 */
export function EventPreventiveCard({ eventId, threatId, role }: { eventId: string; threatId: ThreatId; role: UserRole }) {
  const preventive = usePreventive();
  if (!hasWorkflow(threatId) || !canThreat(role, threatId, 'preventive.view')) return null;
  const items = preventive.workflow.filter((item) => item.sourceEventId === eventId);
  const requests = preventive.requests.filter((item) => item.sourceEventId === eventId);
  const canStart = canThreat(role, threatId, 'preventive.manage');
  const canRequest = Boolean(threatPage(threatId, 'preventive', 'requests')) && canThreat(role, threatId, 'preventive.request');

  return (
    <section aria-labelledby="event-preventive-heading" className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ListChecks className="size-4 text-primary" strokeWidth={1.5} />
          <h2 id="event-preventive-heading" className="text-sm font-semibold text-foreground">
            Preventive work
          </h2>
        </div>
        <Link to={threatPath(threatId, 'preventive', 'workflow')} className="flex items-center gap-0.5 text-xs font-medium text-primary hover:underline">
          Open board
          <ChevronRight className="size-3.5" />
        </Link>
      </div>
      <div className="flex flex-col gap-3 p-4 text-xs">
        {items.length === 0 && requests.length === 0 ? (
          <p className="text-muted-foreground">No preventive work started from this event yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li key={item.id}>
                <Link to={threatPath(threatId, 'preventive', 'workflow')} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 hover:border-primary">
                  <span className="min-w-0">
                    <span className="block font-mono text-muted-foreground">{item.id}</span>
                    <span className="block truncate text-foreground">{item.title}</span>
                  </span>
                  <StageBadge stage={item.stage} />
                </Link>
              </li>
            ))}
            {requests.map((item) => (
              <li key={item.id}>
                <Link to={`${threatPath(threatId, 'preventive', 'requests')}?request=${item.id}`} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 hover:border-primary">
                  <span className="min-w-0">
                    <span className="block font-mono text-muted-foreground">{item.id} · installation request</span>
                    <span className="block truncate text-foreground">{item.cableCode}</span>
                  </span>
                  <StageBadge stage={item.stage} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {(canStart || canRequest) && (
          <div className="flex flex-wrap gap-2">
            {canStart && (
              <Link to={`${threatPath(threatId, 'preventive', 'workflow')}?event=${eventId}`} className={cn(buttonVariants({ size: 'sm' }), 'h-8 gap-1.5 px-3 text-xs')}>
                <Plus className="size-3.5" />
                Start workflow
              </Link>
            )}
            {canRequest && (
              <Link to={`${threatPath(threatId, 'preventive', 'requests')}?new=1&event=${eventId}`} className={cn(buttonVariants({ size: 'sm', variant: 'outline' }), 'h-8 gap-1.5 px-3 text-xs')}>
                Request rollers
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
