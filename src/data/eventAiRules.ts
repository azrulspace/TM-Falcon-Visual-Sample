/**
 * AI risk level of camera alarms (SCRUM 438). Pure functions, no React.
 * Edge sends the result as `ai.*` attributes. The Platform copies the level once at ingest
 * and builds a read model from the raw keys. A bad AI value never refuses the event.
 */

export type RiskLevel = 'low' | 'medium' | 'high';

export interface EventAiRecord {
  status: 'done' | 'failed';
  level: RiskLevel | null;
  /** Each value from 0 to 1. */
  probabilities: { High: number; Medium: number; Low: number } | null;
  /** From 0 to 1. */
  confidence: number | null;
  summary: string | null;
  model: string | null;
  summaryModel: string | null;
  /** Shown only in Vendor data. */
  criteria: string | null;
  error: string | null;
}

/** One constant per key, so a renamed key is changed in one place. */
export const AI_KEYS = {
  status: 'ai.status',
  riskLevel: 'ai.riskLevel',
  probabilities: 'ai.probabilities',
  confidence: 'ai.confidence',
  summary: 'ai.summary',
  model: 'ai.model',
  summaryModel: 'ai.summaryModel',
  criteria: 'ai.criteria',
  error: 'ai.error',
} as const;

/** Limits from the Edge contract. */
export const ATTRIBUTE_LIMITS = { maxKeys: 128, maxValueLength: 256, maxAiKeys: 9, maxTypeLength: 100 } as const;

const LEVELS: Record<string, RiskLevel> = { Low: 'low', Medium: 'medium', High: 'high' };

/**
 * The stored level: `low`, `medium` or `high` only when `ai.status` is exactly `done` and
 * `ai.riskLevel` is exactly Low, Medium or High (case sensitive). Anything else gives null.
 */
export function riskLevelOf(attributes: Record<string, string> | null | undefined): RiskLevel | null {
  if (!attributes || attributes[AI_KEYS.status] !== 'done') return null;
  const raw = attributes[AI_KEYS.riskLevel];
  return raw !== undefined && Object.prototype.hasOwnProperty.call(LEVELS, raw) ? LEVELS[raw] : null;
}

/** True when the event carries at least one `ai.` key. */
export function hasAiKeys(attributes: Record<string, string> | null | undefined): boolean {
  return Boolean(attributes) && Object.keys(attributes!).some((key) => key.startsWith('ai.'));
}

function parseProbabilities(text: string | undefined): EventAiRecord['probabilities'] {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Record<string, unknown>;
    const keys = ['High', 'Medium', 'Low'] as const;
    if (!value || typeof value !== 'object') return null;
    const numbers = keys.map((key) => value[key]);
    if (numbers.some((n) => typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 1)) return null;
    return { High: numbers[0] as number, Medium: numbers[1] as number, Low: numbers[2] as number };
  } catch {
    return null;
  }
}

function parseConfidence(text: string | undefined): number | null {
  if (text === undefined || text.trim() === '') return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
}

const textOrNull = (value: string | undefined) => (value !== undefined && value.trim() !== '' ? value : null);

/**
 * The AI read model, or null when the event has no `ai.` keys. A bad probabilities JSON gives
 * `probabilities` null only, a confidence outside 0 to 1 gives `confidence` null only.
 */
export function aiRecordOf(attributes: Record<string, string> | null | undefined): EventAiRecord | null {
  if (!attributes || !hasAiKeys(attributes)) return null;
  const status = attributes[AI_KEYS.status] === 'done' ? 'done' : 'failed';
  return {
    status,
    level: riskLevelOf(attributes),
    probabilities: status === 'done' ? parseProbabilities(attributes[AI_KEYS.probabilities]) : null,
    confidence: status === 'done' ? parseConfidence(attributes[AI_KEYS.confidence]) : null,
    summary: textOrNull(attributes[AI_KEYS.summary]),
    model: textOrNull(attributes[AI_KEYS.model]),
    summaryModel: textOrNull(attributes[AI_KEYS.summaryModel]),
    criteria: textOrNull(attributes[AI_KEYS.criteria]),
    error: textOrNull(attributes[AI_KEYS.error]),
  };
}

/** "Low", "Medium" or "High" for a stored level. */
export const levelLabel = (level: RiskLevel): 'Low' | 'Medium' | 'High' => (level === 'high' ? 'High' : level === 'medium' ? 'Medium' : 'Low');

/** Whole percent, for example 0.94 gives "94%". */
export const percent = (value: number) => `${Math.round(value * 100)}%`;

/** "High 1% · Medium 3% · Low 96%". */
export function formatProbabilities(p: NonNullable<EventAiRecord['probabilities']>): string {
  return `High ${percent(p.High)} · Medium ${percent(p.Medium)} · Low ${percent(p.Low)}`;
}

export interface AiSectionModel {
  status: 'done' | 'failed';
  /** "Low", "Medium", "High" or "Not rated". Null when failed. */
  badge: string | null;
  summary: string | null;
  /** Muted note: the error. */
  note: string | null;
  /** Grid rows in order. criteria is never shown here. */
  rows: Array<{ label: 'Probabilities' | 'Confidence' | 'Risk model' | 'Summary model'; value: string }>;
}

/**
 * What the AI risk section renders for a record (SCRUM 438 scope item 4). Null when the event
 * has no ai keys. Failed: no badge and no grid. A failed summary hides the Summary model row.
 */
export function aiSectionModel(ai: EventAiRecord | null | undefined): AiSectionModel | null {
  if (!ai) return null;
  if (ai.status === 'failed') return { status: 'failed', badge: null, summary: null, note: ai.error, rows: [] };
  const rows: AiSectionModel['rows'] = [];
  if (ai.probabilities) rows.push({ label: 'Probabilities', value: formatProbabilities(ai.probabilities) });
  if (ai.confidence !== null) rows.push({ label: 'Confidence', value: percent(ai.confidence) });
  if (ai.model) rows.push({ label: 'Risk model', value: ai.model });
  if (ai.summary && ai.summaryModel) rows.push({ label: 'Summary model', value: ai.summaryModel });
  return { status: 'done', badge: ai.level ? levelLabel(ai.level) : 'Not rated', summary: ai.summary, note: ai.summary ? null : ai.error, rows };
}
