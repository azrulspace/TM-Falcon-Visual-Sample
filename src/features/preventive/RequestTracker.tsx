import { Check, X } from 'lucide-react';
import { formatEventDate } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { PREVENTIVE_CFG, STEP_ACTORS } from './config';
import { stepIndex } from './rules';
import type { InstallationRequest } from './types';

/** Who and when for each step of a request. */
function stepMeta(request: InstallationRequest, step: string): string | null {
  const when = (at?: string) => (at ? `${formatEventDate(at)} MYT` : '');
  if (step === 'Requested') return `${request.requestedBy}, ${when(request.requestedAt)}`;
  if (step === 'Approved' && request.approvedBy) return `${request.approvedBy}, ${when(request.approvedAt)}`;
  if (step === 'Scheduled' && request.scheduledFor) return `For ${formatEventDate(`${request.scheduledFor}T09:00:00+08:00`).split(',').slice(0, 2).join(',')}, by ${request.scheduledBy}`;
  if (step === 'Recorded' && request.record) return `${request.record.recordedBy}, ${when(request.record.recordedAt)}`;
  if (step === 'Completed' && request.completedBy) return `${request.completedBy}, ${when(request.completedAt)}`;
  return null;
}

/**
 * The agreed installation flow as a vertical tracker: field team requests, operator approves,
 * operator arranges the date, admin inserts the installation record, installation complete.
 */
export function RequestTracker({ request }: { request: InstallationRequest }) {
  const current = stepIndex(request.stage);
  const rejected = request.stage === 'Rejected';
  return (
    <ol className="flex flex-col" aria-label="Installation steps">
      {PREVENTIVE_CFG.requestSteps.map((step, index) => {
        const done = !rejected && (index < current || request.stage === 'Completed');
        const active = !rejected && index === current && request.stage !== 'Completed';
        const stoppedHere = rejected && index === 1;
        const meta = stepMeta(request, step);
        return (
          <li key={step} className="relative flex gap-3 pb-4 last:pb-0">
            {index < PREVENTIVE_CFG.requestSteps.length - 1 && <span aria-hidden="true" className={cn('absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-px', done ? 'bg-primary' : 'bg-border')} />}
            <span
              className={cn(
                'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold',
                done && 'border-primary bg-primary text-primary-foreground',
                active && 'border-primary bg-card text-primary',
                stoppedHere && 'border-status-offline-border bg-status-offline-tint text-status-offline',
                !done && !active && !stoppedHere && 'border-border bg-card text-muted-foreground',
              )}
            >
              {done ? <Check className="size-3.5" /> : stoppedHere ? <X className="size-3.5" /> : index + 1}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn('text-xs', active || done ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{stoppedHere ? 'Rejected' : STEP_ACTORS[step]}</p>
              {stoppedHere && request.rejectReason && <p className="text-xs text-muted-foreground">Reason: {request.rejectReason}</p>}
              {!stoppedHere && meta && <p className="text-xs text-muted-foreground">{meta}</p>}
              {active && <p className="text-xs text-primary">Current step</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
