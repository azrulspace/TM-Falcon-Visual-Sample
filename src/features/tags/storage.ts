/**
 * Storage for the single tags JSON document (shared contract, section 3.2 item 3).
 * The browser driver uses localStorage under falcon.tags.v1 and listens to the storage event
 * so a second tab refreshes without a reload (item 8). The memory driver backs tests and
 * the isolated copy used by the connection checks.
 */
import { TAGS_SCHEMA_VERSION, TAGS_STORAGE_KEY } from './config.ts';
import type { TagsDocument } from './types.ts';

export interface TagsStorage {
  readonly key: string;
  read(): string | null;
  write(text: string): void;
  /** Called when another tab changed the stored document. Returns an unsubscribe function. */
  onExternalChange(listener: () => void): () => void;
}

export function createMemoryStorage(initial: string | null = null): TagsStorage {
  let value = initial;
  return {
    key: TAGS_STORAGE_KEY,
    read: () => value,
    write: (text) => {
      value = text;
    },
    onExternalChange: () => () => {},
  };
}

export function createBrowserStorage(key: string = TAGS_STORAGE_KEY): TagsStorage {
  return {
    key,
    read: () => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    write: (text) => {
      window.localStorage.setItem(key, text);
    },
    onExternalChange: (listener) => {
      const handler = (event: StorageEvent) => {
        if (event.key === key || event.key === null) listener();
      };
      window.addEventListener('storage', handler);
      return () => window.removeEventListener('storage', handler);
    },
  };
}

/** Result of reading the document. `notice` explains a quiet fallback to the seed. */
export interface LoadResult {
  doc: TagsDocument | null;
  notice?: string;
}

function looksLikeDocument(value: unknown): value is TagsDocument {
  if (!value || typeof value !== 'object') return false;
  const doc = value as Partial<TagsDocument>;
  return (
    Array.isArray(doc.tags) &&
    Array.isArray(doc.assetLinks) &&
    Array.isArray(doc.eventLinks) &&
    Array.isArray(doc.riskReviews) &&
    Array.isArray(doc.audit) &&
    Array.isArray(doc.bulkActions)
  );
}

/** Parses stored text. Never throws: broken or older data returns a notice and no document. */
export function parseDocument(text: string | null): LoadResult {
  if (text === null) return { doc: null };
  try {
    const value = JSON.parse(text) as Partial<TagsDocument>;
    if (!looksLikeDocument(value)) {
      return { doc: null, notice: 'Stored tag data could not be read, so the seed data was loaded.' };
    }
    if (value.schemaVersion !== TAGS_SCHEMA_VERSION) {
      return {
        doc: null,
        notice: `Stored tag data used schema version ${String(value.schemaVersion)}, so the seed data was loaded.`,
      };
    }
    return { doc: { ...value, revision: value.revision ?? 1, lastWriteAt: value.lastWriteAt ?? new Date(0).toISOString() } };
  } catch {
    return { doc: null, notice: 'Stored tag data could not be read, so the seed data was loaded.' };
  }
}

/**
 * Two memory storages that share one value and tell each other about writes,
 * like two browser tabs on the same localStorage. Used by connection check C14.
 */
export function createLinkedMemoryStorages(initial: string | null): [TagsStorage, TagsStorage] {
  let value = initial;
  const listeners: [Set<() => void>, Set<() => void>] = [new Set(), new Set()];
  const view = (side: 0 | 1): TagsStorage => ({
    key: TAGS_STORAGE_KEY,
    read: () => value,
    write: (text) => {
      value = text;
      listeners[side === 0 ? 1 : 0].forEach((listener) => listener());
    },
    onExternalChange: (listener) => {
      listeners[side].add(listener);
      return () => listeners[side].delete(listener);
    },
  });
  return [view(0), view(1)];
}
