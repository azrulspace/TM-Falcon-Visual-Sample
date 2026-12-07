import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { RelativeTime } from '@/components/common/RelativeTime';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { FalconEvent } from '@/data/events';
import { formatEventDate } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat } from '@/features/threats/rules';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ROW, TD, TH } from '@/features/threats/tabs/table';
import type { ThreatDefinition } from '@/features/threats/types';
import { PREVENTIVE_CFG, STEP_ACTORS } from './config';
import { NewRequestDialog } from './NewRequestDialog';
import { RequestSheet } from './RequestSheet';
import { nextActor } from './rules';
import { StageBadge } from './StageBadge';
import type { InstallationRequest, RequestStage } from './types';

/**
 * Installation requests (Preventive, Animal and rodent): the agreed flow as a strip with counts,
 * the requests in a table, and one request at a time in a side panel. The strip filters the table.
 */
export function RequestsPage({ threat, requests, events, role, siteIds }: { threat: ThreatDefinition; requests: InstallationRequest[]; events: FalconEvent[]; role: UserRole; siteIds: string[] }) {
  const [params, setParams] = useSearchParams();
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
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const newButton = (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex">
            <Button size="sm" disabled={!canRequest} onClick={() => setNewOpen(true)} className="h-8 gap-1.5 px-3 text-xs">
              <Plus className="size-3.5" />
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
      <ol aria-label="Installation flow" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {PREVENTIVE_CFG.requestSteps.map((step, index) => {
          const active = stage === step;
          return (
            <li key={step} className="relative">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => setParam('stage', active ? null : step)}
                className={cn(
                  'flex h-full w-full flex-col gap-1 rounded-xl border bg-card px-4 py-3 text-left shadow-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                  active ? 'border-primary ring-1 ring-inset ring-primary' : 'border-border',
                )}
              >
                <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-mono">Step {index + 1}</span>
                  {index < PREVENTIVE_CFG.requestSteps.length - 1 && <ArrowRight className="size-3.5" />}
                </span>
                <span className="text-xs font-semibold text-foreground">{step}</span>
                <span className="text-xs text-muted-foreground">{STEP_ACTORS[step]}</span>
                <span className="text-2xl font-bold tabular-nums text-foreground">{counts[step]}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {stage ? `${shown.length} ${stage.toLowerCase()} ${shown.length === 1 ? 'request' : 'requests'}.` : `${requests.length} requests, ${counts.Rejected} rejected.`}{' '}
          {stage && (
            <button type="button" onClick={() => setParam('stage', null)} className="font-medium text-primary hover:underline">
              Show all
            </button>
          )}
        </p>
        {newButton}
      </div>

      {!shown.length ? (
        <ThreatEmptyState title="No requests" message={stage ? `No requests at ${stage.toLowerCase()}.` : THREAT_MESSAGES.noRequests} action={stage ? undefined : newButton} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-xs">
              <thead className="border-b border-border bg-muted">
                <tr>
                  <th className={TH}>Request</th>
                  <th className={TH}>Cable span</th>
                  <th className={TH}>Reason</th>
                  <th className={TH}>Event</th>
                  <th className={TH}>Step</th>
                  <th className={TH}>Next</th>
                  <th className={TH}>Date</th>
                  <th className={TH}>Requested</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((item) => (
                  <tr key={item.id} className={ROW} onClick={() => setParam('request', item.id)}>
                    <td className={`${TD} font-mono font-semibold text-primary`}>{item.id}</td>
                    <td className={`${TD} font-mono text-foreground`}>{item.cableCode}</td>
                    <td className="max-w-64 truncate px-4 py-2 text-foreground" title={item.reason}>
                      {item.reason}
                    </td>
                    <td className={TD}>
                      {item.sourceEventId ? (
                        <Link to={eventRoute(item.sourceEventId)} onClick={(e) => e.stopPropagation()} className="font-mono text-primary hover:underline">
                          {item.sourceEventId}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                      )}
                    </td>
                    <td className={TD}>
                      <StageBadge stage={item.stage} />
                    </td>
                    <td className={`${TD} text-muted-foreground`}>{nextActor(item.stage)}</td>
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
        open={newOpen}
        onOpenChange={setNewOpen}
        threatId={threat.id}
        siteIds={siteIds}
        events={events}
        sourceEventId={params.get('event')}
        onCreated={(id) => setParam('request', id)}
      />
    </div>
  );
}
