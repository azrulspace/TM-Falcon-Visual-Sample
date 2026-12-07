/**
 * Local store of acknowledged risk levels (TFV 342), saved in this browser.
 * One write per acknowledge. An event is acknowledged once, so its level cannot change (FR 7).
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { EVENT_RISK_MESSAGES, EVENT_RISK_SCHEMA_VERSION, EVENT_RISK_STORAGE_KEY } from './config.ts';
import { canAcknowledge, validateAcknowledge } from './rules.ts';
import { buildRiskSeed } from './seed.ts';
import type { AcknowledgeInput, EventRiskDocument, RiskAcknowledgement } from './types.ts';

export class EventRiskError extends Error {
  readonly code: 'validation' | 'forbidden' | 'already_acknowledged';
  constructor(code: EventRiskError['code'], message: string) {
    super(message);
    this.name = 'EventRiskError';
    this.code = code;
  }
}

export interface EventRiskStore {
  getSnapshot(): EventRiskDocument;
  subscribe(listener: () => void): () => void;
  get(eventId: string): RiskAcknowledgement | undefined;
  acknowledge(input: AcknowledgeInput, actor: { name: string; role: UserRole }): RiskAcknowledgement;
  resetToSeed(): void;
}

function parse(text: string | null): EventRiskDocument | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<EventRiskDocument>;
    return value.schemaVersion === EVENT_RISK_SCHEMA_VERSION && Array.isArray(value.acknowledgements) ? (value as EventRiskDocument) : null;
  } catch {
    return null;
  }
}

/**
 * Migration from an older schema (staging seed, E1): start from the new seed, keep user
 * acknowledgements whose event still exists and is not already in the seed, drop the rest,
 * and leave one audit line.
 */
export function migrateRiskDocument(text: string | null, seed: EventRiskDocument, existingIds: ReadonlySet<string>): EventRiskDocument | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<EventRiskDocument> & { priority?: unknown };
    if (value.schemaVersion === EVENT_RISK_SCHEMA_VERSION || !Array.isArray(value.acknowledgements)) return null;
    const seeded = new Set(seed.acknowledgements.map((ack) => ack.eventId.toUpperCase()));
    const kept = value.acknowledgements.filter((ack) => existingIds.has(ack.eventId.toUpperCase()) && !seeded.has(ack.eventId.toUpperCase()));
    const dropped = value.acknowledgements.length - kept.length;
    return {
      ...seed,
      acknowledgements: [...seed.acknowledgements, ...kept],
      migration: `Data migrated to version ${EVENT_RISK_SCHEMA_VERSION}: kept ${kept.length}, removed ${dropped} for events that no longer exist.`,
    };
  } catch {
    return null;
  }
}

export function createEventRiskStore(
  storage: TextStorage = createMemoryTextStorage(EVENT_RISK_STORAGE_KEY),
  now: () => Date = () => new Date(),
  existingIds?: ReadonlySet<string>,
): EventRiskStore {
  const listeners = new Set<() => void>();
  const stored = storage.read();
  const migrated = existingIds ? migrateRiskDocument(stored, buildRiskSeed(now()), existingIds) : null;
  let doc = parse(stored) ?? migrated ?? buildRiskSeed(now());
  if (migrated) {
    try {
      storage.write(JSON.stringify(migrated));
    } catch {
      // Storage can be full or blocked.
    }
  }
  let byEvent = new Map(doc.acknowledgements.map((ack) => [ack.eventId.toUpperCase(), ack]));
  let detach: (() => void) | null = null;

  const set = (next: EventRiskDocument, write: boolean) => {
    doc = next;
    byEvent = new Map(doc.acknowledgements.map((ack) => [ack.eventId.toUpperCase(), ack]));
    if (write) {
      try {
        storage.write(JSON.stringify(doc));
      } catch {
        // Storage can be full or blocked. The change lasts until reload.
      }
    }
    listeners.forEach((listener) => listener());
  };

  return {
    getSnapshot: () => doc,
    subscribe(listener) {
      listeners.add(listener);
      if (!detach)
        detach = storage.onExternalChange(() => {
          const next = parse(storage.read());
          if (next && next.revision !== doc.revision) set(next, false);
        });
      return () => {
        listeners.delete(listener);
        if (!listeners.size && detach) {
          detach();
          detach = null;
        }
      };
    },
    get: (eventId) => byEvent.get(eventId.toUpperCase()),
    acknowledge(input, actor) {
      if (!canAcknowledge(actor.role)) throw new EventRiskError('forbidden', EVENT_RISK_MESSAGES.forbidden);
      if (byEvent.has(input.eventId.toUpperCase())) throw new EventRiskError('already_acknowledged', EVENT_RISK_MESSAGES.alreadyAcknowledged);
      const error = validateAcknowledge(input.aiLevel, input.level, input.reason);
      if (error) throw new EventRiskError('validation', error);
      const reason = input.reason.trim();
      const ack: RiskAcknowledgement = { eventId: input.eventId, aiLevel: input.aiLevel, level: input.level, ...(reason ? { reason } : {}), ...(input.source === 'manual' ? { source: 'manual' as const } : {}), by: actor.name, at: now().toISOString() };
      set({ ...doc, revision: doc.revision + 1, acknowledgements: [...doc.acknowledgements, ack] }, true);
      return ack;
    },
    resetToSeed() {
      set({ ...buildRiskSeed(now()), revision: doc.revision + 1 }, true);
    },
  };
}
