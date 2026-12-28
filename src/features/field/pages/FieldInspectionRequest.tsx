import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAppContext } from '@/contexts/AppContext';
import { DETERRENT_CFG } from '@/features/deterrent/config';
import { validateDecision, validateInspection, validatePlan } from '@/features/deterrent/rules';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import type { InspectionDecision, RollerInspection } from '@/features/deterrent/types';
import { todayMyt } from '@/features/preventive/rules';
import { calendarDate } from '@/features/threats/calendarDate';
import { canThreat } from '@/features/threats/rules';
import { formatEventDate, getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { fieldCan } from '../access';
import { useFieldActions } from '../actions';
import { useSession } from '../hooks';
import { JobImage, PlaceMap, useJobPhoto } from '../media';
import { ActionBar, ChipGroup, Facts, FIELD_INPUT, FIELD_TEXTAREA, FieldAlert, FieldCard, FieldGroup, ListRow, PrimaryLink, QueuedNotice, RowList, SecondaryLink, SentPill, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { placeParts } from '../place';
import { addDays, INSPECTION_STATUS, inspectionTaskId, shortDay } from '../rules';

/** Saving state of a small form on this screen. */
function useSend() {
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);
  const send = async (invalid: boolean, write: () => Promise<{ queued: boolean }>) => {
    setSubmitted(true);
    if (invalid) return;
    setSaving(true);
    setError(null);
    try {
      if ((await write()).queued) setQueued(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'It was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };
  return { submitted, saving, error, queued, send };
}

/** Gives an inspection a day for the own team in two taps, or sends the request back with a reason. */
function DecideForm({ inspection, team }: { inspection: RollerInspection; team: string }) {
  const { sendReview } = useFieldActions();
  const today = todayMyt(getServerNow());
  const days = [0, 1, 2].map((ahead) => addDays(today, ahead));
  const [refusing, setRefusing] = useState(false);
  const [refusal, setRefusal] = useState<'Returned' | 'Rejected'>('Returned');
  const [date, setDate] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const [note, setNote] = useState('');
  const { submitted, saving, error, queued, send } = useSend();
  const decision: InspectionDecision = refusing ? refusal : 'Confirmed';
  const planError = refusing ? undefined : validatePlan({ date: date ?? undefined, team }, today).date;
  const noteError = validateDecision(decision, note);
  if (queued) return <QueuedNotice what="Your answer" />;
  const chip = (active: boolean) =>
    cn('type-16 flex min-h-14 items-center justify-center rounded-xl border-2 px-2 font-semibold text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring', active ? 'border-ring bg-muted' : 'border-border-strong bg-card');
  return (
    <form
      noValidate
      className="flex flex-1 flex-col gap-5 lg:[&>*:not(:last-child)]:max-w-2xl"
      onSubmit={(event) => {
        event.preventDefault();
        void send(
          Boolean(planError || noteError),
          () => sendReview({ inspectionId: inspection.id, decision, note, ...(date && !refusing ? { plan: { date, team } } : {}) }, `${refusing ? decision : 'Date for'} ${inspection.id}`),
        );
      }}
    >
      {refusing ? (
        <div className="space-y-4">
          <ChipGroup
            label="Answer"
            value={refusal}
            onChange={setRefusal}
            options={[
              { value: 'Returned', label: 'Ask for more details' },
              { value: 'Rejected', label: 'No inspection needed' },
            ]}
          />
          <FieldGroup label="Why?" htmlFor="decision-note" error={submitted ? noteError : undefined}>
            <textarea id="decision-note" rows={3} maxLength={DETERRENT_CFG.textMaxLength} value={note} onChange={(event) => setNote(event.target.value)} placeholder={refusal === 'Returned' ? 'What is missing?' : 'Why is no inspection needed?'} className={FIELD_TEXTAREA} />
          </FieldGroup>
        </div>
      ) : (
        <FieldGroup label="When can your team go?" error={submitted ? planError : undefined}>
          <div role="radiogroup" aria-label="Day" className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {days.map((day, index) => (
              <button
                key={day}
                type="button"
                role="radio"
                aria-checked={!other && date === day}
                onClick={() => {
                  setOther(false);
                  setDate(day);
                }}
                className={chip(!other && date === day)}
              >
                {index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : shortDay(day)}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={other} onClick={() => setOther(true)} className={chip(other)}>
              Another day
            </button>
          </div>
          {other && <input type="date" aria-label="Date" min={today} value={date ?? ''} onChange={(event) => setDate(event.target.value || null)} className={cn(FIELD_INPUT, 'type-16 h-14')} />}
        </FieldGroup>
      )}
      <button type="button" onClick={() => setRefusing((value) => !value)} className="h-11 self-start text-sm font-semibold text-link focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
        {refusing ? 'Set a date instead' : 'Not possible? Send it back'}
      </button>
      {error && <FieldAlert>{error}</FieldAlert>}
      <ActionBar>
        <SubmitButton saving={saving} savingLabel="Saving...">
          {refusing ? (refusal === 'Returned' ? 'Send it back' : 'Reject request') : date ? `Set ${shortDay(date)}` : 'Set date'}
        </SubmitButton>
      </ActionBar>
    </form>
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
          void send(Boolean(problem), () => sendInspectionRequest({ rollerKey: inspection.rollerKey, reason, againId: inspection.id }, `Inspection request ${inspection.id}`));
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
  const photo = useJobPhoto(inspection ? { type: 'inspection', sourceId: inspection.id, code: roller?.code ?? '' } : null);
  if (!inspection) return <Navigate to={FIELD_PATHS.activity} replace />;
  const [status, tone] = INSPECTION_STATUS[inspection.status];
  const canDecide = inspection.status === 'Requested' && team && fieldCan('inspection.schedule') && canThreat(role, 'animal', 'deterrent.schedule');
  const mine = inspection.requestedBy === actualUser?.name.replace(' (sample)', '');

  const open = inspection.status === 'Confirmed' && inspection.assignedTeam === team;
  return (
    <div className="flex flex-1 flex-col animate-in fade-in duration-200">
      {roller && (
        <div className="relative -mx-4 h-56 shrink-0 overflow-hidden md:-mx-6 md:h-80">
          {photo ? (
            <JobImage photo={photo} alt={`Roller ${roller.code}`} />
          ) : (
            <PlaceMap place={roller} className="h-full" />
          )}
        </div>
      )}
      <div className="flex w-full flex-1 flex-col gap-5 pt-4">
        <div className="space-y-2 lg:max-w-2xl">
          {!canDecide && <SentPill status={status} tone={tone} />}
          <h2 className="type-24 font-bold tracking-tight text-foreground">{placeParts(roller).title}</h2>
          <blockquote className="type-16 border-l-2 border-border-strong pl-3 text-foreground">
            {inspection.reason}
            <footer className="mt-1 text-sm text-muted-foreground">
              {inspection.requestedBy}, {formatEventDate(inspection.requestedAt)}
            </footer>
          </blockquote>
        </div>
        {inspection.reviewNote && (inspection.status === 'Returned' || inspection.status === 'Rejected') && (
          <div className="rounded-lg border border-status-warning-border bg-status-warning-tint px-3 py-2.5 text-sm text-foreground">
            <span className="font-semibold">{inspection.reviewedBy}:</span> {inspection.reviewNote}
          </div>
        )}
        {canDecide && <DecideForm inspection={inspection} team={team} />}
        {inspection.status === 'Returned' && mine && <ResendForm inspection={inspection} />}
        {!canDecide && (
          <div className="space-y-4 pb-6 lg:max-w-2xl">
            <FieldCard title="Details">
              <Facts
                rows={[
                  roller && ['Roller', <span className="font-mono">{roller.code}</span>],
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
        )}
      </div>
      {open && (
        <ActionBar>
          <SecondaryLink to={FIELD_PATHS.home}>All jobs</SecondaryLink>
          <PrimaryLink to={FIELD_PATHS.task(inspectionTaskId(inspection.id))}>Open the job</PrimaryLink>
        </ActionBar>
      )}
    </div>
  );
}
