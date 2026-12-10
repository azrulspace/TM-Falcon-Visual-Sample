import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { RelativeTime } from '@/components/common/RelativeTime';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { FalconEvent } from '@/data/events';
import { useUiMode } from '@/hooks/useUiMode';
import { formatEventDate } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat } from '@/features/threats/rules';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import { ROW, TD, TH } from '@/features/threats/tabs/table';
import type { ThreatDefinition } from '@/features/threats/types';
import { PREVENTIVE_CFG, STEP_ACTORS, STEP_SHORT } from './config';
import { NewRequestDialog } from './NewRequestDialog';
import { RequestSheet } from './RequestSheet';
import { nextActor } from './rules';
import { StageBadge } from './StageBadge';
import type { InstallationRequest, RequestStage } from './types';

/**
 * Installation requests (Preventive, Animal and rodent): the agreed flow as a strip with counts,
 * the requests in a table, and one request at a time in a side panel. The strip filters the table.
 */
export function RequestsPage({ threat, requests, events, role, siteIds, description }: { threat: ThreatDefinition; requests: InstallationRequest[]; events: FalconEvent[]; role: UserRole; siteIds: string[]; description: string }) {
  const [params, setParams] = useSearchParams();
  const { isTablet } = useUiMode();
  const [newOpen, setNewOpen] = useState(params.get('new') === '1');
  const stage = params.get('stage') as RequestStage | null;
  const openId = params.get('request');
  const canRequest = canThreat(role, threat.id, 'preventive.request');
  const counts = useMemo(() => Object.fromEntries([...PREVENTIVE_CFG.requestSteps, 'Rejected'].map((step) => [step, requests.filter((item) => item.stage === step).length])), [requests]);
  const shown = useMemo(() => [...requests].filter((item) => !stage || item.stage === stage).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)), [requests, stage]);
  const eventRoute = (id: string) => {
    const event = events.find((item) => item.id === id);
    return `/events/${event?.uuid ?? id}`;
  };
  const setParam = (key: string, value: string | null) => {
    // Read the live address: closing the dialog and opening the new request happen in one go.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const newButton = (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex">
            <Button size="sm" disabled={!canRequest} onClick={() => setNewOpen(true)} className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
              <Plus className={isTablet ? 'size-4' : 'size-3.5'} />
              New request
            </Button>
          </span>
        }
      />
      {!canRequest && <TooltipContent className="max-w-60 text-xs">Requests come from the field team. Your role cannot send one.</TooltipContent>}
    </Tooltip>
  );

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta={
          <>
            {stage ? `${shown.length} ${stage.toLowerCase()} ${shown.length === 1 ? 'request' : 'requests'}.` : `${requests.length} ${requests.length === 1 ? 'request' : 'requests'}, ${counts.Rejected} rejected.`}
            {stage && (
              <>
                {' '}
                <button type="button" onClick={() => setParam('stage', null)} className="font-medium text-link hover:underline">
                  Show all
                </button>
              </>
            )}
          </>
        }
        actions={newButton}
      />

      {/* The agreed flow as one stepper. Each step filters the table; the count is requests at that step. */}
      <ol aria-label="Installation flow" className="flex overflow-x-auto rounded-xl border border-border bg-card shadow-xs no-scrollbar">
        {PREVENTIVE_CFG.requestSteps.map((step, index) => {
          const active = stage === step;
          const last = index === PREVENTIVE_CFG.requestSteps.length - 1;
          return (
            <li key={step} className={cn('relative min-w-[200px] flex-1 border-border', index > 0 && 'border-l')}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => setParam('stage', active ? null : step)}
                className={cn(
                  'flex h-full w-full items-center gap-3 py-3 pl-4 pr-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                  isTablet && 'min-h-16',
                  active ? 'bg-status-info-tint ring-1 ring-inset ring-status-info-border' : 'hover:bg-muted',
                )}
              >
                <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold', active ? 'border-status-info-border text-status-info' : 'border-border text-muted-foreground')}>{index + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-xs font-semibold text-foreground">{step}</span>
                  <span className="truncate text-xs text-muted-foreground" title={STEP_ACTORS[step]}>
                    {STEP_SHORT[step]}
                  </span>
                </span>
                <span className="font-mono text-sm font-bold tabular-nums text-foreground">{counts[step]}</span>
              </button>
              {!last && (
                <ChevronRight aria-hidden="true" className="pointer-events-none absolute -right-2 top-1/2 z-10 size-4 -translate-y-1/2 rounded-full border border-border bg-card p-0.5 text-muted-foreground" />
              )}
            </li>
          );
        })}
      </ol>

      {!shown.length ? (
        <ThreatEmptyState title="No requests" message={stage ? `No requests at ${stage.toLowerCase()}.` : THREAT_MESSAGES.noRequests} action={stage ? undefined : newButton} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-xs">
              <thead className="border-b border-border bg-muted">
                <tr>
                  <th className={TH}>Request</th>
                  <th className={TH}>Cable span</th>
                  <th className={TH}>Reason</th>
                  <th className={TH}>Event</th>
                  <th className={TH}>Step and next</th>
                  <th className={TH}>Date</th>
                  <th className={TH}>Requested</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((item) => (
                  <tr key={item.id} className={ROW} onClick={() => setParam('request', item.id)}>
                    <td className={`${TD} font-mono font-semibold text-link`}>{item.id}</td>
                    <td className={`${TD} font-mono text-foreground`}>{item.cableCode}</td>
                    <td className="max-w-48 truncate px-4 py-2 text-foreground" title={item.reason}>
                      {item.reason}
                    </td>
                    <td className={TD}>
                      {item.sourceEventId ? (
                        <Link to={eventRoute(item.sourceEventId)} onClick={(e) => e.stopPropagation()} className="font-mono text-link hover:underline">
                          {item.sourceEventId}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <span className="flex flex-col items-start gap-1">
                        <StageBadge stage={item.stage} />
                        <span className="max-w-52 text-muted-foreground">{nextActor(item.stage)}</span>
                      </span>
                    </td>
                    <td className={`${TD} text-foreground`}>{item.scheduledFor ? formatEventDate(`${item.scheduledFor}T09:00:00+08:00`).split(',').slice(0, 2).join(',') : EMPTY_VALUE}</td>
                    <td className={`${TD} text-muted-foreground`}>
                      {item.requestedBy.replace(' (sample)', '')} · <RelativeTime date={item.requestedAt} showTooltip={false} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <RequestSheet request={requests.find((item) => item.id === openId) ?? null} role={role} eventRoute={eventRoute} onOpenChange={(open) => !open && setParam('request', null)} />
      <NewRequestDialog
        open={newOpen && canRequest}
        onOpenChange={(open) => {
          setNewOpen(open);
          if (!open && (params.get('new') || params.get('cable'))) {
            const next = new URLSearchParams(window.location.search);
            ['new', 'cable', 'reason'].forEach((key) => next.delete(key));
            setParams(next, { replace: true });
          }
        }}
        initialCableCode={params.get('cable')}
        initialReason={params.get('reason')}
        threatId={threat.id}
        siteIds={siteIds}
        events={events}
        sourceEventId={params.get('event')}
        onCreated={(id) => setParam('request', id)}
      />
    </div>
  );
}
