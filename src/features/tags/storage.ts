/**
 * Storage for the single tags JSON document (shared contract, section 3.2 item 3).
 * The drivers come from lib/jsonStorage: localStorage under falcon.tags.v1 with the storage
 * event for cross tab sync (item 8), and memory drivers for tests and connection checks.
 */
import { TAG_CFG, TAGS_SCHEMA_VERSION, TAGS_STORAGE_KEY } from './config.ts';
import type { TagsDocument } from './types.ts';
import { createBrowserTextStorage, createLinkedTextStorages, createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';

export type TagsStorage = TextStorage;

export function createMemoryStorage(initial: string | null = null): TagsStorage {
  return createMemoryTextStorage(TAGS_STORAGE_KEY, initial);
}

export function createBrowserStorage(key: string = TAGS_STORAGE_KEY): TagsStorage {
  return createBrowserTextStorage(key);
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

/** Version 2 had no scopes: every tag could be used everywhere, so it keeps every place. */
function migrate(value: TagsDocument): TagsDocument {
  if (value.schemaVersion !== 2) return value;
  return { ...value, schemaVersion: TAGS_SCHEMA_VERSION, tags: value.tags.map((tag) => ({ ...tag, scopes: [...TAG_CFG.tagScopes] })) };
}

/** Parses stored text. Never throws: broken or unknown data returns a notice and no document. */
export function parseDocument(text: string | null): LoadResult {
  if (text === null) return { doc: null };
  try {
    const parsed = JSON.parse(text) as Partial<TagsDocument>;
    if (!looksLikeDocument(parsed)) {
      return { doc: null, notice: 'Stored tag data could not be read, so the seed data was loaded.' };
    }
    const value = migrate(parsed);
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

/** Two linked memory storages for the cross tab connection check (C14). */
export function createLinkedMemoryStorages(initial: string | null): [TagsStorage, TagsStorage] {
  return createLinkedTextStorages(TAGS_STORAGE_KEY, initial);
}
