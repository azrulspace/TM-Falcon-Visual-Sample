import type {
  AiRiskProbabilities,
  RiskLevel,
} from '../types/eventDetail.ts';

export const RISK_LEVEL_ORDER: readonly RiskLevel[] = ['Low', 'Medium', 'High'] as const;

export const RISK_ADJUSTMENT_CONFIG = {
  /** Minimum character length for "Reason for the change" when risk level changes */
  minReasonLength: 10,
  /** Maximum character length for "What did you find on site?" note */
  maxNoteLength: 500,
  /** Maximum character length for "Reason for the change" */
  maxReasonLength: 300,
} as const;

export interface FormattedProbabilitySegment {
  level: RiskLevel;
  rawValue: number;
  percent: number;
  isHighest: boolean;
}

export interface FormattedProbabilities {
  segments: FormattedProbabilitySegment[];
  /** Human-readable text line in Low -> Medium -> High order, e.g. "Low 94% · Medium 5% · High 1%" */
  summaryText: string;
  /** Screen-reader alternative for the probabilities bar */
  ariaLabel: string;
}

/**
 * Formats normalized confidence (0..1) or percentage (0..100) into an integer percent string, e.g. "91%".
 */
export function formatConfidencePct(confidence: number | null | undefined): string | null {
  if (confidence === null || confidence === undefined || Number.isNaN(confidence)) {
    return null;
  }
  const pct = confidence <= 1 ? Math.round(confidence * 100) : Math.round(confidence);
  return `${Math.max(0, Math.min(100, pct))}%`;
}

/**
 * Formats AI risk probabilities into ordered [Low, Medium, High] segments,
 * identifying the highest segment for visual emphasis without severity colors.
 */
export function formatProbabilities(
  probabilities: AiRiskProbabilities | null | undefined
): FormattedProbabilities | null {
  if (!probabilities) return null;

  const rawValues: Record<RiskLevel, number> = {
    Low: Number(probabilities.Low ?? 0),
    Medium: Number(probabilities.Medium ?? 0),
    High: Number(probabilities.High ?? 0),
  };

  const maxVal = Math.max(rawValues.Low, rawValues.Medium, rawValues.High);

  const segments: FormattedProbabilitySegment[] = RISK_LEVEL_ORDER.map((level) => {
    const rawValue = rawValues[level];
    const percent = rawValue <= 1 ? Math.round(rawValue * 100) : Math.round(rawValue);
    return {
      level,
      rawValue,
      percent: Math.max(0, Math.min(100, percent)),
      isHighest: rawValue === maxVal && maxVal > 0,
    };
  });

  const summaryText = segments.map((s) => `${s.level} ${s.percent}%`).join(' · ');
  const ariaLabel = `AI risk probabilities: ${segments.map((s) => `${s.level} ${s.percent} percent`).join(', ')}`;

  return { segments, summaryText, ariaLabel };
}

export interface DetectorCountChip {
  label: string;
  count: number;
  displayText: string;
}

/**
 * Formats detector counts (e.g. {"person": 3}) into clean chip entries ("person · 3").
 */
export function formatDetectorCountsToChips(
  counts: Record<string, number> | null | undefined
): DetectorCountChip[] {
  if (!counts) return [];
  return Object.entries(counts)
    .filter(([, count]) => typeof count === 'number' && !Number.isNaN(count))
    .map(([label, count]) => ({
      label,
      count,
      displayText: `${label} · ${count}`,
    }));
}

export interface RiskAdjustmentValidationInput {
  selectedLevel: RiskLevel;
  baselineLevel: RiskLevel | null;
  note: string;
  baselineNote: string;
  reason: string;
}

export interface RiskAdjustmentValidationResult {
  isValid: boolean;
  isDirty: boolean;
  levelChanged: boolean;
  noteChanged: boolean;
  errors: {
    level?: string;
    note?: string;
    reason?: string;
  };
}

/**
 * Validates the inline Risk Adjustment form:
 * - Dirty when either level or trimmed note differs from the current active assessment
 * - Note is required and bounded by maxNoteLength
 * - Reason is REQUIRED (minReasonLength chars) whenever the risk level changes;
 *   optional when only the note is edited, bounded by maxReasonLength.
 */
export function validateRiskAdjustment(
  input: RiskAdjustmentValidationInput
): RiskAdjustmentValidationResult {
  const trimmedNote = input.note.trim();
  const trimmedBaseline = input.baselineNote.trim();
  const trimmedReason = input.reason.trim();

  const levelChanged = input.baselineLevel !== null && input.selectedLevel !== input.baselineLevel;
  const noteChanged = trimmedNote !== trimmedBaseline;
  const isDirty = levelChanged || noteChanged;

  const errors: RiskAdjustmentValidationResult['errors'] = {};

  if (!RISK_LEVEL_ORDER.includes(input.selectedLevel)) {
    errors.level = 'Select a risk level.';
  }

  if (trimmedNote.length === 0) {
    errors.note = 'Describe what was observed on site.';
  } else if (trimmedNote.length > RISK_ADJUSTMENT_CONFIG.maxNoteLength) {
    errors.note = `Keep the note under ${RISK_ADJUSTMENT_CONFIG.maxNoteLength} characters.`;
  }

  if (levelChanged) {
    if (trimmedReason.length === 0) {
      errors.reason = 'Add a reason when changing the risk level.';
    } else if (trimmedReason.length < RISK_ADJUSTMENT_CONFIG.minReasonLength) {
      errors.reason = `Reason must be at least ${RISK_ADJUSTMENT_CONFIG.minReasonLength} characters.`;
    }
  }
  if (trimmedReason.length > RISK_ADJUSTMENT_CONFIG.maxReasonLength) {
    errors.reason = `Keep the reason under ${RISK_ADJUSTMENT_CONFIG.maxReasonLength} characters.`;
  }

  const isValid = Object.keys(errors).length === 0;

  return {
    isValid,
    isDirty,
    levelChanged,
    noteChanged,
    errors,
  };
}

export interface RiskAdjustmentDiff {
  levelChanged: boolean;
  fromLevel: RiskLevel | null;
  toLevel: RiskLevel;
  noteChanged: boolean;
  fromNote: string;
  toNote: string;
  reason: string;
}

/**
 * Computes a clean structured diff for the confirmation dialog.
 */
export function computeRiskAdjustmentDiff(input: {
  fromLevel: RiskLevel | null;
  toLevel: RiskLevel;
  fromNote: string;
  toNote: string;
  reason: string;
}): RiskAdjustmentDiff {
  const cleanFromNote = input.fromNote.trim();
  const cleanToNote = input.toNote.trim();
  return {
    levelChanged: input.fromLevel !== input.toLevel,
    fromLevel: input.fromLevel,
    toLevel: input.toLevel,
    noteChanged: cleanFromNote !== cleanToNote,
    fromNote: cleanFromNote,
    toNote: cleanToNote,
    reason: input.reason.trim(),
  };
}
