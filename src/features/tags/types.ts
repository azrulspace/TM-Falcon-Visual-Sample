/**
 * Entities and the TagsApi interface (shared contract, sections 3.3 and 3.4).
 * Pages read through hooks and write through TagsApi only.
 * Counts are never stored: they are derived from links.
 */
import type { RiskLevel, TagPlace } from './config.ts';
import type { UserRole } from '../../lib/permissions.ts';

export type TagSource = 'Starting list' | 'User created' | 'Device detected';
export type TagStatus = 'Active' | 'Inactive' | 'Pending';
/** Merged and Deleted are tombstones: kept for history, hidden from lists and pickers. */
export type TagLifecycle = TagStatus | 'Merged' | 'Deleted';
export type TagLinkSource = 'Manual' | 'Device detected';

export interface Tag {
  id: string;
  /** Display name as the user first typed it. */
  name: string;
  /** Trimmed, single spaced, lower case name used for uniqueness. */
  nameKey: string;
  source: TagSource;
  status: TagLifecycle;
  /** Places this tag can be used. Never empty. */
  scopes: TagPlace[];
  /** Only for Merged tombstones: the surviving tag. */
  mergedIntoId?: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  /** Person who made the last change (shown in the Last changed tooltip). */
  updatedBy: string;
}

export interface AssetTagLink {
  assetId: string;
  tagId: string;
  source: TagLinkSource;
  addedAt: string;
  /** User name, or System for device detections. */
  addedBy: string;
  /** Device detected links only. */
  lastDetectedAt?: string;
}

export interface EventTagLink {
  eventId: string;
  tagId: string;
  /** Always Manual in this phase. */
  source: 'Manual';
  addedAt: string;
  addedBy: string;
}

export interface RiskReview {
  id: string;
  assetId: string;
  level: RiskLevel;
  reviewedAt: string;
  reviewedBy: string;
  acknowledged: true;
  note?: string;
}

export type AuditAction =
  | 'tag.created'
  | 'tag.renamed'
  | 'tag.merged'
  | 'tag.deactivated'
  | 'tag.reactivated'
  | 'tag.deleted'
  | 'tag.approved'
  | 'tag.rejected'
  | 'tag.scope.changed'
  | 'asset.tag.added'
  | 'asset.tag.removed'
  | 'event.tag.added'
  | 'event.tag.removed'
  | 'risk.reviewed'
  | 'bulk.applied';

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: AuditAction;
  tagId?: string;
  assetId?: string;
  eventId?: string;
  before?: string;
  after?: string;
  mergeId?: string;
  bulkId?: string;
  /** Tag name at the moment of the change, so tombstones still read well. */
  tagName?: string;
}

export interface SkippedAsset {
  assetId: string;
  reason: string;
}

export interface BulkAction {
  id: string;
  at: string;
  actor: string;
  kind: 'add' | 'remove';
  tagId: string;
  requestedAssetIds: string[];
  appliedAssetIds: string[];
  /** Add: assets that already had the tag. */
  alreadyTaggedAssetIds: string[];
  /** Remove: assets that did not have the tag and were not changed. */
  notTaggedAssetIds: string[];
  skippedAssets: SkippedAsset[];
  summary: string;
}

/** The single JSON document stored under falcon.tags.v1. */
export interface TagsDocument {
  schemaVersion: number;
  /** Increases on every write. Used to detect a change made in another tab. */
  revision: number;
  lastWriteAt: string;
  tags: Tag[];
  assetLinks: AssetTagLink[];
  eventLinks: EventTagLink[];
  /** Every saved review, newest last. The current review is the latest per asset. */
  riskReviews: RiskReview[];
  /** Append only. Newest first. */
  audit: AuditEntry[];
  bulkActions: BulkAction[];
}

export type TagRow = Tag & { assetCount: number; eventCount: number };

export type TagSortKey = 'name' | 'source' | 'scopes' | 'assets' | 'events' | 'status' | 'updated';

