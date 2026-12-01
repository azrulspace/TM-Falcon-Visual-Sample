/**
 * Storage for the single tags JSON document.
 * The drivers come from lib/jsonStorage: localStorage under falcon.tags.v1 with the storage
 * event for cross tab sync, and memory drivers for tests and connection checks.
 */
import { TAG_MESSAGES, TAGS_SCHEMA_VERSION, TAGS_STORAGE_KEY } from './config.ts';
import type { AuditAction, AuditEntry, EventTagLink, Tag, TagsDocument } from './types.ts';
import { createBrowserTextStorage, createLinkedTextStorages, createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';

export type TagsStorage = TextStorage;

export function createMemoryStorage(initial: string | null = null): TagsStorage {
  return createMemoryTextStorage(TAGS_STORAGE_KEY, initial);
}

export function createBrowserStorage(key: string = TAGS_STORAGE_KEY): TagsStorage {
  return createBrowserTextStorage(key);
}

/** Result of reading the document. `notice` explains a quiet fallback to the seed or a migration. */
export interface LoadResult {
  doc: TagsDocument | null;
  notice?: string;
}

type Stored = Record<string, unknown> & { tags?: unknown; eventLinks?: unknown; audit?: unknown };

const AUDIT_ACTIONS: readonly AuditAction[] = ['tag.created', 'tag.renamed', 'tag.merged', 'tag.deactivated', 'tag.reactivated', 'tag.deleted', 'event.tag.added', 'event.tag.removed'];
/** Keys that only older versions wrote: asset tags, asset risk reviews, bulk actions and tag scopes. */
const OLD_KEYS = ['assetLinks', 'riskReviews', 'bulkActions'];

function looksLikeDocument(value: unknown): value is Stored {
  if (!value || typeof value !== 'object') return false;
  const doc = value as Stored;
  return Array.isArray(doc.tags) && Array.isArray(doc.eventLinks) && Array.isArray(doc.audit);
}

/** Version 3 keeps events only. True when the stored data still holds anything older versions wrote. */
function needsMigration(doc: Stored): boolean {
  if (doc.schemaVersion !== TAGS_SCHEMA_VERSION || OLD_KEYS.some((key) => key in doc)) return true;
  const tags = doc.tags as Array<Record<string, unknown>>;
  const links = doc.eventLinks as Array<Record<string, unknown>>;
  const audit = doc.audit as Array<Record<string, unknown>>;
  return (
    tags.some((tag) => 'scopes' in tag || tag.source === 'Device detected' || tag.status === 'Pending') ||
    links.some((link) => 'source' in link) ||
    audit.some((entry) => 'assetId' in entry || 'bulkId' in entry || !AUDIT_ACTIONS.includes(entry.action as AuditAction))
  );
}

/**
 * Migration to version 3 (events only). Drops asset tag links, asset risk reviews, bulk actions,
 * tag scopes and audit entries about assets. Device detected tags become User created and
 * Pending tags become Active, because approval is out of scope.
 */
export function migrateToV3(doc: Stored): TagsDocument {
  const tags = (doc.tags as Array<Tag & { scopes?: unknown; source: string; status: string }>).map(({ scopes: _scopes, ...tag }) => ({
    ...tag,
    source: tag.source === 'Starting list' ? 'Starting list' : 'User created',
    status: (tag.status as string) === 'Pending' ? 'Active' : tag.status,
  })) as Tag[];
  const eventLinks = (doc.eventLinks as Array<EventTagLink & { source?: string }>).map(({ source: _source, ...link }) => link);
  const audit = (doc.audit as Array<AuditEntry & { assetId?: string; bulkId?: string }>).filter((entry) => !entry.assetId && !entry.bulkId && AUDIT_ACTIONS.includes(entry.action));
  return {
    schemaVersion: TAGS_SCHEMA_VERSION,
    revision: typeof doc.revision === 'number' ? doc.revision : 1,
    lastWriteAt: typeof doc.lastWriteAt === 'string' ? doc.lastWriteAt : new Date(0).toISOString(),
    tags,
    eventLinks,
    audit,
  };
}

/** Parses stored text. Never throws: broken data returns a notice and no document. */
export function parseDocument(text: string | null): LoadResult {
  if (text === null) return { doc: null };
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!looksLikeDocument(parsed)) return { doc: null, notice: 'Stored tag data could not be read, so the seed data was loaded.' };
    if (needsMigration(parsed)) return { doc: migrateToV3(parsed), notice: TAG_MESSAGES.migrated };
    return { doc: { ...(parsed as unknown as TagsDocument), revision: Number(parsed.revision ?? 1), lastWriteAt: String(parsed.lastWriteAt ?? new Date(0).toISOString()) } };
  } catch {
    return { doc: null, notice: 'Stored tag data could not be read, so the seed data was loaded.' };
  }
}

/** Two linked memory storages for the cross tab connection check. */
export function createLinkedMemoryStorages(initial: string | null): [TagsStorage, TagsStorage] {
  return createLinkedTextStorages(TAGS_STORAGE_KEY, initial);
}
