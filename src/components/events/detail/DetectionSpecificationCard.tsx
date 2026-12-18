import React from 'react';
import { Check, Minus, ShieldAlert } from 'lucide-react';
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

export const DetectionSpecificationCard: React.FC<DetectionSpecificationCardProps> = ({ event, manualDescription }) => {
  const manual = manualDescription !== undefined;
  const vm = event as EventDetailViewModel;
  const activityType = event.type || EMPTY_VALUE;
  const detectionRule = vm.detectionRule || (event as FalconEvent).detection || EMPTY_VALUE;

  const capturedRaw = vm.capturedAt || vm.captured || (event as FalconEvent).captured;
  const capturedFormatted = capturedRaw ? `${formatEventDate(capturedRaw)} MYT` : EMPTY_VALUE;

  const receivedRaw = vm.receivedAt || (event as FalconEvent).receivedAt || capturedRaw;
  const receivedFormatted = receivedRaw ? `${formatEventDate(receivedRaw)} MYT` : EMPTY_VALUE;

  const observed = vm.observed || (event as FalconEvent).observed || 'Not supplied';
  const detectorResult = vm.detectorResult ?? null;
  const countChips = formatDetectorCountsToChips(detectorResult?.counts);

  return (
    <section
      aria-labelledby="detection-card-heading"
      data-testid="detection-card"
      className="flex flex-col rounded-xl border border-border bg-card overflow-hidden select-none"
    >
      {/* 1. Header: Unified 48px anatomy */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-border bg-card">
        <div className="flex items-center gap-2">
          <ShieldAlert className="size-4 text-primary shrink-0 stroke-[1.5]" />
          <h2 id="detection-card-heading" className="text-sm font-semibold text-foreground">
            Detection specification
          </h2>
        </div>
      </div>

      <div className="p-5 flex flex-col gap-5 text-xs font-sans">
        {/* Section 1: Event details */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-foreground leading-5">
              Event details
            </h3>
            <p className="text-xs text-muted-foreground">
              The detection and timestamps reported with this event.
            </p>
          </div>

          {/* R6: Shared Note callout */}
          <InlineNote variant="info" title="Note">
            {manual ? 'A report is not proof of damage. It was not seen by a camera.' : 'A detection is not proof of damage.'}
          </InlineNote>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">{manual ? 'Activity' : 'Type'}</span>
              <span className="text-xs font-semibold text-foreground">{activityType}</span>
            </div>

            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">{manual ? 'Source' : 'Detection'}</span>
              <span className="text-xs font-mono text-foreground">{detectionRule}</span>
            </div>

            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">{manual ? 'Happened' : 'Captured'}</span>
              <span className="text-xs font-medium text-foreground tabular-nums">
                {capturedFormatted}
              </span>
            </div>

            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">{manual ? 'Reported' : 'Received'}</span>
              <span className="text-xs font-medium text-foreground tabular-nums">
                {receivedFormatted}
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Observed</span>
              <span
                className={
                  observed === 'Not supplied'
                    ? 'text-xs text-muted-foreground'
                    : 'text-xs font-mono text-foreground'
                }
              >
                {observed}
              </span>
            </div>
            {manual && (
              <div className="flex flex-col gap-1 md:col-span-2">
                <span className="text-xs text-muted-foreground">Description</span>
                <span className="whitespace-pre-wrap break-words text-xs text-foreground">{manualDescription || EMPTY_VALUE}</span>
              </div>
            )}
          </div>
        </div>

        {!manual && (
        <>
        {/* 1px divider between Event details and Detector result */}
        <div className="border-t border-border" />

        {/* Section 2: Detector result */}
        <div className="flex flex-col gap-4" data-testid="detector-result-section">
          <h3 className="text-sm font-semibold text-foreground leading-5">
            Detector result
          </h3>

          {!detectorResult ? (
            <p className="text-xs text-muted-foreground">No detector result</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
              {/* R7: Detected (neutral check icon, green means Online only) */}
              <div className="flex flex-col gap-1 pb-3 border-b border-border">
                <span className="text-xs text-muted-foreground">Detected</span>
                <span
                  data-testid="detector-detected-value"
                  className="text-xs font-semibold text-foreground inline-flex items-center gap-1.5"
                >
                  {detectorResult.detected === true ? (
                    <>
                      <Check className="size-3.5 text-muted-foreground shrink-0 stroke-[1.5]" />
                      <span>Yes</span>
                    </>
                  ) : detectorResult.detected === false ? (
                    <>
                      <Minus className="size-3.5 text-muted-foreground shrink-0 stroke-[1.5]" />
                      <span>No</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground font-normal">{EMPTY_VALUE}</span>
                  )}
                </span>
              </div>

              {/* What was seen (counts as chips) */}
              <div className="flex flex-col gap-1.5 pb-3 border-b border-border">
                <span className="text-xs text-muted-foreground">What was seen</span>
                {countChips.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {countChips.map((chip) => (
                      <span
                        key={chip.label}
                        data-testid={`detector-count-chip-${chip.label}`}
                        className="h-6 px-2 rounded-md bg-muted border border-border text-xs font-mono text-foreground inline-flex items-center"
                      >
                        {chip.displayText}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </div>

              {/* Labels */}
              <div className="flex flex-col gap-1 pb-3 border-b border-border">
                <span className="text-xs text-muted-foreground">Labels</span>
                {detectorResult.labels.length > 0 ? (
                  <span className="text-xs font-mono text-foreground">
                    {detectorResult.labels.join(', ')}
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </div>

              {/* Incidents */}
              <div className="flex flex-col gap-1 pb-3 border-b border-border">
                <span className="text-xs text-muted-foreground">Incidents</span>
                <span className="text-xs font-medium text-foreground tabular-nums">
                  {detectorResult.incidents !== null ? detectorResult.incidents : EMPTY_VALUE}
                </span>
              </div>

              {/* Status */}
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Status</span>
                <span className="text-xs font-mono text-foreground">
                  {detectorResult.status || EMPTY_VALUE}
                </span>
              </div>

              {/* Watch categories (as chips) */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-muted-foreground">Watch categories</span>
                {detectorResult.watchCategories.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {detectorResult.watchCategories.map((cat) => (
                      <span
                        key={cat}
                        className="h-6 px-2 rounded-md bg-muted border border-border text-xs font-sans text-muted-foreground inline-flex items-center"
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">{EMPTY_VALUE}</span>
                )}
              </div>
            </div>
          )}
        </div>
        </>
        )}
      </div>
    </section>
  );
};
