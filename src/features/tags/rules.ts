/**
 * Pure rules and selectors for tags. Tags exist for events only (TFV 333, TFV 334).
 * No React, no storage. Used by the adapter, the hooks and the tests.
 */
import { TAG_CFG, TAG_MESSAGES } from './config.ts';
import type { UserRole } from '../../lib/permissions.ts';
import type { AuditEntry, AuditFilter, EventTagLink, Tag, TagErrorCode, TagRow, TagsDocument } from './types.ts';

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

/** "1 event", "3 events". */
export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** Exact message when a used tag cannot be deleted (TFV 334 T2 section 3 item 5). */
export function inUseMessage(name: string, events: number): string {
  return `${name} is used by ${plural(events, 'event')} and cannot be deleted.`;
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

// Permissions

export type TagPermission = 'events.view' | 'events.tag' | 'tagmanagement.view' | 'tagmanagement.edit';

export function can(role: UserRole, permission: TagPermission): boolean {
  switch (permission) {
    case 'events.view':
      return true;
    case 'events.tag':
      return TAG_CFG.tagEventRoles.includes(role);
    case 'tagmanagement.view':
    case 'tagmanagement.edit':
      return TAG_CFG.tagManagementRoles.includes(role);
  }
}

// Derived indexes, cached per document so every hook reuses the same work.

interface Index {
  byId: Map<string, Tag>;
  eventLinksByEvent: Map<string, EventTagLink[]>;
  eventsByTag: Map<string, Set<string>>;
}

const indexCache = new WeakMap<TagsDocument, Index>();

export function indexOf(doc: TagsDocument): Index {
  const cached = indexCache.get(doc);
  if (cached) return cached;
  const index: Index = { byId: new Map(doc.tags.map((tag) => [tag.id, tag])), eventLinksByEvent: new Map(), eventsByTag: new Map() };
  for (const link of doc.eventLinks) {
    const list = index.eventLinksByEvent.get(link.eventId) ?? [];
    list.push(link);
    index.eventLinksByEvent.set(link.eventId, list);
    const set = index.eventsByTag.get(link.tagId) ?? new Set();
    set.add(link.eventId);
    index.eventsByTag.set(link.tagId, set);
  }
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

/** Number of events using a tag. */
export function tagUsage(doc: TagsDocument, tagId: string) {
  return { events: indexOf(doc).eventsByTag.get(tagId)?.size ?? 0 };
}

export function toRow(doc: TagsDocument, tag: Tag): TagRow {
  return { ...tag, eventCount: tagUsage(doc, tag.id).events };
}

export function eventLinksOf(doc: TagsDocument, eventId: string): EventTagLink[] {
  return indexOf(doc).eventLinksByEvent.get(eventId) ?? [];
}

/** Events that have any of the chosen tags (FR 13). */
export function taggedEventIds(doc: TagsDocument, tagIds: string[]): string[] {
  const index = indexOf(doc);
  const union = new Set<string>();
  for (const id of tagIds) for (const eventId of index.eventsByTag.get(id) ?? []) union.add(eventId);
  return [...union];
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

/** Day, short month and year in Malaysia time, for example 12 Mar 2026. */
export function formatDayMYT(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' });
}

/** Calendar date of an ISO time in Malaysia time, in YYYY MM DD order joined for input[type=date]. */
export function mytDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
}

const TAG_ACTIONS = new Set(['tag.created', 'tag.renamed', 'tag.merged', 'tag.deactivated', 'tag.reactivated', 'tag.deleted']);

/**
 * Audit projection. Event history is a view of the same audit trail.
 * The history of an event also includes renames of tags it carries today, so the old name stays readable.
 */
export function filterAudit(doc: TagsDocument, filter: AuditFilter = {}): AuditEntry[] {
  const search = filter.search ? tagNameKey(filter.search) : '';
  // Tags the event has today or had before, so a rename stays readable after the tag was removed.
  const linkedTagIds = filter.eventId
    ? new Set([...eventLinksOf(doc, filter.eventId).map((link) => link.tagId), ...doc.audit.flatMap((entry) => (entry.eventId === filter.eventId && entry.tagId ? [entry.tagId] : []))])
    : undefined;
  return doc.audit.filter((entry) => {
    if (filter.scope === 'tag' && (!TAG_ACTIONS.has(entry.action) || entry.eventId)) return false;
    if (filter.scope === 'event' && !entry.eventId) return false;
    if (filter.tagId && entry.tagId !== filter.tagId) return false;
    if (filter.eventId) {
      const renameOfLinkedTag = entry.action === 'tag.renamed' && !entry.eventId && entry.tagId && linkedTagIds?.has(entry.tagId);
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
    case 'tag.merged':
      return `${entry.before}, merged into ${entry.after}`;
    case 'tag.deactivated':
      return `Tag deactivated: ${tag}`;
    case 'tag.reactivated':
      return `Tag reactivated: ${tag}`;
    case 'tag.deleted':
      return `Tag deleted: ${entry.before ?? tag}`;
    case 'event.tag.added':
      return `Tag added: ${tag}`;
    case 'event.tag.removed':
      return `Tag removed: ${tag}`;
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
  'event.tag.added': 'Tag added',
  'event.tag.removed': 'Tag removed',
};

/** Merge impact shown before merging: how many events will carry the survivor, and how many had several. */
export function mergeImpact(doc: TagsDocument, tagIds: string[]) {
  const ids = new Set(tagIds);
  const events = new Map<string, number>();
  for (const link of doc.eventLinks) if (ids.has(link.tagId)) events.set(link.eventId, (events.get(link.eventId) ?? 0) + 1);
  return { events: events.size, eventsWithSeveral: [...events.values()].filter((count) => count > 1).length };
}
