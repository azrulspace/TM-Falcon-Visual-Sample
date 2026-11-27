import type {
  AiRiskAssessment,
  NewerAiAssessmentNotice,
  RiskHistoryEntry,
  RiskLevel,
  UserRiskAdjustment,
} from '../types/eventDetail.ts';
import type { EventRiskDataScenario } from '../preview/eventRisk/eventRiskPreviewConfig.ts';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface RiskAssessmentCapabilities {
  canAdjust: boolean;
  canRestore: boolean;
  canViewHistory: boolean;
}

export interface RiskAssessmentState {
  adjustment: UserRiskAdjustment | null;
  history: RiskHistoryEntry[];
  newerAiUnapplied: NewerAiAssessmentNotice | null;
  version: number;
}

export interface AdjustRiskParams {
  eventId: string;
  aiRisk: AiRiskAssessment | null;
  capturedAt?: string | null;
  riskLevel: RiskLevel;
  note: string;
  reason: string;
  actor: string;
  actorRole?: string;
  expectedVersion: number;
  simMode?: 'error' | 'conflict' | 'forbidden' | null;
  delayMsOverride?: number;
}

export interface RiskConflictPayload {
  actor: string;
  timestamp: string;
  riskLevel: RiskLevel;
  note: string;
  reason?: string;
  version: number;
}

export type AdjustRiskResult =
  | {
      ok: true;
      adjustment: UserRiskAdjustment;
      history: RiskHistoryEntry[];
      newerAiUnapplied: NewerAiAssessmentNotice | null;
    }
  | {
      ok: false;
      code: 'ERROR' | 'CONFLICT' | 'FORBIDDEN' | 'NOT_IMPLEMENTED';
      message: string;
      conflict?: RiskConflictPayload;
    };

export interface RestoreAiRiskParams {
  eventId: string;
  aiRisk: AiRiskAssessment | null;
  capturedAt?: string | null;
  actor: string;
  actorRole?: string;
  restoreNote?: string;
  delayMsOverride?: number;
}

export type RestoreAiRiskResult =
  | {
      ok: true;
      adjustment: null;
      history: RiskHistoryEntry[];
      newerAiUnapplied: NewerAiAssessmentNotice | null;
    }
  | {
      ok: false;
      code: 'ERROR' | 'FORBIDDEN' | 'NOT_IMPLEMENTED';
      message: string;
    };

export interface RiskAssessmentAdapter {
  readonly mode: 'real' | 'preview';
  readonly capabilities: RiskAssessmentCapabilities;
  getState(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): Promise<RiskAssessmentState>;
  adjustRisk(params: AdjustRiskParams): Promise<AdjustRiskResult>;
  restoreAiRisk(params: RestoreAiRiskParams): Promise<RestoreAiRiskResult>;
  getHistory(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): Promise<RiskHistoryEntry[]>;
  resetEventPreview?: (eventId: string) => void;
  seedScenario?: (
    eventId: string,
    scenario: EventRiskDataScenario,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ) => RiskAssessmentState;
}

function buildBaselineHistory(
  eventId: string,
  aiRisk: AiRiskAssessment | null,
  capturedAt?: string | null
): RiskHistoryEntry[] {
  if (!aiRisk || aiRisk.status !== 'done' || !aiRisk.riskLevel) {
    return [];
  }
  return [
    {
      id: `ai-baseline-${eventId.toUpperCase()}`,
      kind: 'ai_generated',
      riskLevel: aiRisk.riskLevel,
      previousLevel: null,
      summaryOrNote: aiRisk.summary || 'Automated AI risk assessment.',
      previousNote: null,
      reason: null,
      actor: 'AI',
      timestamp: aiRisk.analyzedAt || capturedAt || '2026-11-26T15:01:00+08:00',
      confidence: aiRisk.confidence,
      probabilities: aiRisk.probabilities,
      model: aiRisk.model,
      version: 0,
      applied: true,
    },
  ];
}

/**
 * Finds the latest unapplied AI reassessment if one exists after a user adjustment.
 */
