import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarCheck, Check, Cylinder, FileText, GitCompareArrows, SearchX, Wrench, X } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { RecordHeader } from '@/components/common/RecordHeader';
import { TableEmpty } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { useSiteLabel } from '@/features/assets/hooks';
import { rollerPath } from '@/features/assets/paths';
import { DetailCard } from '@/features/assets/RecordPage';
import { PlaceCard } from '@/features/deterrent/PlaceCard';
import { DecisionDialog } from '@/features/preventive/DecisionDialog';
import { EventReference, PersonLine } from '@/features/preventive/EventReference';
import { ANIMAL_HOME, impactPath, recordInstallationPath, REQUESTS_PATH, SCHEDULE_PATH } from '@/features/preventive/paths';
import { RequestProgress } from '@/features/preventive/RequestProgress';
import { availableActions } from '@/features/preventive/rules';
import { StageBadge } from '@/features/preventive/StageBadge';
import { usePreventive } from '@/features/preventive/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { ActionButton } from '@/features/threats/ActionButton';
import { calendarDate } from '@/features/threats/calendarDate';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { canThreat } from '@/features/threats/rules';
import { CODE_LINK } from '@/features/threats/tabs/TableCard';
import { formatEventDate } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';

/** What was decided so far, with one entry per step that happened. */
function decisionItems(request: InstallationRequest): Array<{ label: string; value: ReactNode; wide?: boolean }> {
  const { approvedBy, rejectedBy, record } = request;
  return [
    ...(approvedBy
      ? [
          { label: 'Approved by', value: <PersonLine name={approvedBy} detail={formatEventDate(request.approvedAt)} /> },
          { label: 'Installation date', value: calendarDate(request.plannedFor!) },
        ]
      : []),
    ...(rejectedBy
      ? [
          { label: 'Rejected by', value: <PersonLine name={rejectedBy} detail={formatEventDate(request.rejectedAt)} /> },
          { label: 'Reason', value: request.rejectReason, wide: true },
        ]
      : []),
    ...(record
      ? [
          { label: 'Recorded by', value: <PersonLine name={record.recordedBy} detail={formatEventDate(record.recordedAt)} /> },
          {
            label: 'Protection',
            value: (
              <Link to={rollerPath(record.protectionId)} className={`${CODE_LINK} font-mono`}>
                {record.rollerCode}
              </Link>
            ),
          },
        ]
      : []),
  ];
}

/** Installation request detail: the request, the decision, the installation and the place. */
export default function RequestRecordPage() {
  const { requestId } = useParams();
  const navigate = useNavigate();
  const role = getRoleFromAccountLabel(useAppContext().accountLabel);
  const site = useSiteLabel();
  const [decision, setDecision] = useState<'approve' | 'reject' | null>(null);
  const request = usePreventive().requests.find((item) => item.id === requestId);

  if (!canThreat(role, 'animal', 'preventive.view')) return <AccessDenied pageTitle="Installation request" message={THREAT_MESSAGES.noAccess} />;
  if (!request)
    return (
      <TableEmpty
        icon={<SearchX className="size-5" />}
        title="This request does not exist."
        action={
          <Button variant="outline" size="sm" className="h-8 px-3 text-xs" onClick={() => navigate(REQUESTS_PATH)}>
            Back to Installation requests
          </Button>
        }
      />
    );

  const actions = availableActions(role, request);
  const items = decisionItems(request);
  const roller = request.record?.rollerCode;
  // One place for the next step, so the page never leaves the user looking for what to do.
  const step =
    request.stage === 'Requested'
      ? {
          next: actions.length ? 'approve the request and set the date, or reject it with a reason.' : 'an Operator or an Admin approves the request.',
          action: actions.length > 0 && (
            <>
              {actions.includes('reject') && <ActionButton variant="outline" label="Reject" icon={X} onClick={() => setDecision('reject')} />}
              {actions.includes('approve') && <ActionButton label="Approve" icon={Check} onClick={() => setDecision('approve')} />}
            </>
          ),
        }
      : request.stage === 'Approved'
        ? {
            next: `install the rollers on ${calendarDate(request.plannedFor!)}${request.assignedTeam ? ` with ${request.assignedTeam}` : ''}, then record the installation.`,
            action: (
              <>
                <ActionButton variant="outline" label="See schedule" icon={CalendarCheck} onClick={() => navigate(SCHEDULE_PATH)} />
                {actions.includes('record') && <ActionButton label="Record installation" icon={Wrench} onClick={() => navigate(recordInstallationPath(request.id))} />}
              </>
            ),
          }
        : request.stage === 'Completed' && roller
          ? {
              next: 'count the animals again after 7 days to see if the rollers work.',
              action: (
                <>
                  <ActionButton variant="outline" label="See roller" icon={Cylinder} onClick={() => navigate(rollerPath(request.record!.protectionId))} />
                  <ActionButton label="See before and after" icon={GitCompareArrows} onClick={() => navigate(impactPath(roller))} />
                </>
              ),
            }
          : { next: 'nothing. Send a new request if the place still needs protection.' };
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1920px] flex-col gap-5 pb-8 animate-in fade-in duration-200">
      <RecordHeader
        title={request.id}
        crumbs={[{ label: 'Animal and rodent', to: ANIMAL_HOME }, { label: 'Preventive', to: '/threats/animal/preventive' }, { label: 'Installation requests', to: REQUESTS_PATH }, { label: request.id }]}
        badges={<StageBadge stage={request.stage} />}
      />

      <RequestProgress request={request} {...step} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <DetailCard
          bento
          icon={FileText}
          title="Request"
          columns={2}
          items={[
            { label: 'Event', value: <EventReference event={request.event} />, wide: true },
            { label: 'Site', value: site(request.siteId), wide: true },
            {
              label: 'Place',
              value: (
                <span className="font-mono">
                  {request.lat.toFixed(6)}, {request.lng.toFixed(6)}
                </span>
              ),
              wide: true,
            },
            { label: 'Reason', value: request.reason, wide: true },
            { label: 'Requested by', value: <PersonLine name={request.requestedBy} detail={formatEventDate(request.requestedAt)} />, wide: true },
          ]}
        />
        <DetailCard bento icon={CalendarCheck} title="Decision and installation" columns={2} items={items} lead={items.length ? undefined : <p>No decision yet. An Operator or an Admin approves the request and plans the installation.</p>} />
      </div>

      <PlaceCard
        title="Requested place"
        intro="The passive protection already installed within 50 m, so you can judge whether this place needs more."
        place={request}
        subject="the requested place"
        markerName={`Requested place (${request.event.id})`}
        fromRequestKey={request.record?.protectionId}
        note={`The marker is where ${request.event.id} happened. The lines are the FDCBL distribution cables of ${site(request.siteId)}.`}
      />

      <DecisionDialog requestId={request.id} action={decision} onClose={() => setDecision(null)} />
    </div>
  );
}