export interface ListTagsFilters {
  source?: TagSource;
  status?: TagStatus;
  /** Only tags that can be used there. */
  scope?: TagPlace;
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
  assetId?: string;
  eventId?: string;
  /** Only entries about the catalog (no asset or event). */
  scope?: 'tag' | 'asset' | 'event';
  actions?: AuditAction[];
  actor?: string;
  /** Inclusive dates in YYYY MM DD form (MYT). */
  from?: string;
  to?: string;
  /** Matches the tag name (current or at the time). */
  search?: string;
}

/** Where a picker is used. Bulk pickers work on assets. */
export type PickerTarget = 'asset' | 'event' | 'bulk';

/** A tag id or typed name. `widen` picks an existing tag and lets it be used in this place too. */
export type TagReference = string | { widen: string };

export interface AddTagsResult {
  added: Tag[];
  created: Tag[];
  alreadyPresent: Tag[];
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
  | 'scope'
  | 'failure';

export interface TagsApi {
  // Catalog
  listTags(query?: string, filters?: ListTagsFilters, sort?: ListTagsSort, page?: ListTagsPage): ListTagsResult;
  getTag(id: string): Tag | undefined;
  createTag(name: string, source?: TagSource, scopes?: TagPlace[]): Promise<Tag>;
  /** Changes where a tag can be used. A place in use cannot be removed. */
  setTagScopes(id: string, scopes: TagPlace[]): Promise<Tag>;
  renameTag(id: string, name: string): Promise<Tag>;
  mergeTags(sourceIds: string[], survivorId: string): Promise<{ mergeId: string; assets: number; events: number }>;
  setTagStatus(id: string, status: 'Active' | 'Inactive'): Promise<Tag>;
  deleteTag(id: string): Promise<void>;
  approveTag(id: string): Promise<Tag>;
  rejectTag(id: string): Promise<void>;
  getTagUsage(id: string): { assets: number; events: number };
  suggestTags(text: string, target: PickerTarget, limit?: number): Tag[];

  // Asset tags
  listAssetTags(assetId: string): AssetTagLink[];
  addAssetTag(assetId: string, reference: TagReference): Promise<AddTagsResult>;
  /** Several tags in one atomic write (multi select picker). */
  addAssetTags(assetId: string, references: TagReference[]): Promise<AddTagsResult>;
  removeAssetTag(assetId: string, tagId: string): Promise<AssetTagLink>;
  /** Undo of a removal. Restores the original link and its source. */
  restoreAssetTag(link: AssetTagLink): Promise<void>;
  bulkAssetTags(kind: 'add' | 'remove', assetIds: string[], reference: TagReference): Promise<BulkAction>;
  /** Same result as bulkAssetTags without writing anything. */
  previewBulkAssetTags(kind: 'add' | 'remove', assetIds: string[], reference: TagReference): BulkAction;
  getTaggedAssetIds(tagIds: string[], match: 'any' | 'all'): string[];
  getBulkAction(id: string): BulkAction | undefined;

  // Event tags
  listEventTags(eventId: string): EventTagLink[];
  addEventTag(eventId: string, reference: TagReference): Promise<AddTagsResult>;
  removeEventTag(eventId: string, tagId: string): Promise<EventTagLink>;
  restoreEventTag(link: EventTagLink): Promise<void>;
  /** Any of match only (FR 13). */
  getTaggedEventIds(tagIds: string[]): string[];

  // Risk review
  getRiskReview(assetId: string): RiskReview | undefined;
  saveRiskReview(assetId: string, level: RiskLevel, note?: string, acknowledged?: boolean): Promise<RiskReview>;
  listRiskHistory(assetId: string): RiskReview[];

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
  simulateDeviceDetection(assetId: string, tagId: string): Promise<'added' | 'updated'>;
  runConnectionChecks(): Promise<ConnectionCheckResult[]>;
  exportJson(): string;
  importJson(text: string): void;
  getStorageStatus(): StorageStatus;
}
