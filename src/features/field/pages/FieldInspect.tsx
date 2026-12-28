import { useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { useAppContext } from '@/contexts/AppContext';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import { todayMyt } from '@/features/preventive/rules';
import { THREAT_TAG_IDS } from '@/features/threats/config';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useFieldActions } from '../actions';
import { CantDo } from '../CantDo';
import { useFieldSettings, useFieldSiteId, useSession, useTasks } from '../hooks';
import { checkParts } from '../jobList';
import { JobDone, WhyRow } from '../jobs';
import { photoFile, PhotoTile } from '../media';
import { ActionBar, FieldAlert, PRIMARY, SecondaryLink, stillNeeded } from '../parts';
import { FIELD_PATHS } from '../paths';
import { validateInspectionItems, waitingTaskIds } from '../rules';
import type { InspectionItemInput, InspectionResult, Task } from '../types';
import { type InspectDraft, useDraft } from '../useDraft';

const ANSWERS = [
  ['issue', 'Issue', TriangleAlert, 'border-status-warning bg-status-warning-tint', 'text-status-warning'],
  ['pass', 'OK', CheckCircle2, 'border-status-online bg-status-online-tint', 'text-status-online'],
] as const satisfies ReadonlyArray<readonly [InspectionResult, string, typeof CheckCircle2, string, string]>;

/**
 * Inspection of a roller with every check on one page: what good looks like, then OK or Issue. An issue
 * asks for its photo right there. Every issue goes to the Operator as a Field report event.
 */
