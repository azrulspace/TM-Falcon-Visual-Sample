import React, { useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Info, Lock, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { RiskProbabilityBar } from '@/components/events/detail/RiskProbabilityBar';
import { formatEventDate } from '@/lib/dateTime';
import {
  RISK_ADJUSTMENT_CONFIG,
  RISK_LEVEL_ORDER,
  RISK_SEVERITY_TOKENS,
  formatConfidencePct,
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

export const RISK_REASON_PRESETS: ReadonlyArray<{ id: string; label: string; text: string }> = [
  {
    id: 'verified_on_site',
    label: 'Verified on site',
    text: 'Verified on site by field team; actual condition differs from AI assessment.',
  },
  {
    id: 'false_positive',
    label: 'False positive / camera angle',
    text: 'False positive due to camera angle; no actual threat to infrastructure.',
  },
  {
    id: 'authorized_crew',
    label: 'Authorized TM crew',
    text: 'Confirmed authorized TM personnel performing scheduled work near the line.',
  },
  {
    id: 'active_hazard',
    label: 'Active hazard near line',
    text: 'Active hazard observed near power line or pole requiring immediate attention.',
  },
];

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
  saveErrorIsPermission?: boolean;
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
  saveErrorIsPermission = false,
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

  const hasAiPanel = Boolean(aiRisk && aiRisk.status === 'done');
  const showNoteError =
    (hasSubmitted || note.length > RISK_ADJUSTMENT_CONFIG.maxNoteLength) &&
    Boolean(validation.errors.note);
  const showReasonError =
    (hasSubmitted ||
      reason.length > RISK_ADJUSTMENT_CONFIG.maxReasonLength ||
      (validation.levelChanged && reason.trim().length > 0)) &&
    Boolean(validation.errors.reason);
  const differsFromAi = Boolean(aiRisk?.riskLevel && selectedLevel !== aiRisk.riskLevel);
  const canSubmit = validation.isDirty && validation.isValid && !isSubmitting;

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-testid="risk-adjustment-form"
      className="flex flex-col gap-5 text-xs font-sans"
    >
      {/* Inline Save Error or Lost-Permission Banner (keeps form open & preserves input) */}
      {saveError && (
        <div
          role="alert"
          data-testid={saveErrorIsPermission ? 'risk-permission-error' : 'risk-save-error'}
          className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 flex flex-wrap items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {saveErrorIsPermission ? (
              <Lock className="size-4 text-red-500 shrink-0 mt-0.5 stroke-[1.5]" />
            ) : (
              <AlertTriangle className="size-4 text-red-500 shrink-0 mt-0.5 stroke-[1.5]" />
            )}
            <div className="flex flex-col gap-0.5">
              <span className="font-semibold text-foreground text-xs">
                {saveErrorIsPermission
                  ? 'Permission required'
                  : 'Could not save risk assessment'}
              </span>
              <span className="text-xs text-muted-foreground">{saveError}</span>
            </div>
          </div>
          {!saveErrorIsPermission && onRetrySave && (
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

      {/* Main Editor Grid: 60/40 split when AI panel exists, clean full-width in Add mode */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={cn(hasAiPanel ? 'xl:col-span-7' : 'xl:col-span-12', 'flex flex-col gap-4')}>
          {/* 1. Risk Level Segmented Radio Group with severity dots, AI tag & primary ring */}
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
                const token = RISK_SEVERITY_TOKENS[level];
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
                        ? 'border-primary ring-1 ring-primary bg-primary/10 text-foreground font-semibold'
                        : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn('size-2 rounded-full shrink-0', token.dotClass)}
                    />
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
            {differsFromAi && aiRisk?.riskLevel && (
              <div
                data-testid="risk-differs-from-ai-hint"
                className="flex items-center gap-1.5 text-xs text-muted-foreground pt-0.5"
              >
                <Info className="size-3.5 text-primary shrink-0 stroke-[1.5]" />
                <span>Different from the AI assessment ({aiRisk.riskLevel})</span>
              </div>
            )}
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
              {hasAiPanel
                ? 'This note is shown as the current summary. The AI summary is kept.'
                : 'This note is shown as the current summary.'}
            </p>
            <textarea
              ref={noteRef}
              id="risk-site-note"
              rows={3}
              maxLength={RISK_ADJUSTMENT_CONFIG.maxNoteLength}
              value={note}
              onChange={(e) =>
                onChangeNote(e.target.value.slice(0, RISK_ADJUSTMENT_CONFIG.maxNoteLength))
              }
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
                : !hasAiPanel && baselineLevel === null
                ? 'Optional context for this manual assessment.'
                : 'Optional when keeping the same risk level.'}
            </p>
            <div
              role="group"
              aria-label="Quick reason presets"
              data-testid="risk-reason-presets"
              className="flex flex-wrap items-center gap-1.5"
            >
              {RISK_REASON_PRESETS.map((preset) => {
                const isActive = reason.trim() === preset.text;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => onChangeReason(preset.text)}
                    data-testid={`risk-reason-preset-${preset.id}`}
                    aria-pressed={isActive}
                    className={cn(
                      isTablet ? 'h-9 px-3 text-xs' : 'h-7 px-2.5 text-xs',
                      'rounded-md border font-medium transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isActive
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <textarea
              ref={reasonRef}
              id="risk-change-reason"
              rows={2}
              maxLength={RISK_ADJUSTMENT_CONFIG.maxReasonLength}
              value={reason}
              onChange={(e) =>
                onChangeReason(e.target.value.slice(0, RISK_ADJUSTMENT_CONFIG.maxReasonLength))
              }
              disabled={isSubmitting}
              aria-invalid={showReasonError}
              aria-describedby={showReasonError ? 'risk-change-reason-error' : undefined}
              data-testid="risk-reason-textarea"
              placeholder={
                !hasAiPanel && baselineLevel === null
                  ? 'Add optional context for this assessment...'
                  : 'Explain why the AI assessment should be adjusted...'
              }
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

        {/* Read-only AI Reference Context beside the form (40% desktop, stacked <1280px) */}
        {aiRisk && aiRisk.status === 'done' && (
          <div
            data-testid="risk-editor-ai-reference"
            className="xl:col-span-5 p-4 rounded-lg bg-muted border border-border flex flex-col gap-3"
          >
            <span className="text-xs font-semibold text-foreground">AI assessment</span>

            <div className="flex flex-wrap items-center gap-2">
              {aiRisk.riskLevel && <PriorityBadge priority={aiRisk.riskLevel} size="sm" />}
              {confidenceText && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  Confidence {confidenceText}
                </span>
              )}
            </div>

            <RiskProbabilityBar
              probabilities={aiRisk.probabilities}
              chosenLevel={aiRisk.riskLevel}
              compact={true}
              showLabel={true}
            />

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

        <Tooltip>
          <TooltipTrigger
            render={
              <span className="inline-flex">
                <Button
                  type="submit"
                  size="sm"
                  disabled={!canSubmit}
                  data-testid="risk-review-save-btn"
                  aria-description={!canSubmit ? validation.disabledReason : undefined}
                  className={cn(
                    isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-4 text-xs',
                    'bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed'
                  )}
                >
                  Review and save
                </Button>
              </span>
            }
          />
          {!canSubmit && !isSubmitting && (
            <TooltipContent side="top" className="text-xs font-sans">
              {validation.disabledReason || 'Complete the required fields first.'}
            </TooltipContent>
          )}
        </Tooltip>
      </div>
    </form>
  );
};
