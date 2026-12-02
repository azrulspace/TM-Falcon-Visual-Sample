import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { InlineNote } from '@/components/common/InlineNote';
import { AiRiskSection } from '@/components/common/AiRiskSection';
import { formatEventDate } from '@/lib/dateTime';
import { EMPTY_VALUE } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';

export interface DetectionSpecificationCardProps {
  event: FalconEvent | EventDetailViewModel;
  /** The store event with its AI record and acknowledged level (E2). */
  aiEvent?: FalconEvent | null;
  onOpenHistory?: () => void;
  historyTriggerRef?: React.Ref<HTMLButtonElement>;
}

/**
 * Detection specification (staging): type, detection, captured, received and observed, then the
 * AI risk section inside the same card (SCRUM 438 scope item 4).
 */
export const DetectionSpecificationCard: React.FC<DetectionSpecificationCardProps> = ({ event, aiEvent, onOpenHistory, historyTriggerRef }) => {
  const vm = event as EventDetailViewModel;
  const raw = event as FalconEvent;
  const capturedRaw = vm.capturedAt || vm.captured || raw.captured;
  const receivedRaw = vm.receivedAt || raw.receivedAt || capturedRaw;
  const observedRaw = aiEvent ? aiEvent.observedAt : null;
  const observed = observedRaw ? formatEventDate(observedRaw) : 'Not supplied';
  const fields: Array<{ label: string; value: string; mono?: boolean; muted?: boolean }> = [
    { label: 'Type', value: event.type || EMPTY_VALUE },
    { label: 'Detection', value: vm.detectionRule || raw.detection || EMPTY_VALUE },
    { label: 'Captured', value: capturedRaw ? formatEventDate(capturedRaw) : EMPTY_VALUE },
    { label: 'Received', value: receivedRaw ? formatEventDate(receivedRaw) : EMPTY_VALUE },
    { label: 'Observed', value: observed, muted: !observedRaw },
  ];

  return (
    <section aria-labelledby="detection-card-heading" data-testid="detection-card" className="flex flex-col rounded-xl border border-border bg-card overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <ShieldAlert className="size-4 text-primary shrink-0" strokeWidth={1.5} />
          <h2 id="detection-card-heading" className="text-sm font-semibold text-foreground">
            Detection specification
          </h2>
        </div>
        <p className="text-xs text-muted-foreground">The detection and timestamps reported with this event.</p>
      </div>

      <div className="p-5 flex flex-col gap-6 text-xs">
        <InlineNote variant="info" title="Note">
          A detection is not proof of damage.
        </InlineNote>

        <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
          {fields.map((field) => (
            <div key={field.label} className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">{field.label}</dt>
              <dd className={field.muted ? 'text-xs text-muted-foreground' : 'text-xs text-foreground tabular-nums'}>{field.value}</dd>
            </div>
          ))}
        </dl>

        {aiEvent && <AiRiskSection event={aiEvent} onOpenHistory={onOpenHistory} historyTriggerRef={historyTriggerRef} />}
      </div>
    </section>
  );
};
