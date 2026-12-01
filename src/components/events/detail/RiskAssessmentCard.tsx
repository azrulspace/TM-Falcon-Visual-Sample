import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ChevronDown, History, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { InlineNote } from '@/components/common/InlineNote';
import { RiskProbabilityBar } from '@/components/events/detail/RiskProbabilityBar';
import { formatEventDate } from '@/lib/dateTime';
import { formatConfidencePct } from '@/lib/riskAssessment';
import { cn, formatId } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import { aiLabel } from '@/features/eventRisk/rules';
import type { AiLevel } from '@/features/eventRisk/types';
import type { FalconEvent } from '@/data/events';
import type { AiRiskAssessment, LinkedCaseReference } from '@/types/eventDetail';

export interface RiskAssessmentCardProps {
  aiRisk: AiRiskAssessment | null;
  /** The AI risk level of the event (null when the AI did not rate it). */
  aiLevel: AiLevel;
  /** The level set when the event was acknowledged (TFV 342). Read only. */
  acknowledgement?: FalconEvent['riskAck'] | null;
  linkedCase?: LinkedCaseReference | null;
  historyCount?: number;
  onOpenHistory?: () => void;
  /** Optional ref for focusing the card title */
  titleRef?: React.RefObject<HTMLHeadingElement | null>;
  /** Optional ref for returning focus when History Sheet closes */
  historyTriggerRef?: React.RefObject<HTMLButtonElement | null>;
}

/**
 * Risk assessment of an event. The level is set once, in the acknowledge dialog (TFV 342), so the
 * card is read only: "Your assessment" with the level, who, when and why, above the original AI
 * assessment, which never changes.
 */
