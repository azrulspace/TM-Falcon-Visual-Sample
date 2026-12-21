import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ClipboardCheck, Hammer, ScanEye, Settings2, Sparkles } from 'lucide-react';
import { PanelHeader } from '@/components/overview/panels/PanelHeader';
import { requestPath, SCHEDULE_PATH } from '@/features/preventive/paths';
import { cn } from '@/lib/utils';
import { useAiInsights, useFieldSettings, useSession, useTasks } from './hooks';
import { fieldActivity } from './rules';
import { canEditFieldSettings } from './settings';
import { AiSourcesDialog } from './SettingsDialogs';
import type { Task } from './types';

const ICON = { installation: Hammer, inspection: ClipboardCheck, verify_event: ScanEye } as const;
const ROWS = 5;
const KIND_LABEL = { high_risk_zone: 'High risk zone', priority_site: 'Priority site' } as const;

const taskTarget = (task: Task) => (task.type === 'installation' ? requestPath(task.sourceId) : task.type === 'verify_event' ? `/events/${task.sourceId}` : '/threats/animal/deterrent');

/**
 * Overview panel of the field teams: tasks running, scheduled and done, read from the same records
 * the field app writes, and the AI assist streets of the forecast.
 */
export function FieldActivityPanel({ onClose }: { onClose: () => void }) {
  const tasks = useTasks(null);
  const insights = useAiInsights();
  const { role } = useSession();
  const { aiSources } = useFieldSettings();
  const [editing, setEditing] = useState(false);
  const sourceCount = 1 + Number(aiSources.eventDensity) + Number(aiSources.openRequests);
  const { running, scheduled, done } = fieldActivity(tasks);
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
              <Sparkles className="size-3.5" strokeWidth={1.5} />
              AI assist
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
                <span className="shrink-0 text-muted-foreground">{KIND_LABEL[insight.kind]}</span>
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
