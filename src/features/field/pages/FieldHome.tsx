import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ClipboardList, Plus, Send, Sparkles } from 'lucide-react';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { todayMyt } from '@/features/preventive/rules';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { useAiInsights, useSession, useTasks } from '../hooks';
import { FieldCard, TaskRow } from '../parts';
import { FieldGreeting } from '../FieldGreeting';
import { SiteSummaryCard } from '../SiteSummaryCard';
import { FIELD_PATHS } from '../paths';
import { todayTasks } from '../rules';
import type { AiInsight } from '../types';

const KIND = {
  high_risk_zone: {
    label: 'High risk zone',
    tone: 'border-severity-high bg-severity-high-tint text-severity-high',
    action: 'Create event',
  },
  priority_site: {
    label: 'Priority site',
    tone: 'border-status-info-border bg-status-info-tint text-status-info',
    action: 'Request roller',
  },
} as const;

function insightLink(insight: AiInsight) {
  const street = encodeURIComponent(insight.street);
  return insight.kind === 'high_risk_zone' ? `${FIELD_PATHS.create}?street=${street}` : `${FIELD_PATHS.newRequest}?source=ai_priority_site&street=${street}`;
}

/** One AI assist card: the street, its chance from the forecast, why, and the next step. */
function InsightCard({ insight }: { insight: AiInsight }) {
  const kind = KIND[insight.kind];
  return (
    <li className="space-y-2 rounded-lg border border-border bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <span className={cn('inline-flex h-6 items-center rounded-[6px] border px-2 text-xs font-medium', kind.tone)}>{kind.label}</span>
        <span className="text-xs text-muted-foreground">
          1 year chance <span className="font-mono font-semibold tabular-nums text-foreground">{insight.chanceYearPct}%</span>
        </span>
      </div>
      <p className="text-sm font-semibold text-foreground">{insight.street}</p>
      <p className="text-xs text-muted-foreground">{insight.reason}</p>
      <Link
        to={insightLink(insight)}
        className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-card text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
      >
        {kind.action}
        <ChevronRight className="size-4" />
      </Link>
    </li>
  );
}

/** Field Team home: two quick actions, the AI assist cards and the tasks of today. */
export default function FieldHome() {
  const { team } = useSession();
  const insights = useAiInsights();
  const tasks = useTasks(team);
  const { cables } = useAssetsSnapshot();
  const today = todayMyt(getServerNow());
  const todays = useMemo(() => todayTasks(tasks, today), [tasks, today]);
  const spanLabel = (id: string | null) => (id ? (cables.find((cable) => cable.id === id)?.spanLabel ?? null) : null);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <FieldGreeting />
      {/* Phone: one column. Tablet: actions and AI assist on the left, the day's work on the right. */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Link
              to={FIELD_PATHS.create}
              className="flex min-h-24 flex-col justify-between gap-2 rounded-xl bg-primary p-3 text-primary-foreground shadow-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="size-5" strokeWidth={2} />
              <span className="text-sm font-semibold">Create event</span>
            </Link>
            <Link
              to={FIELD_PATHS.newRequest}
              className="flex min-h-24 flex-col justify-between gap-2 rounded-xl border border-border bg-card p-3 text-foreground shadow-xs hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
            >
              <Send className="size-5" strokeWidth={1.5} />
              <span className="text-sm font-semibold">Request roller</span>
            </Link>
          </div>

          <FieldCard title="AI assist" icon={<Sparkles className="size-4 text-foreground" strokeWidth={1.5} />}>
            <p className="mb-3 text-xs text-muted-foreground">From the Top 10 streets of the Animal and rodent forecast. A chance above 40% is marked high risk zone.</p>
            <ul className="space-y-2.5">
              {insights.map((insight) => (
                <InsightCard key={insight.street} insight={insight} />
              ))}
            </ul>
          </FieldCard>
        </div>

        <div className="space-y-4">
          <FieldCard
            title="Tasks today"
            icon={<ClipboardList className="size-4 text-foreground" strokeWidth={1.5} />}
            action={
              <Link
                to={FIELD_PATHS.tasks}
                className="flex h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
              >
                All tasks
                <ChevronRight className="size-3.5" />
              </Link>
            }
          >
            {todays.length ? (
              <div className="-mx-4 -mb-4 divide-y divide-border border-t border-border">
                {todays.map((task) => (
                  <TaskRow key={task.id} task={task} spanLabel={spanLabel(task.spanId)} />
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No tasks for today.</p>
            )}
          </FieldCard>

          <SiteSummaryCard />
        </div>
      </div>
    </div>
  );
}
