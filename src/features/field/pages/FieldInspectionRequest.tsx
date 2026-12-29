import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { DETERRENT_CFG } from '@/features/deterrent/config';
import { validateDecision, validateInspection, validatePlan } from '@/features/deterrent/rules';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import type { InspectionDecision, RollerInspection } from '@/features/deterrent/types';
import { todayMyt } from '@/features/preventive/rules';
import { calendarDate } from '@/features/threats/calendarDate';
import { canThreat } from '@/features/threats/rules';
import { formatEventDate, getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { fieldCan } from '../access';
import { useFieldActions } from '../actions';
import { useSession } from '../hooks';
import { ChipGroup, Facts, FIELD_INPUT, FIELD_TEXTAREA, FieldAlert, FieldCard, FieldGroup, ListRow, PlaceCard, QueuedNotice, RowList, SentPill, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { addDays, INSPECTION_STATUS, inspectionTaskId, shortDay } from '../rules';

const DECISIONS: ReadonlyArray<{ value: InspectionDecision; label: string }> = [
  { value: 'Confirmed', label: 'Set a date' },
  { value: 'Returned', label: 'Return' },
  { value: 'Rejected', label: 'Reject' },
];
const SAVE: Record<InspectionDecision, string> = { Confirmed: 'Schedule inspection', Returned: 'Return request', Rejected: 'Reject request' };

/** Saving state of a small form on this screen. */
function useSend() {
  const { addToast } = useToast();
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);
  const send = async (invalid: boolean, write: () => Promise<{ queued: boolean }>, done: string) => {
    setSubmitted(true);
    if (invalid) return;
    setSaving(true);
    setError(null);
    try {
      if ((await write()).queued) setQueued(true);
      else addToast('success', done);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'It was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };
  return { submitted, saving, error, queued, send };
}

/** Schedule, return or reject a request. A field person can give it a date for their own team only. */
function DecideForm({ inspection, team }: { inspection: RollerInspection; team: string }) {
  const { sendReview } = useFieldActions();
  const today = todayMyt(getServerNow());
  const [decision, setDecision] = useState<InspectionDecision>('Confirmed');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const { submitted, saving, error, queued, send } = useSend();
  const planError = decision === 'Confirmed' ? validatePlan({ date, team }, today).date : undefined;
  const noteError = validateDecision(decision, note);
  if (queued) return <QueuedNotice what="Your decision" />;
  return (
    <FieldCard title="What should happen?">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void send(
            Boolean(planError || noteError),
            () => sendReview({ inspectionId: inspection.id, decision, note, ...(decision === 'Confirmed' ? { plan: { date, team } } : {}) }, `${SAVE[decision]} ${inspection.id}`),
            decision === 'Confirmed' ? `Scheduled ${inspection.id} for ${calendarDate(date)}.` : `${decision} ${inspection.id}.`,
          );
        }}
      >
        <ChipGroup label="Decision" value={decision} onChange={setDecision} options={DECISIONS} />
        {decision === 'Confirmed' ? (
          <FieldGroup label="Date" htmlFor="inspection-date" hint={`${team} does the inspection.`} error={submitted ? planError : undefined}>
            <ChipGroup
              label="Day"
              value={date}
              onChange={setDate}
              options={[0, 1, 2].map((ahead) => {
                const day = addDays(today, ahead);
                return { value: day, label: ['Today', 'Tomorrow'][ahead] ?? shortDay(day) };
              })}
            />
            <input id="inspection-date" type="date" min={today} value={date} onChange={(event) => setDate(event.target.value)} className={FIELD_INPUT} />
          </FieldGroup>
        ) : (
          <FieldGroup label="Reason" htmlFor="decision-note" error={submitted ? noteError : undefined}>
            <textarea id="decision-note" rows={3} maxLength={DETERRENT_CFG.textMaxLength} value={note} onChange={(event) => setNote(event.target.value)} placeholder={decision === 'Returned' ? 'What is missing?' : 'Why is no inspection needed?'} className={FIELD_TEXTAREA} />
          </FieldGroup>
        )}
        {error && <FieldAlert>{error}</FieldAlert>}
        <div className="flex">
          <SubmitButton saving={saving} savingLabel="Saving...">
            {SAVE[decision]}
          </SubmitButton>
        </div>
      </form>
    </FieldCard>
  );
}

/** A returned request goes out again with a better reason. */
function ResendForm({ inspection }: { inspection: RollerInspection }) {
  const { sendInspectionRequest } = useFieldActions();
  const [reason, setReason] = useState(inspection.reason);
  const { submitted, saving, error, queued, send } = useSend();
  const problem = validateInspection({ rollerKey: inspection.rollerKey, reason }).reason;
  if (queued) return <QueuedNotice what="This request" />;
  return (
    <FieldCard title="Send it again">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void send(Boolean(problem), () => sendInspectionRequest({ rollerKey: inspection.rollerKey, reason, againId: inspection.id }, `Inspection request ${inspection.id}`), `Sent ${inspection.id} again.`);
        }}
      >
        <FieldGroup label="What is wrong?" htmlFor="resend-reason" error={submitted ? problem : undefined}>
          <textarea id="resend-reason" rows={3} maxLength={DETERRENT_CFG.textMaxLength} value={reason} onChange={(event) => setReason(event.target.value)} className={FIELD_TEXTAREA} />
        </FieldGroup>
        {error && <FieldAlert>{error}</FieldAlert>}
        <div className="flex">
          <SubmitButton saving={saving} savingLabel="Sending...">
            Send again
          </SubmitButton>
        </div>
      </form>
    </FieldCard>
  );
}

