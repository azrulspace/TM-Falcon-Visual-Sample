/**
 * Local implementation of TagsApi (events only).
 * Every mutating method builds the next document, then writes it once. If a rule fails,
 * nothing is written. Writes wait for the simulated latency so saving states are visible.
 * Replace this file with an HTTP adapter later: the UI only knows TagsApi.
 */
import { TAG_CFG, TAG_MESSAGES } from './config.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { buildSeed } from './seed.ts';
import { parseDocument, createMemoryStorage, type TagsStorage } from './storage.ts';
import { runConnectionChecks } from './connectionChecks.ts';
import {
  TagsError,
  can,
  eventLinksOf,
  filterAudit,
  getTagById,
  inUseMessage,
  isTombstone,
  normalizeTagName,
  tagNameKey,
  tagUsage,
  taggedEventIds,
  toRow,
  validateTagName,
  visibleTags,
  type TagPermission,
} from './rules.ts';
import type { AuditEntry, EventTagLink, FailureKind, ListTagsFilters, ListTagsPage, ListTagsSort, Tag, TagRow, TagSource, TagsApi, TagsDocument } from './types.ts';

export interface LocalAdapterOptions {
  storage: TagsStorage;
  now?: () => Date;
  latencyMs?: number;
}

function sleep(ms: number) {
  return ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

/** Shallow copy with fresh arrays. Mutations replace items, they never edit shared objects. */
function draftOf(doc: TagsDocument): TagsDocument {
  return { ...doc, tags: [...doc.tags], eventLinks: [...doc.eventLinks], audit: [...doc.audit] };
}

export function createLocalTagsAdapter(options: LocalAdapterOptions): TagsApi {
  const { storage } = options;
  const now = options.now ?? (() => new Date());
  const latency = options.latencyMs ?? TAG_CFG.simulatedLatencyMs;
  let failure: FailureKind = 'none';
  let notice: string | undefined;
  let role: UserRole = 'Admin';
  let actor = 'Admin (sample)';
  let counter = 0;
  const listeners = new Set<() => void>();
  let detachExternal: (() => void) | null = null;

  const nextId = (prefix: string) =>
    `${prefix}_${now().getTime().toString(36)}_${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const iso = () => now().toISOString();

  function load(): TagsDocument {
    const result = parseDocument(storage.read());
    notice = result.notice;
    if (result.doc) {
      // A migrated document is written back once, so other tabs read version 3 too.
      if (result.notice) {
        try {
          storage.write(JSON.stringify(result.doc));
        } catch {
          notice = 'Browser storage is not available, so changes last until reload.';
        }
      }
      return result.doc;
    }
    const seed = buildSeed(now());
    try {
      storage.write(JSON.stringify(seed));
    } catch {
      notice = 'Browser storage is not available, so changes last until reload.';
    }
    return seed;
  }

  let doc = load();

  function notify() {
    listeners.forEach((listener) => listener());
  }

  function refreshFromStorage() {
    const result = parseDocument(storage.read());
    if (result.doc && result.doc.revision !== doc.revision) {
      doc = result.doc;
      notify();
    }
  }

  function commit(next: TagsDocument) {
    next.revision = doc.revision + 1;
    next.lastWriteAt = iso();
    storage.write(JSON.stringify(next));
    doc = next;
    notify();
  }

  function requirePermission(permission: TagPermission) {
    if (!can(role, permission)) throw new TagsError('forbidden', TAG_MESSAGES.forbidden);
  }

  /**
   * Runs one atomic write: permission, latency, injected failures, conflict check,
   * then the change on a draft and a single storage write.
   */
  async function mutate<T>(
    permission: TagPermission,
    conflictMessage: string,
    change: (draft: TagsDocument) => T,
  ): Promise<T> {
    requirePermission(permission);
    await sleep(failure === 'slow' ? TAG_CFG.slowNetworkLatencyMs : latency);
    if (failure === 'fail') {
      failure = 'none';
      throw new TagsError('failure', TAG_MESSAGES.failure);
    }
    if (failure === 'conflict') {
      failure = 'none';
      throw new TagsError('conflict', conflictMessage);
    }
    const stored = parseDocument(storage.read()).doc;
    if (stored && stored.revision > doc.revision) {
      doc = stored;
      notify();
      throw new TagsError('conflict', conflictMessage);
    }
    const draft = draftOf(doc);
    const result = change(draft);
    commit(draft);
    return result;
  }

  function addAudit(draft: TagsDocument, entry: Omit<AuditEntry, 'id' | 'at' | 'actor'>) {
    draft.audit.unshift({ id: nextId('audit'), at: iso(), actor, ...entry });
  }

  function liveTag(draft: TagsDocument, id: string): Tag {
    const tag = draft.tags.find((item) => item.id === id);
    if (!tag || isTombstone(tag)) throw new TagsError('not_found', 'This tag no longer exists.');
    return tag;
  }

  function replaceTag(draft: TagsDocument, tag: Tag, patch: Partial<Tag>): Tag {
    const next: Tag = { ...tag, ...patch, updatedAt: iso(), updatedBy: actor };
    draft.tags = draft.tags.map((item) => (item.id === tag.id ? next : item));
    return next;
  }

  function newTag(draft: TagsDocument, name: string, source: TagSource): Tag {
    const normalized = normalizeTagName(name);
    const error = validateTagName(draft.tags, normalized);
    if (error) throw new TagsError(error === TAG_MESSAGES.nameDuplicate ? 'duplicate' : 'validation', error);
    const at = iso();
    const tag: Tag = { id: nextId('tag'), name: normalized, nameKey: tagNameKey(normalized), source, status: 'Active', createdAt: at, createdBy: actor, updatedAt: at, updatedBy: actor };
    draft.tags.push(tag);
    addAudit(draft, { action: 'tag.created', tagId: tag.id, tagName: tag.name, after: tag.name });
    return tag;
  }

  /**
   * Resolves a tag id or a typed name for event tagging (FR 4, FR 5, FR 7).
   * Typing an existing name in any letter case uses the existing tag and creates nothing.
   * A deactivated tag is refused. A new name creates an Active, User created tag at once.
   */
  function resolveForTagging(draft: TagsDocument, reference: string): { tag: Tag; created: boolean } {
    const byId = draft.tags.find((tag) => tag.id === reference);
    if (byId && isTombstone(byId)) throw new TagsError('not_found', 'This tag no longer exists.');
    const normalized = normalizeTagName(reference);
    if (!byId && !normalized) throw new TagsError('validation', TAG_MESSAGES.nameEmpty);
    const existing = byId ?? draft.tags.find((tag) => !isTombstone(tag) && tag.nameKey === tagNameKey(normalized));
    if (existing) {
      if (existing.status === 'Inactive') throw new TagsError('deactivated', TAG_MESSAGES.deactivated);
      return { tag: existing, created: false };
    }
    return { tag: newTag(draft, normalized, 'User created'), created: true };
  }

  function sortRows(rows: TagRow[], sort: ListTagsSort): TagRow[] {
    const factor = sort.direction === 'desc' ? -1 : 1;
    const value = (row: TagRow): string | number => {
      switch (sort.key) {
        case 'events':
          return row.eventCount;
        case 'updated':
          return row.updatedAt;
        default:
          return String(row[sort.key]).toLowerCase();
      }
    };
    return [...rows].sort((a, b) => {
      const left = value(a);
      const right = value(b);
      const order = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right));
      return order !== 0 ? order * factor : a.nameKey.localeCompare(b.nameKey);
    });
  }

  const api: TagsApi = {
    available: true,

    listTags(query = '', filters: ListTagsFilters = {}, sort: ListTagsSort = { key: 'name', direction: 'asc' }, page?: ListTagsPage) {
      const all = visibleTags(doc);
      const key = tagNameKey(query);
      const matching = all
        .filter((tag) => (!key || tag.nameKey.includes(key)) && (!filters.source || tag.source === filters.source) && (!filters.status || tag.status === filters.status))
        .map((tag) => toRow(doc, tag));
      const sorted = sortRows(matching, sort);
      const items = page ? sorted.slice((page.page - 1) * page.pageSize, page.page * page.pageSize) : sorted;
      return { items, total: sorted.length, totalAll: all.length };
    },

    getTag: (id) => getTagById(doc, id),

    createTag(name, source = 'User created') {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => newTag(draft, name, source));
    },

    renameTag(id, name) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const tag = liveTag(draft, id);
        const normalized = normalizeTagName(name);
        const error = validateTagName(draft.tags, normalized, id);
        if (error) throw new TagsError(error === TAG_MESSAGES.nameDuplicate ? 'duplicate' : 'validation', error);
        if (normalized === tag.name) return tag;
        addAudit(draft, { action: 'tag.renamed', tagId: id, tagName: normalized, before: tag.name, after: normalized });
        return replaceTag(draft, tag, { name: normalized, nameKey: tagNameKey(normalized) });
      });
    },

    mergeTags(sourceIds, survivorId) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const survivor = liveTag(draft, survivorId);
        const merged = [...new Set(sourceIds)].filter((id) => id !== survivorId).map((id) => liveTag(draft, id));
        if (!merged.length) throw new TagsError('validation', 'Choose at least two tags to merge.');
        const mergedIds = new Set(merged.map((tag) => tag.id));
        const nameOf = (id: string) => merged.find((tag) => tag.id === id)?.name ?? '';
        const mergeId = nextId('merge');
        // An event that had more than one of these tags ends up with the survivor once (AC 10, AC 11).
        const hasSurvivor = new Set(draft.eventLinks.filter((link) => link.tagId === survivorId).map((link) => link.eventId));
        const affected = new Map<string, string[]>();
        const links: EventTagLink[] = [];
        for (const link of draft.eventLinks) {
          if (!mergedIds.has(link.tagId)) {
            links.push(link);
            continue;
          }
          affected.set(link.eventId, [...(affected.get(link.eventId) ?? []), link.tagId]);
          if (hasSurvivor.has(link.eventId)) continue;
          hasSurvivor.add(link.eventId);
          links.push({ ...link, tagId: survivorId });
        }
        draft.eventLinks = links;
        // One history entry per affected event, all under one mergeId.
        for (const [eventId, tagIds] of affected)
          addAudit(draft, { action: 'tag.merged', eventId, tagId: tagIds[0], tagName: nameOf(tagIds[0]), before: tagIds.map(nameOf).join(', '), after: survivor.name, mergeId });
        for (const tag of merged) {
          const events = draft.audit.filter((entry) => entry.mergeId === mergeId && entry.eventId && entry.before?.split(', ').includes(tag.name)).length;
          addAudit(draft, { action: 'tag.merged', tagId: tag.id, tagName: tag.name, before: tag.name, after: survivor.name, mergeId, events });
          replaceTag(draft, tag, { status: 'Merged', mergedIntoId: survivorId });
        }
        replaceTag(draft, survivor, {});
        return { mergeId, events: affected.size };
      });
    },

    setTagStatus(id, status) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const tag = liveTag(draft, id);
        if (tag.status === status) return tag;
        addAudit(draft, { action: status === 'Inactive' ? 'tag.deactivated' : 'tag.reactivated', tagId: id, tagName: tag.name, before: tag.status, after: status });
        return replaceTag(draft, tag, { status });
      });
    },

    deleteTag(id) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const tag = liveTag(draft, id);
        const links = draft.eventLinks.filter((link) => link.tagId === id);
        if (links.length && TAG_CFG.deleteInUseBehavior === 'block') throw new TagsError('in_use', inUseMessage(tag.name, links.length), { events: links.length });
        for (const link of links) addAudit(draft, { action: 'event.tag.removed', tagId: id, tagName: tag.name, eventId: link.eventId });
        draft.eventLinks = draft.eventLinks.filter((link) => link.tagId !== id);
        addAudit(draft, { action: 'tag.deleted', tagId: id, tagName: tag.name, before: tag.name, ...(links.length ? { events: links.length } : {}) });
        replaceTag(draft, tag, { status: 'Deleted' });
        return { removedFrom: links.length };
      });
    },

    getTagUsage: (id) => tagUsage(doc, id),

    suggestTags(text, limit = TAG_CFG.suggestionLimit) {
      const key = tagNameKey(text);
      return doc.tags
        .filter((tag) => tag.status === 'Active' && (!key || tag.nameKey.includes(key)))
        .sort((a, b) => {
          const rank = (tag: Tag) => (key ? (tag.nameKey.startsWith(key) ? 0 : 1) : tag.source === 'Starting list' ? 0 : 1);
          return rank(a) - rank(b) || a.nameKey.localeCompare(b.nameKey);
        })
        .slice(0, limit);
    },

    listEventTags: (eventId) => eventLinksOf(doc, eventId),

    addEventTag(eventId, reference) {
      return mutate('events.tag', TAG_MESSAGES.eventConflict, (draft) => {
        const { tag, created } = resolveForTagging(draft, reference);
        const current = draft.eventLinks.filter((link) => link.eventId === eventId);
        if (current.some((link) => link.tagId === tag.id)) throw new TagsError('already_present', `${tag.name} is already on this event.`);
        if (current.length >= TAG_CFG.maxTagsPerEvent) throw new TagsError('limit', TAG_MESSAGES.eventLimit);
        draft.eventLinks.push({ eventId, tagId: tag.id, addedAt: iso(), addedBy: actor });
        addAudit(draft, { action: 'event.tag.added', tagId: tag.id, tagName: tag.name, eventId });
        return { tag, created };
      });
    },

    addReportTag(eventId, tagId) {
      return mutate('events.report', TAG_MESSAGES.eventConflict, (draft) => {
        const tag = draft.tags.find((item) => item.id === tagId && !isTombstone(item));
        if (!tag) throw new TagsError('not_found', 'This tag no longer exists.');
        if (tag.status === 'Inactive') throw new TagsError('deactivated', TAG_MESSAGES.deactivated);
        if (draft.eventLinks.some((link) => link.eventId === eventId)) throw new TagsError('already_present', 'This event already has tags.');
        draft.eventLinks.push({ eventId, tagId: tag.id, addedAt: iso(), addedBy: actor });
        addAudit(draft, { action: 'event.tag.added', tagId: tag.id, tagName: tag.name, eventId });
        return { tag, created: false };
      });
    },

    removeEventTag(eventId, tagId) {
      return mutate('events.tag', TAG_MESSAGES.eventConflict, (draft) => {
        const link = draft.eventLinks.find((item) => item.eventId === eventId && item.tagId === tagId);
        if (!link) throw new TagsError('not_found', 'This tag is no longer on the event.');
        draft.eventLinks = draft.eventLinks.filter((item) => item !== link);
        addAudit(draft, { action: 'event.tag.removed', tagId, tagName: getTagById(doc, tagId)?.name, eventId });
        return link;
      });
    },

    restoreEventTag(link: EventTagLink) {
      return mutate('events.tag', TAG_MESSAGES.eventConflict, (draft) => {
        if (draft.eventLinks.some((item) => item.eventId === link.eventId && item.tagId === link.tagId)) return;
        const tag = liveTag(draft, link.tagId);
        if (draft.eventLinks.filter((item) => item.eventId === link.eventId).length >= TAG_CFG.maxTagsPerEvent) throw new TagsError('limit', TAG_MESSAGES.eventLimit);
        draft.eventLinks.push(link);
        addAudit(draft, { action: 'event.tag.added', tagId: tag.id, tagName: tag.name, eventId: link.eventId });
      });
    },

    getTaggedEventIds: (tagIds) => taggedEventIds(doc, tagIds),

    listAudit: (filter) => filterAudit(doc, filter),

    subscribe(listener) {
      listeners.add(listener);
      if (!detachExternal) detachExternal = storage.onExternalChange(refreshFromStorage);
      return () => {
        listeners.delete(listener);
        if (!listeners.size && detachExternal) {
          detachExternal();
          detachExternal = null;
        }
      };
    },

    getSnapshot: () => doc,

    async simulateRead() {
      await sleep(failure === 'slow' ? TAG_CFG.slowNetworkLatencyMs : latency);
      if (failure === 'fail') {
        failure = 'none';
        notify();
        throw new TagsError('failure', 'Unable to load tags. Try again.');
      }
    },

    resetToSeed() {
      const seed = buildSeed(now());
      seed.revision = doc.revision + 1;
      storage.write(JSON.stringify(seed));
      doc = seed;
      notice = undefined;
      failure = 'none';
      notify();
    },

    setRole(nextRole, actorName) {
      role = nextRole;
      actor = actorName;
    },

    injectFailure(kind) {
      failure = kind;
      notify();
    },

    runConnectionChecks() {
      // Isolated copy of the seed, so the matrix is repeatable whatever the demo data looks like now.
      const snapshot = JSON.stringify(buildSeed(now()));
      return runConnectionChecks((storageOverride?: TagsStorage) =>
        createLocalTagsAdapter({ storage: storageOverride ?? createMemoryStorage(snapshot), now, latencyMs: 0 }),
      snapshot);
    },

    exportJson: () => JSON.stringify(doc, null, 2),

    importJson(text) {
      const result = parseDocument(text);
      if (!result.doc) throw new TagsError('validation', result.notice ?? 'This file is not a valid tags export.');
      const next = { ...result.doc, revision: doc.revision + 1, lastWriteAt: iso() };
      storage.write(JSON.stringify(next));
      doc = next;
      notice = undefined;
      notify();
    },

    getStorageStatus() {
      const text = storage.read() ?? '';
      return {
        key: storage.key,
        schemaVersion: doc.schemaVersion,
        sizeBytes: new TextEncoder().encode(text).length,
        lastWriteAt: doc.lastWriteAt,
        revision: doc.revision,
        notice,
        failure,
      };
    },
  };

  return api;
}
