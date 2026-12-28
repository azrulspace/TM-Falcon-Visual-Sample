/** The jobs of a team, grouped by place: the list and the map that the phone screen and the wide panel share. */
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpDown, CalendarPlus, Check, CheckCircle2, ChevronRight, ClipboardCheck, CloudOff, Eye, Hammer, Layers, LocateFixed, X } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { LineMap, type MapLine, type MapPoint } from '@/features/assets/LineMap';
import { readImageryToken } from '@/features/assets/palette';
import { useDeterrent } from '@/features/deterrent/store';
import { todayMyt } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { fieldCan } from './access';
import { useFieldActions } from './actions';
import { openBlocked, type BlockedInput } from './blocked';
import { useAiInsights, useBlockedJobs, useInspectionsToSchedule, useMyPosition, useSession, useTasks, type PositionState } from './hooks';
import { awayText, groupJobs, jobLists, type JobFilter, type JobPlace, type JobSort } from './jobList';
import { useJobPhoto, useWideField } from './media';
import { ActionBar, AreaLevel, DirectionsLink, DuePill, EmptyNote, PrimaryLink, SecondaryLink, TASK_ACTION } from './parts';
import { FIELD_PATHS, taskForm } from './paths';
import { placeParts, type Point } from './place';
import { clockTime, waitingTaskIds } from './rules';
import type { AiInsight, Task } from './types';
import { draftStore } from './useDraft';

type JobView = 'list' | 'map';

interface JobsValue {
  today: string;
  open: Task[];
  done: Task[];
  /** The places of the filtered open jobs, in working order. */
  places: JobPlace[];
  risks: AiInsight[];
  /** Jobs that are finished here but still have to be sent. */
  waiting: ReadonlySet<string>;
  /** Jobs the team could not do, sent or still waiting to be sent. */
  blocked: ReadonlySet<string>;
  started: Task | undefined;
  filter: JobFilter;
  setFilter(filter: JobFilter): void;
  sort: JobSort;
  setSort(sort: JobSort): void;
  view: JobView;
  setView(view: JobView): void;
  position: Point | null;
  positionState: PositionState;
  locate(): void;
}

const JobsContext = createContext<JobsValue | null>(null);

