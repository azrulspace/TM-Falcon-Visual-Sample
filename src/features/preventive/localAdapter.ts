/**
 * Local preventive work adapter, saved in this browser. Every write checks the role and the
 * current step, so a direct request cannot skip a step or act without permission.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { FIELD_TEAMS } from '../field/config.ts';
import { canThreat } from '../threats/rules.ts';
import { PREVENTIVE_CFG, PREVENTIVE_MESSAGES } from './config.ts';
import { REQUEST_TRANSITIONS, moveStage, nextId, todayMyt, validateNewRequest, validateSchedule, validateWorkflow } from './rules.ts';
import type { HistoryEntry, InstallationRequest, NewRequestInput, NewWorkflowInput, PreventiveDocument, RequestAction, WorkflowItem } from './types.ts';

const ACTION_TEXT: Record<RequestAction, string> = { approve: 'Approved and scheduled', reject: 'Rejected', record: 'Installation recorded' };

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
  /** The field team that installs, given on approval. */
  team?: string;
  /** The protection that was just added to the asset register. */
  record?: { rollerCode: string; protectionId: string; rollerCount?: number; protectedLengthM?: number; rollerCodes?: string[]; photosBefore?: string[]; photosAfter?: string[] };
}

export interface PreventiveApi {
  readonly available: boolean;
  getSnapshot(): PreventiveDocument;
  subscribe(listener: () => void): () => void;
  setActor(role: UserRole, name: string): void;
  createRequest(input: NewRequestInput): Promise<InstallationRequest>;
  actOnRequest(id: string, action: RequestAction, payload?: ActionPayload): Promise<InstallationRequest>;
  /** A new date for an approved request, for example after the team could not do the job. */
  rescheduleRequest(id: string, date: string): Promise<InstallationRequest>;
  createWorkflowItem(input: NewWorkflowInput): Promise<WorkflowItem>;
  moveWorkflowItem(id: string, direction: 1 | -1): Promise<WorkflowItem>;
  resetToSeed(): void;
}

/** The role label without its sample mark, as the records show it. */
const personName = (name: string) => name.replace(' (sample)', '');

/** A request approved before a team was given goes to the first sample team. */
const withTeam = (item: InstallationRequest): InstallationRequest => (item.plannedFor && !item.assignedTeam ? { ...item, assignedTeam: FIELD_TEAMS[0] } : item);

function parse(text: string | null): PreventiveDocument | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<PreventiveDocument>;
    return value.schemaVersion === PREVENTIVE_CFG.schemaVersion && Array.isArray(value.requests) && Array.isArray(value.workflow)
      ? { ...(value as PreventiveDocument), requests: value.requests.map(withTeam) }
      : null;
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
  const entry = (at: string, action: string, note?: string): HistoryEntry => ({ at, by: personName(actor.name), action, role: actor.role, ...(note ? { note } : {}) });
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
      const { lat, lng, ...event } = input.event!;
      const at = now().toISOString();
      const request: InstallationRequest = {
        id: nextId('PPR', doc.requests.map((item) => item.id)),
        threatId: input.threatId,
        siteId: input.siteId,
        lat,
        lng,
        event,
        reason: input.reason.trim(),
        stage: 'Requested',
        requestedBy: personName(actor.name),
        requestedAt: at,
        ...(input.source ? { source: input.source } : {}),
        ...(input.cableId ? { cableId: input.cableId } : {}),
        ...(input.street ? { street: input.street } : {}),
        history: [entry(at, 'Requested')],
      };
      commit({ ...doc, requests: [request, ...doc.requests] });
      return request;
    },
    async actOnRequest(id, action, payload = {}) {
      await wait();
      const current = doc.requests.find((item) => item.id === id);
      if (!current) throw new PreventiveError('not_found', 'This request does not exist.');
      const rule = REQUEST_TRANSITIONS[action];
      require(canThreat(actor.role, current.threatId, rule.requires));
      if (current.stage !== rule.from) throw new PreventiveError('wrong_stage', PREVENTIVE_MESSAGES.wrongStage);
      const at = now().toISOString();
      const by = personName(actor.name);
      const next: InstallationRequest = { ...current, stage: rule.to };
      if (action === 'approve') {
        const error = validateSchedule(payload.date ?? '', todayMyt(now()));
        if (error) throw new PreventiveError('validation', error);
        Object.assign(next, { approvedBy: by, approvedAt: at, plannedFor: payload.date, ...(payload.team?.trim() ? { assignedTeam: payload.team.trim() } : {}) });
      }
      if (action === 'reject') {
        if (!payload.reason?.trim()) throw new PreventiveError('validation', PREVENTIVE_MESSAGES.rejectReasonRequired);
        Object.assign(next, { rejectedBy: by, rejectedAt: at, rejectReason: payload.reason.trim() });
      }
      if (action === 'record') {
        if (!payload.record) throw new PreventiveError('validation', PREVENTIVE_MESSAGES.recordRequired);
        next.record = { ...payload.record, recordedBy: by, recordedAt: at };
      }
      const note = action === 'approve' ? [payload.date, next.assignedTeam].filter(Boolean).join(' · ') : action === 'reject' ? payload.reason?.trim() : next.record?.rollerCode;
      next.history = [entry(at, ACTION_TEXT[action], note), ...(current.history ?? [])];
      commit({ ...doc, requests: doc.requests.map((item) => (item.id === id ? next : item)) });
      return next;
    },
    async rescheduleRequest(id, date) {
      await wait();
      const current = doc.requests.find((item) => item.id === id);
      if (!current) throw new PreventiveError('not_found', 'This request does not exist.');
      require(canThreat(actor.role, current.threatId, 'preventive.approve'));
      if (current.stage !== 'Approved') throw new PreventiveError('wrong_stage', PREVENTIVE_MESSAGES.wrongStage);
      const error = validateSchedule(date, todayMyt(now()));
      if (error) throw new PreventiveError('validation', error);
      const next: InstallationRequest = { ...current, plannedFor: date, history: [entry(now().toISOString(), 'New date', date), ...(current.history ?? [])] };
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
        history: [{ at, by: actor.name, action: input.sourceEventId ? 'Started from the event' : 'Created', role: actor.role }],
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
      const next: WorkflowItem = { ...current, stage, history: [{ at, by: actor.name, action: `Moved to ${stage}`, role: actor.role }, ...current.history] };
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
  getSnapshot: () => emptyDocument,
  subscribe: () => () => undefined,
  setActor: () => undefined,
  createRequest: () => Promise.reject(new PreventiveError('not_available', PREVENTIVE_MESSAGES.notAvailable)),
  actOnRequest: () => Promise.reject(new PreventiveError('not_available', PREVENTIVE_MESSAGES.notAvailable)),
  rescheduleRequest: () => Promise.reject(new PreventiveError('not_available', PREVENTIVE_MESSAGES.notAvailable)),
  createWorkflowItem: () => Promise.reject(new PreventiveError('not_available', PREVENTIVE_MESSAGES.notAvailable)),
  moveWorkflowItem: () => Promise.reject(new PreventiveError('not_available', PREVENTIVE_MESSAGES.notAvailable)),
  resetToSeed: () => undefined,
};

/** One object, so a reader sees no change between two reads. */
const emptyDocument: PreventiveDocument = { schemaVersion: PREVENTIVE_CFG.schemaVersion, revision: 0, requests: [], workflow: [] };
