import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { useAppContext } from '@/contexts/AppContext';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import { todayMyt } from '@/features/preventive/rules';
import { THREAT_TAG_IDS } from '@/features/threats/config';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { useFieldActions } from '../actions';
import { CantDo } from '../CantDo';
import { useFieldSettings, useFieldSiteId, useSession, useTasks } from '../hooks';
import { photoFile, PhotoTile } from '../media';
import { NextTask } from '../NextTask';
import { ActionBar, ChipGroup, FieldAlert, FieldCard, PrimaryLink, SecondaryLink, SentScreen, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { placeName } from '../place';
import { checkParts, validateInspectionItems, waitingTaskIds } from '../rules';
import type { InspectionItemInput, InspectionResult, Task } from '../types';
import { type InspectDraft, useDraft } from '../useDraft';

const RESULTS: ReadonlyArray<{ value: InspectionResult; label: string; icon: React.ReactNode }> = [
  { value: 'pass', label: 'Pass', icon: <CheckCircle2 className="size-4 shrink-0 text-status-online" strokeWidth={1.5} /> },
  { value: 'issue', label: 'Issue', icon: <TriangleAlert className="size-4 shrink-0 text-status-warning" strokeWidth={1.5} /> },
];

/**
 * Inspection of a roller: the checklist an Admin set, each item Pass or Issue with a photo. Every Issue creates a Field
 * report event with its photo, so the operators see it in the Event inbox.
 Every answer is kept at once.
 */
function Inspect({ task }: { task: Task }) {
  const { accountLabel, actor } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const siteId = useFieldSiteId();
  const { sendInspection } = useFieldActions();
  const inspection = inspections.find((item) => item.id === task.sourceId);
  const roller = rollers.find((item) => item.key === inspection?.rollerKey);

  const { checklist } = useFieldSettings();
  const { draft, kept, patch, clear } = useDraft<InspectDraft>(`job:${task.id}`, () => ({ startedAt: getServerNow().toISOString(), items: checklist.map((label) => ({ label, result: null, photo: null })) }));
  const { items } = draft;
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ eventIds: string[] | null } | null>(null);
  const problem = validateInspectionItems(items);
  const left = items.filter((item) => !item.result).length;
  const issues = items.filter((item) => item.result === 'issue').length;

  if (sent)
    return (
      <SentScreen
        queued={!sent.eventIds}
        title="Inspection saved"
        next={<NextTask from={task.place} doneId={task.id} />}
        actions={
          <>
            {sent.eventIds?.[0] && <SecondaryLink to={FIELD_PATHS.event(sent.eventIds[0])}>View event</SecondaryLink>}
            <PrimaryLink to={FIELD_PATHS.tasks}>Back to tasks</PrimaryLink>
          </>
        }
      >
        <p>{sent.eventIds?.length ? `The issues went to the Operator as ${sent.eventIds.join(', ')}.` : 'Every item passed. The roller is in good condition.'}</p>
      </SentScreen>
    );
  const set = (index: number, change: Partial<InspectionItemInput>) => patch({ items: items.map((item, at) => (at === index ? { ...item, ...change } : item)) });

  const submit = async () => {
    setSubmitted(true);
    if (problem) return;
    setSaving(true);
    setError(null);
    const now = getServerNow();
    const minute = new Date(Math.floor(now.getTime() / 60_000) * 60_000).toISOString();
    const place = roller ?? task.place;
    try {
      const result = await sendInspection(
        {
          taskId: task.id,
          spanId: task.spanId,
          items,
          inspectionId: inspection?.id,
          today: todayMyt(now),
          actor: { name: actor.name, role },
          issueEvents: place
            ? items
                .filter((item) => item.result === 'issue')
                .map((item) => ({
                  siteId: roller?.siteId ?? siteId,
                  lat: place.lat,
                  lng: place.lng,
                  tagIds: [THREAT_TAG_IDS.animal],
                  happenedAt: minute,
                  reportedAt: minute,
                  description: `Issue inspection ${roller?.code ?? task.title}: ${checkParts(item.label).name}.`,
                  level: 'Medium' as const,
                  acknowledge: false,
                  photo: item.photo ? photoFile(item.photo, `inspection-${now.getTime()}.jpg`) : null,
                  video: null,
                  reportSource: 'field_report' as const,
                }))
            : [],
        },
        `Inspection ${roller?.code ?? task.title}`,
      );
      clear();
      setSent({ eventIds: result.queued ? null : result.result.createdEventIds });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The inspection was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      className="flex flex-1 flex-col gap-4 animate-in fade-in duration-200"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div>
        <p className="text-sm text-muted-foreground">
          <span className="font-mono text-foreground">{task.code}</span>
          {placeName(task.place) ? ` · ${placeName(task.place)}` : ''}
        </p>
        {inspection?.reason && <p className="mt-1 text-sm text-foreground">{inspection.reason}</p>}
      </div>

      {items.map((item, index) => (
        <FieldCard key={item.label}>
          <fieldset className="space-y-3">
            <legend className="mb-3">
              <span className="block text-sm font-semibold text-foreground">{`${index + 1}. ${checkParts(item.label).name}`}</span>
              {checkParts(item.label).good && <span className="block text-xs text-muted-foreground">{checkParts(item.label).good}</span>}
            </legend>
            <ChipGroup label={checkParts(item.label).name} value={item.result} onChange={(result) => set(index, { result, ...(result === 'pass' && { photo: null }) })} options={RESULTS} />
            {item.result === 'issue' && <PhotoTile label="Photo of the issue" value={item.photo} onChange={(photo) => set(index, { photo })} />}
          </fieldset>
        </FieldCard>
      ))}

      {submitted && problem && <FieldAlert>{problem}</FieldAlert>}
      {error && <FieldAlert>{error}</FieldAlert>}
      <ActionBar below={<CantDo task={task} />} note={!kept ? 'This device is full. Keep the app open until you finish.' : left ? `${left} of ${items.length} items left.` : issues ? `${issues} ${issues === 1 ? 'issue goes' : 'issues go'} to the Operator as an event with its photo.` : undefined}>
        <SubmitButton saving={saving} savingLabel="Saving...">
          Save inspection
        </SubmitButton>
      </ActionBar>
    </form>
  );
}

function Inspection({ taskId }: { taskId: string }) {
  const { team } = useSession();
  const { pending } = useFieldActions();
  const task = useTasks(team).find((item) => item.id === taskId && item.type === 'inspection');
  // The task leaves the open list as soon as it is saved, so the form keeps the one it started with.
  const [started] = useState(task);
  const [waits] = useState(() => waitingTaskIds(pending).has(taskId));
  if (!started) return <Navigate to={FIELD_PATHS.tasks} replace />;
  if (waits || started.status === 'done') return <Navigate to={FIELD_PATHS.task(taskId)} replace />;
  return <Inspect task={started} />;
}

export default function FieldInspect() {
  const { taskId = '' } = useParams();
  return <Inspection key={taskId} taskId={taskId} />;
}
