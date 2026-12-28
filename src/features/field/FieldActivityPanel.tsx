import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, CircleAlert, ClipboardCheck, Hammer, ScanEye, Settings2, TriangleAlert } from 'lucide-react';
import { RelativeTime } from '@/components/common/RelativeTime';
import { Button } from '@/components/ui/button';
import { PanelHeader } from '@/components/overview/panels/PanelHeader';
import { useToast } from '@/contexts/ToastContext';
import { deterrentApi, useDeterrent } from '@/features/deterrent/store';
import { requestPath, SCHEDULE_PATH } from '@/features/preventive/paths';
import { todayMyt } from '@/features/preventive/rules';
import { preventiveApi, usePreventive } from '@/features/preventive/store';
import { canThreat } from '@/features/threats/rules';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { openBlocked, type BlockedJob } from './blocked';
import { blockedStore } from './blockedStore';
import { AREA_LEVEL_LABEL } from './config';
import { useAiInsights, useBlockedJobs, useFieldSettings, useSession, useTasks } from './hooks';
import { fieldActivity } from './rules';
import { canEditFieldSettings } from './settings';
import { AiSourcesDialog } from './SettingsDialogs';
import type { Task } from './types';

const ICON = { installation: Hammer, inspection: ClipboardCheck, verify_event: ScanEye } as const;
const ROWS = 5;

const taskTarget = (task: Task) => (task.type === 'installation' ? requestPath(task.sourceId) : task.type === 'verify_event' ? `/events/${task.sourceId}` : '/threats/animal/deterrent');

/** One job a team could not do: why, and the new date that answers it. */
function BlockedCard({ job, task }: { job: BlockedJob; task: Task }) {
  const { role } = useSession();
  const { addToast } = useToast();
  const today = todayMyt(getServerNow());
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const allowed = canThreat(role, 'animal', task.type === 'installation' ? 'preventive.approve' : 'deterrent.schedule');
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      if (task.type === 'installation') await preventiveApi.rescheduleRequest(task.sourceId, date);
      else await deterrentApi.rescheduleInspection(task.sourceId, date);
      blockedStore.close(job.taskId, date);
      addToast('success', `New date saved for ${task.code}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The date was not saved. Try again.');
      setSaving(false);
    }
  };
  return (
    <li className="space-y-2 px-2.5 py-2.5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-foreground">{job.reason}</p>
          <Link to={taskTarget(task)} className="text-link hover:text-link-hover">
            {task.title}
          </Link>
          {job.note && <p className="text-foreground">{job.note}</p>}
          <p className="text-muted-foreground">
            {[task.assigneeTeam, job.by].filter(Boolean).join(', ')}, <RelativeTime date={job.at} />
          </p>
        </div>
        {job.photo && <img src={job.photo} alt="Why the job could not be done" className="size-14 shrink-0 rounded-md object-cover" />}
      </div>
      {allowed && (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="min-w-0 flex-1 font-semibold text-foreground">
            New date
            <input type="date" required min={today} value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-normal text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary" />
          </label>
          <Button type="submit" size="sm" disabled={!date || saving} className="h-8 px-3 text-xs">
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

/**
 * Overview panel of the field teams: tasks running, scheduled and done, read from the same records
 * the field app writes, and the AI risk areas the teams are asked to check.
 */
export function FieldActivityPanel({ onClose }: { onClose: () => void }) {
  const tasks = useTasks(null);
  const insights = useAiInsights();
  const { role } = useSession();
  const { aiSources } = useFieldSettings();
  const [editing, setEditing] = useState(false);
  const sourceCount = 1 + Number(aiSources.eventDensity) + Number(aiSources.openRequests);
  const { running, scheduled, done } = fieldActivity(tasks);
  // Keeps the role in use on the writes of this panel.
  usePreventive();
  useDeterrent();
  const stopped = [...openBlocked(useBlockedJobs()).values()].flatMap((job) => {
    const task = tasks.find((item) => item.id === job.taskId && item.status !== 'done');
    return task ? [{ job, task }] : [];
  });
  const open = [...running, ...scheduled].slice(0, ROWS);
  const cells = [
    { label: 'Running', value: running.length, tone: 'text-status-info' },
    { label: 'Scheduled', value: scheduled.length, tone: 'text-foreground' },
    { label: 'Done', value: done.length, tone: 'text-status-online' },
  ];

  return (
    <div className="flex min-h-0 flex-col">
      <PanelHeader title="Field activity" badge={String(running.length)} badgeClass="bg-primary text-primary-foreground" onClose={onClose} />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto border-t border-border p-3.5 text-xs">
        <dl className="grid grid-cols-3 gap-2">
          {cells.map((cell) => (
            <div key={cell.label} className="rounded-lg bg-muted px-2.5 py-2">
              <dt className="text-muted-foreground">{cell.label}</dt>
              <dd className={cn('text-2xl font-bold tabular-nums', cell.tone)}>{cell.value}</dd>
            </div>
          ))}
        </dl>
        {stopped.length > 0 && (
          <section aria-label="Could not be done" className="space-y-2">
            <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
              <CircleAlert className="size-3.5 text-status-warning" strokeWidth={1.5} />
              {`Could not be done (${stopped.length})`}
            </h3>
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-status-warning-border">
              {stopped.map(({ job, task }) => (
                <BlockedCard key={job.id} job={job} task={task} />
              ))}
            </ul>
          </section>
        )}
        {open.length > 0 ? (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            {open.map((task) => {
              const Icon = ICON[task.type];
              return (
                <li key={task.id}>
                  <Link to={taskTarget(task)} className="flex items-center gap-2 px-2.5 py-2 hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary">
                    <Icon className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                    <span className="min-w-0 flex-1 truncate text-foreground">{task.title}</span>
                    <span className="shrink-0 font-mono tabular-nums text-muted-foreground">{task.dueDate}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground">No field task is running or scheduled.</p>
        )}
        <Link to={SCHEDULE_PATH} className="inline-flex items-center gap-1 font-medium text-link hover:text-link-hover">
          Open schedule
          <ChevronRight className="size-3.5" />
        </Link>
        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
              <TriangleAlert className="size-3.5" strokeWidth={1.5} />
              AI risk areas
            </h3>
            {canEditFieldSettings(role) && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 font-medium text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
              >
                <Settings2 className="size-3.5" strokeWidth={1.5} />
                {`Sources (${sourceCount})`}
              </button>
            )}
          </div>
          <ul className="space-y-1.5">
            {insights.map((insight) => (
              <li key={insight.street} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-foreground">{insight.street}</span>
                <span className="shrink-0 text-muted-foreground">{AREA_LEVEL_LABEL[insight.kind]}</span>
                <span className="w-9 shrink-0 text-right font-mono font-semibold tabular-nums text-foreground">{`${insight.chanceYearPct}%`}</span>
              </li>
            ))}
          </ul>
          <Link to="/predictive/animal" className="inline-flex items-center gap-1 font-medium text-link hover:text-link-hover">
            Open Predictive
            <ChevronRight className="size-3.5" />
          </Link>
        </div>
        <AiSourcesDialog open={editing} onOpenChange={setEditing} />
      </div>
    </div>
  );
}
