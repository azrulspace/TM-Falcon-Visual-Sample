import { Navigate, useParams } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { ManualEvidenceCard } from '@/features/manualEvents/ManualEvidenceCard';
import { usePreventive } from '@/features/preventive/store';
import { canThreat, canViewThreat, threatById } from '@/features/threats/rules';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { fieldCan } from '../access';
import { useSession } from '../hooks';
import { Facts, FieldCard, ListRow, PlaceCard, PrimaryLink, RowList, SentPill } from '../parts';
import { FIELD_PATHS } from '../paths';
import { canOpenRequest, eventStatus } from '../rules';

/**
 * One event with its evidence, read only: the Field role reports events, an Operator reviews them.
 * The next step of an Animal and rodent event is a roller request, unless one is already open.
 */
export default function FieldEvent() {
  const { eventId } = useParams();
  const { events } = useEvents();
  const { requests } = usePreventive();
  const { actualUser, team } = useSession();
  const role = getRoleFromAccountLabel(useAppContext().accountLabel);
  const event = events.find((item) => item.id === eventId);
  if (!event || (event.threatId && !canViewThreat(role, event.threatId))) return <Navigate to={FIELD_PATHS.activity} replace />;

  const { status, tone } = eventStatus(event.state);
  const request = requests.find((item) => item.event.id === event.id && item.stage !== 'Rejected');
  const canAsk = !request && event.threatId === 'animal' && Boolean(event.location) && fieldCan('protection.request') && canThreat(role, 'animal', 'preventive.request');
  const manual = event.origin === 'manual';
  const snapshot = event.snapshots[0];

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div>
        <SentPill status={status} tone={tone} />
        <h2 className="type-18 mt-2 break-words font-semibold text-foreground">{event.type}</h2>
        {event.state === 'New' && <p className="mt-1 text-sm text-muted-foreground">An Operator reviews this event. You do not have to do anything else.</p>}
      </div>
      {manual ? (
        <ManualEvidenceCard photo={event.manualEvidence?.photo ?? null} video={event.manualEvidence?.video ?? null} />
      ) : (
        snapshot && (
          <figure className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <img src={snapshot} alt={`Camera snapshot of ${event.id}`} className="aspect-video w-full bg-muted object-contain" />
            <figcaption className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">Camera snapshot · {event.device}</figcaption>
          </figure>
        )
      )}
      {canAsk && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 text-sm text-foreground">Does this cable need protection?</p>
          <div className="flex sm:w-56">
            <PrimaryLink to={FIELD_PATHS.newRequest({ event: event.id })} icon={<Shield className="size-4" strokeWidth={1.5} />}>
              Request a roller
            </PrimaryLink>
          </div>
        </div>
      )}
      {event.location && <PlaceCard place={event.location} />}
      <FieldCard title="Details">
        <Facts
          rows={[
            event.threatId && ['Threat type', threatById(event.threatId).name],
            // The level of a report is what the person chose. The AI level of a camera event needs the risk permission.
            (manual || fieldCan('risk.view')) && ['How serious', event.priority],
            ['Happened', formatAbsoluteMYT(event.captured)],
            event.createdBy && ['Reported by', event.createdBy],
            event.description && ['Note', event.description],
          ]}
        />
      </FieldCard>
      {request && (
        <RowList label="Related">
          <ListRow to={canOpenRequest(request, actualUser?.name ?? '', team) ? FIELD_PATHS.request(request.id) : null} title="Roller request" detail={<span className="font-mono">{request.id}</span>} trailing={<SentPill status={request.stage} tone={request.stage === 'Completed' ? 'done' : request.stage === 'Approved' ? 'planned' : 'waiting'} />} />
        </RowList>
      )}
    </div>
  );
}
