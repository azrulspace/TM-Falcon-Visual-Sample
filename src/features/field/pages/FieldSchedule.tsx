import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight, Hammer, Users } from 'lucide-react';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { todayMyt } from '@/features/preventive/rules';
import { StageBadge } from '@/features/preventive/StageBadge';
import { usePreventive } from '@/features/preventive/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { useFieldSiteId, useSession } from '../hooks';
import { FieldCard } from '../parts';
import { FIELD_PATHS } from '../paths';

const DONE_ROWS = 5;

function ScheduleRow({ request, spanLabel, today }: { request: InstallationRequest; spanLabel: string | null; today: string }) {
  const due = request.stage === 'Approved' && request.plannedFor! <= today;
  const to = request.stage === 'Approved' ? FIELD_PATHS.record(request.id) : FIELD_PATHS.request(request.id);
  return (
    <Link to={to} className="flex min-h-16 items-center gap-3 px-3 py-2.5 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary">
      <span
        className={cn(
          'flex size-11 shrink-0 flex-col items-center justify-center rounded-lg border text-xs',
          due ? 'border-status-info-border bg-status-info-tint text-status-info' : 'border-border bg-muted text-muted-foreground',
        )}
      >
        <CalendarDays className="size-4" strokeWidth={1.5} />
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex items-center gap-2">
          <span className="font-mono text-sm font-semibold text-foreground">{request.id}</span>
          <StageBadge stage={request.stage} />
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          <span className="font-mono tabular-nums">{request.plannedFor}</span>
          {spanLabel ? (
            <>
              {' '}
              · span <span className="font-mono">{spanLabel}</span>
            </>
          ) : null}
          {request.assignedTeam ? ` · ${request.assignedTeam}` : ''}
        </span>
      </span>
      {request.stage === 'Approved' ? (
        <span className="inline-flex h-11 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-sm font-medium text-foreground">
          <Hammer className="size-4" />
          Record
        </span>
      ) : (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      )}
    </Link>
  );
}

/** Installation dates of the approved roller requests of the team, and the ones done lately. */
export default function FieldSchedule() {
  const { team } = useSession();
  const siteId = useFieldSiteId();
  const { requests } = usePreventive();
  const { cables } = useAssetsSnapshot();
  const today = todayMyt(getServerNow());
  const mine = (request: InstallationRequest) => request.threatId === 'animal' && request.siteId === siteId && Boolean(request.plannedFor) && (!team || !request.assignedTeam || request.assignedTeam === team);
  const planned = useMemo(() => requests.filter((item) => item.stage === 'Approved' && mine(item)).sort((a, b) => a.plannedFor!.localeCompare(b.plannedFor!)), [requests, siteId, team]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = useMemo(
    () =>
      requests
        .filter((item) => item.stage === 'Completed' && mine(item))
        .sort((a, b) => (b.record?.recordedAt ?? '').localeCompare(a.record?.recordedAt ?? ''))
        .slice(0, DONE_ROWS),
    [requests, siteId, team], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const spanLabel = (id: string | undefined) => (id ? (cables.find((cable) => cable.id === id)?.spanLabel ?? null) : null);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Users className="size-3.5" />
        {team ? `${team} and schedules not assigned to a team yet.` : 'All teams.'}
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        <FieldCard title="Scheduled">
          {planned.length ? (
            <div className="-mx-4 -mb-4 divide-y divide-border border-t border-border">
              {planned.map((request) => (
                <ScheduleRow key={request.id} request={request} spanLabel={spanLabel(request.cableId)} today={today} />
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No installations are scheduled.</p>
          )}
        </FieldCard>
        <FieldCard title="Recently completed">
          {done.length ? (
            <div className="-mx-4 -mb-4 divide-y divide-border border-t border-border">
              {done.map((request) => (
                <ScheduleRow key={request.id} request={request} spanLabel={spanLabel(request.cableId)} today={today} />
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No completed installations yet.</p>
          )}
        </FieldCard>
      </div>
    </div>
  );
}