export function findNewerUnappliedAi(
  adjustment: UserRiskAdjustment | null,
  history: RiskHistoryEntry[]
): NewerAiAssessmentNotice | null {
  if (!adjustment) return null;
  const entry = history.find((h) => h.kind === 'ai_reassessed' && h.applied === false);
  if (!entry) return null;
  return {
    riskLevel: entry.riskLevel,
    confidence: entry.confidence ?? null,
    probabilities: entry.probabilities ?? null,
    summary: entry.summaryOrNote,
    model: entry.model || 'AI risk service',
    timestamp: entry.timestamp,
    applied: false,
  };
}

/**
 * Determines which single history entry ID is currently in effect ("Current" chip).
 * Rules (Section 5 & Section 6):
 * - If a user adjustment is active, the latest `user_adjusted` entry is Current.
 * - Otherwise, the latest applied AI entry (`ai_reassessed` with applied !== false,
 *   or `ai_generated`) is Current (even if a `restored_ai` audit entry is newer,
 *   or the restored entry's target AI result is restored as effective).
 */
export function getCurrentHistoryEntryId(
  adjustment: UserRiskAdjustment | null,
  history: RiskHistoryEntry[]
): string | null {
  if (history.length === 0) return null;
  if (adjustment) {
    const latestAdj = history.find((e) => e.kind === 'user_adjusted');
    return latestAdj ? latestAdj.id : history[0].id;
  }
  // When not adjusted, latest applied AI entry (or ai_generated) is in effect
  const latestAppliedAi = history.find(
    (e) =>
      (e.kind === 'ai_reassessed' && e.applied !== false) ||
      e.kind === 'ai_generated'
  );
  return latestAppliedAi ? latestAppliedAi.id : history[0].id;
}

/**
 * Production adapter placeholder.
 * Backend endpoints for adjusting/restoring event risk do not exist yet,
 * so `canAdjust` and `canRestore` are truthfully `false` and ZERO unwired URLs are called.
 */
export class RealRiskAssessmentAdapter implements RiskAssessmentAdapter {
  readonly mode = 'real' as const;
  readonly capabilities: RiskAssessmentCapabilities = {
    canAdjust: false,
    canRestore: false,
    canViewHistory: true,
  };

  async getState(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): Promise<RiskAssessmentState> {
    return {
      adjustment: null,
      history: buildBaselineHistory(eventId, aiRisk, capturedAt),
      newerAiUnapplied: null,
      version: 0,
    };
  }

  async adjustRisk(): Promise<AdjustRiskResult> {
    return {
      ok: false,
      code: 'NOT_IMPLEMENTED',
      message: 'Adjusting is not available yet.',
    };
  }

  async restoreAiRisk(): Promise<RestoreAiRiskResult> {
    return {
      ok: false,
      code: 'NOT_IMPLEMENTED',
      message: 'Adjusting is not available yet.',
    };
  }

  async getHistory(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): Promise<RiskHistoryEntry[]> {
    return buildBaselineHistory(eventId, aiRisk, capturedAt);
  }
}

const LOCAL_PERSISTENT_STORAGE_PREFIX = 'falcon_event_risk_v1:';
const PREVIEW_STORAGE_PREFIX = 'falcon_preview_risk_v2:';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function getDefaultLocalStorage(): StorageLike {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return createMemoryStorage();
}

function getDefaultSessionStorage(): StorageLike {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    return window.sessionStorage;
  }
  return createMemoryStorage();
}

interface StoredPreviewRecord {
  adjustment: UserRiskAdjustment | null;
  history: RiskHistoryEntry[];
  version: number;
}

export interface PersistedEventRiskSummary {
  eventId: string;
  adjustment: UserRiskAdjustment;
  aiLevel: RiskLevel;
  aiConfidence: number | null;
}

/**
 * Reads all persisted user risk adjustments from localStorage so EventsContext
 * (Event Inbox & Case Detail) stays synchronized immediately on page reload.
 */
