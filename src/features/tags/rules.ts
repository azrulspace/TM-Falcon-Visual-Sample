/**
 * Pure rules and selectors for tags (shared contract, sections 3.5 and 3.7).
 * No React, no storage. Used by the adapter, the hooks and the tests.
 */
import { TAG_CFG, TAG_MESSAGES, TAG_SCOPE_WORDS, type TagPlace } from './config.ts';
import type { UserRole } from '../../lib/permissions.ts';
import type {
  AssetTagLink,
  AuditEntry,
  AuditFilter,
  BulkAction,
  EventTagLink,
  PickerTarget,
  RiskReview,
  Tag,
  TagErrorCode,
  TagRow,
  TagsDocument,
} from './types.ts';

/** Error thrown by the adapter. `code` maps to the error codes in the backend handoff. */
export class TagsError extends Error {
  readonly code: TagErrorCode;
  readonly details: Record<string, unknown>;
  constructor(code: TagErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'TagsError';
    this.code = code;
    this.details = details;
  }
}

export function isTagsError(error: unknown): error is TagsError {
  return error instanceof Error && error.name === 'TagsError';
}

/** Readable message for any error coming out of the adapter. */
export function tagErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return TAG_MESSAGES.failure;
}

/** "1 asset", "3 events". */
export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** Exact message when a used tag cannot be deleted (rule 5). */
export function inUseMessage(name: string, assets: number, events: number): string {
  return `${name} is used by ${plural(assets, 'asset')} and ${plural(events, 'event')} and cannot be deleted.`;
}

/** Error shape used by the inline save error notice. */
export interface SaveError {
  message: string;
  conflict: boolean;
}

export function toSaveError(error: unknown): SaveError {
  return { message: tagErrorMessage(error), conflict: isTagsError(error) && error.code === 'conflict' };
}

// Names

export function normalizeTagName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function tagNameKey(name: string): string {
  return normalizeTagName(name).toLowerCase();
}

export function isTombstone(tag: Pick<Tag, 'status'>): boolean {
  return tag.status === 'Merged' || tag.status === 'Deleted';
}

/** Finds a live tag (not a tombstone) with the same name ignoring letter case. */
export function findDuplicate<T extends { id: string; name: string; status?: string }>(
  tags: T[],
  name: string,
  exceptId?: string,
): T | undefined {
  const key = tagNameKey(name);
  if (!key) return undefined;
  return tags.find(
    (tag) =>
      tag.id !== exceptId &&
      tag.status !== 'Merged' &&
      tag.status !== 'Deleted' &&
      tagNameKey(tag.name) === key,
  );
}

/** Returns the exact validation message, or undefined when the name is valid. */
export function validateTagName(
  tags: Array<{ id: string; name: string; status?: string }>,
  name: string,
  exceptId?: string,
): string | undefined {
  const normalized = normalizeTagName(name);
  if (normalized.length < TAG_CFG.nameMinLength) return TAG_MESSAGES.nameEmpty;
  if (normalized.length > TAG_CFG.nameMaxLength) return TAG_MESSAGES.nameTooLong;
  if (findDuplicate(tags, normalized, exceptId)) return TAG_MESSAGES.nameDuplicate;
  return undefined;
}

// Scopes: where a tag can be used

export const placeOf = (target: PickerTarget): TagPlace => (target === 'event' ? 'Event' : 'Asset');

export const usedOn = (tag: Pick<Tag, 'scopes'>, place: TagPlace) => tag.scopes.includes(place);

/** Known places only, once each, in the configured order. */
export function orderScopes(scopes: readonly string[]): TagPlace[] {
  return TAG_CFG.tagScopes.filter((place) => scopes.includes(place));
}

/** "Assets, Events", or "Assets and Events" with the word joiner. */
export function formatScopes(scopes: readonly TagPlace[], joiner: 'comma' | 'and' = 'comma'): string {
  const labels = orderScopes(scopes).map((place) => TAG_SCOPE_WORDS[place].label);
  if (joiner === 'and' && labels.length > 1) return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
  return labels.join(', ');
}

/** Why a place cannot be removed from a tag. */
export function scopeInUseMessage(name: string, place: TagPlace, count: number): string {
  const word = TAG_SCOPE_WORDS[place];
  const those = count === 1 ? `that ${word.one}` : `those ${word.many}`;
  return `${name} is on ${plural(count, word.one)}. Remove it from ${those} first, or keep ${word.label} selected.`;
}

/** Message when a typed name or an id belongs to a tag that is not used in this place. */
export const notUsedOnMessage = (name: string, place: TagPlace) => `${name} is not used on ${TAG_SCOPE_WORDS[place].many}.`;

