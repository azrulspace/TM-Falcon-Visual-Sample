/**
 * Local roller record adapter, saved in this browser. Every write checks the role and validates,
 * the way a server would. Production uses the read only adapter below.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { canThreat } from '../threats/rules.ts';
import { DETERRENT_CFG, DETERRENT_MESSAGES } from './config.ts';
import { validateInspection, validateObservation } from './rules.ts';
import type { CrossingObservation, DeterrentDocument, NewInspectionInput, NewObservationInput, RollerInspection } from './types.ts';

export class DeterrentError extends Error {
  readonly code: 'forbidden' | 'validation' | 'not_available';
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
  recordInspection(input: NewInspectionInput): Promise<RollerInspection>;
  recordObservation(input: NewObservationInput): Promise<CrossingObservation>;
  resetToSeed(): void;
}

function parse(text: string | null): DeterrentDocument | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<DeterrentDocument>;
    return value.schemaVersion === DETERRENT_CFG.schemaVersion && Array.isArray(value.inspections) && Array.isArray(value.observations) ? (value as DeterrentDocument) : null;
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
  const today = () => new Date(now().getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
  const commit = (next: DeterrentDocument) => {
    doc = { ...next, revision: doc.revision + 1 };
    try {
      storage.write(JSON.stringify(doc));
    } catch {
      // Storage can be full or blocked. The change lasts until reload.
    }
    listeners.forEach((listener) => listener());
  };
  const guard = (errors: Record<string, string | undefined>) => {
    if (!canThreat(actor.role, 'animal', 'deterrent.observe')) throw new DeterrentError('forbidden', DETERRENT_MESSAGES.forbidden);
    const first = Object.values(errors)[0];
    if (first) throw new DeterrentError('validation', first);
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
    async recordInspection(input) {
      await wait();
      guard(validateInspection(input, today()));
      const record: RollerInspection = { ...input, note: input.note.trim(), id: nextId('INS', doc.inspections.map((item) => item.id)), by: actor.name, at: now().toISOString() };
      commit({ ...doc, inspections: [record, ...doc.inspections] });
      return record;
    },
    async recordObservation(input) {
      await wait();
      guard(validateObservation(input, today()));
      const record: CrossingObservation = { ...input, animals: input.animals!, note: input.note.trim(), id: nextId('OBS', doc.observations.map((item) => item.id)), by: actor.name, at: now().toISOString() };
      commit({ ...doc, observations: [record, ...doc.observations] });
      return record;
    },
    resetToSeed() {
      commit(options.seed());
    },
  };
}

/** Production adapter while no service exists: reads nothing, refuses writes. */
export const readOnlyDeterrentApi: DeterrentApi = {
  available: false,
  getSnapshot: () => emptyDocument,
  subscribe: () => () => undefined,
  setActor: () => undefined,
  recordInspection: () => Promise.reject(new DeterrentError('not_available', DETERRENT_MESSAGES.notAvailable)),
  recordObservation: () => Promise.reject(new DeterrentError('not_available', DETERRENT_MESSAGES.notAvailable)),
  resetToSeed: () => undefined,
};

const emptyDocument: DeterrentDocument = { schemaVersion: DETERRENT_CFG.schemaVersion, revision: 0, inspections: [], observations: [] };
