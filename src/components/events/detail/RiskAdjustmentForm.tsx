import React, { useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { formatEventDate } from '@/lib/dateTime';
import {
  RISK_ADJUSTMENT_CONFIG,
  RISK_LEVEL_ORDER,
  formatConfidencePct,
  formatProbabilities,
  validateRiskAdjustment,
} from '@/lib/riskAssessment';
import { cn } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import type { AiRiskAssessment, RiskLevel } from '@/types/eventDetail';

export interface RiskConflictDetails {
  actor: string;
  timestamp: string;
  riskLevel: RiskLevel;
  note: string;
  reason?: string;
  version: number;
}

export interface RiskAdjustmentFormProps {
  aiRisk: AiRiskAssessment | null;
  baselineLevel: RiskLevel | null;
  baselineNote: string;
  selectedLevel: RiskLevel;
  note: string;
  reason: string;
  onChangeLevel: (level: RiskLevel) => void;
  onChangeNote: (val: string) => void;
  onChangeReason: (val: string) => void;
  onCancel: () => void;
  onReviewAndSave: () => void;
  saveError?: string | null;
  onRetrySave?: () => void;
  conflict?: RiskConflictDetails | null;
  onReloadConflict?: () => void;
  isSubmitting?: boolean;
}

export const RiskAdjustmentForm: React.FC<RiskAdjustmentFormProps> = ({
  aiRisk,
  baselineLevel,
  baselineNote,
  selectedLevel,
  note,
  reason,
  onChangeLevel,
  onChangeNote,
  onChangeReason,
  onCancel,
  onReviewAndSave,
  saveError = null,
  onRetrySave,
  conflict = null,
  onReloadConflict,
  isSubmitting = false,
}) => {
  const { isTablet } = useUiMode();
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [showConflictDiff, setShowConflictDiff] = useState(false);

  const noteRef = useRef<HTMLTextAreaElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  const validation = validateRiskAdjustment({
    selectedLevel,
    baselineLevel,
    note,
    baselineNote,
    reason,
  });

  const confidenceText = formatConfidencePct(aiRisk?.confidence);
  const probs = formatProbabilities(aiRisk?.probabilities);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setHasSubmitted(true);

    if (!validation.isValid) {
      // Move focus to first invalid field
      if (validation.errors.note) {
        noteRef.current?.focus();
      } else if (validation.errors.reason) {
        reasonRef.current?.focus();
      }
      return;
    }

    if (!validation.isDirty) return;
    onReviewAndSave();
  };

  const handleRadioKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = RISK_LEVEL_ORDER[(idx + 1) % RISK_LEVEL_ORDER.length];
      onChangeLevel(next);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev =
        RISK_LEVEL_ORDER[(idx - 1 + RISK_LEVEL_ORDER.length) % RISK_LEVEL_ORDER.length];
      onChangeLevel(prev);
    }
  };

  const showNoteError = hasSubmitted && Boolean(validation.errors.note);
  const showReasonError =
    (hasSubmitted || (validation.levelChanged && reason.length > 0)) &&
    Boolean(validation.errors.reason);

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-testid="risk-adjustment-form"
      className="flex flex-col gap-5 text-xs font-sans"
    >
      {/* Inline Save Error Banner (keeps form open & preserves input) */}
      {saveError && (
        <div
          role="alert"
          data-testid="risk-save-error"
          className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 flex flex-wrap items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="size-4 text-red-500 shrink-0 mt-0.5 stroke-[1.5]" />
            <div className="flex flex-col gap-0.5">
              <span className="font-semibold text-foreground text-xs">
                Could not save risk assessment
              </span>
              <span className="text-xs text-muted-foreground">{saveError}</span>
            </div>
          </div>
          {onRetrySave && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetrySave}
              disabled={isSubmitting}
              data-testid="risk-error-retry-btn"
              className="h-8 px-2.5 text-xs gap-1.5 border-border bg-card hover:bg-muted text-foreground cursor-pointer shrink-0"
            >
              <RefreshCw className="size-3.5 stroke-[1.5]" />
              <span>Retry</span>
            </Button>
          )}
        </div>
      )}

      {/* Concurrent Edit Conflict Banner */}
      {conflict && (
        <div
          role="alert"
          data-testid="risk-conflict-banner"
          className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex flex-col gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-amber-500 shrink-0 mt-0.5 stroke-[1.5]" />
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-foreground text-xs">
                This assessment was changed by {conflict.actor} at{' '}
                {formatEventDate(conflict.timestamp)} MYT.
              </span>
              <span className="text-xs text-muted-foreground">
                Review their update before saving so you do not overwrite field findings.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowConflictDiff((v) => !v)}
              data-testid="risk-conflict-show-btn"
              className="h-8 px-2.5 text-xs gap-1 border-border bg-card hover:bg-muted text-foreground cursor-pointer"
            >
              <span>{showConflictDiff ? 'Hide their change' : 'Show their change'}</span>
              <ChevronDown
                className={cn(
                  'size-3.5 transition-transform stroke-[1.5]',
                  showConflictDiff && 'rotate-180'
                )}
              />
            </Button>
            {onReloadConflict && (
              <Button
                type="button"
                size="sm"
                onClick={onReloadConflict}
                data-testid="risk-conflict-review-again-btn"
                className="h-8 px-3 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold cursor-pointer"
              >
                Review again
              </Button>
            )}
          </div>

          {showConflictDiff && (
            <div
              data-testid="risk-conflict-details"
              className="p-3 rounded-lg bg-card border border-border flex flex-col gap-2"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Their risk level:</span>
                <PriorityBadge priority={conflict.riskLevel} size="sm" />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">Their note:</span>
                <p className="text-xs text-foreground">{conflict.note}</p>
              </div>
              {conflict.reason && (
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">Their reason:</span>
                  <p className="text-xs text-foreground">{conflict.reason}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Editor Grid: Form left, Read-only AI reference right on wider screens */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 flex flex-col gap-4">
          {/* 1. Risk Level Segmented Radio Group */}
          <div className="flex flex-col gap-2">
            <span id="risk-level-group-label" className="text-xs font-semibold text-foreground">
              Risk level
            </span>
            <div
              role="radiogroup"
              aria-labelledby="risk-level-group-label"
              className="grid grid-cols-3 gap-2"
            >
              {RISK_LEVEL_ORDER.map((level, idx) => {
                const isSelected = selectedLevel === level;
                const isAiChoice = aiRisk?.riskLevel === level;
                return (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => onChangeLevel(level)}
                    onKeyDown={(e) => handleRadioKeyDown(e, idx)}
                    data-testid={`risk-level-option-${level.toLowerCase()}`}
                    className={cn(
                      isTablet ? 'h-11' : 'h-9',
                      'px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isSelected
                        ? 'border-primary bg-primary/10 text-foreground font-semibold'
                        : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <span>{level}</span>
                    {isAiChoice && (
                      <span className="h-5 px-1.5 rounded bg-muted border border-border text-[11px] font-medium text-muted-foreground inline-flex items-center">
                        AI
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. "What did you find on site?" Textarea */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="risk-site-note"
                className="text-xs font-semibold text-foreground"
              >
                What did you find on site?
              </label>
              <span
                className={cn(
                  'text-xs tabular-nums',
                  note.length > RISK_ADJUSTMENT_CONFIG.maxNoteLength
                    ? 'text-red-500 font-medium'
                    : 'text-muted-foreground'
                )}
              >
                {note.length}/{RISK_ADJUSTMENT_CONFIG.maxNoteLength}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Describe the actual situation observed. The original AI summary is preserved separately.
            </p>
            <textarea
              ref={noteRef}
              id="risk-site-note"
              rows={3}
              value={note}
              onChange={(e) => onChangeNote(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={showNoteError}
              aria-describedby={showNoteError ? 'risk-site-note-error' : undefined}
              data-testid="risk-note-textarea"
              placeholder="State what was observed in the frame or confirmed on site..."
              className={cn(
                'w-full p-2.5 rounded-lg border bg-background text-foreground text-xs leading-5 resize-y focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60',
                showNoteError ? 'border-red-500' : 'border-border'
              )}
            />
            {showNoteError && (
              <p
                id="risk-site-note-error"
                role="alert"
                data-testid="risk-note-error"
                className="text-xs text-red-500 font-medium"
              >
                {validation.errors.note}
              </p>
            )}
          </div>

          {/* 3. "Reason for the change" Textarea */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="risk-change-reason"
                className="text-xs font-semibold text-foreground"
              >
                Reason for the change{' '}
                <span className="font-normal text-muted-foreground">
                  {validation.levelChanged ? '(Required)' : '(Optional)'}
                </span>
              </label>
              <span
                className={cn(
                  'text-xs tabular-nums',
                  reason.length > RISK_ADJUSTMENT_CONFIG.maxReasonLength
                    ? 'text-red-500 font-medium'
                    : 'text-muted-foreground'
                )}
              >
                {reason.length}/{RISK_ADJUSTMENT_CONFIG.maxReasonLength}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {validation.levelChanged
                ? `Required when changing the risk level (at least ${RISK_ADJUSTMENT_CONFIG.minReasonLength} characters).`
                : 'Optional when keeping the same risk level.'}
            </p>
            <textarea
              ref={reasonRef}
              id="risk-change-reason"
              rows={2}
              value={reason}
              onChange={(e) => onChangeReason(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={showReasonError}
              aria-describedby={showReasonError ? 'risk-change-reason-error' : undefined}
              data-testid="risk-reason-textarea"
              placeholder="Explain why the AI assessment should be adjusted..."
              className={cn(
                'w-full p-2.5 rounded-lg border bg-background text-foreground text-xs leading-5 resize-y focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60',
                showReasonError ? 'border-red-500' : 'border-border'
              )}
            />
            {showReasonError && (
              <p
                id="risk-change-reason-error"
                role="alert"
                data-testid="risk-reason-error"
                className="text-xs text-red-500 font-medium"
              >
                {validation.errors.reason}
              </p>
            )}
          </div>
        </div>

        {/* Read-only AI Reference Context beside the form */}
        {aiRisk && aiRisk.status === 'done' && (
          <div
            data-testid="risk-editor-ai-reference"
            className="lg:col-span-4 p-4 rounded-lg bg-muted border border-border flex flex-col gap-3"
          >
            <span className="text-xs font-semibold text-foreground">
              AI reference (read-only)
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {aiRisk.riskLevel && <PriorityBadge priority={aiRisk.riskLevel} size="sm" />}
              {confidenceText && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  Confidence {confidenceText}
                </span>
              )}
            </div>

            {probs && (
              <div className="flex flex-col gap-1.5">
                <div
                  role="img"
                  aria-label={probs.ariaLabel}
                  className="h-2 w-full rounded-full overflow-hidden flex bg-card border border-border"
                >
                  {probs.segments.map((seg, idx) => (
                    <div
                      key={seg.level}
                      style={{ width: `${seg.percent}%` }}
                      className={cn(
                        'h-full',
                        seg.isHighest
                          ? 'bg-primary'
                          : idx === 1
                          ? 'bg-muted-foreground/35'
                          : 'bg-muted-foreground/20'
                      )}
                    />
                  ))}
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {probs.summaryText}
                </span>
              </div>
            )}

            <p className="text-xs text-muted-foreground leading-5">
              The original AI result is never overwritten and stays visible alongside your adjustment.
            </p>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onCancel}
          disabled={isSubmitting}
          data-testid="risk-cancel-btn"
          className={cn(
            isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-3.5 text-xs',
            'text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer'
          )}
        >
          Cancel
        </Button>

        <Button
          type="submit"
          size="sm"
          disabled={!validation.isDirty || isSubmitting}
          data-testid="risk-review-save-btn"
          className={cn(
            isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-4 text-xs',
            'bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed'
          )}
        >
          Review and save
        </Button>
      </div>
    </form>
  );
};