/** One inspection request: where it stands, and what can be done with it now. */
export default function FieldInspectionRequest() {
  const { inspectionId } = useParams();
  const { actualUser, team } = useSession();
  const role = getRoleFromAccountLabel(useAppContext().accountLabel);
  const inspection = useDeterrent().inspections.find((item) => item.id === inspectionId);
  const roller = useRollers().find((row) => row.key === inspection?.rollerKey);
  if (!inspection) return <Navigate to={FIELD_PATHS.activity} replace />;
  const [status, tone] = INSPECTION_STATUS[inspection.status];
  const canDecide = inspection.status === 'Requested' && team && fieldCan('inspection.schedule') && canThreat(role, 'animal', 'deterrent.schedule');
  const mine = inspection.requestedBy === actualUser?.name.replace(' (sample)', '');

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div>
        <SentPill status={canDecide ? 'Set a date' : status} tone={tone} />
        <h2 className="type-18 mt-2 font-semibold text-foreground">Inspection of {roller?.code ?? 'a roller'}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{inspection.reason}</p>
      </div>
      {inspection.reviewNote && (inspection.status === 'Returned' || inspection.status === 'Rejected') && (
        <div className="rounded-lg border border-status-warning-border bg-status-warning-tint px-3 py-2.5 text-sm text-foreground">
          <span className="font-semibold">{inspection.reviewedBy}:</span> {inspection.reviewNote}
        </div>
      )}
      {canDecide && <DecideForm inspection={inspection} team={team} />}
      {inspection.status === 'Returned' && mine && <ResendForm inspection={inspection} />}
      {inspection.status === 'Confirmed' && inspection.assignedTeam === team && (
        <RowList label="Task">
          <ListRow to={FIELD_PATHS.task(inspectionTaskId(inspection.id))} title="Open the inspection task" detail={inspection.assignedTeam} />
        </RowList>
      )}
      {roller && <PlaceCard place={roller} />}
      <FieldCard title="Details">
        <Facts
          rows={[
            ['Requested by', `${inspection.requestedBy}, ${formatEventDate(inspection.requestedAt)}`],
            inspection.plannedFor && ['Date', calendarDate(inspection.plannedFor)],
            inspection.assignedTeam && ['Team', inspection.assignedTeam],
            inspection.condition && ['Condition', inspection.condition],
            inspection.findings && ['Findings', inspection.findings],
          ]}
        />
      </FieldCard>
      {roller?.cableId && (
        <RowList label="Related">
          <ListRow to={FIELD_PATHS.span(roller.cableId)} title="Cable, rollers and observations" detail={<span className="font-mono">{roller.span}</span>} />
        </RowList>
      )}
    </div>
  );
}
