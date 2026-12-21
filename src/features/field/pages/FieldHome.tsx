import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, ClipboardList, History, TriangleAlert } from 'lucide-react';
import { todayMyt } from '@/features/preventive/rules';
import { calendarDate } from '@/features/threats/calendarDate';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { useAiInsights, useSent, useSession, useTasks } from '../hooks';
import { AreaLevel, DirectionsLink, DuePill, EmptyNote, ListRow, PrimaryLink, RowList, TASK_ACTION, TaskRow } from '../parts';
import { FIELD_PATHS } from '../paths';
import { placeName } from '../place';
import { homeSummary, todayTasks } from '../rules';
import { SentRow } from '../SentRow';
import type { Task } from '../types';

const MORE_TASKS = 3;
const UPDATES = 3;

function SectionHead({ title, icon, to, link, hint }: { title: string; icon: React.ReactNode; to?: string; link?: string; hint?: string }) {
  return (
    <div>
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          {icon}
          {title}
        </h2>
        {to && (
          <Link to={to} className="-mr-2 flex h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
            {link}
            <ChevronRight className="size-3.5" />
          </Link>
        )}
      </div>
      {hint && <p className="-mt-1 mb-2 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** The one task to do now, with the way there. */
function NextTask({ task, today }: { task: Task; today: string }) {
  return (
    <section aria-label="Next task" className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-medium text-muted-foreground">Next task</h2>
        <DuePill task={task} today={today} />
      </div>
      <p className="type-18 mt-2 font-semibold text-foreground">{TASK_ACTION[task.type]}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">
        {placeName(task.place) ?? 'Place not known'} · <span className="font-mono">{task.code}</span>
      </p>
      <div className="mt-4 flex gap-2">
        {task.place && <DirectionsLink place={task.place} className="h-12 flex-1" />}
        <PrimaryLink to={FIELD_PATHS.task(task.id)}>Open task</PrimaryLink>
      </div>
    </section>
  );
}

/**
 * Field Team home: what is next, the streets worth checking, and what happened to the things this
 * person sent. Every figure and row opens something. New reports start at the + button.
 */
export default function FieldHome() {
  const { actualUser, team } = useSession();
  const tasks = useTasks(team);
  const sent = useSent();
  const areas = useAiInsights();
  const today = todayMyt(getServerNow());
  const todays = useMemo(() => todayTasks(tasks, today), [tasks, today]);
  const summary = homeSummary(tasks, sent, today);
  const [next, ...rest] = todays;
  const tiles = [
    { label: 'Today', value: summary.today, to: FIELD_PATHS.tasks },
    { label: 'Upcoming', value: summary.upcoming, to: FIELD_PATHS.tasksShown('upcoming') },
    { label: 'Waiting', value: summary.waiting, to: FIELD_PATHS.activity },
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div>
        <p className="text-xs text-muted-foreground">{calendarDate(today)}</p>
        <p className="type-18 font-semibold text-foreground">Hello, {actualUser?.name.replace(' (sample)', '') ?? 'field team'}</p>
      </div>
      <nav aria-label="My work" className="grid grid-cols-3 gap-2 md:gap-3">
        {tiles.map((tile) => (
          <Link key={tile.label} to={tile.to} className="flex min-h-20 flex-col justify-between rounded-xl border border-border bg-card px-3 py-2.5 shadow-xs hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
            <span className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
              {tile.label}
              <ChevronRight className="size-3.5 shrink-0" />
            </span>
            <span className={cn('text-2xl font-bold tabular-nums', tile.value ? 'text-foreground' : 'text-muted-foreground')}>{tile.value}</span>
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:grid-rows-[auto_1fr] md:items-start">
        <div className="space-y-5">
          {next ? <NextTask task={next} today={today} /> : <EmptyNote icon={<CheckCircle2 className="size-5 text-status-online" strokeWidth={1.5} />} title="No work for today">{summary.upcoming ? 'Look at Upcoming for the work that comes next.' : 'New work shows here as soon as it is given to your team.'}</EmptyNote>}
          {rest.length > 0 && (
            <section aria-label="More for today">
              <SectionHead title="More for today" icon={<ClipboardList className="size-4" strokeWidth={1.5} />} to={FIELD_PATHS.tasks} link="All tasks" />
              <RowList label="More for today">
                {rest.slice(0, MORE_TASKS).map((task) => (
                  <TaskRow key={task.id} task={task} today={today} />
                ))}
              </RowList>
            </section>
          )}
        </div>

        <div className="md:col-start-2 md:row-span-2 md:row-start-1">
          <section aria-label="AI risk areas">
            <SectionHead title="AI risk areas" icon={<TriangleAlert className="size-4" strokeWidth={1.5} />} to={FIELD_PATHS.map} link="On the map" hint="Streets where animals are likely to damage cable. Go and check, then report what you find." />
            <RowList label="AI risk areas">
              {areas.map((area) => (
                <ListRow key={area.street} to={FIELD_PATHS.area(area.street)} title={area.street} detail={`Cabinets ${area.cabinets.join(', ')}`} trailing={<AreaLevel kind={area.kind} />} />
              ))}
            </RowList>
          </section>
        </div>

        <div className="md:col-start-1">
          <section aria-label="Latest updates">
            <SectionHead title="Latest updates" icon={<History className="size-4" strokeWidth={1.5} />} to={FIELD_PATHS.activity} link="All activity" />
            {sent.length ? (
              <RowList label="Latest updates">
                {sent.slice(0, UPDATES).map((item) => (
                  <SentRow key={item.id} item={item} />
                ))}
              </RowList>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-4 py-5 text-xs text-muted-foreground">Nothing sent yet. Press Create to report an event or request a roller, and follow it here.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
