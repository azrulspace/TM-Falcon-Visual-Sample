import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Pencil,
  MoreHorizontal,
  ChevronDown,
  History,
  RotateCcw,
  AlertTriangle,
  Info,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { InlineNote } from '@/components/common/InlineNote';
import { RiskProbabilityBar } from '@/components/events/detail/RiskProbabilityBar';
import { formatEventDate } from '@/lib/dateTime';
import { formatConfidencePct } from '@/lib/riskAssessment';
import { cn, formatId } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import type { EventRiskPermissions } from '@/lib/permissions';
import type {
  AiRiskAssessment,
  LinkedCaseReference,
  NewerAiAssessmentNotice,
  UserRiskAdjustment,
} from '@/types/eventDetail';

export interface RiskAssessmentCardProps {
  aiRisk: AiRiskAssessment | null;
  adjustment?: UserRiskAdjustment | null;
  newerAiUnapplied?: NewerAiAssessmentNotice | null;
  linkedCase?: LinkedCaseReference | null;
  historyCount?: number;
  permissions: EventRiskPermissions;
  isPreviewMode?: boolean;
  isEditing?: boolean;
  onStartAdjust?: () => void;
  onOpenHistory?: () => void;
  onRequestRestore?: () => void;
  onResetPreview?: () => void;
  /** Optional inline editor rendered when isEditing === true */
  editorSlot?: React.ReactNode;
  /** Optional ref for focusing the card title after save/restore */
  titleRef?: React.RefObject<HTMLHeadingElement | null>;
  /** Optional ref for returning focus when History Sheet closes */
  historyTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  /** Polite live region announcement text */
  liveAnnouncement?: string;
}

