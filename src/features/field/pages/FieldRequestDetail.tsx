import { Navigate, useParams } from 'react-router-dom';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { REQUEST_SOURCE_LABEL } from '@/features/preventive/config';
import { usePreventive } from '@/features/preventive/store';
import { calendarDate } from '@/features/threats/calendarDate';
import { formatAbsoluteMYT, formatEventDate } from '@/lib/dateTime';
import { useSession } from '../hooks';
import { Facts, FieldCard, ListRow, PlaceCard, RequestTracker, RowList, SentPill } from '../parts';
import { FIELD_PATHS } from '../paths';
import { canOpenRequest, installationTaskId, REQUEST_STATUS } from '../rules';

/** One roller request: how far it got, what was asked, and every step with who took it. */
export default function FieldRequestDetail() {
  const { requestId } = useParams();
  const { actualUser, team } = useSession();
  const request = usePreventive().requests.find((item) => item.id === requestId);
  const { cables } = useAssetsSnapshot();
  if (!request || !canOpenRequest(request, actualUser?.name ?? '', team)) return <Navigate to={FIELD_PATHS.activity} replace />;
  const cable = request.cableId ? cables.find((item) => item.id === request.cableId) : null;
  const [status, tone] = REQUEST_STATUS[request.stage];
  const ours = Boolean(team && request.assignedTeam === team && request.stage === 'Approved');

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <FieldCard title="Roller request" action={<SentPill status={status} tone={tone} />}>
        <RequestTracker stage={request.stage} />
        <p className="mt-3 text-sm text-muted-foreground">
          {request.stage === 'Requested' && 'An Operator or Admin approves this request, then sets the date and the team.'}
          {request.stage === 'Approved' && `Planned for ${request.plannedFor ? calendarDate(request.plannedFor) : 'a date to be set'}${request.assignedTeam ? ` with ${request.assignedTeam}` : ''}.`}
          {request.stage === 'Completed' && 'The rollers are installed.'}
          {request.stage === 'Rejected' && `Rejected${request.rejectReason ? `: ${request.rejectReason}` : '.'}`}
        </p>
      </FieldCard>
      {ours && (
        <RowList label="Task">
          <ListRow to={FIELD_PATHS.task(installationTaskId(request.id))} title="Open the installation task" detail={request.assignedTeam} />
        </RowList>
      )}
      <PlaceCard place={request} />
      <FieldCard title="Details">
        <Facts
          rows={[
            ['Reason', request.reason],
            request.source && ['Started from', REQUEST_SOURCE_LABEL[request.source]],
            request.street && ['Street', request.street],
            ['Requested by', `${request.requestedBy}, ${formatEventDate(request.requestedAt)}`],
            request.record && ['Installed', <span className="font-mono">{(request.record.rollerCodes ?? [request.record.rollerCode]).join(', ')}</span>],
          ]}
        />
      </FieldCard>
      <RowList label="Related">
        <ListRow to={FIELD_PATHS.event(request.event.id)} title="Event and evidence" detail={<><span className="font-mono">{request.event.id}</span> · {request.event.type}</>} />
        {cable && <ListRow to={FIELD_PATHS.span(cable.id)} title="Cable, rollers and observations" detail={<span className="font-mono">{cable.spanLabel ?? cable.code}</span>} />}
      </RowList>
      {Boolean(request.history?.length) && (
        <FieldCard title="History">
          <ol className="space-y-3">
            {request.history!.map((entry) => (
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
        </FieldCard>
      )}
    </div>
  );
}
