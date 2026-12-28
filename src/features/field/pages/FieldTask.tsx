import { useMemo } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { RelativeTime } from '@/components/common/RelativeTime';
import { PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { useCategories } from '@/features/assets/hooks';
import { readImageryCategoryColour } from '@/features/assets/palette';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import { todayMyt } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import { calendarDate } from '@/features/threats/calendarDate';
import { getServerNow } from '@/lib/dateTime';
import { fieldCan } from '../access';
import { useFieldActions } from '../actions';
import { openBlocked } from '../blocked';
import { useBlockedJobs, useFieldInspections, useFieldSiteId, useSession, useTasks } from '../hooks';
import { checkParts } from '../jobList';
import { PlaceMap, useJobPhoto } from '../media';
import { ActionBar, DuePill, ListRow, PrimaryLink, QueuedNotice, RowList, TASK_ACTION, useNearCables } from '../parts';
import { FIELD_PATHS, taskForm } from '../paths';
import { placeParts } from '../place';
import { waitingTaskIds } from '../rules';
import type { Task } from '../types';
import { emptyInstall, type InspectDraft, type InstallDraft, useDraft } from '../useDraft';

const H = 'text-sm font-semibold text-foreground';

/** The page of one job on arrival: find the exact spot, know why, and begin with one button. */
function Arrive({ task }: { task: Task }) {
  const { requests } = usePreventive();
  const { inspections } = useDeterrent();
  const rollers = useRollers();
  const stopped = openBlocked(useBlockedJobs()).get(task.id);
  const { pending } = useFieldActions();
  const saved = useFieldInspections().records.find((item) => item.taskId === task.id);
  const photo = useJobPhoto(task);
  const { started } = useDraft<InstallDraft | InspectDraft>(`job:${task.id}`, emptyInstall);
  const siteId = useFieldSiteId();
  const { near, nearest } = useNearCables(siteId, task.place);
  const paint = readImageryCategoryColour(useCategories().getCategory(PROTECTION_CABLE_CODE)?.colour);
  const cable = near.find((item) => item.cable.id === task.spanId) ?? nearest;
  const lines = useMemo(() => (cable ? [{ id: cable.cable.id, points: cable.line, colour: paint, width: 6 }] : []), [cable, paint]);

  const today = todayMyt(getServerNow());
  const install = task.type === 'installation';
  const request = install ? requests.find((item) => item.id === task.sourceId) : undefined;
  const inspection = install ? undefined : inspections.find((item) => item.id === task.sourceId);
  const roller = rollers.find((row) => row.key === inspection?.rollerKey);
  const asked = request ?? inspection;
  const waits = waitingTaskIds(pending).has(task.id);
  const form = waits ? null : taskForm(task);
  const { near: nearCabinet } = placeParts(task.place);
  const issues = saved?.items.filter((item) => item.result === 'issue').length ?? 0;
  const results = [
    ...(request?.record ? [...(request.record.photosBefore ?? []).map((src) => ({ src, label: 'Before' })), ...(request.record.photosAfter ?? []).map((src) => ({ src, label: 'After' }))] : []),
    ...(saved?.items ?? []).flatMap((item) => (item.photo ? [{ src: item.photo, label: checkParts(item.label).name }] : [])),
  ];

  return (
    <div className="flex flex-1 flex-col animate-in fade-in duration-200">
      {task.place && (
        <div className="-mx-4 h-60 shrink-0 md:-mx-6 md:h-96">
          <PlaceMap place={task.place} lines={lines} className="h-full" />
        </div>
      )}
      <div className="flex-1 space-y-5 py-4 lg:grid lg:grid-cols-2 lg:gap-8 lg:space-y-0 lg:py-6">
        <div className="space-y-3">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="type-24 font-bold tracking-tight text-foreground">{install ? TASK_ACTION.installation : <>{TASK_ACTION.inspection} <span className="font-mono">{task.code}</span></>}</h2>
              <DuePill task={task} today={today} />
            </div>
            {nearCabinet && <p className="type-16 text-foreground">{nearCabinet.replace(/^n/, 'N')}</p>}
          </div>
          {asked && (
            <blockquote className="type-16 border-l-2 border-border-strong pl-3 text-foreground">
              {asked.reason}
              <footer className="mt-1 text-sm text-muted-foreground">
                {asked.requestedBy}, {calendarDate(asked.requestedAt.slice(0, 10))}
              </footer>
            </blockquote>
          )}
          {waits && <QueuedNotice what="This job" />}
          {stopped && (
            <div className="rounded-lg border border-status-warning-border bg-status-warning-tint px-3 py-2.5 text-sm text-foreground">
              <p className="font-semibold">With Operator: {stopped.reason}</p>
              {stopped.note && <p>{stopped.note}</p>}
              <p className="text-muted-foreground">
                {stopped.by}, <RelativeTime date={stopped.at} showTooltip={false} />
              </p>
            </div>
          )}
          {request && fieldCan('events.view') && (
            <Link to={FIELD_PATHS.event(request.event.id)} className="flex min-h-20 items-center gap-3 overflow-hidden rounded-xl border border-border-strong bg-card pr-3 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
              {photo && <img src={photo.src} alt="" className="h-20 w-28 shrink-0 object-cover" />}
              <span className="min-w-0 flex-1 py-2 pl-1">
                <span className="block text-sm font-semibold text-foreground">What was seen</span>
                <span className="block text-sm text-muted-foreground">{photo?.caption ?? request.event.type}</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          )}
        </div>
        <div className="space-y-5">
          {task.status === 'done' && (
            <section className="space-y-2">
              <h3 className={H}>What was recorded</h3>
              <p className="type-16 text-foreground">
                {request?.record ? (
                  <>
                    {`${request.record.rollerCount ?? 1} ${(request.record.rollerCount ?? 1) === 1 ? 'roller' : 'rollers'}: `}
                    <span className="font-mono">{(request.record.rollerCodes ?? [request.record.rollerCode]).join(', ')}</span>
                  </>
                ) : issues ? (
                  `${issues} of ${saved!.items.length} checks have an issue.`
                ) : (
                  'Every check is OK.'
                )}
              </p>
              {results.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {results.map((item, index) => (
                    <figure key={index} className="space-y-1">
                      <img src={item.src} alt={item.label} className="h-32 w-full rounded-lg object-cover" />
                      <figcaption className="text-sm text-muted-foreground">{item.label}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>
          )}
          <RowList label="Related">
            {request && <ListRow to={FIELD_PATHS.request(request.id)} title="Request" detail={<span className="font-mono">{request.id}</span>} />}
            {inspection && <ListRow to={FIELD_PATHS.inspection(inspection.id)} title="Request" detail={<span className="font-mono">{inspection.id}</span>} />}
            {cable && <ListRow to={FIELD_PATHS.span(cable.cable.id)} title={roller ? 'Cable and its rollers' : 'Cable'} detail={<span className="font-mono">{cable.cable.spanLabel ?? cable.cable.code}</span>} />}
          </RowList>
        </div>
      </div>
      {form && (
        <ActionBar>
          <PrimaryLink to={form}>{started ? 'Continue job' : stopped ? 'Do the job now' : 'Start job'}</PrimaryLink>
        </ActionBar>
      )}
    </div>
  );
}

export default function FieldTask() {
  const { taskId } = useParams();
  const { team } = useSession();
  const task = useTasks(team).find((item) => item.id === taskId);
  return task ? <Arrive key={task.id} task={task} /> : <Navigate to={FIELD_PATHS.home} replace />;
}
