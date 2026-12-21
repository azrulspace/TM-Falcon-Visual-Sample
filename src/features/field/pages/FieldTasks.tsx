import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarPlus, ClipboardCheck, ClipboardList } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { todayMyt } from '@/features/preventive/rules';
import { getServerNow } from '@/lib/dateTime';
import { fieldCan } from '../access';
import { useInspectionsToSchedule, useSession, useTasks } from '../hooks';
import { EmptyNote, ListRow, RowList, SentPill, TaskRow } from '../parts';
import { FIELD_PATHS, type TaskFilter } from '../paths';
import { placeName } from '../place';
import { todayTasks } from '../rules';

const EMPTY: Record<TaskFilter, { title: string; text: string }> = {
  today: { title: 'No work for today', text: 'Work that is late or due today shows here.' },
  upcoming: { title: 'Nothing planned', text: 'Work with a later date shows here once it is given to your team.' },
  done: { title: 'Nothing done yet', text: 'Finished installations and inspections of your team show here.' },
};

/** The work given to the team: due now, planned later, and done. Also the inspection requests that still need a date. */
export default function FieldTasks() {
  const { team } = useSession();
  const [params, setParams] = useSearchParams();
  const tasks = useTasks(team);
  const toSchedule = useInspectionsToSchedule();
  const today = todayMyt(getServerNow());
  const asked = params.get('show');
  const show: TaskFilter = asked === 'upcoming' || asked === 'done' ? asked : 'today';
  const lists = useMemo<Record<TaskFilter, typeof tasks>>(() => {
    const now = todayTasks(tasks, today);
    return { today: now, upcoming: tasks.filter((task) => task.status === 'todo' && !now.includes(task)), done: tasks.filter((task) => task.status === 'done') };
  }, [tasks, today]);
  const shown = lists[show];

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="sr-only" role="status" aria-live="polite">{`${shown.length} ${shown.length === 1 ? 'task' : 'tasks'}.`}</div>
      <SegmentedRadio
        label="Tasks"
        options={[
          { value: 'today', label: `Today ${lists.today.length}` },
          { value: 'upcoming', label: `Upcoming ${lists.upcoming.length}` },
          { value: 'done', label: `Done ${lists.done.length}` },
        ]}
        value={show}
        onChange={(next) => setParams(next === 'today' ? {} : { show: next }, { replace: true })}
        className="h-12 w-full [&>button]:flex-1 [&>button]:text-sm"
      />
      {show === 'today' && fieldCan('inspection.schedule') && toSchedule.length > 0 && (
        <section aria-label="Needs a date" className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <CalendarPlus className="size-4" strokeWidth={1.5} />
            Needs a date
          </h2>
          <RowList label="Needs a date">
            {toSchedule.map(({ inspection, roller }) => (
              <ListRow
                key={inspection.id}
                to={FIELD_PATHS.inspection(inspection.id)}
                icon={<ClipboardCheck className="size-4" strokeWidth={1.5} />}
                title={`Inspection of ${roller.code}`}
                detail={`${placeName(roller) ?? inspection.id} · ${inspection.reason}`}
                trailing={<SentPill status="Set a date" tone="waiting" />}
              />
            ))}
          </RowList>
        </section>
      )}
      {shown.length ? (
        <RowList label="Tasks">
          {shown.map((task) => (
            <TaskRow key={task.id} task={task} today={today} />
          ))}
        </RowList>
      ) : (
        <EmptyNote icon={<ClipboardList className="size-5 text-muted-foreground" strokeWidth={1.5} />} title={EMPTY[show].title}>
          {EMPTY[show].text}
        </EmptyNote>
      )}
    </div>
  );
}
