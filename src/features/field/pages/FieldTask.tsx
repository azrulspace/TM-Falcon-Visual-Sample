import { Link, Navigate, useParams } from 'react-router-dom';
import { ChevronRight, ClipboardCheck, Hammer } from 'lucide-react';
import { RelativeTime } from '@/components/common/RelativeTime';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import { usePreventive } from '@/features/preventive/store';
import { calendarDate } from '@/features/threats/calendarDate';
import { formatEventDate } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { fieldCan } from '../access';
import { openBlocked } from '../blocked';
import { CantDo } from '../CantDo';
import { useBlockedJobs, useFieldInspections, useFieldSettings } from '../hooks';
import { useJobPhoto } from '../media';
import { ActionBar, Facts, FieldCard, ListRow, PlaceCard, PrimaryLink, QueuedNotice, RowList, TASK_ACTION, TaskPill } from '../parts';
import { FIELD_PATHS, taskForm } from '../paths';
import { checkParts } from '../rules';
import { emptyInstall, type InspectDraft, type InstallDraft, useDraft } from '../useDraft';
import { useTaskLists } from '../useTaskLists';

/** One task of the team: where, when and why, what will be asked, and the one button that starts it. */
export default function FieldTask() {
  const { taskId } = useParams();
  const { tasks, today, stateOf } = useTaskLists();
  const task = tasks.find((item) => item.id === taskId);
  const { requests } = usePreventive();
  const { inspections } = useDeterrent();
  const rollers = useRollers();
  const { cables } = useAssetsSnapshot();
  const { checklist } = useFieldSettings();
  const saved = useFieldInspections().records.find((item) => item.taskId === taskId);
  const stopped = openBlocked(useBlockedJobs()).get(taskId ?? '');
  const photo = useJobPhoto(task);
  const { started } = useDraft<InstallDraft | InspectDraft>(`job:${taskId}`, emptyInstall);
  if (!task) return <Navigate to={FIELD_PATHS.tasks} replace />;

  const request = task.type === 'installation' ? requests.find((item) => item.id === task.sourceId) : undefined;
  const inspection = task.type === 'inspection' ? inspections.find((item) => item.id === task.sourceId) : undefined;
  const roller = rollers.find((row) => row.key === inspection?.rollerKey);
  const cable = task.spanId ? cables.find((item) => item.id === task.spanId) : undefined;
  const state = stateOf(task.id);
  const waits = state === 'waiting';
  const form = waits ? null : taskForm(task);
  const steps = task.type === 'installation' ? ['A photo before and a photo after', 'The cable, chosen for you when it is near', 'How many rollers, and the metres they cover'] : checklist.map((label) => checkParts(label).name + (checkParts(label).good ? `: ${checkParts(label).good!.toLowerCase()}` : ''));
  const results = [
    ...(request?.record?.photosBefore ?? []).map((src) => ({ src, label: 'Before' })),
    ...(request?.record?.photosAfter ?? []).map((src) => ({ src, label: 'After' })),
    ...(saved?.items ?? []).flatMap((item) => (item.photo ? [{ src: item.photo, label: checkParts(item.label).name }] : [])),
  ];
  const reason = request?.reason ?? inspection?.reason;

  return (
    <div className={cn('flex flex-1 flex-col gap-4 animate-in fade-in duration-200', !form && 'pb-4')}>
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-muted-foreground">{task.code}</span>
          <TaskPill task={task} today={today} state={state} />
        </div>
        <h2 className="type-18 mt-1 font-semibold text-foreground">{TASK_ACTION[task.type]}</h2>
        {reason && <p className="mt-1 text-sm text-muted-foreground">{reason}</p>}
      </div>
      {waits && <QueuedNotice what="This task" />}
      {stopped && (
        <div className="rounded-lg border border-status-warning-border bg-status-warning-tint px-3 py-2.5 text-sm text-foreground">
          <p className="font-semibold">Not done: {stopped.reason}</p>
          {stopped.note && <p>{stopped.note}</p>}
          <p className="mt-0.5 text-xs text-muted-foreground">
            {stopped.by} · <RelativeTime date={stopped.at} showTooltip={false} /> · The Operator sets a new date.
          </p>
        </div>
      )}
      {task.place && <PlaceCard place={task.place} />}
      {request && fieldCan('events.view') && (
        <Link to={FIELD_PATHS.event(request.event.id)} className="flex min-h-20 items-center gap-3 overflow-hidden rounded-xl border border-border bg-card pr-4 shadow-xs hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
          {photo && <img src={photo.src} alt="" className="h-20 w-28 shrink-0 object-cover" />}
          <span className={cn('min-w-0 flex-1 py-2', !photo && 'pl-4')}>
            <span className="block text-sm font-medium text-foreground">What was seen</span>
            <span className="block text-xs text-muted-foreground">
              {request.event.type.replace(/\.$/, '')} · <span className="font-mono">{request.event.id}</span>
              {photo && ` · ${photo.caption}`}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      )}
      {form && (
        <FieldCard title="What you will record">
          <ul className="space-y-2 text-sm text-foreground">
            {steps.map((step) => (
              <li key={step} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground" />
                {step}
              </li>
            ))}
          </ul>
        </FieldCard>
      )}
      {results.length > 0 && (
        <FieldCard title="Photos">
          <div className="grid grid-cols-2 gap-3">
            {results.map((item, index) => (
              <figure key={index} className="space-y-1">
                <img src={item.src} alt={item.label} className="h-32 w-full rounded-lg object-cover" />
                <figcaption className="text-xs text-muted-foreground">{item.label}</figcaption>
              </figure>
            ))}
          </div>
        </FieldCard>
      )}
      <FieldCard title="Details">
        <Facts
          rows={[
            ['Date', calendarDate(task.dueDate)],
            ['Team', task.assigneeTeam ?? 'No team yet'],
            roller && ['Roller', <span className="font-mono">{roller.code}</span>],
            cable && ['Cable', <span className="font-mono">{cable.spanLabel ?? cable.code}</span>],
            request && ['Requested by', `${request.requestedBy}, ${formatEventDate(request.requestedAt)}`],
            inspection && ['Requested by', `${inspection.requestedBy}, ${formatEventDate(inspection.requestedAt)}`],
            request?.record && ['Installed', <span className="font-mono">{(request.record.rollerCodes ?? [request.record.rollerCode]).join(', ')}</span>],
            saved && ['Result', saved.items.some((item) => item.result === 'issue') ? `${saved.items.filter((item) => item.result === 'issue').length} of ${saved.items.length} items have an issue` : 'Every item passed'],
          ]}
        />
      </FieldCard>
      {(request || inspection || cable) && (
        <RowList label="Related">
          {request && <ListRow to={FIELD_PATHS.request(request.id)} title="Request" detail={<span className="font-mono">{request.id}</span>} />}
          {inspection && <ListRow to={FIELD_PATHS.inspection(inspection.id)} title="Request" detail={<span className="font-mono">{inspection.id}</span>} />}
          {cable && <ListRow to={FIELD_PATHS.span(cable.id)} title="Cable, rollers and observations" detail={<span className="font-mono">{cable.spanLabel ?? cable.code}</span>} />}
        </RowList>
      )}
      {form && (
        <ActionBar below={!stopped && state !== 'blocked' && <CantDo task={task} />}>
          <PrimaryLink to={form} icon={task.type === 'installation' ? <Hammer className="size-4" /> : <ClipboardCheck className="size-4" />}>
            {started ? (task.type === 'installation' ? 'Continue record' : 'Continue inspection') : task.type === 'installation' ? 'Record installation' : 'Start inspection'}
          </PrimaryLink>
        </ActionBar>
      )}
    </div>
  );
}
