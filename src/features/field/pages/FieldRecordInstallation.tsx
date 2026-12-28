import { useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAppContext } from '@/contexts/AppContext';
import { canTakeAction, todayMyt } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import type { InstallationRequest } from '@/features/preventive/types';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useFieldActions } from '../actions';
import { FIELD_CFG } from '../config';
import { CantDo } from '../CantDo';
import { useSession, useTasks } from '../hooks';
import { JobDone, WhyRow } from '../jobs';
import { PhotoTile } from '../media';
import { ActionBar, CablePicker, FIELD_INPUT, FieldAlert, stillNeeded, Stepper, SubmitButton, useNearCables } from '../parts';
import { FIELD_PATHS } from '../paths';
import { installationTaskId, splitLength, validateInstallation, waitingTaskIds } from '../rules';
import type { Task } from '../types';
import { emptyInstall, type InstallDraft, useDraft } from '../useDraft';

const numberOrNull = (text: string) => {
  const value = Number(text.replace(',', '.'));
  return text.trim() && Number.isFinite(value) ? value : null;
};

const ROW = 'flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2';
const H = 'type-18 font-bold tracking-tight text-foreground';

/**
 * Doing an installation on one page, in any order: two photos and two numbers. The bottom says what is
 * still missing. Every answer is kept at once, so a call, a reload or going back loses nothing.
 */