export function readAllPersistedRiskAdjustments(): PersistedEventRiskSummary[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  const results: PersistedEventRiskSummary[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(LOCAL_PERSISTENT_STORAGE_PREFIX)) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as StoredPreviewRecord;
      if (!parsed?.adjustment) continue;
      const eventId = key.slice(LOCAL_PERSISTENT_STORAGE_PREFIX.length);
      const aiEntry = Array.isArray(parsed.history)
        ? parsed.history.find((h) => h.kind === 'ai_generated')
        : undefined;
      results.push({
        eventId,
        adjustment: parsed.adjustment,
        aiLevel: aiEntry?.riskLevel ?? parsed.adjustment.previousLevel ?? 'Low',
        aiConfidence: aiEntry?.confidence ?? null,
      });
    }
  } catch {
    // Ignore storage read errors
  }
  return results;
}

/**
 * Active client-persisted adapter (default working mode).
 * Keeps the RiskAssessmentAdapter contract ready for backend HTTP swap while
 * enabling Adjust, Restore, and append-only History Log persistence in localStorage.
 */
export class LocalPersistentRiskAdapter implements RiskAssessmentAdapter {
  readonly mode = 'real' as const;
  readonly capabilities: RiskAssessmentCapabilities = {
    canAdjust: true,
    canRestore: true,
    canViewHistory: true,
  };

  private storage: StorageLike;
  private memoryCache = new Map<string, StoredPreviewRecord>();
  private delayMs: number;

  constructor(options?: { storage?: StorageLike; delayMs?: number }) {
    this.storage = options?.storage ?? getDefaultLocalStorage();
    this.delayMs = options?.delayMs ?? 100;
  }

  private keyFor(eventId: string): string {
    return `${LOCAL_PERSISTENT_STORAGE_PREFIX}${eventId.toUpperCase()}`;
  }

  private readRecord(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): StoredPreviewRecord {
    const key = this.keyFor(eventId);
    const cached = this.memoryCache.get(key);
    if (cached) return cached;

    try {
      const raw = this.storage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredPreviewRecord;
        if (parsed && Array.isArray(parsed.history)) {
          const rec: StoredPreviewRecord = {
            adjustment: parsed.adjustment ?? null,
            history: parsed.history,
            version: typeof parsed.version === 'number' ? parsed.version : 0,
          };
          this.memoryCache.set(key, rec);
          return rec;
        }
      }
    } catch {
      // Fall back to baseline
    }