/** Places that would be removed from a tag while items still carry it there. */
export function blockedScopeRemovals(doc: TagsDocument, tagId: string, next: readonly TagPlace[]) {
  const tag = getTagById(doc, tagId);
  if (!tag) return [];
  const usage = tagUsageAll(doc, tagId);
  const counts: Record<TagPlace, number> = { Asset: usage.assets, Event: usage.events };
  return tag.scopes.filter((place) => !next.includes(place) && counts[place] > 0).map((place) => ({ place, count: counts[place] }));
}

// Permissions

export type TagPermission =
  | 'events.view'
  | 'events.tag'
  | 'tags.view'
  | 'tags.edit'
  | 'risk.review'
  | 'tagmanagement.view'
  | 'tagmanagement.edit';

/** Roles that can tag assets, tag events and review risk. */
const EDITOR_ROLES: readonly UserRole[] = ['Admin', 'Operator'];

export function can(role: UserRole, permission: TagPermission): boolean {
  switch (permission) {
    case 'events.view':
    case 'tags.view':
      return true;
    case 'events.tag':
    case 'tags.edit':
    case 'risk.review':
      return EDITOR_ROLES.includes(role);
    case 'tagmanagement.view':
    case 'tagmanagement.edit':
      return TAG_CFG.tagManagementRoles.includes(role);
  }
}

/** Compact capability object kept for pages written before the shared contract. */
export function tagPermissions(role: UserRole) {
  return {
    canViewManagement: can(role, 'tagmanagement.view'),
    canManage: can(role, 'tagmanagement.edit'),
    canEditAsset: can(role, 'tags.edit'),
    canTagEvents: can(role, 'events.tag'),
    canReviewRisk: can(role, 'risk.review'),
  };
}

export const TAG_ROLE_CAPABILITIES: Record<UserRole, ReturnType<typeof tagPermissions>> = {
  Admin: tagPermissions('Admin'),
  Operator: tagPermissions('Operator'),
  System: tagPermissions('System'),
  Field: tagPermissions('Field'),
  Viewer: tagPermissions('Viewer'),
};

// Matching

export function matchesTags(
  links: Array<{ tagId: string }>,
  selected: string[],
  mode: 'any' | 'all',
): boolean {
  if (!selected.length) return true;
  const ids = new Set(links.map((link) => link.tagId));
  return mode === 'all' ? selected.every((id) => ids.has(id)) : selected.some((id) => ids.has(id));
}

// Derived indexes, cached per document so every hook reuses the same work.

interface Index {
  byId: Map<string, Tag>;
  assetLinksByAsset: Map<string, AssetTagLink[]>;
  eventLinksByEvent: Map<string, EventTagLink[]>;
  assetsByTag: Map<string, Set<string>>;
  eventsByTag: Map<string, Set<string>>;
  currentReview: Map<string, RiskReview>;
}

const indexCache = new WeakMap<TagsDocument, Index>();

export function indexOf(doc: TagsDocument): Index {
  const cached = indexCache.get(doc);
  if (cached) return cached;
  const index: Index = {
    byId: new Map(doc.tags.map((tag) => [tag.id, tag])),
    assetLinksByAsset: new Map(),
    eventLinksByEvent: new Map(),
    assetsByTag: new Map(),
    eventsByTag: new Map(),
    currentReview: new Map(),
  };
  for (const link of doc.assetLinks) {
    const list = index.assetLinksByAsset.get(link.assetId) ?? [];
    list.push(link);
    index.assetLinksByAsset.set(link.assetId, list);
    const set = index.assetsByTag.get(link.tagId) ?? new Set();
    set.add(link.assetId);
    index.assetsByTag.set(link.tagId, set);
  }
  for (const link of doc.eventLinks) {
    const list = index.eventLinksByEvent.get(link.eventId) ?? [];
    list.push(link);
    index.eventLinksByEvent.set(link.eventId, list);
    const set = index.eventsByTag.get(link.tagId) ?? new Set();
    set.add(link.eventId);
    index.eventsByTag.set(link.tagId, set);
  }
  for (const review of doc.riskReviews) index.currentReview.set(review.assetId, review);
  indexCache.set(doc, index);
  return index;
}

export function getTagById(doc: TagsDocument, id: string): Tag | undefined {
  return indexOf(doc).byId.get(id);
}

/** Tags shown in lists and filters: everything except tombstones. */
export function visibleTags(doc: TagsDocument): Tag[] {
  return doc.tags.filter((tag) => !isTombstone(tag));
}

/** Tags offered in suggestions and pickers. */
export function activeTags(doc: TagsDocument): Tag[] {
  return doc.tags.filter((tag) => tag.status === 'Active');
}

