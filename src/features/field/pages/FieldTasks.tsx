import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUpDown, CalendarPlus, ClipboardCheck, ClipboardList } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { fieldCan } from '../access';
import { useInspectionsToSchedule, useMyPosition } from '../hooks';
import { awayText, metresTo, nearestFirst } from '../nearby';
import { EmptyNote, ListRow, RowList, SentPill, TaskRow } from '../parts';
import { FIELD_PATHS, type TaskFilter } from '../paths';
import { placeName } from '../place';
import { useTaskLists } from '../useTaskLists';

const EMPTY: Record<TaskFilter, { title: string; text: string }> = {
  today: { title: 'No work for today', text: 'Work that is late or due today shows here.' },
  upcoming: { title: 'Nothing planned', text: 'Work with a later date shows here once it is given to your team.' },
  done: { title: 'Nothing done yet', text: 'Finished installations and inspections of your team show here.' },
};

/** The work given to the team: due now, planned later, and done. Also the inspection requests that still need a date. */
export default function FieldTasks() {
  const [params, setParams] = useSearchParams();
  const { lists, today, stateOf } = useTaskLists();
  const toSchedule = useInspectionsToSchedule();
  const asked = params.get('show');
  const show: TaskFilter = asked === 'upcoming' || asked === 'done' ? asked : 'today';
  const [nearest, setNearest] = useState(false);
  const { state, position, locate } = useMyPosition(false, true);
  // The distance shows by itself only when the person allowed the position before.
  useEffect(() => {
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((result) => result.state === 'granted' && locate())
      .catch(() => undefined);
    // Asks once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const byDistance = nearest && show !== 'done' && Boolean(position);
  const list = byDistance ? nearestFirst(lists[show], position) : lists[show];
  // What waits for the Operator stays last, also by distance.
  const shown = byDistance ? [...list.filter((task) => !stateOf(task.id)), ...list.filter((task) => stateOf(task.id))] : list;
  const lost = nearest && (state === 'denied' || state === 'unavailable');
  const away = (task: (typeof shown)[number]) => {
    const metres = show === 'done' ? null : metresTo(position, task);
    return metres === null ? null : awayText(metres);
  };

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
      {show !== 'done' && shown.length > 1 && (
        <div className="-my-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3">
          <p role="status" className={lost ? 'text-xs text-status-warning' : 'text-xs text-muted-foreground'}>
            {lost ? 'Your location is not known, so the earliest date comes first.' : byDistance ? 'Nearest first' : 'Earliest date first'}
          </p>
          <button
            type="button"
            disabled={state === 'locating'}
            onClick={() => {
              setNearest(!byDistance);
              if (!position) locate();
            }}
            className="-mr-2 inline-flex h-11 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
          >
            <ArrowUpDown className="size-3.5" />
            {state === 'locating' && nearest ? 'Finding your location...' : byDistance ? 'Sort by date' : 'Sort by nearest'}
          </button>
        </div>
      )}
      {shown.length ? (
        <RowList label="Tasks">
          {shown.map((task) => (
            <TaskRow key={task.id} task={task} today={today} state={stateOf(task.id)} away={away(task)} />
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
