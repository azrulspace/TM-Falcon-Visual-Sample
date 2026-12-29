import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAppContext } from '@/contexts/AppContext';
import { canTakeAction, todayMyt } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { placeName } from '../place';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { useFieldActions } from '../actions';
import { CantDo } from '../CantDo';
import { FIELD_CFG } from '../config';
import { ActionBar, CablePicker, FIELD_INPUT, FieldAlert, FieldCard, FieldGroup, PrimaryLink, SecondaryLink, SentScreen, Stepper, stillNeeded, SubmitButton } from '../parts';
import { useSession, useTasks } from '../hooks';
import { PhotoTile } from '../media';
import { NextTask } from '../NextTask';
import { FIELD_PATHS } from '../paths';
import { installationTaskId, splitLength, validateInstallation, waitingTaskIds } from '../rules';
import type { Task } from '../types';
import { emptyInstall, type InstallDraft, useDraft } from '../useDraft';

const NEEDS = { photos: 'both photos', span: 'the cable', rollers: 'the number of rollers', length: 'the metres covered' } as const;

const numberOrNull = (text: string) => {
  const value = Number(text.replace(',', '.'));
  return text.trim() && Number.isFinite(value) ? value : null;
};

/** The form of one installation. Every answer is kept at once, so a call, a reload or going back loses nothing. */
function RecordForm({ request, task }: { request: InstallationRequest; task: Task }) {
  const { sendInstallation } = useFieldActions();
  const { draft, kept, patch, clear } = useDraft<InstallDraft>(`job:${task.id}`, emptyInstall);
  const { before, after, span, rollers: rollerCount, length } = draft;
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ codes: string[] | null } | null>(null);

  const spanId = span?.id ?? request.cableId ?? null;
  const lengthM = numberOrNull(length);
  const errors = validateInstallation({ spanId, rollerCount, protectedLengthM: lengthM, photoBefore: before, photoAfter: after });
  const parts = rollerCount && lengthM && !errors.rollers && !errors.length ? splitLength(lengthM, rollerCount) : [];
  const missing = (Object.keys(NEEDS) as Array<keyof typeof NEEDS>).filter((key) => errors[key]).map((key) => (key === 'photos' && before ? 'the photo after' : key === 'photos' && after ? 'the photo before' : NEEDS[key]));

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length || !spanId || !rollerCount || !lengthM || !before || !after) return;
    setSaving(true);
    setError(null);
    try {
      const place = span ?? { lat: request.lat, lng: request.lng };
      const result = await sendInstallation(
        { requestId: request.id, siteId: request.siteId, cableId: spanId, lat: place.lat, lng: place.lng, installedAt: todayMyt(getServerNow()), rollerCount, lengthM, photosBefore: [before], photosAfter: [after] },
        `Record installation ${request.id}`,
      );
      clear();
      setSent({ codes: result.queued ? null : result.result.rollerCodes });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The installation was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (sent)
    return (
      <SentScreen
        queued={!sent.codes}
        title="Installation saved"
        next={<NextTask from={request} doneId={task.id} />}
        actions={
          <>
            {sent.codes && spanId && <SecondaryLink to={FIELD_PATHS.span(spanId)}>View cable</SecondaryLink>}
            <PrimaryLink to={FIELD_PATHS.tasks}>Back to tasks</PrimaryLink>
          </>
        }
      >
        <p>
          <span className="font-mono text-foreground">{sent.codes?.join(', ')}</span> {sent.codes?.length === 1 ? 'is' : 'are'} now in Rollers and cables, and {request.id} is completed.
        </p>
      </SentScreen>
    );

  return (
    <form
      noValidate
      className="flex flex-1 flex-col gap-4 animate-in fade-in duration-200"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p className="text-sm text-muted-foreground">
        <span className="font-mono text-foreground">{request.id}</span>
        {placeName(request) ? ` · ${placeName(request)}` : ''}
      </p>
      <FieldCard>
        <FieldGroup label="Photos" hint="One before the work and one after it." error={submitted ? errors.photos : undefined}>
          <div className="grid grid-cols-2 gap-3">
            <PhotoTile label="Before" value={before} onChange={(url) => patch({ before: url })} />
            <PhotoTile label="After" value={after} onChange={(url) => patch({ after: url })} />
          </div>
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <FieldGroup label="Cable" hint="Tap another line if the rollers are on a different cable." error={submitted ? errors.span : undefined}>
          <CablePicker siteId={request.siteId} place={request} value={spanId} onChange={(id, point) => patch({ span: { id, ...point } })} />
        </FieldGroup>
      </FieldCard>

      <FieldCard>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FieldGroup label="How many rollers?" htmlFor="rollers" error={submitted ? errors.rollers : undefined}>
            <Stepper id="rollers" value={rollerCount} onChange={(value) => patch({ rollers: value })} min={1} max={FIELD_CFG.maxRollers} noun="roller" />
          </FieldGroup>
          <FieldGroup label="Metres covered by rollers" htmlFor="length" error={submitted ? errors.length : undefined}>
            <input id="length" inputMode="decimal" value={length} onChange={(event) => patch({ length: event.target.value })} placeholder="Example: 28" className={`${FIELD_INPUT} h-12 font-mono tabular-nums`} />
          </FieldGroup>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{parts.length > 1 ? `Saved as ${parts.length} rollers: ${parts.map((part) => `${part} m`).join(', ')}.` : 'Measure only the part with rollers, not the whole cable.'}</p>
      </FieldCard>

      {error && <FieldAlert>{error}</FieldAlert>}
      <ActionBar note={kept ? stillNeeded(missing) : 'This device is full. Keep the app open until you finish.'} below={<CantDo task={task} />}>
        <SubmitButton saving={saving} savingLabel="Saving...">
          Save installation
        </SubmitButton>
      </ActionBar>
    </form>
  );
}

/** Record the rollers a team installed for an approved request. Saving completes the request. */
function Installation({ taskId }: { taskId: string }) {
  const role = getRoleFromAccountLabel(useAppContext().accountLabel);
  const { team } = useSession();
  const { pending } = useFieldActions();
  const request = usePreventive().requests.find((item) => installationTaskId(item.id) === taskId);
  const task = useTasks(team).find((item) => item.id === taskId);
  // The task leaves the open list as soon as it is saved, so the form keeps the one it started with.
  const [started] = useState(request);
  const [job] = useState(task);
  const [waits] = useState(() => waitingTaskIds(pending).has(taskId));
  if (!started || !job || (team && started.assignedTeam !== team)) return <Navigate to={FIELD_PATHS.tasks} replace />;
  if (waits || started.stage !== 'Approved' || !canTakeAction(role, started, 'record')) return <Navigate to={FIELD_PATHS.task(taskId)} replace />;
  return <RecordForm request={started} task={job} />;
}

export default function FieldRecordInstallation() {
  const { taskId = '' } = useParams();
  return <Installation key={taskId} taskId={taskId} />;
}