export const RiskAssessmentCard: React.FC<RiskAssessmentCardProps> = ({
  aiRisk,
  adjustment = null,
  newerAiUnapplied = null,
  linkedCase = null,
  historyCount = 0,
  permissions,
  isPreviewMode = false,
  isEditing = false,
  onStartAdjust,
  onOpenHistory,
  onRequestRestore,
  onResetPreview,
  editorSlot,
  titleRef,
  historyTriggerRef,
  liveAnnouncement = '',
}) => {
  const { isTablet } = useUiMode();
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [modelDetailsOpen, setModelDetailsOpen] = useState(false);
  const [originalSummaryOpen, setOriginalSummaryOpen] = useState(false);
  const fallbackTitleRef = useRef<HTMLHeadingElement>(null);
  const headingRef = titleRef || fallbackTitleRef;

  const isAdjusted = Boolean(adjustment);
  const status = aiRisk?.status ?? null;
  const confidenceText = formatConfidencePct(aiRisk?.confidence);
  const aiSummary = aiRisk?.summary || '';
  const summaryIsLong = aiSummary.length > 180;

  const canShowAdjustButton =
    !isEditing &&
    permissions.canAdjustRisk &&
    (status === 'done' || isAdjusted);

  const canShowAddButton =
    !isEditing &&
    aiRisk === null &&
    !isAdjusted &&
    permissions.canAdjustRisk &&
    permissions.isAdjustConnected;

  const showOverflow = !isEditing && (status === 'done' || isAdjusted);
  const showHistoryButton =
    !isEditing &&
    permissions.canViewRiskHistory &&
    Boolean(onOpenHistory) &&
    (status === 'done' || isAdjusted || aiRisk === null);

  return (
    <section
      aria-labelledby="risk-assessment-heading"
      data-testid="risk-assessment-card"
      className="flex flex-col rounded-xl border border-border bg-card overflow-hidden"
    >
      {/* Screen-reader polite announcement region */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* 1. Unified 48px Header */}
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

          {/* State Chip (FR-1: AI generated, No AI assessment, Adjusted by user) */}
          {isEditing ? (
            <span
              data-testid="risk-state-chip"
              className="h-6 px-2 rounded-md text-xs font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 inline-flex items-center"
            >
              {!isAdjusted && aiRisk === null ? 'Adding' : 'Editing'}
            </span>
          ) : isAdjusted ? (
            <span
              data-testid="risk-state-chip"
              className="h-6 px-2 rounded-md text-xs font-medium bg-primary/10 text-primary border border-primary/30 inline-flex items-center"
            >
              Adjusted by user
            </span>
          ) : status === 'done' ? (
            <span
              data-testid="risk-state-chip"
              className="h-6 px-2 rounded-md text-xs font-medium bg-muted text-muted-foreground border border-border inline-flex items-center"
            >
              AI generated
            </span>
          ) : status === 'pending' ? (
            <span
              data-testid="risk-state-chip"
              className="h-6 px-2 rounded-md text-xs font-medium bg-muted text-muted-foreground border border-border inline-flex items-center"
            >
              In progress
            </span>
          ) : status === 'failed' ? (
            <span
              data-testid="risk-state-chip"
              className="h-6 px-2 rounded-md text-xs font-medium bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 inline-flex items-center"
            >
              Failed
            </span>
          ) : (
            <span
              data-testid="risk-state-chip"
              className="h-6 px-2 rounded-md text-xs font-medium bg-muted text-muted-foreground border border-border inline-flex items-center"
            >
              No AI assessment
            </span>
          )}

          {isPreviewMode && (
            <span
              data-testid="risk-preview-chip"
              className="h-6 px-2 rounded-md text-xs font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 inline-flex items-center"
            >
              Preview: not saved to the server
            </span>
          )}
        </div>

        {/* Right Controls: Adjust + Overflow */}
        <div className="flex items-center gap-1.5">
          {canShowAdjustButton && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <span className="inline-flex">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!permissions.isAdjustConnected}
                      onClick={() => onStartAdjust?.()}
                      data-testid="risk-adjust-btn"
                      className={cn(
                        isTablet ? 'h-11 px-3.5 text-xs' : 'h-8 px-3 text-xs',
                        'gap-1.5 border-border hover:bg-muted text-foreground font-medium rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
                      )}
                      aria-description={
                        !permissions.isAdjustConnected
                          ? permissions.adjustDisabledReason
                          : undefined
                      }
                    >
                      <Pencil className="size-3.5 stroke-[1.5]" />
                      <span>Adjust</span>
                    </Button>
                  </span>
                }
              />
              {!permissions.isAdjustConnected && (
                <TooltipContent side="bottom" className="text-xs font-sans">
                  {permissions.adjustDisabledReason || 'Adjusting is not available yet.'}
                </TooltipContent>
              )}
            </Tooltip>
          )}

          {canShowAddButton && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onStartAdjust?.()}
              data-testid="risk-add-btn"
              className={cn(
                isTablet ? 'h-11 px-3.5 text-xs' : 'h-8 px-3 text-xs',
                'gap-1.5 border-border hover:bg-muted text-foreground font-medium rounded-lg cursor-pointer'
              )}
            >
              <Plus className="size-3.5 stroke-[1.5]" />
              <span>Add assessment</span>
            </Button>
          )}

          {showHistoryButton && onOpenHistory && (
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

          {showOverflow && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    data-testid="risk-overflow-btn"
                    className={cn(
                      isTablet ? 'size-11' : 'size-8',
                      'rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground border border-border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
                    )}
                    aria-label="Risk assessment options"
                  >
                    <MoreHorizontal className="size-4 stroke-[1.5]" />
                  </button>
                }
              />
              <DropdownMenuContent
                align="end"
                className="w-52 text-xs bg-popover border border-border z-50"
              >
                <DropdownMenuItem
                  onClick={() => onOpenHistory?.()}
                  data-testid="risk-view-history-item"
                  className={cn('cursor-pointer gap-2', isTablet && 'h-11 text-sm')}
                >
                  <History className="size-4 text-muted-foreground stroke-[1.5]" />
                  <span>View history</span>
                </DropdownMenuItem>

                {isAdjusted && permissions.canRestoreAiRisk && aiRisk?.status === 'done' && (
                  <DropdownMenuItem
                    onClick={() => onRequestRestore?.()}
                    data-testid="risk-restore-ai-item"
                    className={cn('cursor-pointer gap-2', isTablet && 'h-11 text-sm')}
                  >
                    <RotateCcw className="size-4 text-muted-foreground stroke-[1.5]" />
                    <span>Restore AI assessment</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* 2. Preview Notice Banner (when preview mode active) */}
      {isPreviewMode && (
        <div
          data-testid="risk-preview-notice"
          className="px-5 py-2.5 bg-muted border-b border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
        >
          <div className="flex items-center gap-2">
            <Info className="size-3.5 text-amber-500 shrink-0 stroke-[1.5]" />
            <span>
              Preview mode: changes are stored in session storage only and are not saved to the server.
            </span>
          </div>
          {onResetPreview && (
            <button
              type="button"
              onClick={onResetPreview}
              data-testid="risk-reset-preview-btn"
              className="text-xs font-medium text-primary hover:underline cursor-pointer shrink-0"
            >
              Reset preview
            </button>
          )}
        </div>
      )}

      {/* 3. Body */}
      <div className="p-5 flex flex-col gap-4 font-sans">
        {/* Inline Editor Slot (Phase 4) */}
        {isEditing && editorSlot ? (
          editorSlot
        ) : isAdjusted && adjustment ? (
          /* ADJUSTED STATE (Phase 5): Your assessment + compact Original AI assessment */
          <div className="flex flex-col gap-4" data-testid="risk-adjusted-view">
            {/* Your assessment block */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">Your assessment</span>
                <span
                  data-testid="risk-adjusted-meta"
                  className="text-xs text-muted-foreground tabular-nums"
                >
                  {adjustment.previousLevel === null ? 'Added by' : 'Adjusted by'}{' '}
                  {adjustment.adjustedBy}, {formatEventDate(adjustment.adjustedAt)} MYT
                </span>
              </div>

              <div className="flex items-center gap-2">
                <PriorityBadge priority={adjustment.riskLevel} size="default" />
              </div>

              <p
                data-testid="risk-adjusted-note"
                className="text-sm leading-6 text-foreground"
              >
                {adjustment.note}
              </p>

              {adjustment.reason && (
                <div className="p-3 rounded-lg bg-muted border border-border flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">Reason for the change</span>
                  <p data-testid="risk-adjusted-reason" className="text-xs text-foreground leading-5">
                    {adjustment.reason}
                  </p>
                </div>
              )}
            </div>

            {/* Compact Original AI assessment block (AI result is NEVER overwritten) */}
            {aiRisk && aiRisk.status === 'done' && (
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
            )}

            {/* Newer AI Assessment Not Applied Info Row (Section 4.5 & 5) */}
            {newerAiUnapplied && (
              <InlineNote variant="info" compact data-testid="risk-newer-ai-notice">
                <span>
                  A newer AI assessment is available: {newerAiUnapplied.riskLevel}
                  {formatConfidencePct(newerAiUnapplied.confidence)
                    ? ` ${formatConfidencePct(newerAiUnapplied.confidence)}`
                    : ''}
                  . It was not applied because this assessment was adjusted.{' '}
                </span>
                {onOpenHistory && (
                  <button
                    type="button"
                    onClick={onOpenHistory}
                    data-testid="risk-newer-ai-view-history-btn"
                    className="font-semibold text-primary hover:underline cursor-pointer"
                  >
                    View history
                  </button>
                )}
              </InlineNote>
            )}

            {/* Linked Case Info Row (Section 4.5 & 5) */}
            {linkedCase && (
              <InlineNote variant="neutral" compact data-testid="risk-linked-case-notice">
                <span>
                  Linked case{' '}
                  <Link
                    to={`/cases/${encodeURIComponent(linkedCase.id)}`}
                    className="font-mono font-semibold text-primary hover:underline"
                  >
                    {formatId(linkedCase.id)}
                  </Link>
                  {' '}({linkedCase.status}).{' '}
                  {linkedCase.status === 'Closed'
                    ? 'The closed case is not edited; its activity log records adjustments.'
                    : 'Case records are not changed automatically.'}
                </span>
              </InlineNote>
            )}

            {/* Model details disclosure */}
            {aiRisk && aiRisk.status === 'done' && (
              <ModelDetailsDisclosure
                aiRisk={aiRisk}
                open={modelDetailsOpen}
                onToggle={() => setModelDetailsOpen((v) => !v)}
              />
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

            {/* Linked Case Info Row when viewing AI assessment on an event with a case */}
            {linkedCase && (
              <InlineNote variant="neutral" compact data-testid="risk-linked-case-notice">
                <span>
                  Linked case{' '}
                  <Link
                    to={`/cases/${encodeURIComponent(linkedCase.id)}`}
                    className="font-mono font-semibold text-primary hover:underline"
                  >
                    {formatId(linkedCase.id)}
                  </Link>
                  {' '}({linkedCase.status}).{' '}
                  {linkedCase.status === 'Closed'
                    ? 'The closed case is not edited; its activity log records adjustments.'
                    : 'Case records are not changed automatically.'}
                </span>
              </InlineNote>
            )}

            {/* Collapsed Model details (R5: collapsed by default) */}
            <ModelDetailsDisclosure
              aiRisk={aiRisk}
              open={modelDetailsOpen}
              onToggle={() => setModelDetailsOpen((v) => !v)}
            />

            {/* R6: Shared note component in card footer */}
            <InlineNote variant="neutral" compact data-testid="risk-disclaimer-note">
              AI assessments can be wrong. Adjust it if the situation on site is different.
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
