import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { useAppContext } from '@/contexts/AppContext';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import { todayMyt } from '@/features/preventive/rules';
import { THREAT_TAG_IDS } from '@/features/threats/config';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { useFieldActions } from '../actions';
import { useFieldSettings, useFieldSiteId, useSession, useTasks } from '../hooks';
import { ActionBar, ChipGroup, FieldAlert, FieldCard, PhotoCapture, PrimaryLink, SecondaryLink, SentScreen, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { placeName } from '../place';
import { validateInspectionItems } from '../rules';
import type { InspectionItemInput, InspectionResult } from '../types';

const RESULTS: ReadonlyArray<{ value: InspectionResult; label: string; icon: React.ReactNode }> = [
  { value: 'pass', label: 'Pass', icon: <CheckCircle2 className="size-4 shrink-0 text-status-online" strokeWidth={1.5} /> },
  { value: 'issue', label: 'Issue', icon: <TriangleAlert className="size-4 shrink-0 text-status-warning" strokeWidth={1.5} /> },
];

/**
 * Inspection of a roller: the checklist an Admin set, each item Pass or Issue with a photo. Every Issue creates a Field
 * report event with its photo, so the operators see it in the Event inbox.
 */
export default function FieldInspect() {
  const { taskId } = useParams();
  const { accountLabel, actor } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const { team } = useSession();
  const tasks = useTasks(team);
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const siteId = useFieldSiteId();
  const { sendInspection } = useFieldActions();
  const task = tasks.find((item) => item.id === taskId && item.type === 'inspection');
  const inspection = inspections.find((item) => item.id === task?.sourceId);
  const roller = rollers.find((item) => item.key === inspection?.rollerKey);

  const { checklist } = useFieldSettings();
  const [items, setItems] = useState<InspectionItemInput[]>(() => checklist.map((label) => ({ label, result: null, photo: null })));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ eventIds: string[] | null } | null>(null);
  const problem = validateInspectionItems(items);
  const left = items.filter((item) => !item.result).length;
  const issues = useMemo(() => items.filter((item) => item.result === 'issue').length, [items]);

  if (sent)
    return (
      <SentScreen
        queued={!sent.eventIds}
        title="Inspection saved"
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
  if (!task || task.status === 'done') return <Navigate to={FIELD_PATHS.tasks} replace />;
  const set = (index: number, patch: Partial<InspectionItemInput>) => setItems((current) => current.map((item, at) => (at === index ? { ...item, ...patch } : item)));

  const submit = async () => {
    setSubmitted(true);
    if (problem) return;
    setSaving(true);
    setError(null);
    const now = getServerNow();
    const minute = new Date(Math.floor(now.getTime() / 60_000) * 60_000).toISOString();
    const place = roller ? { lat: roller.lat, lng: roller.lng } : null;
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
                  description: `Issue inspection ${roller?.code ?? task.title}: ${item.label}.`,
                  level: 'Medium' as const,
                  acknowledge: false,
                  photo: item.photo ? { name: `inspection-${now.getTime()}.jpg`, type: 'image/jpeg', size: Math.round((item.photo.length * 3) / 4), url: item.photo } : null,
                  video: null,
                  reportSource: 'field_report' as const,
                }))
            : [],
        },
        `Inspection ${roller?.code ?? task.title}`,
      );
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
            <legend className="mb-3 text-sm font-semibold text-foreground">{`${index + 1}. ${item.label}`}</legend>
            <ChipGroup label={item.label} value={item.result} onChange={(result) => set(index, { result })} options={RESULTS} />
            <PhotoCapture label={item.result === 'issue' ? 'Issue photo (required)' : 'Photo (optional)'} value={item.photo} onChange={(photo) => set(index, { photo })} compact />
          </fieldset>
        </FieldCard>
      ))}

      {submitted && problem && <FieldAlert>{problem}</FieldAlert>}
      {error && <FieldAlert>{error}</FieldAlert>}
      <ActionBar note={left ? `${left} of ${items.length} items left.` : issues ? `${issues} ${issues === 1 ? 'issue goes' : 'issues go'} to the Operator as an event with its photo.` : undefined}>
        <SubmitButton saving={saving} savingLabel="Saving...">
          Save inspection
        </SubmitButton>
      </ActionBar>
    </form>
  );
}
