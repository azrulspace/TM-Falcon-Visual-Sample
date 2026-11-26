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

/**
 * Shared severity tokens matching PriorityBadge.tsx (Low blue, Medium amber, High orange).
 * Never uses primary brand blue for probability bars.
 */
export const RISK_SEVERITY_TOKENS: Record<
  RiskLevel,
  {
    fillClass: string;
    dotClass: string;
    hex: string;
  }
> = {
  Low: {
    fillClass: 'bg-[#38bdf8]',
    dotClass: 'bg-[#38bdf8]',
    hex: '#38bdf8',
  },
  Medium: {
    fillClass: 'bg-[#f59e0b]',
    dotClass: 'bg-[#f59e0b]',
    hex: '#f59e0b',
  },
  High: {
    fillClass: 'bg-[#f97316]',
    dotClass: 'bg-[#f97316]',
    hex: '#f97316',
  },
};

export interface FormattedProbabilitySegment {
  level: RiskLevel;
  rawValue: number;
  /** True stored integer percentage (e.g. 94, 5, 1) — always shown in text/legend */
  percent: number;
  /** Visual width percentage after applying minVisiblePx floor taken from the largest segment */
  visualWidthPct: number;
  /** True when segment > 0 and below natural minVisiblePx */
  isMinWidthApplied: boolean;
  isHighest: boolean;
  isChosen: boolean;
  fillClass: string;
  dotClass: string;
}

export interface FormattedProbabilities {
  segments: FormattedProbabilitySegment[];
  /** Human-readable text line in Low -> Medium -> High order, e.g. "Low 94% · Medium 5% · High 1%" */
  summaryText: string;
  /** Screen-reader alternative for the probabilities bar */
  ariaLabel: string;
  /** Sum of stored integer percentages */
  totalPercent: number;
  /** True when stored probabilities do not add up to 100% (tolerance ±1%) */
  doesNotSumTo100: boolean;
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
 * Computes stacked probability bar segments in fixed Low -> Medium -> High order.
 * - Any positive tiny segment receives at least `minVisiblePx` (default 6px) on a
 *   `referenceWidthPx` bar (default 300px => 2% floor), taken from the largest segment.
 * - Text/legend always displays the true stored percentage.
 */
export function formatProbabilities(
  probabilities: AiRiskProbabilities | null | undefined,
  options?: {
    chosenLevel?: RiskLevel | null;
    minVisiblePx?: number;
    referenceWidthPx?: number;
  }
): FormattedProbabilities | null {
  if (!probabilities) return null;

  const minVisiblePx = options?.minVisiblePx ?? 6;
  const referenceWidthPx = options?.referenceWidthPx ?? 300;
  const minFloorPct = (minVisiblePx / referenceWidthPx) * 100;

  const rawValues: Record<RiskLevel, number> = {
    Low: Number(probabilities.Low ?? 0),
    Medium: Number(probabilities.Medium ?? 0),
    High: Number(probabilities.High ?? 0),
  };

  const maxVal = Math.max(rawValues.Low, rawValues.Medium, rawValues.High);
  const percents: Record<RiskLevel, number> = {
    Low: Math.max(0, Math.min(100, rawValues.Low <= 1 ? Math.round(rawValues.Low * 100) : Math.round(rawValues.Low))),
    Medium: Math.max(0, Math.min(100, rawValues.Medium <= 1 ? Math.round(rawValues.Medium * 100) : Math.round(rawValues.Medium))),
    High: Math.max(0, Math.min(100, rawValues.High <= 1 ? Math.round(rawValues.High * 100) : Math.round(rawValues.High))),
  };

  const totalPercent = percents.Low + percents.Medium + percents.High;
  const doesNotSumTo100 = totalPercent > 0 && Math.abs(totalPercent - 100) > 1;

  // Normalize visual widths to 100% scale, then apply minVisiblePx floor taken from largest segment
  const baseSum = totalPercent > 0 ? totalPercent : 100;
  const visualWidths: Record<RiskLevel, number> = {
    Low: (percents.Low / baseSum) * 100,
    Medium: (percents.Medium / baseSum) * 100,
    High: (percents.High / baseSum) * 100,
  };

  const minApplied: Record<RiskLevel, boolean> = { Low: false, Medium: false, High: false };

  let largestLevel: RiskLevel = 'Low';
  for (const lvl of RISK_LEVEL_ORDER) {
    if (visualWidths[lvl] > visualWidths[largestLevel]) {
      largestLevel = lvl;
    }
  }

  let borrowed = 0;
  for (const lvl of RISK_LEVEL_ORDER) {
    if (percents[lvl] > 0 && visualWidths[lvl] < minFloorPct && lvl !== largestLevel) {
      const delta = minFloorPct - visualWidths[lvl];
      visualWidths[lvl] = minFloorPct;
      borrowed += delta;
      minApplied[lvl] = true;
    }
  }
  if (borrowed > 0) {
    visualWidths[largestLevel] = Math.max(minFloorPct, visualWidths[largestLevel] - borrowed);
  }

  const segments: FormattedProbabilitySegment[] = RISK_LEVEL_ORDER.map((level) => {
    const rawValue = rawValues[level];
    const percent = percents[level];
    const isHighest = rawValue === maxVal && maxVal > 0;
    const isChosen = options?.chosenLevel ? options.chosenLevel === level : isHighest;
    return {
      level,
      rawValue,
      percent,
      visualWidthPct: Number(visualWidths[level].toFixed(2)),
      isMinWidthApplied: minApplied[level],
      isHighest,
      isChosen,
      fillClass: RISK_SEVERITY_TOKENS[level].fillClass,
      dotClass: RISK_SEVERITY_TOKENS[level].dotClass,
    };
  });

  const summaryText = segments.map((s) => `${s.level} ${s.percent}%`).join(' · ');
  const ariaLabel = `Probability by risk level: ${segments
    .map((s) => `${s.level} ${s.percent} percent`)
    .join(', ')}`;

  return {
    segments,
    summaryText,
    ariaLabel,
    totalPercent,
    doesNotSumTo100,
  };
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
  disabledReason?: string;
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
  let disabledReason: string | undefined;
  if (!isDirty) {
    disabledReason = 'Change the level or the note first.';
  } else if (!isValid) {
    disabledReason = errors.note || errors.reason || errors.level;
  }

  return {
    isValid,
    isDirty,
    levelChanged,
    noteChanged,
    disabledReason,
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

/**
 * Computes effective assessment level for an event (layers, never overwrite).
 * Latest user adjustment takes precedence over latest AI assessment.
 */
export function getEffectiveRiskLevel(input: {
  aiLevel: RiskLevel | null;
  adjustedLevel?: RiskLevel | null;
}): { level: RiskLevel | null; source: 'user' | 'ai' | 'none' } {
  if (input.adjustedLevel) {
    return { level: input.adjustedLevel, source: 'user' };
  }
  if (input.aiLevel) {
    return { level: input.aiLevel, source: 'ai' };
  }
  return { level: null, source: 'none' };
}
