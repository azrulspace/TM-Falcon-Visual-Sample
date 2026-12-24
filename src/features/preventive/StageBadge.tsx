import { Clock3, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { dueState } from './rules';
import type { RequestStage, WorkflowStage } from './types';

const TONE: Record<RequestStage | WorkflowStage, string> = {
  Requested: 'bg-status-info-tint text-status-info border-status-info-border',
  Approved: 'bg-status-info-tint text-status-info border-status-info-border',
  Completed: 'bg-status-online-tint text-status-online border-status-online-border',
  Rejected: 'bg-status-offline-tint text-status-offline border-status-offline-border',
  'To do': 'bg-muted text-foreground border-border',
  'In progress': 'bg-status-info-tint text-status-info border-status-info-border',
  Done: 'bg-status-online-tint text-status-online border-status-online-border',
};

/** Stage pill of a protection request or a workflow item. Text always names the stage. */
export function StageBadge({ stage, className }: { stage: RequestStage | WorkflowStage; className?: string }) {
  return <span className={cn('inline-flex h-6 items-center rounded-[6px] border px-2 text-xs font-medium', TONE[stage], className)}>{stage}</span>;
}

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

/** How an installation date stands against today. Late work is named, so nobody has to compare dates. */
export function DueBadge({ plannedFor, today }: { plannedFor: string; today: string }) {
  const due = dueState(plannedFor, today);
  const Icon = due.state === 'overdue' ? TriangleAlert : Clock3;
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-[6px] border px-2 text-xs font-medium',
        due.state === 'overdue' ? 'border-status-offline-border bg-status-offline-tint text-status-offline' : due.state === 'today' ? 'border-status-warning-border bg-status-warning-tint text-status-warning' : 'border-border bg-muted text-foreground',
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      {due.state === 'overdue' ? `${days(due.days)} late` : due.state === 'today' ? 'Today' : `In ${days(due.days)}`}
    </span>
  );
}
