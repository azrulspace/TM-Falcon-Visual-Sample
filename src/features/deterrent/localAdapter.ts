/**
 * Local roller record adapter, saved in this browser. Every write checks the role and validates,
 * the way a server would. Production uses the read only adapter below.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { FIELD_TEAMS } from '../field/config.ts';
import { canThreat } from '../threats/rules.ts';
import type { ThreatFunction } from '../threats/types.ts';
import { DETERRENT_CFG, DETERRENT_MESSAGES, INSTALLED_REASON } from './config.ts';
import { localMinute, validateDecision, validateInspection, validateObservation, validatePlan, validateResult } from './rules.ts';
import type { CrossingObservation, DeterrentDocument, InspectionDecision, InspectionPlan, InspectionResultInput, InspectionStatus, NewInspectionInput, NewObservationInput, RollerInspection } from './types.ts';

export class DeterrentError extends Error {
  readonly code: 'forbidden' | 'validation' | 'wrong_status' | 'not_available';
  constructor(code: DeterrentError['code'], message: string) {
    super(message);
    this.name = 'DeterrentError';
    this.code = code;
  }
}

export interface DeterrentApi {
  readonly available: boolean;
  getSnapshot(): DeterrentDocument;
  subscribe(listener: () => void): () => void;
  setActor(role: UserRole, name: string): void;
  requestInspection(input: NewInspectionInput): Promise<RollerInspection>;
  /** Confirm a requested inspection with its date and team, return it or reject it. */
  reviewInspection(id: string, decision: InspectionDecision, note: string, plan?: InspectionPlan): Promise<RollerInspection>;
  /** A new date for a confirmed inspection. The team stays. */
  rescheduleInspection(id: string, date: string): Promise<RollerInspection>;
  /** Send a returned inspection again with a new reason. */
  resendInspection(id: string, reason: string): Promise<RollerInspection>;
  completeInspection(id: string, input: InspectionResultInput): Promise<RollerInspection>;
  /** The first inspection of a roller, written when its installation is recorded. */
  recordInstalled(rollerKey: string, installedAt: string): Promise<RollerInspection>;
  recordObservation(input: NewObservationInput): Promise<CrossingObservation>;
  resetToSeed(): void;
}

/** An inspection confirmed before a team was given goes to the first sample team. */
const withTeam = (item: RollerInspection): RollerInspection => (item.status === 'Confirmed' && !item.assignedTeam ? { ...item, assignedTeam: FIELD_TEAMS[0] } : item);

function parse(text: string | null): DeterrentDocument | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<DeterrentDocument>;
    return value.schemaVersion === DETERRENT_CFG.schemaVersion && Array.isArray(value.inspections) && Array.isArray(value.observations) && value.rollerStatus
      ? { ...(value as DeterrentDocument), inspections: value.inspections.map(withTeam) }
      : null;
  } catch {
    return null;
  }
}

const nextId = (prefix: string, ids: string[]) => `${prefix}-${String(ids.reduce((max, id) => Math.max(max, Number(id.replace(/\D/g, '')) || 0), 0) + 1).padStart(4, '0')}`;

