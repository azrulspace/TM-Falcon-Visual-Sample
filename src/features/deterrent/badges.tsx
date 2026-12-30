import { cn } from '@/lib/utils';
import { OBSERVATION_LABELS } from './config';
import { RESULT_LABELS, type ImpactResult } from './impact';
import type { InspectionStatus, ObservationStatus, RollerCondition } from './types';

const PILL = 'inline-flex h-6 items-center whitespace-nowrap rounded-[6px] border px-2 text-xs font-medium';

const GOOD = 'border-status-online-border bg-status-online-tint text-status-online';
const WARNING = 'border-status-warning-border bg-status-warning-tint text-status-warning';
const BAD = 'border-status-offline-border bg-status-offline-tint text-status-offline';
const INFO = 'border-status-info-border bg-status-info-tint text-status-info';

const CONDITION: Record<RollerCondition, string> = { Good: GOOD, 'Under repair': WARNING, Broken: BAD };
const INSPECTION: Record<InspectionStatus, string> = { Requested: INFO, Confirmed: INFO, Returned: WARNING, Rejected: BAD, Completed: GOOD };
const OBSERVATION: Record<ObservationStatus, string> = { under_observation: INFO, successful: GOOD, unsuccessful: BAD };

/** Latest inspected condition of a roller; null means nobody has inspected it yet. */
export function ConditionBadge({ condition }: { condition: RollerCondition | null }) {
  if (!condition) return <span className="text-muted-foreground">Not inspected</span>;
  return <span className={cn(PILL, CONDITION[condition])}>{condition}</span>;
}

/** Where an inspection is, from requested to completed. Confirmed reads as Scheduled, the word of the button that sets it. */
export function InspectionStatusBadge({ status }: { status: InspectionStatus }) {
  return <span className={cn(PILL, INSPECTION[status])}>{status === 'Confirmed' ? 'Scheduled' : status}</span>;
}

/** Whether the protection works, as the last observer recorded it. */
export function ObservationBadge({ status }: { status: ObservationStatus | null }) {
  if (!status) return <span className="text-muted-foreground">No result yet</span>;
  return <span className={cn(PILL, OBSERVATION[status])}>{OBSERVATION_LABELS[status]}</span>;
}

const RESULT: Record<ImpactResult, string> = { working: GOOD, partly: WARNING, not_working: BAD, waiting: INFO, no_before: 'border-border bg-muted text-muted-foreground' };

/** What the checks before and after an installation say about it. */
export function ImpactBadge({ result }: { result: ImpactResult }) {
  return <span className={cn(PILL, RESULT[result])}>{RESULT_LABELS[result]}</span>;
}

/** Marks values that no person recorded. */
export function SampleBadge() {
  return <span className={cn(PILL, 'border-dashed border-border-strong text-muted-foreground')}>Sample</span>;
}
