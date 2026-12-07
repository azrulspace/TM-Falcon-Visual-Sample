import { cn } from '@/lib/utils';
import type { RequestStage, WorkflowStage } from './types';

const TONE: Record<RequestStage | WorkflowStage, string> = {
  Requested: 'bg-status-info-tint text-status-info border-status-info-border',
  Approved: 'bg-status-info-tint text-status-info border-status-info-border',
  Scheduled: 'bg-status-warning-tint text-status-warning border-status-warning-border',
  Recorded: 'bg-status-warning-tint text-status-warning border-status-warning-border',
  Completed: 'bg-status-online-tint text-status-online border-status-online-border',
  Rejected: 'bg-status-offline-tint text-status-offline border-status-offline-border',
  'To do': 'bg-muted text-foreground border-border',
  'In progress': 'bg-status-info-tint text-status-info border-status-info-border',
  Done: 'bg-status-online-tint text-status-online border-status-online-border',
};

/** Stage pill of an installation request or a workflow item. Text always names the stage. */
export function StageBadge({ stage, className }: { stage: RequestStage | WorkflowStage; className?: string }) {
  return <span className={cn('inline-flex h-6 items-center rounded-[6px] border px-2 text-xs font-medium', TONE[stage], className)}>{stage}</span>;
}
