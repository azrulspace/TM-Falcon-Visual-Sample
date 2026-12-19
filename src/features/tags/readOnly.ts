/**
 * Adapter used when no tag service exists (production today).
 * Reads return nothing and every write rejects with "Not available yet",
 * so screens show their unavailable state instead of breaking.
 */
import { TAG_MESSAGES, TAGS_SCHEMA_VERSION, TAGS_STORAGE_KEY } from './config.ts';
import { TagsError } from './rules.ts';
import type { TagsApi, TagsDocument } from './types.ts';

const EMPTY: TagsDocument = { schemaVersion: TAGS_SCHEMA_VERSION, revision: 0, lastWriteAt: new Date(0).toISOString(), tags: [], eventLinks: [], audit: [] };

const unavailable = () => Promise.reject(new TagsError('failure', TAG_MESSAGES.notAvailable));
const unavailableSync = (): never => {
  throw new TagsError('failure', TAG_MESSAGES.notAvailable);
};

export const readOnlyTagsApi: TagsApi = {
  available: false,
  listTags: () => ({ items: [], total: 0, totalAll: 0 }),
  getTag: () => undefined,
  createTag: unavailable,
  renameTag: unavailable,
  mergeTags: unavailable,
  setTagStatus: unavailable,
  deleteTag: unavailable,
  getTagUsage: () => ({ events: 0 }),
  suggestTags: () => [],
  listEventTags: () => [],
  addEventTag: unavailable,
  addReportTag: unavailable,
  removeEventTag: unavailable,
  restoreEventTag: unavailable,
  getTaggedEventIds: () => [],
  listAudit: () => [],
  subscribe: () => () => {},
  getSnapshot: () => EMPTY,
  simulateRead: () => Promise.resolve(),
  resetToSeed: () => {},
  setRole: () => {},
  injectFailure: () => {},
  runConnectionChecks: () => Promise.resolve([]),
  exportJson: () => JSON.stringify(EMPTY),
  importJson: unavailableSync,
  getStorageStatus: () => ({ key: TAGS_STORAGE_KEY, schemaVersion: TAGS_SCHEMA_VERSION, sizeBytes: 0, lastWriteAt: EMPTY.lastWriteAt, revision: 0, failure: 'none' }),
};