/**
 * What the tag layer needs from the asset register: which assets are deleted and what each is
 * called. The register provides it, so tags never keep their own copy of assets.
 */
export interface AssetDirectory {
  hidden: ReadonlySet<string>;
  label: (assetId: string) => string;
}

let directory: AssetDirectory = { hidden: new Set(), label: (assetId) => assetId };
const directoryListeners = new Set<() => void>();

export function setAssetDirectory(next: AssetDirectory) {
  directory = next;
  directoryListeners.forEach((listener) => listener());
}

export const getAssetDirectory = () => directory;

export function subscribeAssetDirectory(listener: () => void) {
  directoryListeners.add(listener);
  return () => {
    directoryListeners.delete(listener);
  };
}

/** The code of an asset, for messages and lists that only hold its id. */
export const assetLabel = (assetId: string) => directory.label(assetId);

/** Every use of a tag, including deleted assets. The delete rules read this. */
export function tagUsageAll(doc: TagsDocument, tagId: string) {
  const index = indexOf(doc);
  return {
    assets: index.assetsByTag.get(tagId)?.size ?? 0,
    events: index.eventsByTag.get(tagId)?.size ?? 0,
  };
}

/** The usage counts shown to people. Deleted assets are not counted. */
export function tagUsage(doc: TagsDocument, tagId: string) {
  const usage = tagUsageAll(doc, tagId);
  if (!directory.hidden.size || !usage.assets) return usage;
  let hidden = 0;
  for (const assetId of indexOf(doc).assetsByTag.get(tagId)!) if (directory.hidden.has(assetId)) hidden += 1;
  return { ...usage, assets: usage.assets - hidden };
}

export function toRow(doc: TagsDocument, tag: Tag): TagRow {
  const usage = tagUsage(doc, tag.id);
  return { ...tag, assetCount: usage.assets, eventCount: usage.events };
}

export function assetLinksOf(doc: TagsDocument, assetId: string): AssetTagLink[] {
  return indexOf(doc).assetLinksByAsset.get(assetId) ?? [];
}

export function eventLinksOf(doc: TagsDocument, eventId: string): EventTagLink[] {
  return indexOf(doc).eventLinksByEvent.get(eventId) ?? [];
}

/** Assets carrying the chosen tags. Deleted assets are left out. */
export function taggedAssetIds(doc: TagsDocument, tagIds: string[], match: 'any' | 'all'): string[] {
  const ids = matchingAssetIds(doc, tagIds, match);
  return directory.hidden.size ? ids.filter((id) => !directory.hidden.has(id)) : ids;
}

function matchingAssetIds(doc: TagsDocument, tagIds: string[], match: 'any' | 'all'): string[] {
  if (!tagIds.length) return [];
  const index = indexOf(doc);
  const sets = tagIds.map((id) => index.assetsByTag.get(id) ?? new Set<string>());
  if (match === 'all') {
    const [first, ...rest] = sets;
    return [...first].filter((assetId) => rest.every((set) => set.has(assetId)));
  }
  const union = new Set<string>();
  for (const set of sets) for (const assetId of set) union.add(assetId);
  return [...union];
}

export function taggedEventIds(doc: TagsDocument, tagIds: string[]): string[] {
  const index = indexOf(doc);
  const union = new Set<string>();
  for (const id of tagIds) for (const eventId of index.eventsByTag.get(id) ?? []) union.add(eventId);
  return [...union];
}

export function currentReviewOf(doc: TagsDocument, assetId: string): RiskReview | undefined {
  return indexOf(doc).currentReview.get(assetId);
}

export function riskHistoryOf(doc: TagsDocument, assetId: string): RiskReview[] {
  return doc.riskReviews.filter((review) => review.assetId === assetId).reverse();
}

/** Follows merge tombstones to the tag that survives today. */
export function resolveSurvivor(doc: TagsDocument, tagId: string): Tag | undefined {
  let tag = getTagById(doc, tagId);
  const seen = new Set<string>();
  while (tag && tag.status === 'Merged' && tag.mergedIntoId && !seen.has(tag.id)) {
    seen.add(tag.id);
    tag = getTagById(doc, tag.mergedIntoId);
  }
  return tag;
}

/**
 * Label for a tag in history lines. Live tags show their current name (so a rename reaches old lines).
 * Merged tags read "A, merged into B". Deleted tags show their last name with "(deleted)".
 */
