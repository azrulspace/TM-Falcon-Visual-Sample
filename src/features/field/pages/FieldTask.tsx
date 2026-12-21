import { Navigate, useParams } from 'react-router-dom';
import { ClipboardCheck, Hammer } from 'lucide-react';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import { usePreventive } from '@/features/preventive/store';
import { todayMyt } from '@/features/preventive/rules';
import { calendarDate } from '@/features/threats/calendarDate';
import { formatEventDate, getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { fieldCan } from '../access';
import { useFieldInspections, useFieldSettings, useSession, useTasks } from '../hooks';
import { ActionBar, DuePill, Facts, FieldCard, ListRow, PlaceCard, PrimaryLink, RowList, TASK_ACTION } from '../parts';
import { FIELD_PATHS, taskForm } from '../paths';

/** One task of the team: where, when and why, what will be asked, and the one button that starts it. */
export default function FieldTask() {
  const { taskId } = useParams();
  const { team } = useSession();
  const task = useTasks(team).find((item) => item.id === taskId);
  const { requests } = usePreventive();
  const { inspections } = useDeterrent();
  const rollers = useRollers();
  const { cables } = useAssetsSnapshot();
  const { checklist } = useFieldSettings();
  const saved = useFieldInspections().records.find((item) => item.taskId === taskId);
  if (!task) return <Navigate to={FIELD_PATHS.tasks} replace />;

  const today = todayMyt(getServerNow());
  const request = task.type === 'installation' ? requests.find((item) => item.id === task.sourceId) : undefined;
  const inspection = task.type === 'inspection' ? inspections.find((item) => item.id === task.sourceId) : undefined;
  const roller = rollers.find((row) => row.key === inspection?.rollerKey);
  const cable = task.spanId ? cables.find((item) => item.id === task.spanId) : undefined;
  const form = taskForm(task);
  const steps = task.type === 'installation' ? ['A photo before and a photo after', 'The cable, chosen for you when it is near', 'How many rollers, and the metres they cover'] : checklist;
  const reason = request?.reason ?? inspection?.reason;

  return (
    <div className={cn('flex flex-1 flex-col gap-4 animate-in fade-in duration-200', !form && 'pb-4')}>
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-muted-foreground">{task.code}</span>
          <DuePill task={task} today={today} />
        </div>
        <h2 className="type-18 mt-1 font-semibold text-foreground">{TASK_ACTION[task.type]}</h2>
        {reason && <p className="mt-1 text-sm text-muted-foreground">{reason}</p>}
      </div>
      {task.place && <PlaceCard place={task.place} />}
      {task.status !== 'done' && (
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
      {(request || cable) && (
        <RowList label="Related">
          {request && fieldCan('events.view') && <ListRow to={FIELD_PATHS.event(request.event.id)} title="Event and evidence" detail={<><span className="font-mono">{request.event.id}</span> · {request.event.type}</>} />}
          {request && <ListRow to={FIELD_PATHS.request(request.id)} title="Request" detail={<span className="font-mono">{request.id}</span>} />}
          {cable && <ListRow to={FIELD_PATHS.span(cable.id)} title="Cable, rollers and observations" detail={<span className="font-mono">{cable.spanLabel ?? cable.code}</span>} />}
        </RowList>
      )}
      {form && (
        <ActionBar>
          <PrimaryLink to={form} icon={task.type === 'installation' ? <Hammer className="size-4" /> : <ClipboardCheck className="size-4" />}>
            {task.type === 'installation' ? 'Record installation' : 'Start inspection'}
          </PrimaryLink>
        </ActionBar>
      )}
    </div>
  );
}
