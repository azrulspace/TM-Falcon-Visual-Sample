import type { ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { BENTO_PANEL, BENTO_SHELL } from '@/components/common/Bento';
import { calendarDate } from '@/features/threats/calendarDate';
import { cn } from '@/lib/utils';
import type { InstallationRequest } from './types';

/**
 * Where a request is, from the request to the effectiveness check, and the one thing to do next.
 * `action` is the button of that next step, or the reason nobody here can take it.
 */
export function RequestProgress({ request, next, action }: { request: InstallationRequest; next: string; action?: ReactNode }) {
  const rejected = request.stage === 'Rejected';
  const done = rejected ? 1 : request.stage === 'Requested' ? 1 : request.stage === 'Approved' ? 2 : 3;
  const steps = [
    { label: 'Requested', detail: `by ${request.requestedBy}` },
    { label: rejected ? 'Rejected' : 'Approved', detail: request.plannedFor ? `Installation on ${calendarDate(request.plannedFor)}` : rejected ? `by ${request.rejectedBy}` : 'Sets the date and the team' },
    { label: 'Installed', detail: request.record ? request.record.rollerCode : 'Recorded after the work' },
    { label: 'Checked', detail: 'Crossings before and after' },
  ];
  return (
    <section aria-label="Progress of the request" className={BENTO_SHELL}>
      <div className={BENTO_PANEL}>
        <ol className="grid grid-cols-2 gap-x-4 gap-y-4 p-4 text-xs lg:grid-cols-4">
          {steps.map((step, index) => {
            const stopped = rejected && index === 1;
            const passed = index < done;
            const current = !rejected && index === done;
            return (
              <li key={step.label} aria-current={current ? 'step' : undefined} className={cn('flex items-start gap-2.5', rejected && index > 1 && 'text-muted-foreground')}>
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-full border font-mono font-semibold',
                    stopped ? 'border-status-offline-border bg-status-offline-tint text-status-offline' : passed ? 'border-status-online-border bg-status-online-tint text-status-online' : current ? 'border-status-info-border bg-status-info-tint text-status-info' : 'border-border text-muted-foreground',
                  )}
                >
                  {stopped ? <X className="size-3.5" /> : passed ? <Check className="size-3.5" /> : index + 1}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className={cn('font-semibold', passed || current || stopped ? 'text-foreground' : 'text-muted-foreground')}>{step.label}</span>
                  <span className="text-muted-foreground">{step.detail}</span>
                </span>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs">
          <p role="status" className="text-foreground">
            <span className="text-muted-foreground">Next: </span>
            {next}
          </p>
          {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
        </div>
      </div>
    </section>
  );
}
