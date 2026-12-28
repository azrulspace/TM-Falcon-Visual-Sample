/**
 * Jobs a team could not do, with the reason. The job stays open: the Operator reads why and sets a new
 * date, which closes the report. Saved in this browser in the prototype; production gets the read only
 * adapter. Pure: no React.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { canThreat } from '../threats/rules.ts';
import { FIELD_CFG, FIELD_MESSAGES } from './config.ts';
import { FieldError } from './inspections.ts';

export const BLOCKED_REASONS = ['No way to get there', 'Not safe now', 'Not enough rollers', 'Wrong place', 'Something else'] as const;
export type BlockedReason = (typeof BLOCKED_REASONS)[number];

export interface BlockedInput {
  taskId: string;
  /** What the job was: "Install rollers". */
  title: string;
  place: { lat: number; lng: number } | null;
  reason: BlockedReason | null;
  note: string;
  photo: string | null;
}

export interface BlockedJob extends Omit<BlockedInput, 'reason'> {
  id: string;
  reason: BlockedReason;
  by: string;
  at: string;
  /** Set when the Operator gave a new date or the team did the job after all. */
  closedAt?: string;
  newDate?: string;
}

export interface BlockedDocument {
  schemaVersion: number;
  records: BlockedJob[];
}

export interface BlockedStore {
  readonly available: boolean;
  getSnapshot(): BlockedDocument;
  subscribe(listener: () => void): () => void;
  save(input: BlockedInput, actor: { name: string; role: UserRole }): BlockedJob;
  /** Closes the open report of a job, with the new date when there is one. */
  close(taskId: string, newDate?: string): void;
}

/** A reason is needed, and "Something else" needs a few words. */
export function validateBlocked(input: Pick<BlockedInput, 'reason' | 'note'>): string | undefined {
  if (!input.reason) return FIELD_MESSAGES.blockedReasonRequired;
  if (input.reason === 'Something else' && !input.note.trim()) return FIELD_MESSAGES.blockedNoteRequired;
  return input.note.length > FIELD_CFG.noteMaxLength ? FIELD_MESSAGES.noteTooLong : undefined;
}

/** The report that still waits for the Operator, by job. */
export const openBlocked = (records: readonly BlockedJob[]) => new Map(records.filter((item) => !item.closedAt).map((item) => [item.taskId, item]));

const EMPTY: BlockedDocument = { schemaVersion: FIELD_CFG.schemaVersion, records: [] };

function parse(text: string | null): BlockedDocument {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<BlockedDocument> | null;
    return value?.schemaVersion === FIELD_CFG.schemaVersion && Array.isArray(value.records) ? (value as BlockedDocument) : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function createBlockedStore(storage: TextStorage = createMemoryTextStorage(FIELD_CFG.blockedKey), now: () => Date = () => new Date()): BlockedStore {
  const listeners = new Set<() => void>();
  let doc = parse(storage.read());
  const emit = () => listeners.forEach((listener) => listener());
  const commit = (records: BlockedJob[]) => {
    doc = { ...doc, records };
    try {
      storage.write(JSON.stringify(doc));
    } catch {
      // Storage can be full (photos) or blocked. The record lasts until reload.
    }
    emit();
  };
  storage.onExternalChange(() => {
    doc = parse(storage.read());
    emit();
  });
  const closed = (taskId: string, newDate?: string) => doc.records.map((item) => (item.taskId === taskId && !item.closedAt ? { ...item, closedAt: now().toISOString(), ...(newDate && { newDate }) } : item));
  return {
    available: true,
    getSnapshot: () => doc,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    save(input, actor) {
      if (!canThreat(actor.role, 'animal', 'preventive.record')) throw new FieldError('forbidden', 'Your role cannot report this.');
      const error = validateBlocked(input);
      if (error) throw new FieldError('validation', error);
      const number = doc.records.reduce((max, item) => Math.max(max, Number(item.id.replace(/\D/g, '')) || 0), 0) + 1;
      const record: BlockedJob = { ...input, reason: input.reason!, note: input.note.trim(), id: `CND-${String(number).padStart(4, '0')}`, by: actor.name, at: now().toISOString() };
      commit([record, ...closed(input.taskId)]);
      return record;
    },
    close(taskId, newDate) {
      if (openBlocked(doc.records).has(taskId)) commit(closed(taskId, newDate));
    },
  };
}

/** Production adapter while no field service exists: reads nothing, refuses writes. */
export const readOnlyBlockedStore: BlockedStore = {
  available: false,
  getSnapshot: () => EMPTY,
  subscribe: () => () => undefined,
  save() {
    throw new FieldError('not_available', FIELD_MESSAGES.notAvailable);
  },
  close: () => undefined,
};