export function describeTag(doc: TagsDocument, tagId: string | undefined, nameAtTime?: string): string {
  if (!tagId) return nameAtTime ?? '';
  const tag = getTagById(doc, tagId);
  if (!tag) return nameAtTime ?? 'Unknown tag';
  if (tag.status === 'Merged') {
    const survivor = resolveSurvivor(doc, tag.id);
    return survivor && survivor.id !== tag.id ? `${tag.name}, merged into ${survivor.name}` : tag.name;
  }
  if (tag.status === 'Deleted') return `${tag.name} (deleted)`;
  return tag.name;
}

/**
 * Splits tag ids taken from a URL into ids that can be used and ids that must be ignored.
 * A merged id resolves to its survivor. Unknown and deleted ids are ignored.
 */
export function resolveUrlTagIds(doc: TagsDocument, ids: string[]) {
  const valid: string[] = [];
  const ignored: string[] = [];
  for (const id of ids) {
    const tag = getTagById(doc, id);
    if (!tag || tag.status === 'Deleted') {
      ignored.push(id);
      continue;
    }
    const survivor = tag.status === 'Merged' ? resolveSurvivor(doc, id) : tag;
    if (!survivor || isTombstone(survivor)) {
      ignored.push(id);
      continue;
    }
    if (tag.status === 'Merged') ignored.push(id);
    if (!valid.includes(survivor.id)) valid.push(survivor.id);
  }
  return { valid, ignored };
}

/** Where a usage count leads (integration contract, section 3.10 item 3). */
export function tagUsageHref(tagId: string): string {
  return `/events?tags=${encodeURIComponent(tagId)}`;
}

/** Value of the `tags` URL parameter meaning "has at least one tag" (Sites, Tagged events). */
export const ANY_TAG_PARAM = 'any';

/** Event ids that have at least one tag. */
export function eventIdsWithTags(doc: TagsDocument): Set<string> {
  return new Set(indexOf(doc).eventLinksByEvent.keys());
}

/** Parses the comma separated `tags` URL parameter. */
export function parseTagParam(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && part !== ANY_TAG_PARAM);
}

/** Result lines of a bulk action, and the plain text used by "Copy summary". */
export function bulkSummaryText(doc: TagsDocument, bulk: BulkAction) {
  const tagName = describeTag(doc, bulk.tagId);
  const counts =
    bulk.kind === 'add'
      ? [
          `Added to ${plural(bulk.appliedAssetIds.length, 'asset')}.`,
          `Already tagged ${plural(bulk.alreadyTaggedAssetIds.length, 'asset')}.`,
          `Skipped ${plural(bulk.skippedAssets.length, 'asset')}.`,
        ]
      : [
          `Removed from ${plural(bulk.appliedAssetIds.length, 'asset')}.`,
          `${plural(bulk.notTaggedAssetIds.length, 'asset')} did not have this tag and were not changed.`,
        ];
  const list = (title: string, ids: string[]) => (ids.length ? [`${title}: ${ids.join(', ')}`] : []);
  const labels = (ids: string[]) => ids.map(assetLabel);
  const text = [
    `Bulk action: ${bulk.kind === 'add' ? 'add' : 'remove'} ${tagName}`,
    ...counts,
    ...list(bulk.kind === 'add' ? 'Added' : 'Removed', labels(bulk.appliedAssetIds)),
    ...list('Already tagged', labels(bulk.alreadyTaggedAssetIds)),
    ...list('Did not have this tag', labels(bulk.notTaggedAssetIds)),
    ...list('Skipped', bulk.skippedAssets.map((item) => `${assetLabel(item.assetId)} (${item.reason})`)),
  ].join('\n');
  return { tagName, counts, text };
}

/** Day, short month and year in Malaysia time, for example 12 Mar 2026. */
export function formatDayMYT(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' });
}

/** Calendar date of an ISO time in Malaysia time, in YYYY MM DD order joined for input[type=date]. */
export function mytDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
}

const TAG_ACTIONS = new Set(['tag.created', 'tag.scope.changed', 'tag.renamed', 'tag.merged', 'tag.deactivated', 'tag.reactivated', 'tag.deleted', 'tag.approved', 'tag.rejected']);

/**
 * Audit projection. Asset and event history are views of the same audit trail.
 * Asset and event views also include renames of tags they carry today.
 */
