import { Link, Navigate, useParams } from 'react-router-dom';
import { CalendarDays, Hammer, MapPin, Users } from 'lucide-react';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { REQUEST_SOURCE_LABEL } from '@/features/preventive/config';
import { canTakeAction } from '@/features/preventive/rules';
import { StageBadge } from '@/features/preventive/StageBadge';
import { usePreventive } from '@/features/preventive/store';
import { useAppContext } from '@/contexts/AppContext';
import { formatAbsoluteMYT, formatEventDate } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { EMPTY_VALUE } from '@/lib/utils';
import { FieldCard, RequestTracker } from '../parts';
import { FIELD_PATHS } from '../paths';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 text-xs">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-foreground">{children}</dd>
    </div>
  );
}

/** One roller request: its four steps, the facts, and every step with who took it and in which role. */
export default function FieldRequestDetail() {
  const { requestId } = useParams();
  const role = getRoleFromAccountLabel(useAppContext().accountLabel);
  const request = usePreventive().requests.find((item) => item.id === requestId);
  const { cables } = useAssetsSnapshot();
  if (!request) return <Navigate to={FIELD_PATHS.requests} replace />;
  const span = request.cableId ? cables.find((cable) => cable.id === request.cableId) : null;
  const canRecord = request.stage === 'Approved' && canTakeAction(role, request, 'record');

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <FieldCard>
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="font-mono text-sm font-semibold text-foreground">{request.id}</span>
          <StageBadge stage={request.stage} />
        </div>
        <RequestTracker stage={request.stage} />
        {request.stage === 'Requested' && <p className="mt-3 text-xs text-muted-foreground">An Operator or Admin approves and schedules this request.</p>}
        {request.stage === 'Rejected' && request.rejectReason && <p className="mt-3 text-xs text-destructive">Rejected: {request.rejectReason}</p>}
      </FieldCard>

      {canRecord && (
        <Link to={FIELD_PATHS.record(request.id)} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          <Hammer className="size-4" />
          Record installation
        </Link>
      )}

      <FieldCard title="Detail">
        <dl className="divide-y divide-border">
          <Row label="Source">{request.source ? REQUEST_SOURCE_LABEL[request.source] : EMPTY_VALUE}</Row>
          <Row label="Event">
            <span className="font-mono">{request.event.id}</span>
            <span className="block text-muted-foreground">{request.event.type}</span>
          </Row>
          {request.street && <Row label="Street">{request.street}</Row>}
          <Row label="Cable span">
            {span ? (
              <Link to={FIELD_PATHS.span(span.id)} className="inline-flex min-h-11 items-center gap-1 font-mono text-link hover:text-link-hover">
                <MapPin className="size-3.5" />
                {span.spanLabel ?? span.code}
              </Link>
            ) : (
              EMPTY_VALUE
            )}
          </Row>
          <Row label="Reason">{request.reason}</Row>
          <Row label="Requested by">
            {request.requestedBy}
            <span className="block text-muted-foreground">{formatEventDate(request.requestedAt)}</span>
          </Row>
          <Row label="Scheduled">
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <CalendarDays className="size-3.5 text-muted-foreground" />
              {request.plannedFor ?? EMPTY_VALUE}
            </span>
          </Row>
          <Row label="Team">
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5 text-muted-foreground" />
              {request.assignedTeam ?? EMPTY_VALUE}
            </span>
          </Row>
          {request.record && (
            <Row label="Installed">
              <span className="font-mono">{(request.record.rollerCodes ?? [request.record.rollerCode]).join(', ')}</span>
              {request.record.protectedLengthM !== undefined && <span className="block text-muted-foreground">{`${request.record.protectedLengthM} m protected`}</span>}
            </Row>
          )}
        </dl>
      </FieldCard>

      <FieldCard title="History">
        {request.history?.length ? (
          <ol className="space-y-3">
            {request.history.map((entry) => (
              <li key={`${entry.at}:${entry.action}`} className="border-l-2 border-border pl-3 text-xs">
                <p className="font-semibold text-foreground">{entry.action}</p>
                <p className="text-muted-foreground">
                  {entry.by}
                  {entry.role ? ` as ${entry.role}` : ''} · {formatAbsoluteMYT(entry.at)}
                </p>
                {entry.note && <p className="mt-0.5 text-foreground">{entry.note}</p>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-muted-foreground">Requests from staging have no step history yet.</p>
        )}
      </FieldCard>
    </div>
  );
}
