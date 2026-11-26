import React from 'react';
import { Info, ShieldAlert } from 'lucide-react';
import { formatEventDate } from '@/lib/dateTime';
import { formatDetectorCountsToChips } from '@/lib/riskAssessment';
import type { FalconEvent } from '@/data/events';
import type { EventDetailViewModel } from '@/types/eventDetail';

export interface DetectionSpecificationCardProps {
  event: FalconEvent | EventDetailViewModel;
}

export const DetectionSpecificationCard: React.FC<DetectionSpecificationCardProps> = ({ event }) => {
  const vm = event as EventDetailViewModel;
  const activityType = event.type || '—';
  const detectionRule = vm.detectionRule || (event as FalconEvent).detection || '—';

  const capturedRaw = vm.capturedAt || vm.captured || (event as FalconEvent).captured;
  const capturedFormatted = capturedRaw ? `${formatEventDate(capturedRaw)} MYT` : '—';

  const receivedRaw = vm.receivedAt || (event as FalconEvent).receivedAt || capturedRaw;
  const receivedFormatted = receivedRaw ? `${formatEventDate(receivedRaw)} MYT` : '—';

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
            Detection
          </h2>
        </div>
      </div>

      <div className="p-5 flex flex-col gap-5 text-xs font-sans">
        {/* Sub-section 1: Event details */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-foreground leading-5">
              Event details
            </h3>
            <p className="text-xs text-muted-foreground">
              The detection and timestamps reported with this event.
            </p>
          </div>

          {/* Note callout */}
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-foreground">
            <Info className="size-4 shrink-0 text-blue-500 dark:text-blue-400 mt-0.5 stroke-[1.5]" />
            <div className="flex flex-col gap-0.5 font-sans">
              <span className="font-semibold text-blue-600 dark:text-blue-400 text-xs">Note</span>
              <span className="text-xs text-muted-foreground">
                A detection is not proof of damage.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">Type</span>
              <span className="text-xs font-semibold text-foreground">{activityType}</span>
            </div>

            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">Detection</span>
              <span className="text-xs font-mono text-foreground">{detectionRule}</span>
            </div>

            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">Captured</span>
              <span className="text-xs font-medium text-foreground tabular-nums">
                {capturedFormatted}
              </span>
            </div>

            <div className="flex flex-col gap-1 pb-3 border-b border-border">
              <span className="text-xs text-muted-foreground">Received</span>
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
          </div>
        </div>

        {/* 1px divider between Event details and Detector result */}
        <div className="border-t border-border" />

        {/* Sub-section 2: Detector result */}
        <div className="flex flex-col gap-4" data-testid="detector-result-section">
          <h3 className="text-sm font-semibold text-foreground leading-5">
            Detector result
          </h3>

          {!detectorResult ? (
            <p className="text-xs text-muted-foreground">No detector result</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
              {/* Detected */}
              <div className="flex flex-col gap-1 pb-3 border-b border-border">
                <span className="text-xs text-muted-foreground">Detected</span>
                <span className="text-xs font-semibold text-foreground inline-flex items-center gap-1.5">
                  {detectorResult.detected === true ? (
                    <>
                      <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span>Yes</span>
                    </>
                  ) : detectorResult.detected === false ? (
                    <>
                      <span className="size-1.5 rounded-full bg-muted-foreground shrink-0" />
                      <span>No</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground font-normal">—</span>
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
                  <span className="text-xs text-muted-foreground">—</span>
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
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>

              {/* Incidents */}
              <div className="flex flex-col gap-1 pb-3 border-b border-border">
                <span className="text-xs text-muted-foreground">Incidents</span>
                <span className="text-xs font-medium text-foreground tabular-nums">
                  {detectorResult.incidents !== null ? detectorResult.incidents : '—'}
                </span>
              </div>

              {/* Status */}
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Status</span>
                <span className="text-xs font-mono text-foreground">
                  {detectorResult.status || '—'}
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
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
