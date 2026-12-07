/**
 * Local preventive work adapter, saved in this browser. Every write checks the role and the
 * current step, so a direct request cannot skip a step or act without permission.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { canThreat } from '../threats/rules.ts';
import { PREVENTIVE_CFG, PREVENTIVE_MESSAGES } from './config.ts';
import { REQUEST_TRANSITIONS, moveStage, nextId, todayMyt, validateNewRequest, validateRecord, validateSchedule, validateWorkflow } from './rules.ts';
import type { InstallationRequest, NewRequestInput, NewWorkflowInput, PreventiveDocument, RequestAction, WorkflowItem } from './types.ts';

export class PreventiveError extends Error {
  readonly code: 'forbidden' | 'validation' | 'wrong_stage' | 'not_found' | 'not_available';
  constructor(code: PreventiveError['code'], message: string) {
    super(message);
    this.name = 'PreventiveError';
    this.code = code;
  }
}

export interface ActionPayload {
  reason?: string;
  date?: string;
  record?: { rollerCode: string; protectionId: string | null; lengthM: number | null; installedAt: string; note: string };
}

export interface PreventiveApi {
  readonly available: boolean;
  getSnapshot(): PreventiveDocument;
  subscribe(listener: () => void): () => void;
  setActor(role: UserRole, name: string): void;
  createRequest(input: NewRequestInput): Promise<InstallationRequest>;
  actOnRequest(id: string, action: RequestAction, payload?: ActionPayload): Promise<InstallationRequest>;
  createWorkflowItem(input: NewWorkflowInput): Promise<WorkflowItem>;
  moveWorkflowItem(id: string, direction: 1 | -1): Promise<WorkflowItem>;
  resetToSeed(): void;
}

const ACTION_TEXT: Record<RequestAction, string> = {
  approve: 'Approved the installation',
  reject: 'Rejected the request',
  schedule: 'Arranged the installation date',
  record: 'Inserted the installation record',
  complete: 'Completed the installation',
};

function parse(text: string | null): PreventiveDocument | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<PreventiveDocument>;
    return value.schemaVersion === PREVENTIVE_CFG.schemaVersion && Array.isArray(value.requests) && Array.isArray(value.workflow) ? (value as PreventiveDocument) : null;
  } catch {
    return null;
  }
}

export function createLocalPreventiveApi(options: { seed: () => PreventiveDocument; storage?: TextStorage; now?: () => Date; latencyMs?: number }): PreventiveApi {
  const storage = options.storage ?? createMemoryTextStorage(PREVENTIVE_CFG.storageKey);
  const now = options.now ?? (() => new Date());
  const latency = options.latencyMs ?? 0;
  const listeners = new Set<() => void>();
  let doc = parse(storage.read()) ?? options.seed();
  let actor: { role: UserRole; name: string } = { role: 'Viewer', name: 'Viewer (sample)' };

  const wait = () => new Promise((resolve) => setTimeout(resolve, latency));
  const commit = (next: PreventiveDocument) => {
    doc = { ...next, revision: doc.revision + 1 };
    try {
      storage.write(JSON.stringify(doc));
    } catch {
      // Storage can be full or blocked. The change lasts until reload.
    }
    listeners.forEach((listener) => listener());
  };
  const require = (ok: boolean) => {
    if (!ok) throw new PreventiveError('forbidden', PREVENTIVE_MESSAGES.forbidden);
  };

  return {
    available: true,
    getSnapshot: () => doc,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setActor(role, name) {
      actor = { role, name };
    },
    async createRequest(input) {
      await wait();
      require(canThreat(actor.role, input.threatId, 'preventive.request'));
      const errors = validateNewRequest(input);
      if (Object.keys(errors).length) throw new PreventiveError('validation', Object.values(errors)[0]!);
      const at = now().toISOString();
      const request: InstallationRequest = {
        id: nextId('REQ', doc.requests.map((item) => item.id)),
        ...input,
        reason: input.reason.trim(),
        stage: 'Requested',
        requestedBy: actor.name,
        requestedAt: at,
        history: [{ at, by: actor.name, action: 'Requested the installation' }],
      };
      commit({ ...doc, requests: [request, ...doc.requests] });
      return request;
    },
    async actOnRequest(id, action, payload = {}) {
      await wait();
      const current = doc.requests.find((item) => item.id === id);
      if (!current) throw new PreventiveError('not_found', 'This request does not exist.');
      const rule = REQUEST_TRANSITIONS[action];
      require(rule.requires.some((fn) => canThreat(actor.role, current.threatId, fn)));
      if (current.stage !== rule.from) throw new PreventiveError('wrong_stage', PREVENTIVE_MESSAGES.wrongStage);
      const at = now().toISOString();
      const next: InstallationRequest = { ...current, stage: rule.to };
      let note: string | undefined;
      if (action === 'approve') Object.assign(next, { approvedBy: actor.name, approvedAt: at });
      if (action === 'reject') {
        if (!payload.reason?.trim()) throw new PreventiveError('validation', PREVENTIVE_MESSAGES.rejectReasonRequired);
        next.rejectReason = payload.reason.trim();
        note = next.rejectReason;
      }
      if (action === 'schedule') {
        const error = validateSchedule(payload.date ?? '', todayMyt(now()));
        if (error) throw new PreventiveError('validation', error);
        Object.assign(next, { scheduledFor: payload.date, scheduledBy: actor.name });
        note = payload.date;
      }
      if (action === 'record') {
        const record = payload.record;
        const errors = validateRecord({ lengthM: record?.lengthM ?? null, installedAt: record?.installedAt ?? '' }, todayMyt(now()));
        if (!record || Object.keys(errors).length) throw new PreventiveError('validation', Object.values(errors)[0] ?? PREVENTIVE_MESSAGES.lengthRequired);
        next.record = { rollerCode: record.rollerCode, protectionId: record.protectionId, lengthM: record.lengthM!, installedAt: record.installedAt, note: record.note.trim(), recordedBy: actor.name, recordedAt: at };
        note = `${record.lengthM} m installed`;
      }
      if (action === 'complete') Object.assign(next, { completedBy: actor.name, completedAt: at });
      next.history = [{ at, by: actor.name, action: ACTION_TEXT[action], ...(note ? { note } : {}) }, ...current.history];
      commit({ ...doc, requests: doc.requests.map((item) => (item.id === id ? next : item)) });
      return next;
    },
    async createWorkflowItem(input) {
      await wait();
      require(canThreat(actor.role, input.threatId, 'preventive.manage'));
      const errors = validateWorkflow(input);
      if (Object.keys(errors).length) throw new PreventiveError('validation', Object.values(errors)[0]!);
      const at = now().toISOString();
      const item: WorkflowItem = {
        id: nextId('WF', doc.workflow.map((entry) => entry.id)),
        ...input,
        title: input.title.trim(),
        note: input.note.trim(),
        stage: 'To do',
        createdBy: actor.name,
        createdAt: at,
        history: [{ at, by: actor.name, action: input.sourceEventId ? 'Started from the event' : 'Created' }],
      };
      commit({ ...doc, workflow: [item, ...doc.workflow] });
      return item;
    },
    async moveWorkflowItem(id, direction) {
      await wait();
      const current = doc.workflow.find((item) => item.id === id);
      if (!current) throw new PreventiveError('not_found', 'This item does not exist.');
      require(canThreat(actor.role, current.threatId, 'preventive.manage'));
      const stage = moveStage(current.stage, direction);
      if (!stage) throw new PreventiveError('wrong_stage', PREVENTIVE_MESSAGES.wrongStage);
      const at = now().toISOString();
      const next: WorkflowItem = { ...current, stage, history: [{ at, by: actor.name, action: `Moved to ${stage}` }, ...current.history] };
      commit({ ...doc, workflow: doc.workflow.map((item) => (item.id === id ? next : item)) });
      return next;
    },
    resetToSeed() {
      commit(options.seed());
    },
  };
}

/** Production adapter while no preventive service exists: reads nothing, refuses writes. */
export const readOnlyPreventiveApi: PreventiveApi = {
  available: false,
  getSnapshot: () => ({ schemaVersion: PREVENTIVE_CFG.schemaVersion, revision: 0, requests: [], workflow: [] }),
  subscribe: () => () => undefined,
  setActor: () => undefined,
  createRequest: () => Promise.reject(new PreventiveError('not_available', PREVENTIVE_MESSAGES.notAvailable)),
  actOnRequest: () => Promise.reject(new PreventiveError('not_available', PREVENTIVE_MESSAGES.notAvailable)),
  createWorkflowItem: () => Promise.reject(new PreventiveError('not_available', PREVENTIVE_MESSAGES.notAvailable)),
  moveWorkflowItem: () => Promise.reject(new PreventiveError('not_available', PREVENTIVE_MESSAGES.notAvailable)),
  resetToSeed: () => undefined,
};