    return {
      adjustment: null,
      history: buildBaselineHistory(eventId, aiRisk, capturedAt),
      version: 0,
    };
  }

  private writeRecord(eventId: string, record: StoredPreviewRecord): void {
    const key = this.keyFor(eventId);
    this.memoryCache.set(key, record);
    try {
      this.storage.setItem(key, JSON.stringify(record));
    } catch {
      // Ignore storage quota errors
    }
  }

  private async wait(overrideMs?: number): Promise<void> {
    const ms = overrideMs !== undefined ? overrideMs : this.delayMs;
    if (ms > 0) {
      await new Promise((r) => setTimeout(r, ms));
    }
  }

  async getState(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): Promise<RiskAssessmentState> {
    const rec = this.readRecord(eventId, aiRisk, capturedAt);
    return {
      adjustment: rec.adjustment,
      history: rec.history,
      newerAiUnapplied: findNewerUnappliedAi(rec.adjustment, rec.history),
      version: rec.version,
    };
  }

  async adjustRisk(params: AdjustRiskParams): Promise<AdjustRiskResult> {
    await this.wait(params.delayMsOverride);

    const current = this.readRecord(params.eventId, params.aiRisk, params.capturedAt);

    if (params.expectedVersion !== current.version && current.adjustment) {
      return {
        ok: false,
        code: 'CONFLICT',
        message: 'Another user updated this assessment.',
        conflict: {
          actor: current.adjustment.adjustedBy,
          timestamp: current.adjustment.adjustedAt,
          riskLevel: current.adjustment.riskLevel,
          note: current.adjustment.note,
          reason: current.adjustment.reason,
          version: current.version,
        },
      };
    }

    const nowIso = new Date().toISOString();
    const nextVersion = current.version + 1;
    const previousLevel: RiskLevel | null =
      current.adjustment?.riskLevel ?? params.aiRisk?.riskLevel ?? null;
    const previousNote = current.adjustment?.note ?? params.aiRisk?.summary ?? '';

    const adjustment: UserRiskAdjustment = {
      riskLevel: params.riskLevel,
      note: params.note.trim(),
      reason: params.reason.trim(),
      adjustedBy: params.actor,
      adjustedByRole: params.actorRole,
      adjustedAt: nowIso,
      version: nextVersion,
      previousLevel,
      isPreview: false,
    };

    const entry: RiskHistoryEntry = {
      id: `adj-${params.eventId.toUpperCase()}-${nextVersion}-${Date.now()}`,
      kind: 'user_adjusted',
      riskLevel: adjustment.riskLevel,
      previousLevel,
      summaryOrNote: adjustment.note,
      previousNote: previousNote || null,
      reason: adjustment.reason || null,
      actor: adjustment.adjustedBy,
      actorRole: adjustment.adjustedByRole,
      timestamp: nowIso,
      version: nextVersion,
      isPreview: false,
    };

    const history = [entry, ...current.history];
    this.writeRecord(params.eventId, {
      adjustment,
      history,
      version: nextVersion,
    });

    return {
      ok: true,
      adjustment,
      history,
      newerAiUnapplied: findNewerUnappliedAi(adjustment, history),
    };
  }

  async restoreAiRisk(params: RestoreAiRiskParams): Promise<RestoreAiRiskResult> {
    await this.wait(params.delayMsOverride);

    const current = this.readRecord(params.eventId, params.aiRisk, params.capturedAt);
    const aiLevel: RiskLevel = params.aiRisk?.riskLevel ?? 'Low';
    const nowIso = new Date().toISOString();
    const nextVersion = current.version + 1;

    const entry: RiskHistoryEntry = {
      id: `restore-${params.eventId.toUpperCase()}-${nextVersion}-${Date.now()}`,
      kind: 'restored_ai',
      riskLevel: aiLevel,
      previousLevel: current.adjustment?.riskLevel ?? null,
      summaryOrNote: params.aiRisk?.summary || 'Restored original AI assessment.',
      previousNote: current.adjustment?.note ?? null,
      reason: params.restoreNote?.trim() || null,
      actor: params.actor,
      actorRole: params.actorRole,
      timestamp: nowIso,
      version: nextVersion,
      isPreview: false,
    };

    const history = [entry, ...current.history];
    this.writeRecord(params.eventId, {
      adjustment: null,
      history,
      version: nextVersion,
    });

    return {
      ok: true,
      adjustment: null,
      history,
      newerAiUnapplied: null,
    };
  }

  async getHistory(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): Promise<RiskHistoryEntry[]> {
    return this.readRecord(eventId, aiRisk, capturedAt).history;
  }
}

/**
 * Preview adapter (active ONLY behind explicit preview flag, never in default prod build).
 * Stores state in memory + sessionStorage so reloads persist within a review session
 * and "Reset preview" clears it. Sample text is strictly generic (no invented people/incidents).
 */
export class PreviewRiskAssessmentAdapter implements RiskAssessmentAdapter {
  readonly mode = 'preview' as const;
  readonly capabilities: RiskAssessmentCapabilities = {
    canAdjust: true,
    canRestore: true,
    canViewHistory: true,
  };

  private storage: StorageLike;
  private memoryCache = new Map<string, StoredPreviewRecord>();
  private delayMs: number;

  constructor(options?: { storage?: StorageLike; delayMs?: number }) {
    this.storage = options?.storage ?? getDefaultSessionStorage();
    this.delayMs = options?.delayMs ?? 120;
  }

  private keyFor(eventId: string): string {
    return `${PREVIEW_STORAGE_PREFIX}${eventId.toUpperCase()}`;
  }

