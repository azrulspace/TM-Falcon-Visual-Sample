/**
 * Local store of manual events (TFV 358), saved in this browser. It refuses a role without
 * events.create_manual and repeats the field checks on save, the way the server would (FR 16).
 * Events are never edited or deleted here: a wrong event goes through dismissal (FR 14).
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { MANUAL_EVENT_CFG, MANUAL_EVENT_MESSAGES } from './config.ts';
import { canCreateFieldReport, canCreateManualEvent, validateManualEvent } from './rules.ts';
import type { ManualEventInput, ManualEventRecord, ManualEventsDocument } from './types.ts';

export class ManualEventError extends Error {
  readonly code: 'forbidden' | 'validation' | 'not_available';
  readonly fields: Record<string, string>;
  constructor(code: ManualEventError['code'], message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = 'ManualEventError';
    this.code = code;
    this.fields = fields;
  }
}

export interface ManualEventsStore {
  readonly available: boolean;
  getSnapshot(): ManualEventsDocument;
  subscribe(listener: () => void): () => void;
  /** Validates, then saves one record. `seq` and `uuid` come from the caller, which knows every event id. */
  create(input: ManualEventInput, actor: { name: string; role: UserRole }, ids: { seq: number; uuid: string }, knownTagIds?: readonly string[]): ManualEventRecord;
}

const EMPTY: ManualEventsDocument = { schemaVersion: MANUAL_EVENT_CFG.schemaVersion, records: [] };

function parse(text: string | null): ManualEventsDocument {
  if (!text) return EMPTY;
  try {
    const value = JSON.parse(text) as Partial<ManualEventsDocument>;
    return value.schemaVersion === MANUAL_EVENT_CFG.schemaVersion && Array.isArray(value.records) ? (value as ManualEventsDocument) : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** A video object URL lives for this browser session only; it is not written to storage. */
function forStorage(record: ManualEventRecord): ManualEventRecord {
  return record.video ? { ...record, video: { ...record.video, url: null } } : record;
}

export function createManualEventsStore(storage: TextStorage = createMemoryTextStorage(MANUAL_EVENT_CFG.storageKey), now: () => Date = () => new Date()): ManualEventsStore {
  const listeners = new Set<() => void>();
  let doc = parse(storage.read());
  return {
    available: true,
    getSnapshot: () => doc,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    create(input, actor, ids, knownTagIds) {
      const allowed = input.reportSource === 'field_report' ? canCreateFieldReport(actor.role) : canCreateManualEvent(actor.role);
      if (!allowed) throw new ManualEventError('forbidden', MANUAL_EVENT_MESSAGES.forbidden);
      const at = now();
      const errors = validateManualEvent(input, at, knownTagIds);
      if (Object.keys(errors).length) throw new ManualEventError('validation', Object.values(errors)[0]!, errors as Record<string, string>);
      const record: ManualEventRecord = {
        id: `EVT-${String(ids.seq).padStart(4, '0')}`,
        uuid: ids.uuid,
        seq: ids.seq,
        siteId: input.siteId,
        lat: input.lat!,
        lng: input.lng!,
        tagIds: [...new Set(input.tagIds)],
        happenedAt: new Date(input.happenedAt).toISOString(),
        reportedAt: new Date(input.reportedAt).toISOString(),
        description: input.description.trim(),
        level: input.level!,
        photo: input.photo,
        video: input.video,
        createdBy: actor.name,
        createdAt: at.toISOString(),
        ...(input.reportSource ? { reportSource: input.reportSource, createdAsRole: actor.role } : {}),
      };
      doc = { ...doc, records: [record, ...doc.records] };
      try {
        storage.write(JSON.stringify({ ...doc, records: doc.records.map(forStorage) }));
      } catch {
        // Storage can be full (a large photo) or blocked. The event lasts until reload.
      }
      listeners.forEach((listener) => listener());
      return record;
    },
  };
}

/** Production adapter while no events service exists: writes are refused with Not available yet. */
export const readOnlyManualEventsStore: ManualEventsStore = {
  available: false,
  getSnapshot: () => EMPTY,
  subscribe: () => () => undefined,
  create() {
    throw new ManualEventError('not_available', MANUAL_EVENT_MESSAGES.notAvailable);
  },
};
