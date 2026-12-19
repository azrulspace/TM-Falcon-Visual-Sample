/**
 * Field inspections: the four item checklist a field team fills on a cable span. Saved in this
 * browser in the prototype; production gets the read only adapter. Pure: no React.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { canThreat } from '../threats/rules.ts';
import { FIELD_CFG, FIELD_MESSAGES } from './config.ts';
import { validateInspectionItems } from './rules.ts';
import type { InspectionItemInput, InspectionResult } from './types.ts';

export interface FieldInspection {
  id: string;
  taskId: string;
  spanId: string | null;
  items: Array<{ label: string; result: InspectionResult; photo: string | null }>;
  createdEventIds: string[];
  by: string;
  role: UserRole;
  at: string;
}

export interface FieldInspectionDocument {
  schemaVersion: number;
  records: FieldInspection[];
}

export interface FieldInspectionStore {
  readonly available: boolean;
  getSnapshot(): FieldInspectionDocument;
  subscribe(listener: () => void): () => void;
  save(input: { taskId: string; spanId: string | null; items: InspectionItemInput[]; createdEventIds: string[] }, actor: { name: string; role: UserRole }): FieldInspection;
}

export class FieldError extends Error {
  readonly code: 'forbidden' | 'validation' | 'not_available';
  constructor(code: FieldError['code'], message: string) {
    super(message);
    this.name = 'FieldError';
    this.code = code;
  }
}

const EMPTY: FieldInspectionDocument = { schemaVersion: FIELD_CFG.schemaVersion, records: [] };

function parse(text: string | null): FieldInspectionDocument {
  if (!text) return EMPTY;
  try {
    const value = JSON.parse(text) as Partial<FieldInspectionDocument>;
    return value.schemaVersion === FIELD_CFG.schemaVersion && Array.isArray(value.records) ? (value as FieldInspectionDocument) : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function createFieldInspectionStore(storage: TextStorage = createMemoryTextStorage(FIELD_CFG.inspectionKey), now: () => Date = () => new Date()): FieldInspectionStore {
  const listeners = new Set<() => void>();
  let doc = parse(storage.read());
  storage.onExternalChange(() => {
    doc = parse(storage.read());
    listeners.forEach((listener) => listener());
  });
  return {
    available: true,
    getSnapshot: () => doc,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    save(input, actor) {
      if (!canThreat(actor.role, 'animal', 'deterrent.observe')) throw new FieldError('forbidden', 'Role ini tidak boleh mencatat inspection.');
      const error = validateInspectionItems(input.items);
      if (error) throw new FieldError('validation', error);
      const number = doc.records.reduce((max, item) => Math.max(max, Number(item.id.replace(/\D/g, '')) || 0), 0) + 1;
      const record: FieldInspection = {
        id: `FIN-${String(number).padStart(4, '0')}`,
        taskId: input.taskId,
        spanId: input.spanId,
        items: input.items.map((item) => ({ label: item.label, result: item.result!, photo: item.photo })),
        createdEventIds: input.createdEventIds,
        by: actor.name,
        role: actor.role,
        at: now().toISOString(),
      };
      doc = { ...doc, records: [record, ...doc.records] };
      try {
        storage.write(JSON.stringify(doc));
      } catch {
        // Storage can be full (photos) or blocked. The record lasts until reload.
      }
      listeners.forEach((listener) => listener());
      return record;
    },
  };
}

/** Production adapter while no field service exists: reads nothing, refuses writes. */
export const readOnlyFieldInspectionStore: FieldInspectionStore = {
  available: false,
  getSnapshot: () => EMPTY,
  subscribe: () => () => undefined,
  save() {
    throw new FieldError('not_available', FIELD_MESSAGES.notAvailable);
  },
};

/** The field checklist saved for a roller inspection, by the inspection id. */
export const fieldChecklistOf = (records: readonly FieldInspection[], inspectionId: string) => records.find((record) => record.taskId === `TSK-INSP-${inspectionId}`) ?? null;

/** "4 Pass" or "3 Pass, 1 Issue": the result of a field checklist in a few words. */
export function checklistSummary(record: Pick<FieldInspection, 'items'>): string {
  const issues = record.items.filter((item) => item.result === 'issue').length;
  const passes = record.items.length - issues;
  return [passes ? `${passes} Pass` : null, issues ? `${issues} Issue` : null].filter(Boolean).join(', ');
}