  private readRecord(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): StoredPreviewRecord {
    const key = this.keyFor(eventId);
    const cached = this.memoryCache.get(key);
    if (cached) return cached;

    try {
      const raw = this.storage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredPreviewRecord;
        if (parsed && Array.isArray(parsed.history)) {
          const rec: StoredPreviewRecord = {
            adjustment: parsed.adjustment ?? null,
            history: parsed.history,
            version: typeof parsed.version === 'number' ? parsed.version : 0,
          };
          this.memoryCache.set(key, rec);
          return rec;
        }
      }
    } catch {
      // Fall back to baseline
    }

    return {
      adjustment: null,
      history: buildBaselineHistory(eventId, aiRisk, capturedAt),
      version: 0,
    };
  }

  private writeRecord(eventId: string, record: StoredPreviewRecord): void {
    const key = this.keyFor(eventId);
    this.memoryCache.set(key, record);
    try {
      this.storage.setItem(key, JSON.stringify(record));
    } catch {
      // Ignore quota errors
    }
  }

  resetEventPreview(eventId: string): void {
    const key = this.keyFor(eventId);
    this.memoryCache.delete(key);
    try {
      this.storage.removeItem(key);
    } catch {
      // Ignore
    }
  }

  /**
   * Seeds deterministic generic preview data for Preview Lab scenarios.
   * Never fabricates real people or incidents — all sample entries carry `isPreview: true`.
   */
  seedScenario(
    eventId: string,
    scenario: EventRiskDataScenario,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): RiskAssessmentState {
    const baseline = buildBaselineHistory(eventId, aiRisk, capturedAt);
    const baseLevel: RiskLevel = aiRisk?.riskLevel ?? 'Low';
    const baseSummary = aiRisk?.summary || 'Automated AI risk assessment.';
    const upperId = eventId.toUpperCase();

    if (
      scenario === 'ai_only' ||
      scenario === 'ai_pending' ||
      scenario === 'ai_failed' ||
      scenario === 'no_ai' ||
      scenario === 'linked_case_open' ||
      scenario === 'linked_case_closed'
    ) {
      const rec: StoredPreviewRecord = {
        adjustment: null,
        history: baseline,
        version: 0,
      };
      this.writeRecord(eventId, rec);
      return {
        adjustment: null,
        history: baseline,
        newerAiUnapplied: null,
        version: 0,
      };
    }

    const sampleAdjustment: UserRiskAdjustment = {
      riskLevel: 'Medium',
      note: 'Sample preview note summarizing the on-site verification for review.',
      reason: 'Sample preview reason explaining why the risk level differs from the AI output.',
      adjustedBy: 'Session reviewer',
      adjustedByRole: 'Admin',
      adjustedAt: '2026-11-26T15:18:00+08:00',
      version: 1,
      previousLevel: baseLevel,
      isPreview: true,
    };

    const sampleAdjustedEntry: RiskHistoryEntry = {
      id: `preview-adj-${upperId}-1`,
      kind: 'user_adjusted',
      riskLevel: 'Medium',
      previousLevel: baseLevel,
      summaryOrNote: sampleAdjustment.note,
      previousNote: baseSummary,
      reason: sampleAdjustment.reason,
      actor: sampleAdjustment.adjustedBy,
      actorRole: sampleAdjustment.adjustedByRole,
      timestamp: sampleAdjustment.adjustedAt,
      version: 1,
      isPreview: true,
    };

    if (scenario === 'adjusted') {
      const history = [sampleAdjustedEntry, ...baseline];
      const rec: StoredPreviewRecord = { adjustment: sampleAdjustment, history, version: 1 };
      this.writeRecord(eventId, rec);
      return {
        adjustment: sampleAdjustment,
        history,
        newerAiUnapplied: null,
        version: 1,
      };
    }

    if (scenario === 'adjusted_reassessed') {
      const reassessedEntry: RiskHistoryEntry = {
        id: `preview-reassessed-${upperId}-2`,
        kind: 'ai_reassessed',
        riskLevel: 'High',
        previousLevel: baseLevel,
        summaryOrNote:
          'Sample preview reassessment output from a newer model run (not applied because the event was adjusted).',
        previousNote: null,
        reason: null,
        actor: 'AI',
        timestamp: '2026-11-26T15:26:00+08:00',
        confidence: 0.7,
        probabilities: { Low: 0.08, Medium: 0.22, High: 0.7 },
        model: aiRisk?.model || 'openai/gpt-6-luna-decisions-20261006',
        version: 1,
        applied: false,
        isPreview: true,
      };
      const history = [reassessedEntry, sampleAdjustedEntry, ...baseline];
      const rec: StoredPreviewRecord = { adjustment: sampleAdjustment, history, version: 1 };
      this.writeRecord(eventId, rec);
      return {
        adjustment: sampleAdjustment,
        history,
        newerAiUnapplied: findNewerUnappliedAi(sampleAdjustment, history),
        version: 1,
      };
    }

    // scenario === 'restored' (includes all 4 entry types for full history review!)
    const reassessedEntry: RiskHistoryEntry = {
      id: `preview-reassessed-${upperId}-2`,
      kind: 'ai_reassessed',
      riskLevel: 'High',
      previousLevel: baseLevel,
      summaryOrNote:
        'Sample preview reassessment output from a newer model run (not applied while user adjustment was active).',
      previousNote: null,
      reason: null,
      actor: 'AI',
      timestamp: '2026-11-26T15:26:00+08:00',
      confidence: 0.7,
      probabilities: { Low: 0.08, Medium: 0.22, High: 0.7 },
      model: aiRisk?.model || 'openai/gpt-6-luna-decisions-20261006',
      version: 1,
      applied: false,
      isPreview: true,
    };

    const restoredEntry: RiskHistoryEntry = {
      id: `preview-restored-${upperId}-3`,
      kind: 'restored_ai',
      riskLevel: baseLevel,
      previousLevel: 'Medium',
      summaryOrNote: baseSummary,
      previousNote: sampleAdjustment.note,
      reason: 'Sample preview restore note: returning to the original AI assessment.',
      actor: 'Session reviewer',
      actorRole: 'Admin',
      timestamp: '2026-11-26T15:35:00+08:00',
      version: 2,
      isPreview: true,
    };

    const history = [restoredEntry, reassessedEntry, sampleAdjustedEntry, ...baseline];
    const rec: StoredPreviewRecord = { adjustment: null, history, version: 2 };
    this.writeRecord(eventId, rec);
    return {
      adjustment: null,
      history,
      newerAiUnapplied: null,
      version: 2,
    };
  }

  private async wait(overrideMs?: number): Promise<void> {
    const ms = overrideMs !== undefined ? overrideMs : this.delayMs;
    if (ms > 0) {
      await new Promise((r) => setTimeout(r, ms));
    }
  }

  async getState(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): Promise<RiskAssessmentState> {
    const rec = this.readRecord(eventId, aiRisk, capturedAt);
    return {
      adjustment: rec.adjustment,
      history: rec.history,
      newerAiUnapplied: findNewerUnappliedAi(rec.adjustment, rec.history),
      version: rec.version,
    };
  }

  async adjustRisk(params: AdjustRiskParams): Promise<AdjustRiskResult> {
    await this.wait(params.delayMsOverride);

    if (params.simMode === 'error') {
      return {
        ok: false,
        code: 'ERROR',
        message: 'The risk service did not respond. Your input has been kept.',
      };
    }

    if (params.simMode === 'forbidden') {
      return {
        ok: false,
        code: 'FORBIDDEN',
        message:
          'Permission denied: your account no longer has permission to adjust risk assessments.',
      };
    }

    const current = this.readRecord(params.eventId, params.aiRisk, params.capturedAt);

    if (params.simMode === 'conflict') {
      return {
        ok: false,
        code: 'CONFLICT',
        message: 'Another user updated this assessment.',
        conflict: {
          actor: 'Another reviewer (preview)',
          timestamp: new Date().toISOString(),
          riskLevel: 'Medium',
          note: 'Sample preview update saved in another session before your submission.',
          reason: 'Sample preview conflict reason for concurrent edit verification.',
          version: current.version + 1,
        },
      };
    }

    if (params.expectedVersion !== current.version && current.adjustment) {
      return {
        ok: false,
        code: 'CONFLICT',
        message: 'Another user updated this assessment.',
        conflict: {
          actor: current.adjustment.adjustedBy,
          timestamp: current.adjustment.adjustedAt,
          riskLevel: current.adjustment.riskLevel,
          note: current.adjustment.note,
          reason: current.adjustment.reason,
          version: current.version,
        },
      };
    }

    const nowIso = new Date().toISOString();
    const nextVersion = current.version + 1;
    const previousLevel: RiskLevel | null =
      current.adjustment?.riskLevel ?? params.aiRisk?.riskLevel ?? null;
    const previousNote = current.adjustment?.note ?? params.aiRisk?.summary ?? '';

    const adjustment: UserRiskAdjustment = {
      riskLevel: params.riskLevel,
      note: params.note.trim(),
      reason: params.reason.trim(),
      adjustedBy: params.actor,
      adjustedByRole: params.actorRole,
      adjustedAt: nowIso,
      version: nextVersion,
      previousLevel,
      isPreview: true,
    };

    const entry: RiskHistoryEntry = {
      id: `adj-${params.eventId.toUpperCase()}-${nextVersion}-${Date.now()}`,
      kind: 'user_adjusted',
      riskLevel: adjustment.riskLevel,
      previousLevel,
      summaryOrNote: adjustment.note,
      previousNote: previousNote || null,
      reason: adjustment.reason || null,
      actor: adjustment.adjustedBy,
      actorRole: adjustment.adjustedByRole,
      timestamp: nowIso,
      version: nextVersion,
      isPreview: true,
    };

    const history = [entry, ...current.history];
    this.writeRecord(params.eventId, {
      adjustment,
      history,
      version: nextVersion,
    });

    return {
      ok: true,
      adjustment,
      history,
      newerAiUnapplied: findNewerUnappliedAi(adjustment, history),
    };
  }

  async restoreAiRisk(params: RestoreAiRiskParams): Promise<RestoreAiRiskResult> {
    await this.wait(params.delayMsOverride);

    const current = this.readRecord(params.eventId, params.aiRisk, params.capturedAt);
    const aiLevel: RiskLevel = params.aiRisk?.riskLevel ?? 'Low';
    const nowIso = new Date().toISOString();
    const nextVersion = current.version + 1;

    const entry: RiskHistoryEntry = {
      id: `restore-${params.eventId.toUpperCase()}-${nextVersion}-${Date.now()}`,
      kind: 'restored_ai',
      riskLevel: aiLevel,
      previousLevel: current.adjustment?.riskLevel ?? null,
      summaryOrNote: params.aiRisk?.summary || 'Restored original AI assessment.',
      previousNote: current.adjustment?.note ?? null,
      reason: params.restoreNote?.trim() || null,
      actor: params.actor,
      actorRole: params.actorRole,
      timestamp: nowIso,
      version: nextVersion,
      isPreview: true,
    };

    const history = [entry, ...current.history];
    this.writeRecord(params.eventId, {
      adjustment: null,
      history,
      version: nextVersion,
    });

    return {
      ok: true,
      adjustment: null,
      history,
      newerAiUnapplied: null,
    };
  }

  async getHistory(
    eventId: string,
    aiRisk: AiRiskAssessment | null,
    capturedAt?: string | null
  ): Promise<RiskHistoryEntry[]> {
    return this.readRecord(eventId, aiRisk, capturedAt).history;
  }
}

export function createRiskAssessmentAdapter(isPreviewActive: boolean): RiskAssessmentAdapter {
  return isPreviewActive
    ? new PreviewRiskAssessmentAdapter()
    : new LocalPersistentRiskAdapter();
}
