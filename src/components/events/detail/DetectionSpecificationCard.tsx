import React from 'react';
import { ScanEye } from 'lucide-react';
import { InlineNote } from '@/components/common/InlineNote';
import { formatEventDate } from '@/lib/dateTime';
import { EMPTY_VALUE } from '@/lib/utils';
import { formatDetectorCountsToChips } from '@/lib/riskAssessment';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';

export interface DetectionSpecificationCardProps {
  event: FalconEvent | EventDetailViewModel;
  /** Set for a manual event (TFV 358): its description, and no detector result. */
  manualDescription?: string;
}

function Fact({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? 'flex min-w-0 flex-col gap-1 sm:col-span-2' : 'flex min-w-0 flex-col gap-1'}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-medium text-foreground">{children}</dd>
    </div>
  );
}

/**
 * What the camera saw, or what a person reported, in the words an operator uses. The detection rule,
 * detector status, labels and watch categories stay out: they describe the system, not the incident.
 * Administrators find them under Technical data in the More actions menu.
 */
export const DetectionSpecificationCard: React.FC<DetectionSpecificationCardProps> = ({ event, manualDescription }) => {
  const manual = manualDescription !== undefined;
  const vm = event as EventDetailViewModel;
  const observed = vm.observed || (event as FalconEvent).observed;
  const chips = formatDetectorCountsToChips(vm.detectorResult?.counts).filter((chip) => chip.count > 0);
  const capturedRaw = vm.capturedAt || vm.captured || (event as FalconEvent).captured;
  const receivedRaw = vm.receivedAt || (event as FalconEvent).receivedAt || capturedRaw;
  const time = (value: string | Date | null | undefined) => (value ? `${formatEventDate(value)} MYT` : EMPTY_VALUE);

  return (
    <section aria-labelledby="detection-card-heading" data-testid="detection-card" className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex h-12 items-center gap-2 border-b border-border px-4">
        <ScanEye className="size-4 shrink-0 text-primary" strokeWidth={1.5} />
        <h2 id="detection-card-heading" className="text-sm font-semibold text-foreground">
          {manual ? 'What was reported' : 'What the camera saw'}
        </h2>
      </div>
      <div className="flex flex-col gap-4 p-5 text-xs">
        <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Activity">{event.type || EMPTY_VALUE}</Fact>
          {manual ? (
            <Fact label="Reported">{time(receivedRaw)}</Fact>
          ) : (
            <Fact label="Seen in the picture">
              {chips.length ? (
                <span className="flex flex-wrap gap-1.5">
                  {chips.map((chip) => (
                    <span key={chip.label} data-testid={`detector-count-chip-${chip.label}`} className="inline-flex h-6 items-center gap-1.5 rounded-md border border-border bg-muted px-2">
                      <span className="first-letter:uppercase">{chip.label.replaceAll('_', ' ')}</span>
                      <span className="font-mono tabular-nums text-muted-foreground">{chip.count}</span>
                    </span>
                  ))}
                </span>
              ) : (
                <span className="font-normal text-muted-foreground">Nothing counted</span>
              )}
            </Fact>
          )}
          <Fact label={manual ? 'Happened' : 'Captured'}>{time(capturedRaw)}</Fact>
          {observed && observed !== 'Not supplied' && <Fact label="Observed">{observed}</Fact>}
          {manual && (
            <Fact label="Description" wide>
              <span className="whitespace-pre-wrap font-normal">{manualDescription || EMPTY_VALUE}</span>
            </Fact>
          )}
        </dl>
        <InlineNote variant="info" compact>
          {manual ? 'A report is not proof of damage. It was not seen by a camera.' : 'A detection is not proof of damage. Check the picture before you act.'}
        </InlineNote>
      </div>
    </section>
  );
};