export const RiskAssessmentCard: React.FC<RiskAssessmentCardProps> = ({
  aiRisk,
  aiLevel,
  acknowledgement = null,
  linkedCase = null,
  historyCount = 0,
  onOpenHistory,
  titleRef,
  historyTriggerRef,
}) => {
  const { isTablet } = useUiMode();
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [modelDetailsOpen, setModelDetailsOpen] = useState(false);
  const [originalSummaryOpen, setOriginalSummaryOpen] = useState(false);
  const fallbackTitleRef = useRef<HTMLHeadingElement>(null);
  const headingRef = titleRef || fallbackTitleRef;

  const status = aiRisk?.status ?? null;
  const confidenceText = formatConfidencePct(aiRisk?.confidence);
  const aiSummary = aiRisk?.summary || '';
  const summaryIsLong = aiSummary.length > 180;
  const chip = acknowledgement ? 'Set at acknowledge' : status === 'done' || (!aiRisk && aiLevel) ? 'AI generated' : status === 'pending' ? 'In progress' : status === 'failed' ? 'Failed' : 'No AI assessment';

  const linkedCaseNote = linkedCase && (
    <InlineNote variant="neutral" compact data-testid="risk-linked-case-notice">
      <span>
        Linked case{' '}
        <Link to={`/cases/${encodeURIComponent(linkedCase.id)}`} className="font-mono font-semibold text-primary hover:underline">
          {formatId(linkedCase.id)}
        </Link>{' '}
        ({linkedCase.status}). Case records are not changed automatically.
      </span>
    </InlineNote>
  );

  return (
    <section aria-labelledby="risk-assessment-heading" data-testid="risk-assessment-card" className="flex flex-col rounded-xl border border-border bg-card overflow-hidden">
      <div className="min-h-12 px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card select-none">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Sparkles className="size-4 text-primary shrink-0 stroke-[1.5]" />
          <h2
            id="risk-assessment-heading"
            ref={headingRef}
            tabIndex={-1}
            className="text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xs"
          >
            Risk assessment
          </h2>
          <span
            data-testid="risk-state-chip"
            className={cn(
              'h-6 px-2 rounded-md text-xs font-medium border inline-flex items-center',
              acknowledgement ? 'bg-primary/10 text-primary border-primary/30' : 'bg-muted text-muted-foreground border-border',
            )}
          >
            {chip}
          </span>
        </div>
        {onOpenHistory && (
          <Button
            ref={historyTriggerRef}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenHistory()}
            data-testid="risk-history-btn"
            className={cn(
              isTablet ? 'h-11 px-3.5 text-xs' : 'h-8 px-3 text-xs',
              'gap-1.5 border-border hover:bg-muted text-muted-foreground hover:text-foreground font-medium rounded-lg cursor-pointer tabular-nums'
            )}
          >
            <History className="size-3.5 stroke-[1.5]" />
            <span>History ({historyCount})</span>
          </Button>
        )}
      </div>

      <div className="p-5 flex flex-col gap-4 font-sans">
        {acknowledgement ? (
          <div className="flex flex-col gap-4" data-testid="risk-adjusted-view">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">Your assessment</span>
                <span data-testid="risk-adjusted-meta" className="text-xs text-muted-foreground tabular-nums">
                  Set at acknowledge by {acknowledgement.by}, {formatEventDate(acknowledgement.at)} MYT
                </span>
              </div>
              <div className="flex items-center gap-2">
                {acknowledgement.level ? (
                  <PriorityBadge priority={acknowledgement.level} size="default" />
                ) : (
                  <span className="text-xs text-muted-foreground">Acknowledged without a risk level</span>
                )}
              </div>
              {acknowledgement.reason && (
                <div className="p-3 rounded-lg bg-muted border border-border flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">Reason</span>
                  <p data-testid="risk-adjusted-reason" className="text-xs text-foreground leading-5">
                    {acknowledgement.reason}
                  </p>
                </div>
              )}
            </div>

            {/* Compact Original AI assessment block (AI result is NEVER overwritten) */}
            {aiRisk && aiRisk.status === 'done' ? (
              <div
                data-testid="risk-original-ai-block"
                className="p-4 rounded-lg bg-muted border border-border flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    Original AI assessment
                  </span>
                  <div className="flex items-center gap-2">
                    {aiRisk.riskLevel && (
                      <PriorityBadge priority={aiRisk.riskLevel} size="sm" />
                    )}
                    {confidenceText && (
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Confidence {confidenceText}
                      </span>
                    )}
                  </div>
                </div>

                <RiskProbabilityBar
                  probabilities={aiRisk.probabilities}
                  chosenLevel={aiRisk.riskLevel}
                  compact={true}
                  showLabel={false}
                />

                {aiSummary && (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setOriginalSummaryOpen((prev) => !prev)}
                      data-testid="toggle-original-ai-summary"
                      aria-expanded={originalSummaryOpen}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer self-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xs"
                    >
                      <span>{originalSummaryOpen ? 'Hide AI summary' : 'Show AI summary'}</span>
                      <ChevronDown
                        className={cn(
                          'size-3.5 transition-transform duration-150 stroke-[1.5]',
                          originalSummaryOpen && 'rotate-180'
                        )}
                      />
                    </button>

                    {originalSummaryOpen && (
                      <p
                        data-testid="original-ai-summary-text"
                        className="text-xs leading-5 text-muted-foreground"
                      >
                        {aiSummary}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div data-testid="risk-original-ai-block" className="p-4 rounded-lg bg-muted border border-border flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">Original AI assessment</span>
                {aiLevel ? <PriorityBadge priority={aiLevel} size="sm" /> : <span className="text-xs text-muted-foreground">{aiLabel(aiLevel)}</span>}
              </div>
            )}
            {linkedCaseNote}
            {aiRisk && aiRisk.status === 'done' && (
              <ModelDetailsDisclosure aiRisk={aiRisk} open={modelDetailsOpen} onToggle={() => setModelDetailsOpen((v) => !v)} />
            )}
          </div>
        ) : status === 'done' && aiRisk ? (
          /* VIEW STATE (AI GENERATED) */
          <div className="flex flex-col gap-4" data-testid="risk-ai-view">
            {/* Top row: Risk level badge + Confidence (tertiary, never severity colors) */}
            <div className="flex flex-wrap items-center gap-3">
              {aiRisk.riskLevel && (
                <PriorityBadge priority={aiRisk.riskLevel} size="default" />
              )}
              {confidenceText && (
                <span
                  data-testid="risk-confidence"
                  className="text-xs text-muted-foreground tabular-nums"
                >
                  Confidence {confidenceText}
                </span>
              )}
            </div>

            {/* AI Summary verbatim (3-line clamp + Show more) */}
            {aiSummary && (
              <div className="flex flex-col gap-1.5">
                <p
                  data-testid="risk-ai-summary"
                  className={cn(
                    'text-sm leading-6 text-foreground',
                    !summaryExpanded && summaryIsLong && 'line-clamp-3'
                  )}
                >
                  {aiSummary}
                </p>
                {summaryIsLong && (
                  <button
                    type="button"
                    onClick={() => setSummaryExpanded((v) => !v)}
                    className="text-xs font-medium text-primary hover:underline self-start cursor-pointer"
                  >
                    {summaryExpanded ? 'Show less' : 'Show more'}
                  </button>
                )}
              </div>
            )}

            {/* Stacked 3-segment Probability Bar (Section 3: Low blue, Medium amber, High orange) */}
            <RiskProbabilityBar
              probabilities={aiRisk.probabilities}
              chosenLevel={aiRisk.riskLevel}
            />

            {linkedCaseNote}

            {/* Collapsed Model details (R5: collapsed by default) */}
            <ModelDetailsDisclosure
              aiRisk={aiRisk}
              open={modelDetailsOpen}
              onToggle={() => setModelDetailsOpen((v) => !v)}
            />

            {/* R6: Shared note component in card footer */}
            <InlineNote variant="neutral" compact data-testid="risk-disclaimer-note">
              AI assessments can be wrong. Set the risk level when you acknowledge the event.
            </InlineNote>
          </div>
        ) : !aiRisk && aiLevel ? (
          <div className="flex flex-col gap-3" data-testid="risk-ai-level-view">
            <div className="flex flex-wrap items-center gap-3">
              <PriorityBadge priority={aiLevel} size="default" />
              <span className="text-xs text-muted-foreground">AI risk level. No probabilities were sent with this event.</span>
            </div>
            {linkedCaseNote}
            <InlineNote variant="neutral" compact data-testid="risk-disclaimer-note">
              AI assessments can be wrong. Set the risk level when you acknowledge the event.
            </InlineNote>
          </div>
        ) : status === 'pending' ? (
          /* PENDING STATE */
          <div className="flex flex-col gap-3" data-testid="risk-pending-state">
            <p className="text-sm font-medium text-foreground">AI analysis in progress</p>
            <p className="text-xs text-muted-foreground">
              The risk model is evaluating this detection. Results will appear here once ready.
            </p>
            <div className="flex flex-col gap-2 pt-1" aria-hidden="true">
              <div className="flex items-center gap-3">
                <Skeleton className="h-6 w-16 rounded-md" />
                <Skeleton className="h-4 w-28 rounded-md" />
              </div>
              <Skeleton className="h-4 w-full rounded-md" />
              <Skeleton className="h-4 w-4/5 rounded-md" />
              <Skeleton className="h-2 w-full rounded-full mt-1" />
            </div>
          </div>
        ) : status === 'failed' ? (
          /* FAILED STATE (no fake retry) */
          <div
            data-testid="risk-failed-state"
            className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 flex items-start gap-2.5 text-xs"
          >
            <AlertTriangle className="size-4 text-red-500 shrink-0 mt-0.5 stroke-[1.5]" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-foreground">
                AI risk assessment unavailable
              </span>
              <span className="text-muted-foreground">
                {aiRisk?.errorReason ||
                  'The AI risk model failed to return an assessment for this event.'}
              </span>
            </div>
          </div>
        ) : (
          /* NONE STATE */
          <div className="flex flex-col gap-1.5" data-testid="risk-none-state">
            <p className="text-sm font-medium text-foreground">
              No AI assessment for this event
            </p>
            <p className="text-xs text-muted-foreground">
              This event did not include an automated risk score from the AI service.
            </p>
          </div>
        )}
      </div>
    </section>
  );
};

interface ModelDetailsDisclosureProps {
  aiRisk: AiRiskAssessment;
  open: boolean;
  onToggle: () => void;
}

const ModelDetailsDisclosure: React.FC<ModelDetailsDisclosureProps> = ({
  aiRisk,
  open,
  onToggle,
}) => {
  const analyzedFormatted = aiRisk.analyzedAt ? `${formatEventDate(aiRisk.analyzedAt)} MYT` : null;

  return (
    <div className="border-t border-border pt-3 flex flex-col gap-3">
      <button
        type="button"
        onClick={onToggle}
        data-testid="risk-model-details-toggle"
        aria-expanded={open}
        className="flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer min-h-[28px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xs"
      >
        <span>Model details</span>
        <ChevronDown
          className={cn(
            'size-4 transition-transform duration-150 stroke-[1.5]',
            open && 'rotate-180'
          )}
        />
      </button>

      {open && (
        <div
          data-testid="risk-model-details-content"
          className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-xs pt-1"
        >
          <div className="flex flex-col gap-1 pb-2.5 border-b border-border">
            <span className="text-xs text-muted-foreground">Risk model</span>
            <span className="text-xs font-mono text-foreground break-all">
              {aiRisk.model || '—'}
            </span>
          </div>

          <div className="flex flex-col gap-1 pb-2.5 border-b border-border">
            <span className="text-xs text-muted-foreground">Summary model</span>
            <span className="text-xs font-mono text-foreground break-all">
              {aiRisk.summaryModel || '—'}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Status</span>
            <span className="text-xs font-mono text-foreground">{aiRisk.status}</span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Criteria</span>
            <span className="text-xs font-mono text-foreground tabular-nums">
              {aiRisk.criteria !== null && aiRisk.criteria !== undefined ? String(aiRisk.criteria) : '—'}
            </span>
          </div>

          {analyzedFormatted && (
            <div className="flex flex-col gap-1 pt-2.5 border-t border-border md:col-span-2">
              <span className="text-xs text-muted-foreground">Analyzed</span>
              <span className="text-xs font-medium text-foreground tabular-nums">
                {analyzedFormatted}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