export function createLocalDeterrentApi(options: { seed: () => DeterrentDocument; storage?: TextStorage; now?: () => Date; latencyMs?: number }): DeterrentApi {
  const storage = options.storage ?? createMemoryTextStorage(DETERRENT_CFG.storageKey);
  const now = options.now ?? (() => new Date());
  const listeners = new Set<() => void>();
  let doc = parse(storage.read()) ?? options.seed();
  let actor: { role: UserRole; name: string } = { role: 'Viewer', name: 'Viewer (sample)' };

  const wait = () => new Promise((resolve) => setTimeout(resolve, options.latencyMs ?? 0));
  const commit = (next: DeterrentDocument) => {
    doc = { ...next, revision: doc.revision + 1 };
    try {
      storage.write(JSON.stringify(doc));
    } catch {
      // Storage can be full or blocked. The change lasts until reload.
    }
    listeners.forEach((listener) => listener());
  };
  const person = () => actor.name.replace(' (sample)', '');
  const guard = (errors: Record<string, string | undefined>, fn: ThreatFunction = 'deterrent.observe') => {
    if (!canThreat(actor.role, 'animal', fn)) throw new DeterrentError('forbidden', DETERRENT_MESSAGES.forbidden);
    const first = Object.values(errors).find(Boolean);
    if (first) throw new DeterrentError('validation', first);
  };
  const addInspection = (record: Omit<RollerInspection, 'id' | 'requestedBy' | 'requestedAt'>) => {
    const saved: RollerInspection = { ...record, id: nextId('INS', doc.inspections.map((item) => item.id)), requestedBy: person(), requestedAt: now().toISOString() };
    commit({ ...doc, inspections: [saved, ...doc.inspections] });
    return saved;
  };
  const changeInspection = (id: string, from: InspectionStatus, change: Partial<RollerInspection>) => {
    const current = doc.inspections.find((item) => item.id === id);
    if (current?.status !== from) throw new DeterrentError('wrong_status', DETERRENT_MESSAGES.wrongStatus);
    const saved = { ...current, ...change };
    commit({ ...doc, inspections: doc.inspections.map((item) => (item.id === id ? saved : item)) });
    return saved;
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
    async requestInspection(input) {
      await wait();
      guard(validateInspection(input, doc.inspections));
      return addInspection({ rollerKey: input.rollerKey, status: 'Requested', reason: input.reason.trim(), inspectedAt: null, inspectedBy: null, condition: null, findings: '' });
    },
    async reviewInspection(id, decision, note, plan) {
      await wait();
      guard({ note: validateDecision(decision, note), ...(decision === 'Confirmed' ? validatePlan(plan, localMinute(now()).slice(0, 10)) : {}) }, 'deterrent.schedule');
      return changeInspection(id, 'Requested', { status: decision, reviewedBy: person(), reviewedAt: now().toISOString(), reviewNote: note.trim(), ...(decision === 'Confirmed' ? { plannedFor: plan!.date, assignedTeam: plan!.team } : {}) });
    },
    async rescheduleInspection(id, date) {
      await wait();
      guard({ date: validatePlan({ date, team: 'any' }, localMinute(now()).slice(0, 10)).date }, 'deterrent.schedule');
      return changeInspection(id, 'Confirmed', { plannedFor: date });
    },
    async resendInspection(id, reason) {
      await wait();
      guard({ reason: validateInspection({ rollerKey: 'any', reason }).reason });
      return changeInspection(id, 'Returned', { status: 'Requested', reason: reason.trim(), requestedBy: person(), requestedAt: now().toISOString() });
    },
    async completeInspection(id, input) {
      await wait();
      guard(validateResult(input, localMinute(now()).slice(0, 10)));
      return changeInspection(id, 'Confirmed', { status: 'Completed', condition: input.condition, inspectedAt: input.inspectedAt, inspectedBy: person(), findings: input.findings.trim() });
    },
    async recordInstalled(rollerKey, installedAt) {
      await wait();
      guard({}, 'preventive.record');
      return addInspection({ rollerKey, status: 'Completed', reason: INSTALLED_REASON, inspectedAt: installedAt, inspectedBy: person(), condition: 'Good', findings: 'Installed.' });
    },
    async recordObservation(input) {
      await wait();
      guard(validateObservation(input, localMinute(now())));
      const record: CrossingObservation = {
        ...input,
        observedAt: new Date(`${input.observedAt}:00+08:00`).toISOString(),
        status: input.status!,
        animals: input.animals!,
        note: input.note.trim(),
        id: nextId('OBS', doc.observations.map((item) => item.id)),
        by: person(),
        at: now().toISOString(),
        role: actor.role,
      };
      commit({ ...doc, observations: [record, ...doc.observations] });
      return record;
    },
    resetToSeed() {
      commit(options.seed());
    },
  };
}

const refuse = () => Promise.reject(new DeterrentError('not_available', DETERRENT_MESSAGES.notAvailable));

/** Production adapter while no service exists: reads nothing, refuses writes. */
export const readOnlyDeterrentApi: DeterrentApi = {
  available: false,
  getSnapshot: () => emptyDocument,
  subscribe: () => () => undefined,
  setActor: () => undefined,
  requestInspection: () => refuse(),
  reviewInspection: () => refuse(),
  rescheduleInspection: () => refuse(),
  resendInspection: () => refuse(),
  completeInspection: () => refuse(),
  recordInstalled: () => refuse(),
  recordObservation: () => refuse(),
  resetToSeed: () => undefined,
};

const emptyDocument: DeterrentDocument = { schemaVersion: DETERRENT_CFG.schemaVersion, revision: 0, inspections: [], observations: [], rollerStatus: {} };