export function filterAudit(doc: TagsDocument, filter: AuditFilter = {}): AuditEntry[] {
  const search = filter.search ? tagNameKey(filter.search) : '';
  const linkedTagIds = filter.assetId
    ? new Set(assetLinksOf(doc, filter.assetId).map((link) => link.tagId))
    : filter.eventId
      ? new Set(eventLinksOf(doc, filter.eventId).map((link) => link.tagId))
      : undefined;
  return doc.audit.filter((entry) => {
    if (filter.scope === 'tag' && (!TAG_ACTIONS.has(entry.action) || entry.assetId || entry.eventId)) return false;
    if (filter.scope === 'asset' && !entry.assetId) return false;
    if (filter.scope === 'event' && !entry.eventId) return false;
    if (filter.tagId && entry.tagId !== filter.tagId) return false;
    if (filter.assetId) {
      const renameOfLinkedTag = entry.action === 'tag.renamed' && !entry.assetId && !entry.eventId && entry.tagId && linkedTagIds?.has(entry.tagId);
      if (entry.assetId !== filter.assetId && !renameOfLinkedTag) return false;
    }
    if (filter.eventId) {
      const renameOfLinkedTag = entry.action === 'tag.renamed' && !entry.assetId && !entry.eventId && entry.tagId && linkedTagIds?.has(entry.tagId);
      if (entry.eventId !== filter.eventId && !renameOfLinkedTag) return false;
    }
    if (filter.actions?.length && !filter.actions.includes(entry.action)) return false;
    if (filter.actor && entry.actor !== filter.actor) return false;
    if (filter.from && mytDate(entry.at) < filter.from) return false;
    if (filter.to && mytDate(entry.at) > filter.to) return false;
    if (search) {
      const names = [entry.tagName, describeTag(doc, entry.tagId), entry.before, entry.after]
        .filter(Boolean)
        .map((value) => tagNameKey(String(value)));
      if (!names.some((name) => name.includes(search))) return false;
    }
    return true;
  });
}

/** Plain sentence for an audit entry, used by every history list. */
export function describeAudit(doc: TagsDocument, entry: AuditEntry): string {
  const tag = describeTag(doc, entry.tagId, entry.tagName);
  switch (entry.action) {
    case 'tag.created':
      return `Tag created: ${tag}`;
    case 'tag.renamed':
      return `Tag renamed from ${entry.before} to ${entry.after}`;
    case 'tag.scope.changed':
      return `Used on changed from ${entry.before} to ${entry.after}`;
    case 'tag.merged':
      return `${entry.before}, merged into ${entry.after}`;
    case 'tag.deactivated':
      return `Tag deactivated: ${tag}`;
    case 'tag.reactivated':
      return `Tag reactivated: ${tag}`;
    case 'tag.deleted':
      return `Tag deleted: ${entry.before ?? tag}`;
    case 'tag.approved':
      return `Tag approved: ${tag}`;
    case 'tag.rejected':
      return `Tag rejected: ${entry.before ?? tag}`;
    case 'asset.tag.added':
    case 'event.tag.added':
      return `Tag added: ${tag}`;
    case 'asset.tag.removed':
    case 'event.tag.removed':
      return `Tag removed: ${tag}`;
    case 'risk.reviewed':
      return entry.before && entry.before !== entry.after
        ? `Risk level changed from ${entry.before} to ${entry.after}`
        : `Risk reviewed: ${entry.after}`;
    case 'bulk.applied':
      return entry.after ?? 'Bulk action';
  }
}

/** Readable label of an audit action for filters and tables. */
export const AUDIT_ACTION_LABELS: Record<AuditEntry['action'], string> = {
  'tag.created': 'Created',
  'tag.renamed': 'Renamed',
  'tag.merged': 'Merged',
  'tag.deactivated': 'Deactivated',
  'tag.reactivated': 'Reactivated',
  'tag.deleted': 'Deleted',
  'tag.approved': 'Approved',
  'tag.rejected': 'Rejected',
  'tag.scope.changed': 'Used on changed',
  'asset.tag.added': 'Tag added',
  'asset.tag.removed': 'Tag removed',
  'event.tag.added': 'Tag added',
  'event.tag.removed': 'Tag removed',
  'risk.reviewed': 'Risk reviewed',
  'bulk.applied': 'Bulk action',
};

/** Merge impact shown before merging: how many assets and events will carry the survivor. */
export function mergeImpact(doc: TagsDocument, tagIds: string[]) {
  const ids = new Set(tagIds);
  const assets = new Map<string, number>();
  const events = new Map<string, number>();
  for (const link of doc.assetLinks) if (ids.has(link.tagId)) assets.set(link.assetId, (assets.get(link.assetId) ?? 0) + 1);
  for (const link of doc.eventLinks) if (ids.has(link.tagId)) events.set(link.eventId, (events.get(link.eventId) ?? 0) + 1);
  return {
    assets: assets.size,
    events: events.size,
    assetsWithSeveral: [...assets.values()].filter((count) => count > 1).length,
    eventsWithSeveral: [...events.values()].filter((count) => count > 1).length,
  };
}