function DoJob({ request, task }: { request: InstallationRequest; task: Task }) {
  const { sendInstallation } = useFieldActions();
  const { draft, kept, patch, clear } = useDraft<InstallDraft>(`job:${installationTaskId(request.id)}`, emptyInstall);
  const { near, nearest } = useNearCables(request.siteId, request);
  const metres = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const [asked, setAsked] = useState(false);
  const photos = useRef<HTMLElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ at: string; codes: string[] | null; before: string; after: string } | null>(null);

  const { before, after, rollers, length } = draft;
  const span = draft.span ?? (request.cableId ? { id: request.cableId, lat: request.lat, lng: request.lng } : nearest ? { id: nearest.cable.id, lat: nearest.point.lat, lng: nearest.point.lng } : null);
  const lengthM = numberOrNull(length);
  const errors = validateInstallation({ spanId: span?.id ?? null, rollerCount: rollers, protectedLengthM: lengthM, photoBefore: before, photoAfter: after });
  const parts = rollers && lengthM && !errors.rollers && !errors.length ? splitLength(lengthM, rollers) : [];
  const cable = near.find((item) => item.cable.id === span?.id)?.cable;

  const finish = async () => {
    if (!before || !after || !span || !rollers || !lengthM) return;
    setSaving(true);
    setError(null);
    try {
      const result = await sendInstallation(
        { requestId: request.id, siteId: request.siteId, cableId: span.id, lat: span.lat, lng: span.lng, installedAt: todayMyt(getServerNow()), rollerCount: rollers, lengthM, photosBefore: [before], photosAfter: [after] },
        `Installation ${request.id}`,
      );
      setSent({ at: getServerNow().toISOString(), codes: result.queued ? null : result.result.rollerCodes, before, after });
      clear();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The job was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (sent)
    return (
      <JobDone title="Job done" from={request} at={sent.at} queued={!sent.codes} photos={[{ src: sent.before, label: 'Before' }, { src: sent.after, label: 'After' }]}>
        {sent.codes && (
          <p>
            {sent.codes.length === 1 ? 'New roller ' : `${sent.codes.length} new rollers: `}
            <span className="font-mono">{sent.codes.join(', ')}</span>
          </p>
        )}
      </JobDone>
    );

  const missing = [!before && 'before photo', !after && 'after photo', errors.rollers && 'rollers', errors.length && 'metres', errors.span && 'cable'].filter((item): item is string => Boolean(item));
  const submit = () => {
    if (!missing.length) return void finish();
    // The first thing that is missing comes into view.
    setAsked(true);
    if (!before || !after) photos.current?.scrollIntoView({ block: 'start' });
    else if (errors.span) setPicking(true);
    else metres.current?.focus();
  };

  return (
    <form
      noValidate
      className="flex flex-1 flex-col animate-in fade-in duration-200"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <WhyRow task={task} />
      <div className="flex-1 space-y-6 py-5 lg:grid lg:max-w-5xl lg:grid-cols-2 lg:content-start lg:gap-10 lg:space-y-0">
        <section ref={photos} aria-label="Photos" className="space-y-2">
          <h2 className={H}>Photos</h2>
          <div className="grid grid-cols-2 gap-3">
            <PhotoTile name="Before photo" hint="Cable without rollers" value={before} onPhoto={(url) => patch({ before: url })} className="min-h-48 md:min-h-64" />
            <PhotoTile name="After photo" hint="Rollers on the cable" value={after} onPhoto={(url) => patch({ after: url })} className="min-h-48 md:min-h-64" />
          </div>
          {asked && errors.photos && <p role="alert" className="text-sm text-destructive">{before ? 'Add the after photo.' : after ? 'Add the before photo.' : errors.photos}</p>}
        </section>
        <section aria-label="Rollers">
          <h2 className={H}>Rollers</h2>
          <div className="divide-y divide-border">
            <div className={ROW}>
              <label htmlFor="rollers" className="type-16 text-foreground">
                How many
              </label>
              <div className="w-48">
                <Stepper id="rollers" value={rollers} onChange={(value) => patch({ rollers: value })} min={1} max={FIELD_CFG.maxRollers} noun="roller" />
              </div>
              {asked && errors.rollers && <p role="alert" className="w-full text-sm text-destructive">{errors.rollers}</p>}
            </div>
            <div className={ROW}>
              <label htmlFor="length" className="type-16 text-foreground">
                Metres they cover
              </label>
              <div className="flex w-48 items-center gap-2">
                <input ref={metres} id="length" inputMode="decimal" autoComplete="off" value={length} onChange={(event) => patch({ length: event.target.value })} aria-invalid={asked && Boolean(errors.length)} aria-describedby="length-note" className={cn(FIELD_INPUT, 'type-18 h-12 text-center font-mono tabular-nums')} />
                <span className="type-16 text-foreground">m</span>
              </div>
              {asked && errors.length ? (
                <p id="length-note" role="alert" className="w-full text-sm text-destructive">{errors.length}</p>
              ) : (
                parts.length > 1 && <p id="length-note" className="w-full text-sm text-muted-foreground">{`Saved as ${parts.length} rollers: ${parts.map((part) => `${part} m`).join(', ')}.`}</p>
              )}
            </div>
            <div className={ROW}>
              <span className="type-16 text-foreground">Cable</span>
              <span className="flex min-w-0 items-center gap-3">
                <span className="type-16 min-w-0 truncate font-semibold text-foreground">
                  {cable ? (
                    <>
                      <span className="font-mono">{cable.spanLabel ?? cable.code}</span>
                      {cable.id === nearest?.cable.id && ', nearest'}
                    </>
                  ) : (
                    'Not chosen'
                  )}
                </span>
                <button type="button" aria-expanded={picking} onClick={() => setPicking((open) => !open)} className="-mr-2 h-11 shrink-0 rounded-md px-2 text-sm font-semibold text-link focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                  {picking ? 'Close' : 'Change'}
                </button>
              </span>
              {picking && (
                <div className="w-full">
                  <CablePicker siteId={request.siteId} place={request} value={span?.id ?? null} onChange={(id, point) => patch({ span: { id, ...point } })} />
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
      {error && (
        <div className="pb-3">
          <FieldAlert>{error}</FieldAlert>
        </div>
      )}
      <ActionBar note={kept ? stillNeeded(missing) : 'This device is full. Keep the app open until you finish.'} below={<CantDo task={task} />}>
        <SubmitButton saving={saving} savingLabel="Saving...">
          Finish job
        </SubmitButton>
      </ActionBar>
    </form>
  );
}

/** Record the rollers a team installed for an approved request. Finishing completes the request. */
function Installation({ taskId }: { taskId: string }) {
  const role = getRoleFromAccountLabel(useAppContext().accountLabel);
  const { team } = useSession();
  const { pending } = useFieldActions();
  const request = usePreventive().requests.find((item) => installationTaskId(item.id) === taskId);
  const task = useTasks(team).find((item) => item.id === taskId);
  // The job leaves the open list as soon as it is saved, so the screen keeps the one it started with.
  const [started] = useState(request);
  const [job] = useState(task);
  const [waits] = useState(() => waitingTaskIds(pending).has(taskId));
  if (!started || !job || (team && started.assignedTeam !== team)) return <Navigate to={FIELD_PATHS.home} replace />;
  if (waits || started.stage !== 'Approved' || !canTakeAction(role, started, 'record')) return <Navigate to={FIELD_PATHS.task(taskId)} replace />;
  return <DoJob request={started} task={job} />;
}

export default function FieldRecordInstallation() {
  const { taskId = '' } = useParams();
  return <Installation key={taskId} taskId={taskId} />;
}
