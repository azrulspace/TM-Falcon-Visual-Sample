import React from 'react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { formatProbabilities } from '@/lib/riskAssessment';
import { cn } from '@/lib/utils';
import type { AiRiskProbabilities, RiskLevel } from '@/types/eventDetail';

export interface RiskProbabilityBarProps {
  probabilities: AiRiskProbabilities | null | undefined;
  chosenLevel?: RiskLevel | null;
  compact?: boolean;
  showLabel?: boolean;
  /** Smallest visible width of a non zero segment, in pixels. Defaults to 6. */
  minVisiblePx?: number;
  /** One tooltip for the whole bar, in place of a tooltip per segment. */
  tooltipText?: string;
  className?: string;
}

/**
 * Stacked 3-segment probability bar (Low blue, Medium amber, High orange)
 * with 2px gaps, 6px minimum visible width for tiny positive values,
 * segment tooltips, accessible text alternative, and ordered dot legend.
 */
export const RiskProbabilityBar: React.FC<RiskProbabilityBarProps> = ({
  probabilities,
  chosenLevel = null,
  compact = false,
  showLabel = true,
  minVisiblePx = 6,
  tooltipText,
  className,
}) => {
  const formatted = formatProbabilities(probabilities, {
    chosenLevel,
    minVisiblePx,
    referenceWidthPx: compact ? 220 : 420,
  });

  // Never draw an empty bar if probabilities are missing
  if (!formatted || formatted.totalPercent <= 0) {
    return null;
  }

  // The bar itself. With `withSegmentTips` each segment has its own tooltip.
  const barElement = (withSegmentTips: boolean) => (
    <div
      role="img"
      aria-label={tooltipText ? `${formatted.ariaLabel}. ${tooltipText}` : formatted.ariaLabel}
      data-testid={compact ? 'risk-prob-bar-compact' : 'risk-prob-bar'}
      className={cn('w-full rounded-full overflow-hidden flex items-stretch gap-[2px] bg-muted', compact ? 'h-1.5' : 'h-2')}
    >
      {formatted.segments.map((seg) => {
        if (seg.percent <= 0) return null;
        const segment = (
          <div
            key={seg.level}
            data-testid={`prob-seg-${seg.level.toLowerCase()}`}
            style={{ width: `${seg.visualWidthPct}%`, minWidth: `${minVisiblePx}px` }}
            className={cn('h-full transition-colors', seg.fillClass)}
          />
        );
        if (!withSegmentTips) return segment;
        return (
          <Tooltip key={seg.level}>
            <TooltipTrigger render={segment} />
            <TooltipContent side="top" className="text-xs font-sans tabular-nums">
              {seg.level} {seg.percent}%
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );

  return (
    <div
      data-testid={compact ? 'risk-probabilities-compact' : 'risk-probabilities'}
      className={cn('flex flex-col gap-2 font-sans', className)}
    >
      {showLabel && (
        <span className="text-xs leading-4 text-muted-foreground">
          Probability by risk level
        </span>
      )}

      {/* One 8px fully-rounded stacked bar with 2px gaps on a neutral track */}
      {tooltipText ? (
        <Tooltip>
          <TooltipTrigger render={barElement(false)} />
          <TooltipContent side="top" className="text-xs font-sans tabular-nums">
            {tooltipText}
          </TooltipContent>
        </Tooltip>
      ) : (
        barElement(true)
      )}

      {/* Ordered Legend Row: colored dot + level name + true stored percentage */}
      <div
        data-testid={compact ? 'risk-probabilities-text-compact' : 'risk-probabilities-text'}
        className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs leading-4 tabular-nums"
      >
        {formatted.segments.map((seg) => (
          <span
            key={seg.level}
            data-testid={`prob-legend-${seg.level.toLowerCase()}`}
            className={cn(
              'inline-flex items-center gap-1.5',
              seg.isChosen ? 'font-semibold text-foreground' : 'text-muted-foreground'
            )}
          >
            <span
              aria-hidden="true"
              className={cn('size-2 rounded-full shrink-0', seg.dotClass)}
            />
            <span>
              {seg.level} {seg.percent}%
            </span>
          </span>
        ))}
      </div>
    </div>
  );
};
