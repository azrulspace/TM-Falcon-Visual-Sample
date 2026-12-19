/**
 * Entities and the TagsApi interface. Tags exist for events only (TFV 333, TFV 334).
 * Pages read through hooks and write through TagsApi only.
 * Counts are never stored: they are derived from links.
 */
import type { UserRole } from '../../lib/permissions.ts';

export type TagSource = 'Starting list' | 'User created';
export type TagStatus = 'Active' | 'Inactive';
/** Merged and Deleted are tombstones: kept for history, hidden from lists and pickers. */
export type TagLifecycle = TagStatus | 'Merged' | 'Deleted';

export interface Tag {
  id: string;
  /** Display name as the user first typed it. */
  name: string;
  /** Trimmed, single spaced, lower case name used for uniqueness. */
  nameKey: string;
  source: TagSource;
  status: TagLifecycle;
  /** Only for Merged tombstones: the surviving tag. */
  mergedIntoId?: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  /** Person who made the last change (shown in the Last changed tooltip). */
  updatedBy: string;
}

/** A tag on an event. Always added by a person, so no source field is needed. */
export interface EventTagLink {
  eventId: string;
  tagId: string;
  addedAt: string;
  addedBy: string;
}

export type AuditAction =
  | 'tag.created'
  | 'tag.renamed'
  | 'tag.merged'
  | 'tag.deactivated'
  | 'tag.reactivated'
  | 'tag.deleted'
  | 'event.tag.added'
  | 'event.tag.removed';

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: AuditAction;
  tagId?: string;
  eventId?: string;
  before?: string;
  after?: string;
  mergeId?: string;
  /** Tag name at the moment of the change, so tombstones still read well. */
  tagName?: string;
  /** Merge entries of the catalog: how many events moved to the survivor. */
  events?: number;
}

/** The single JSON document stored under falcon.tags.v2. */
export interface TagsDocument {
  schemaVersion: number;
  /** Increases on every write. Used to detect a change made in another tab. */
  revision: number;
  lastWriteAt: string;
  tags: Tag[];
  eventLinks: EventTagLink[];
  /** Append only. Newest first. */
  audit: AuditEntry[];
}

export type TagRow = Tag & { eventCount: number };

export type TagSortKey = 'name' | 'source' | 'events' | 'status' | 'updated';

export interface ListTagsFilters {
  source?: TagSource;
  status?: TagStatus;
}

export interface ListTagsSort {
  key: TagSortKey;
  direction: 'asc' | 'desc';
}

export interface ListTagsPage {
  page: number;
  pageSize: number;
}

export interface ListTagsResult {
  items: TagRow[];
  /** Rows matching the query and filters. */
  total: number;
  /** All visible tags, ignoring the query and filters. */
  totalAll: number;
}

export interface AuditFilter {
  tagId?: string;
  eventId?: string;
  /** Only entries about the catalog (no event), or only entries about events. */
  scope?: 'tag' | 'event';
  actions?: AuditAction[];
  actor?: string;
  /** Inclusive dates in YYYY MM DD form (MYT). */
  from?: string;
  to?: string;
  /** Matches the tag name (current or at the time). */
  search?: string;
}

/** A tag id or a typed name. */
export type TagReference = string;

export interface AddTagResult {
  tag: Tag;
  created: boolean;
}

export type FailureKind = 'none' | 'fail' | 'conflict' | 'slow';

export interface StorageStatus {
  key: string;
  schemaVersion: number;
  sizeBytes: number;
  lastWriteAt: string;
  revision: number;
  notice?: string;
  failure: FailureKind;
}

export type ConnectionCheckStatus = 'PASS' | 'FAIL' | 'SKIPPED';

export interface ConnectionCheckResult {
  id: string;
  kind: 'DATA' | 'UI';
  title: string;
  status: ConnectionCheckStatus;
  reason: string;
}

export type TagErrorCode =
  | 'validation'
  | 'duplicate'
  | 'deactivated'
  | 'limit'
  | 'conflict'
  | 'forbidden'
  | 'not_found'
  | 'in_use'
  | 'already_present'
  | 'failure';

export interface TagsApi {
  // Catalog
  listTags(query?: string, filters?: ListTagsFilters, sort?: ListTagsSort, page?: ListTagsPage): ListTagsResult;
  getTag(id: string): Tag | undefined;
  createTag(name: string, source?: TagSource): Promise<Tag>;
  renameTag(id: string, name: string): Promise<Tag>;
  mergeTags(sourceIds: string[], survivorId: string): Promise<{ mergeId: string; events: number }>;
  setTagStatus(id: string, status: TagStatus): Promise<Tag>;
  /** Follows TAG_CFG.deleteInUseBehavior: "block" refuses a tag in use, "remove" takes it off every event first. */
  deleteTag(id: string): Promise<{ removedFrom: number }>;
  getTagUsage(id: string): { events: number };
  suggestTags(text: string, limit?: number): Tag[];

  // Event tags
  listEventTags(eventId: string): EventTagLink[];
  addEventTag(eventId: string, reference: TagReference): Promise<AddTagResult>;
  /** The threat tag of a new Field report: an existing active tag by id, never a new one. */
  addReportTag(eventId: string, tagId: string): Promise<AddTagResult>;
  removeEventTag(eventId: string, tagId: string): Promise<EventTagLink>;
  /** Undo of a removal. Restores the original link. */
  restoreEventTag(link: EventTagLink): Promise<void>;
  /** Any of match only (FR 13). */
  getTaggedEventIds(tagIds: string[]): string[];

  // Audit
  listAudit(filter?: AuditFilter): AuditEntry[];

  // Store
  subscribe(listener: () => void): () => void;
  getSnapshot(): TagsDocument;
  readonly available: boolean;

  // Prototype only
  /** Waits like a network read. Rejects once when Prototype tools inject a failure. */
  simulateRead(): Promise<void>;
  resetToSeed(): void;
  setRole(role: UserRole, actorName: string): void;
  injectFailure(kind: FailureKind): void;
  runConnectionChecks(): Promise<ConnectionCheckResult[]>;
  exportJson(): string;
  importJson(text: string): void;
  getStorageStatus(): StorageStatus;
}
