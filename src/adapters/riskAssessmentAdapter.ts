import type {
  AiRiskAssessment,
  RiskHistoryEntry,
  RiskLevel,
  UserRiskAdjustment,
} from '../types/eventDetail.ts';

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
}

export type RestoreAiRiskResult =
  | {
      ok: true;
      adjustment: null;
      history: RiskHistoryEntry[];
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
      reason: null,
      actor: aiRisk.model || 'AI risk service',
      timestamp: aiRisk.analyzedAt || capturedAt || new Date().toISOString(),
      confidence: aiRisk.confidence,
      model: aiRisk.model,
      version: 0,
    },
  ];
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
    };
  }

  async adjustRisk(): Promise<AdjustRiskResult> {
    return {
      ok: false,
      code: 'NOT_IMPLEMENTED',
      message: 'Not available yet',
    };
  }

  async restoreAiRisk(): Promise<RestoreAiRiskResult> {
    return {
      ok: false,
      code: 'NOT_IMPLEMENTED',
      message: 'Not available yet',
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

const PREVIEW_STORAGE_PREFIX = 'falcon_preview_risk_v1:';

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

function getDefaultStorage(): StorageLike {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return createMemoryStorage();
}

interface StoredPreviewRecord {
  adjustment: UserRiskAdjustment | null;
  history: RiskHistoryEntry[];
  version: number;
}

/**
 * Preview adapter (active ONLY behind explicit `previewDataMode` or `?preview=1`).
 * Persists user risk adjustments, restore events, and full audit history in localStorage
 * without ever overwriting the original AI assessment.
 */
export class PreviewRiskAssessmentAdapter implements RiskAssessmentAdapter {
  readonly mode = 'preview' as const;
  readonly capabilities: RiskAssessmentCapabilities = {
    canAdjust: true,
    canRestore: true,
    canViewHistory: true,
  };

  private storage: StorageLike;
  private delayMs: number;

  constructor(options?: { storage?: StorageLike; delayMs?: number }) {
    this.storage = options?.storage ?? getDefaultStorage();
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
    try {
      const raw = this.storage.getItem(this.keyFor(eventId));
      if (raw) {
        const parsed = JSON.parse(raw) as StoredPreviewRecord;
        if (parsed && Array.isArray(parsed.history)) {
          return {
            adjustment: parsed.adjustment ?? null,
            history: parsed.history,
            version: typeof parsed.version === 'number' ? parsed.version : 0,
          };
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
    try {
      this.storage.setItem(this.keyFor(eventId), JSON.stringify(record));
    } catch {
      // Ignore quota errors
    }
  }

  private async wait(): Promise<void> {
    if (this.delayMs > 0) {
      await new Promise((r) => setTimeout(r, this.delayMs));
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
    };
  }

  async adjustRisk(params: AdjustRiskParams): Promise<AdjustRiskResult> {
    await this.wait();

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
        message: 'Permission denied: your account does not have permission to adjust risk assessments.',
      };
    }

    const current = this.readRecord(params.eventId, params.aiRisk, params.capturedAt);

    if (params.simMode === 'conflict') {
      return {
        ok: false,
        code: 'CONFLICT',
        message: 'Another operator updated this assessment.',
        conflict: {
          actor: 'Nurul Huda',
          timestamp: new Date().toISOString(),
          riskLevel: 'Medium',
          note: 'Two pedestrians stopped briefly under the overhead span before moving on.',
          reason: 'Verified via live camera feed.',
          version: current.version + 1,
        },
      };
    }

    if (params.expectedVersion !== current.version && current.adjustment) {
      return {
        ok: false,
        code: 'CONFLICT',
        message: 'Another operator updated this assessment.',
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
    const previousLevel: RiskLevel =
      current.adjustment?.riskLevel ?? params.aiRisk?.riskLevel ?? 'Low';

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
      reason: adjustment.reason || null,
      actor: adjustment.adjustedBy,
      actorRole: adjustment.adjustedByRole,
      timestamp: nowIso,
      version: nextVersion,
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
    };
  }

  async restoreAiRisk(params: RestoreAiRiskParams): Promise<RestoreAiRiskResult> {
    await this.wait();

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
      reason: 'Restored original AI risk assessment.',
      actor: params.actor,
      actorRole: params.actorRole,
      timestamp: nowIso,
      version: nextVersion,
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

export function createRiskAssessmentAdapter(isPreviewMode: boolean): RiskAssessmentAdapter {
  return isPreviewMode ? new PreviewRiskAssessmentAdapter() : new RealRiskAssessmentAdapter();
}
