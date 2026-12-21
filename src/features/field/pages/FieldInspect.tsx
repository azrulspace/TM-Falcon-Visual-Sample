import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import { todayMyt } from '@/features/preventive/rules';
import { THREAT_TAG_IDS } from '@/features/threats/config';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { useFieldActions } from '../actions';
import { useFieldSettings, useFieldSiteId, useSession, useTasks } from '../hooks';
import { ChipGroup, FieldAlert, FieldCard, PhotoCapture, QueuedNotice } from '../parts';
import { FIELD_PATHS } from '../paths';
import { validateInspectionItems } from '../rules';
import type { InspectionItemInput, InspectionResult } from '../types';

const RESULTS: ReadonlyArray<{ value: InspectionResult; label: string; icon: React.ReactNode }> = [
  { value: 'pass', label: 'Pass', icon: <CheckCircle2 className="size-4 shrink-0 text-status-online" strokeWidth={1.5} /> },
  { value: 'issue', label: 'Issue', icon: <TriangleAlert className="size-4 shrink-0 text-status-warning" strokeWidth={1.5} /> },
];

/**
 * Inspection of a roller: four items, each Pass or Issue with a photo. Every Issue creates a Field
 * report event with its photo, so the operators see it in the Event inbox.
 */
export default function FieldInspect() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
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
  const [queued, setQueued] = useState(false);
  const problem = validateInspectionItems(items);
  const issues = useMemo(() => items.filter((item) => item.result === 'issue').length, [items]);

  if (!task) return <Navigate to={FIELD_PATHS.tasks} replace />;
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
      if (result.queued) {
        setQueued(true);
        return;
      }
      addToast('success', result.result.createdEventIds.length ? `Saved the inspection. Created ${result.result.createdEventIds.join(', ')} from the Issue items.` : 'Saved the inspection, all items Pass.');
      navigate(FIELD_PATHS.tasks);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The inspection was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="space-y-4 animate-in fade-in duration-200"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <FieldCard>
        <p className="text-sm font-semibold text-foreground">{task.title}</p>
        <p className="text-xs text-muted-foreground">
          {roller ? (
            <>
              Span <span className="font-mono">{roller.span}</span> · {roller.cableCode} · scheduled <span className="font-mono tabular-nums">{task.dueDate}</span>
            </>
          ) : (
            <>Scheduled <span className="font-mono tabular-nums">{task.dueDate}</span></>
          )}
        </p>
        {inspection?.reason && <p className="mt-2 text-xs text-foreground">Reason: {inspection.reason}</p>}
      </FieldCard>
      {queued && <QueuedNotice what="This inspection" />}
      {error && <FieldAlert>{error}</FieldAlert>}
      {submitted && problem && <FieldAlert>{problem}</FieldAlert>}

      {items.map((item, index) => (
        <FieldCard key={item.label}>
          <fieldset className="space-y-3">
            <legend className="mb-3 text-sm font-semibold text-foreground">{`${index + 1}. ${item.label}`}</legend>
            <ChipGroup label={item.label} value={item.result} onChange={(result) => set(index, { result })} options={RESULTS} />
            <PhotoCapture label={item.result === 'issue' ? 'Issue photo (required)' : 'Photo (optional)'} value={item.photo} onChange={(photo) => set(index, { photo })} compact />
          </fieldset>
        </FieldCard>
      ))}

      {issues > 0 && <p className="text-xs text-muted-foreground">{`${issues} Issue ${issues === 1 ? 'item becomes a Field report event with its photo' : 'items become Field report events with their photos'}.`}</p>}
      <Button type="submit" disabled={saving} className="h-11 w-full text-sm font-semibold">
        {saving ? 'Saving...' : 'Save inspection'}
      </Button>
    </form>
  );
}