/** Keeps the filter, the sort and the position of the job list while the person moves between screens. */
export function JobsProvider({ children }: { children: ReactNode }) {
  const { team } = useSession();
  const tasks = useTasks(team);
  const { pending } = useFieldActions();
  const records = useBlockedJobs();
  const risks = useAiInsights();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<JobFilter>(params.get('show') === 'done' ? 'done' : 'all');
  const [sort, setSort] = useState<JobSort>('near');
  const [view, setView] = useState<JobView>('list');
  const { state, position, locate } = useMyPosition(false, true);
  const today = todayMyt(getServerNow());

  // Sorting by distance must not ask for the position out of nowhere: only when the person said yes before.
  useEffect(() => {
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((result) => result.state === 'granted' && locate())
      .catch(() => undefined);
    // Asks once, when the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const waiting = useMemo(() => waitingTaskIds(pending), [pending]);
  const blocked = useMemo(
    () => new Set([...openBlocked(records).keys(), ...pending.filter((item) => item.kind === 'blocked').map((item) => (item.payload as { input: BlockedInput }).input.taskId)]),
    [records, pending],
  );
  const { open, done } = useMemo(() => jobLists(tasks, waiting), [tasks, waiting]);
  const places = useMemo(
    () => groupJobs(filter === 'all' || filter === 'done' ? open : open.filter((task) => task.type === filter), { from: position, sort, risks, blocked }),
    [open, filter, position, sort, risks, blocked],
  );
  const startedId = useSyncExternalStore(draftStore.subscribe, () => open.find((task) => !blocked.has(task.id) && draftStore.read(`job:${task.id}`))?.id);
  const value = useMemo<JobsValue>(
    () => ({
      today,
      open,
      done,
      places,
      risks,
      waiting,
      blocked,
      started: open.find((task) => task.id === startedId),
      filter,
      setFilter,
      sort: position ? sort : 'late',
      setSort: (next) => {
        setSort(next);
        if (next === 'near' && !position) locate();
      },
      view,
      setView,
      position,
      positionState: state,
      locate,
    }),
    [today, open, done, places, risks, waiting, blocked, startedId, filter, sort, view, position, state, locate],
  );
  return <JobsContext.Provider value={value}>{children}</JobsContext.Provider>;
}

export function useJobs() {
  const value = useContext(JobsContext);
  if (!value) throw new Error('useJobs must be used inside JobsProvider.');
  return value;
}

/** Why each job exists, in the words of the person who asked. */
function useJobReason() {
  const { requests } = usePreventive();
  const { inspections } = useDeterrent();
  return (task: Task) => (task.type === 'installation' ? requests.find((item) => item.id === task.sourceId)?.reason : inspections.find((item) => item.id === task.sourceId)?.reason) ?? null;
}

/** The mark of a job type: a filled hammer to install, an outlined clipboard to inspect. */
export function JobIcon({ type }: { type: Task['type'] }) {
  const Icon = type === 'installation' ? Hammer : ClipboardCheck;
  return (
    <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg border-2', type === 'installation' ? 'border-ring bg-primary text-primary-foreground' : 'border-ring bg-card text-link')}>
      <Icon className="size-5" />
    </span>
  );
}

const ROW = 'flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';
const WAITS = 'shrink-0 text-sm font-semibold text-status-warning';

/** One job. An open one goes straight to the page where it is done. */
function JobRow({ task, showPlace = false, currentId }: { task: Task; /** For a list that is not grouped by place. */ showPlace?: boolean; currentId?: string }) {
  const { today, waiting, blocked } = useJobs();
  const reason = useJobReason()(task);
  const kept = waiting.has(task.id);
  const stopped = blocked.has(task.id);
  const code = task.type === 'inspection' && <span className="font-mono">{task.code}</span>;
  const detail = showPlace ? placeParts(task.place).title : reason;
  return (
    <Link to={(!kept && !stopped && taskForm(task)) || FIELD_PATHS.task(task.id)} aria-current={task.id === currentId ? 'true' : undefined} className={cn(ROW, task.id === currentId && 'bg-muted')}>
      <JobIcon type={task.type} />
      <span className="min-w-0 flex-1">
        <span className="type-16 block font-semibold text-foreground">{TASK_ACTION[task.type]}</span>
        <span className="line-clamp-2 text-sm text-muted-foreground">
          {code}
          {code && detail && ', '}
          {detail}
        </span>
      </span>
      {kept ? (
        <span className={WAITS}>Waiting to send</span>
      ) : stopped ? (
        <span className={WAITS}>With Operator</span>
      ) : task.status === 'done' ? (
        <Check aria-label="Done" className="size-5 shrink-0 text-status-online" strokeWidth={2.5} />
      ) : (
        <DuePill task={task} today={today} />
      )}
    </Link>
  );
}

/** One place with everything to do there, how far it is, and the way to it. */
export function JobPlaceCard({ group, currentId, onClose }: { group: JobPlace; currentId?: string; /** Set on the map, where the card can be closed. */ onClose?: () => void }) {
  const heading = [group.metres !== null && awayText(group.metres), group.near?.replace('near cabinet', 'near')].filter(Boolean).join(', ');
  return (
    <section aria-label={group.title} className="overflow-hidden rounded-xl border border-border-strong bg-card shadow-xs">
      <div className="flex items-center gap-2 border-b border-border py-2 pl-4 pr-2">
        <div className="min-w-0 flex-1">
          <h2 className="type-18 truncate font-bold tracking-tight text-foreground">{group.title}</h2>
          {heading && <p className="truncate text-sm text-muted-foreground">{heading[0].toUpperCase() + heading.slice(1)}</p>}
        </div>
        {group.place && <DirectionsLink place={group.place} label="Go" name={`Directions to ${group.title}`} className="shrink-0 font-semibold" />}
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
            <X className="size-5" />
          </button>
        )}
      </div>
      <ul className={cn('divide-y divide-border', onClose && 'max-h-56 overflow-y-auto')}>
        {group.jobs.map((task) => (
          <li key={task.id}>
            <JobRow task={task} currentId={currentId} />
          </li>
        ))}
        {group.risk && fieldCan('map.view') && (
          <li>
            <Link to={FIELD_PATHS.area(group.risk.street)} className={cn(ROW, 'min-h-12 py-2 text-sm text-foreground')}>
              <Eye className="mx-2.5 size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
              <span className="min-w-0 flex-1">Animals are likely here. Look around while you work.</span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}

const CHIP = 'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

const NO_POSITION: Partial<Record<PositionState, string>> = {
  denied: 'Location is off, so the most late job comes first.',
  unavailable: 'Your location was not found, so the most late job comes first.',
};

/** What the list shows, in which order, and as a list or a map. A wide screen has both beside each other. */
export function JobsControls({ wide = false }: { wide?: boolean }) {
  const { open, filter, setFilter, sort, setSort, view, setView, positionState } = useJobs();
  const count = (type: Task['type']) => open.filter((task) => task.type === type).length;
  const filters: ReadonlyArray<{ value: JobFilter; label: string; count?: number }> = [
    { value: 'all', label: 'All', count: open.length },
    { value: 'installation', label: 'Install', count: count('installation') },
    { value: 'inspection', label: 'Inspect', count: count('inspection') },
    { value: 'done', label: 'Done' },
  ];
  const sortable = filter !== 'done' && (wide || view === 'list');
  return (
    <div className={cn('space-y-1 pb-2', wide ? 'px-3' : 'px-4 md:px-6')}>
      <div role="group" aria-label="Show jobs" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
        {filters.map((item) => (
          <button key={item.value} type="button" aria-pressed={filter === item.value} onClick={() => setFilter(item.value)} className={cn(CHIP, wide && 'px-3', filter === item.value ? 'border-foreground bg-foreground text-card' : 'border-border-strong bg-card text-foreground hover:bg-muted')}>
            {item.label}
            {item.count !== undefined && <span className="font-mono tabular-nums">{item.count}</span>}
          </button>
        ))}
      </div>
      {filter !== 'done' && (sortable || !wide) && (
        <div className="flex min-h-11 items-center justify-between gap-2">
          {sortable ? (
            <button type="button" onClick={() => setSort(sort === 'near' ? 'late' : 'near')} disabled={positionState === 'locating'} aria-label={sort === 'near' ? 'Sorted by nearest. Sort by most late' : 'Sorted by most late. Sort by nearest'} className="-ml-1 inline-flex h-11 items-center gap-1.5 rounded-md px-1 text-sm font-semibold text-foreground hover:text-link focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
              <ArrowUpDown className="size-4" />
              {positionState === 'locating' ? 'Finding you...' : sort === 'near' ? 'Nearest first' : 'Most late first'}
            </button>
          ) : (
            <span />
          )}
          {!wide && (
            <SegmentedRadio
              label="Show as"
              options={[
                { value: 'list', label: 'List' },
                { value: 'map', label: 'Map' },
              ]}
              value={view}
              onChange={setView}
              className="h-11 w-40 [&>button]:flex-1 [&>button]:text-sm"
            />
          )}
        </div>
      )}
      {sortable && NO_POSITION[positionState] && (
        <p role="status" className="text-sm text-status-warning">
          {NO_POSITION[positionState]}
        </p>
      )}
    </div>
  );
}

const HEADING = 'px-1 pb-2 pt-1 text-sm font-semibold text-foreground';
const CARD = 'divide-y divide-border overflow-hidden rounded-xl border border-border-strong bg-card shadow-xs';

/** The jobs by place, then what still needs a date and which streets are worth a look. */
export function JobsList({ currentId }: { currentId?: string }) {
  const { places, done, filter, open, started, risks } = useJobs();
  const toSchedule = useInspectionsToSchedule();
  const shown = filter === 'done' ? done.length : places.reduce((sum, group) => sum + group.jobs.length, 0);
  const status = <div className="sr-only" role="status" aria-live="polite">{`${shown} ${shown === 1 ? 'job' : 'jobs'}.`}</div>;
  if (filter === 'done')
    return (
      <>
        {status}
        {done.length ? (
          <ul className={CARD}>
            {done.map((task) => (
              <li key={task.id}>
                <JobRow task={task} showPlace currentId={currentId} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyNote icon={<CheckCircle2 className="size-6 text-muted-foreground" strokeWidth={1.5} />} title="Nothing done yet">
            Finished jobs of your team show here.
          </EmptyNote>
        )}
      </>
    );
  const near = new Set(places.map((group) => group.risk?.street));
  const others = filter === 'all' && fieldCan('map.view') ? risks.filter((item) => !near.has(item.street)) : [];
  const dates = filter !== 'installation' && fieldCan('inspection.schedule') ? toSchedule : [];
  return (
    <div className="@container space-y-4">
      {status}
      {started && started.id !== currentId && (
        <Link to={taskForm(started) ?? FIELD_PATHS.task(started.id)} className="flex min-h-16 items-center gap-3 rounded-xl border-2 border-ring bg-card px-4 py-2.5 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          <span className="min-w-0 flex-1">
            <span className="type-16 block font-bold text-link">Continue job</span>
            <span className="block truncate text-sm text-foreground">
              {TASK_ACTION[started.type]}, {placeParts(started.place).title}
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-link" />
        </Link>
      )}
      {!places.length && (
        <EmptyNote icon={<CheckCircle2 className="size-6 text-status-online" strokeWidth={1.5} />} title={open.length ? 'None of this type' : 'No open jobs'}>
          {open.length ? 'Choose All to see the other jobs of your team.' : 'New work shows here as soon as it is given to your team.'}
        </EmptyNote>
      )}
      <div className="grid items-start gap-3 @2xl:grid-cols-2">
        {places.map((group) => (
          <JobPlaceCard key={group.id} group={group} currentId={currentId} />
        ))}
      </div>
      {dates.length > 0 && (
        <section aria-label="Needs a date">
          <h2 className={HEADING}>Needs a date</h2>
          <ul className={CARD}>
            {dates.map(({ inspection, roller }) => (
              <li key={inspection.id}>
                <Link to={FIELD_PATHS.inspection(inspection.id)} className={ROW}>
                  <CalendarPlus className="mx-2 size-6 shrink-0 text-link" strokeWidth={1.5} />
                  <span className="min-w-0 flex-1">
                    <span className="type-16 block font-semibold text-foreground">Inspect roller</span>
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      <span className="font-mono">{roller.code}</span>, {placeParts(roller).title}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-link">Set date</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {others.length > 0 && (
        <section aria-label="Risk streets">
          <h2 className={HEADING}>Look here when you pass</h2>
          <ul className={CARD}>
            {others.map((area) => (
              <li key={area.street}>
                <Link to={FIELD_PATHS.area(area.street)} className={ROW}>
                  <Eye className="mx-2 size-6 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                  <span className="type-16 min-w-0 flex-1 truncate font-semibold text-foreground">{area.street}</span>
                  <AreaLevel kind={area.kind} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const NO_LINES: MapLine[] = [];
/** Keeps the pins clear of the buttons on top and the hint at the bottom. */
const ROOM = { top: 120, right: 60, bottom: 80, left: 40 };
const FLOAT = 'h-11 items-center gap-1.5 rounded-lg border border-border-strong bg-card px-3 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

/** The same jobs on a map: one pin per place with its number of jobs, and the card of the chosen one. */
export function JobsMap() {
  const { places, position, positionState, locate } = useJobs();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = places.find((group) => group.id === chosenId) ?? null;
  const wide = useWideField();
  // On a narrow map the card covers the lower half, so the chosen place moves above it.
  const focus = chosen?.place && !wide ? { ...chosen.place, zoom: 16, offsetY: -130 } : null;
  const pin = readImageryToken('--primary');
  const me = readImageryToken('--status-online');
  const points = useMemo<MapPoint[]>(
    () => places.flatMap((group) => (group.place ? [{ id: group.id, ...group.place, colour: pin, radius: 18, label: String(group.jobs.length), name: `${group.title}, ${group.jobs.length} ${group.jobs.length === 1 ? 'job' : 'jobs'}` }] : [])),
    [places, pin],
  );
  const marker = useMemo(() => (position ? { ...position, colour: me } : null), [position, me]);
  const trouble = positionState === 'denied' ? 'Location is turned off for this app.' : positionState === 'unavailable' ? 'Your location was not found.' : null;
  return (
    <div className="relative min-h-0 flex-1">
      <LineMap label="Jobs on the map" lines={NO_LINES} fitKey={`${points.map((point) => point.id).join()}:${focus ? chosenId : ''}`} focus={focus} fitPadding={ROOM} marker={marker} points={points} selectedPointId={chosenId} onSelectPoint={setChosenId} className="h-full rounded-none border-0" />
      <div className="absolute left-3 top-3 z-10 flex flex-col items-start gap-2">
        <button type="button" onClick={locate} disabled={positionState === 'locating'} className={cn(FLOAT, 'inline-flex')}>
          <LocateFixed className="size-4" />
          {positionState === 'locating' ? 'Finding you...' : 'Where am I?'}
        </button>
        {trouble && (
          <p role="status" className="rounded-lg border border-status-warning-border bg-card px-3 py-2 text-sm text-status-warning">
            {trouble}
          </p>
        )}
        {fieldCan('map.view') && (
          <Link to={FIELD_PATHS.map} className={cn(FLOAT, 'inline-flex')}>
            <Layers className="size-4" />
            Rollers and more
          </Link>
        )}
      </div>
      {chosen ? (
        <div className="absolute inset-x-3 bottom-3 z-10 md:left-4 md:right-auto md:w-96">
          <JobPlaceCard group={chosen} onClose={() => setChosenId(null)} />
        </div>
      ) : (
        <p className="absolute bottom-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground">{places.length ? 'Tap a place to see its jobs' : 'No open jobs'}</p>
      )}
    </div>
  );
}

/** Why the job exists and where, on top of the page where it is done. Opens the details. */
export function WhyRow({ task }: { task: Task }) {
  const photo = useJobPhoto(task);
  const reason = useJobReason()(task);
  const { title, near } = placeParts(task.place);
  return (
    <Link to={FIELD_PATHS.task(task.id)} className="-mx-4 flex min-h-20 items-center gap-3 border-b border-border-strong bg-card pr-4 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:-mx-6 md:pr-6">
      {photo ? <img src={photo.src} alt="" className="size-20 shrink-0 object-cover" /> : <span className="pl-4 md:pl-6"><JobIcon type={task.type} /></span>}
      <span className="min-w-0 flex-1 py-2">
        <span className="type-16 line-clamp-2 font-semibold text-foreground">
          {task.type === 'inspection' && (
            <>
              <span className="font-mono">{task.code}</span>
              {reason && ', '}
            </>
          )}
          {reason}
        </span>
        <span className="block truncate text-sm text-muted-foreground">{[title, near].filter(Boolean).join(', ')}</span>
      </span>
      <span className="flex shrink-0 items-center text-sm font-semibold text-link">
        Details
        <ChevronRight className="size-4" />
      </span>
    </Link>
  );
}

/** The end of a job: what was saved, whether Falcon has it, and the nearest job from here. */
export function JobDone({ title, at, queued, photos, from, children }: { title: string; at: string; queued: boolean; photos: ReadonlyArray<{ src: string; label: string }>; /** Where the finished job was. */ from: Point | null; children?: ReactNode }) {
  const { open, blocked, today } = useJobs();
  const reasonOf = useJobReason();
  const [group] = groupJobs(open.filter((task) => !blocked.has(task.id)), { from, sort: 'near' });
  const next = group?.jobs[0];
  return (
    <div className="flex flex-1 flex-col animate-in fade-in duration-200">
      <div role="status" className="flex items-center gap-4 py-6">
        <span className={cn('flex size-14 shrink-0 items-center justify-center rounded-full border-2 bg-card', queued ? 'border-status-warning text-status-warning' : 'border-status-online text-status-online')}>
          {queued ? <CloudOff className="size-6" /> : <Check className="size-7" strokeWidth={2.5} />}
        </span>
        <div className="min-w-0">
          <h2 className="type-28 font-bold leading-tight tracking-tight text-foreground">{title}</h2>
          <p className="type-16 text-foreground">{queued ? 'Saved on this device. It sends by itself when there is signal.' : `Received by Falcon at ${clockTime(at)}`}</p>
        </div>
      </div>
      {photos.length > 0 && (
        <div className={cn('-mx-4 grid gap-1 md:-mx-6', photos.length > 1 && 'grid-cols-2')}>
          {photos.map((photo) => (
            <div key={photo.label} className="relative h-52 bg-muted md:h-80">
              <img src={photo.src} alt={photo.label} className="absolute inset-0 size-full object-cover" />
              <span className="absolute bottom-3 left-3 rounded-lg bg-card px-2.5 py-1.5 text-sm font-semibold text-foreground">{photo.label}</span>
            </div>
          ))}
        </div>
      )}
      {children && <div className="type-16 space-y-2 py-4 text-foreground">{children}</div>}
      {next && (
        <section aria-label="Nearest job" className="border-t border-border-strong py-4">
          <p className="text-sm text-muted-foreground">{group.metres !== null && group.metres < 100 ? 'Also at this place' : 'Nearest job from here'}</p>
          <div className="mt-2 flex items-center gap-3">
            <JobIcon type={next.type} />
            <div className="min-w-0 flex-1">
              <p className="type-18 font-bold text-foreground">{TASK_ACTION[next.type]}</p>
              <p className="line-clamp-2 text-sm text-muted-foreground">{[group.title, reasonOf(next)].filter(Boolean).join(', ')}</p>
            </div>
            <DuePill task={next} today={today} />
          </div>
        </section>
      )}
      <ActionBar>
        {next ? (
          <>
            <SecondaryLink to={FIELD_PATHS.home}>All jobs</SecondaryLink>
            <PrimaryLink to={taskForm(next) ?? FIELD_PATHS.task(next.id)}>Open this job</PrimaryLink>
          </>
        ) : (
          <PrimaryLink to={FIELD_PATHS.home}>Back to Jobs</PrimaryLink>
        )}
      </ActionBar>
    </div>
  );
}