function Inspect({ task }: { task: Task }) {
  const { accountLabel, actor } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const siteId = useFieldSiteId();
  const { sendInspection } = useFieldActions();
  const { checklist } = useFieldSettings();
  const inspection = inspections.find((item) => item.id === task.sourceId);
  const roller = rollers.find((item) => item.key === inspection?.rollerKey);
  const { draft, patch, kept, clear } = useDraft<InspectDraft>(`job:${task.id}`, () => ({ startedAt: getServerNow().toISOString(), items: checklist.map((label) => ({ label, result: null, photo: null })) }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ at: string; eventIds: string[] | null; items: InspectionItemInput[] } | null>(null);

  const { items } = draft;
  const unanswered = items.filter((item) => !item.result).length;
  const noPhoto = items.filter((item) => item.result === 'issue' && !item.photo).length;
  const missing = [unanswered && `${unanswered} ${unanswered === 1 ? 'answer' : 'answers'}`, noPhoto && `${noPhoto} ${noPhoto === 1 ? 'photo' : 'photos'}`].filter((item): item is string => Boolean(item));
  const [asked, setAsked] = useState(false);
  const list = useRef<HTMLUListElement>(null);

  const answer = (index: number, change: Partial<InspectionItemInput>) => {
    setError(null);
    patch({ items: items.map((entry, at) => (at === index ? { ...entry, ...change } : entry)) });
  };

  const save = async () => {
    const problem = validateInspectionItems(items);
    if (problem) {
      setAsked(true);
      // The first check that is not finished comes into view, with its message.
      requestAnimationFrame(() => list.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' }));
      return;
    }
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
                .filter((entry) => entry.result === 'issue')
                .map((entry) => ({
                  siteId: roller?.siteId ?? siteId,
                  lat: place.lat,
                  lng: place.lng,
                  tagIds: [THREAT_TAG_IDS.animal],
                  happenedAt: minute,
                  reportedAt: minute,
                  description: `Issue inspection ${roller?.code ?? task.title}: ${checkParts(entry.label).name}.`,
                  level: 'Medium' as const,
                  acknowledge: false,
                  photo: entry.photo ? photoFile(entry.photo, `inspection-${now.getTime()}.jpg`) : null,
                  video: null,
                  reportSource: 'field_report' as const,
                }))
            : [],
        },
        `Inspection ${roller?.code ?? task.title}`,
      );
      setSent({ at: now.toISOString(), eventIds: result.queued ? null : result.result.createdEventIds, items });
      clear();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The inspection was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (sent) {
    const found = sent.items.filter((entry) => entry.result === 'issue');
    return (
      <JobDone title="Inspection done" from={task.place} at={sent.at} queued={!sent.eventIds} photos={found.slice(0, 2).flatMap((entry) => (entry.photo ? [{ src: entry.photo, label: `Issue: ${checkParts(entry.label).name}` }] : []))}>
        <p>{found.length ? `${found.length} ${found.length === 1 ? 'issue goes' : 'issues go'} to the Operator, with ${found.length === 1 ? 'its photo' : 'their photos'}.` : 'Every check is OK. The roller is in good condition.'}</p>
        {sent.eventIds?.[0] && (
          <div className="flex pt-2">
            <SecondaryLink to={FIELD_PATHS.event(sent.eventIds[0])}>See the event</SecondaryLink>
          </div>
        )}
      </JobDone>
    );
  }

  return (
    <div className="flex flex-1 flex-col animate-in fade-in duration-200">
      <WhyRow task={task} />
      <ul ref={list} className="-mx-4 flex-1 divide-y divide-border md:-mx-6 lg:max-w-3xl">
        {items.map((item, index) => {
          const { name, good } = checkParts(item.label);
          return (
            <li key={item.label} className="px-4 py-4 md:px-6">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
                <div className="min-w-44 flex-1">
                  <h2 className="type-18 font-bold tracking-tight text-foreground">{name}</h2>
                  {good && <p className="type-16 text-muted-foreground">{good}</p>}
                </div>
                <div role="group" aria-label={name} className="flex w-full gap-2 md:w-72">
                  {ANSWERS.map(([value, label, Icon, on, tone]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={item.result === value}
                      onClick={() => answer(index, { result: value, ...(value === 'pass' && { photo: null }) })}
                      className={cn('type-16 flex h-12 flex-1 items-center justify-center gap-2 rounded-lg border-2 font-semibold text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring', item.result === value ? on : 'border-border-strong bg-card hover:bg-muted')}
                    >
                      <Icon className={cn('size-5', item.result === value ? tone : 'text-muted-foreground')} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {item.result === 'issue' && <PhotoTile name={`${name} photo`} hint="Show the issue. The Operator gets it with your answer." value={item.photo} onPhoto={(photo) => answer(index, { photo })} className={cn('mt-3', item.photo && 'h-52 md:h-72')} />}
              {asked && (!item.result || (item.result === 'issue' && !item.photo)) && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {item.result ? 'Add a photo of the issue.' : 'Choose OK or Issue.'}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <div className="py-3">
          <FieldAlert>{error}</FieldAlert>
        </div>
      )}
      <ActionBar note={kept ? stillNeeded(missing) : 'This device is full. Keep the app open until you finish.'} below={<CantDo task={task} />}>
        <button type="button" disabled={saving} onClick={() => void save()} className={PRIMARY}>
          {saving ? 'Saving...' : 'Finish inspection'}
        </button>
      </ActionBar>
    </div>
  );
}

function Inspection({ taskId }: { taskId: string }) {
  const { team } = useSession();
  const { pending } = useFieldActions();
  const task = useTasks(team).find((item) => item.id === taskId && item.type === 'inspection');
  // The job leaves the open list as soon as it is saved, so the screen keeps the one it started with.
  const [started] = useState(task);
  const [waits] = useState(() => waitingTaskIds(pending).has(taskId));
  if (!started) return <Navigate to={FIELD_PATHS.home} replace />;
  if (waits || started.status === 'done') return <Navigate to={FIELD_PATHS.task(taskId)} replace />;
  return <Inspect task={started} />;
}

export default function FieldInspect() {
  const { taskId = '' } = useParams();
  return <Inspection key={taskId} taskId={taskId} />;
}
