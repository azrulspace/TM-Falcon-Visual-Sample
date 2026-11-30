/**
 * Local implementation of TagsApi (shared contract, section 3.2 item 4).
 * Every mutating method builds the next document, then writes it once. If a rule fails,
 * nothing is written. Writes wait for the simulated latency so saving states are visible.
 * Replace this file with an HTTP adapter later: the UI only knows TagsApi.
 */
import { TAG_CFG, TAG_MESSAGES } from './config.ts';
import type { RiskLevel, TagPlace } from './config.ts';
import type { UserRole } from '../../lib/permissions.ts';
import { buildSeed } from './seed.ts';
import { parseDocument, createMemoryStorage, type TagsStorage } from './storage.ts';
import { runConnectionChecks } from './connectionChecks.ts';
import {
  TagsError,
  blockedScopeRemovals,
  can,
  formatScopes,
  notUsedOnMessage,
  orderScopes,
  placeOf,
  scopeInUseMessage,
  usedOn,
  currentReviewOf,
  eventLinksOf,
  assetLinksOf,
  filterAudit,
  getTagById,
  inUseMessage,
  plural,
  isTombstone,
  normalizeTagName,
  riskHistoryOf,
  tagNameKey,
  tagUsage,
  taggedAssetIds,
  taggedEventIds,
  toRow,
  validateTagName,
  visibleTags,
  type TagPermission,
} from './rules.ts';
import type {
  AddTagsResult,
  AssetTagLink,
  AuditEntry,
  BulkAction,
  EventTagLink,
  FailureKind,
  ListTagsFilters,
  ListTagsPage,
  ListTagsSort,
  RiskReview,
  Tag,
  TagRow,
  TagReference,
  TagSource,
  TagsApi,
  TagsDocument,
} from './types.ts';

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
  return {
    ...doc,
    tags: [...doc.tags],
    assetLinks: [...doc.assetLinks],
    eventLinks: [...doc.eventLinks],
    riskReviews: [...doc.riskReviews],
    audit: [...doc.audit],
    bulkActions: [...doc.bulkActions],
  };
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
    if (result.doc) return result.doc;
    notice = result.notice;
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

  function requirePermission(permission: TagPermission | null) {
    if (permission && !can(role, permission)) throw new TagsError('forbidden', TAG_MESSAGES.forbidden);
  }

  /**
   * Runs one atomic write: permission, latency, injected failures, conflict check,
   * then the change on a draft and a single storage write.
   */
  async function mutate<T>(
    permission: TagPermission | null,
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

  function addAudit(draft: TagsDocument, entry: Omit<AuditEntry, 'id' | 'at' | 'actor'> & { actor?: string }) {
    draft.audit.unshift({ id: nextId('audit'), at: iso(), actor: entry.actor ?? actor, ...entry });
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

  /** Changes where a tag is used and records it. */
  function applyScopes(draft: TagsDocument, tag: Tag, scopes: TagPlace[]): Tag {
    const next = orderScopes(scopes);
    if (formatScopes(next) === formatScopes(tag.scopes)) return tag;
    addAudit(draft, { action: 'tag.scope.changed', tagId: tag.id, tagName: tag.name, before: formatScopes(tag.scopes), after: formatScopes(next) });
    return replaceTag(draft, tag, { scopes: next });
  }

  function requireScopes(scopes: readonly TagPlace[]): TagPlace[] {
    const next = orderScopes(scopes);
    if (!next.length) throw new TagsError('validation', TAG_MESSAGES.scopeEmpty);
    return next;
  }

  function newTag(draft: TagsDocument, name: string, source: TagSource, status: Tag['status'], scopes: readonly TagPlace[]): Tag {
    const normalized = normalizeTagName(name);
    const error = validateTagName(draft.tags, normalized);
    if (error) throw new TagsError(error === TAG_MESSAGES.nameDuplicate ? 'duplicate' : 'validation', error);
    const at = iso();
    const tag: Tag = {
      id: nextId('tag'),
      name: normalized,
      nameKey: tagNameKey(normalized),
      source,
      status,
      scopes: requireScopes(scopes),
      createdAt: at,
      createdBy: actor,
      updatedAt: at,
      updatedBy: actor,
    };
    draft.tags.push(tag);
    addAudit(draft, { action: 'tag.created', tagId: tag.id, tagName: tag.name, after: tag.name });
    return tag;
  }

  /**
   * Resolves a reference for asset or event tagging.
   * Typing an existing name in any letter case uses the existing tag and creates nothing.
   * A new name creates a tag for this place only. An existing tag that is not used here is
   * refused, unless the reference asks to widen it.
   */
  function resolveForTagging(draft: TagsDocument, reference: TagReference, place: TagPlace): { tag: Tag; created: boolean } {
    const widen = typeof reference !== 'string';
    const value = typeof reference === 'string' ? reference : reference.widen;
    const byId = draft.tags.find((tag) => tag.id === value);
    if (byId && isTombstone(byId)) throw new TagsError('not_found', 'This tag no longer exists.');
    const normalized = normalizeTagName(value);
    if (!byId && !normalized) throw new TagsError('validation', TAG_MESSAGES.nameEmpty);
    const key = tagNameKey(normalized);
    const existing = byId ?? draft.tags.find((tag) => !isTombstone(tag) && tag.nameKey === key);
    if (existing) {
      if (existing.status === 'Inactive') throw new TagsError('deactivated', TAG_MESSAGES.deactivated);
      if (usedOn(existing, place)) return { tag: existing, created: false };
      if (!widen) throw new TagsError('scope', notUsedOnMessage(existing.name, place));
      return { tag: applyScopes(draft, existing, [...existing.scopes, place]), created: false };
    }
    if (widen) throw new TagsError('not_found', 'This tag no longer exists.');
    const status = TAG_CFG.approvalRequiredForNewFreeTextTags ? 'Pending' : 'Active';
    return { tag: newTag(draft, normalized, 'User created', status, [place]), created: true };
  }

  function addToAsset(draft: TagsDocument, assetId: string, references: TagReference[]): AddTagsResult {
    const result: AddTagsResult = { added: [], created: [], alreadyPresent: [] };
    const current = draft.assetLinks.filter((link) => link.assetId === assetId);
    for (const item of references) {
      const { tag, created } = resolveForTagging(draft, item, 'Asset');
      if (created) result.created.push(tag);
      if (current.some((link) => link.tagId === tag.id) || result.added.some((added) => added.id === tag.id)) {
        result.alreadyPresent.push(tag);
        continue;
      }
      result.added.push(tag);
    }
    if (current.length + result.added.length > TAG_CFG.maxTagsPerAsset) throw new TagsError('limit', TAG_MESSAGES.assetLimit);
    const at = iso();
    for (const tag of result.added) {
      draft.assetLinks.push({ assetId, tagId: tag.id, source: 'Manual', addedAt: at, addedBy: actor });
      addAudit(draft, { action: 'asset.tag.added', tagId: tag.id, tagName: tag.name, assetId });
    }
    return result;
  }

  function computeBulk(draft: TagsDocument, kind: 'add' | 'remove', assetIds: string[], reference: TagReference, write: boolean): BulkAction {
    const requested = [...new Set(assetIds.map((id) => id.trim()).filter(Boolean))];
    if (!requested.length) throw new TagsError('validation', 'Select at least one asset.');
    if (requested.length > TAG_CFG.maxBulkAssets) throw new TagsError('limit', TAG_MESSAGES.bulkLimit);
    let tag: Tag;
    if (kind === 'add') {
      if (write) tag = resolveForTagging(draft, reference, 'Asset').tag;
      else {
        const value = typeof reference === 'string' ? reference : reference.widen;
        const byId = draft.tags.find((item) => item.id === value);
        const key = tagNameKey(value);
        const found = byId ?? draft.tags.find((item) => !isTombstone(item) && item.nameKey === key);
        if (found && found.status === 'Inactive') throw new TagsError('deactivated', TAG_MESSAGES.deactivated);
        if (found && !usedOn(found, 'Asset') && typeof reference === 'string') throw new TagsError('scope', notUsedOnMessage(found.name, 'Asset'));
        const error = found ? undefined : validateTagName(draft.tags, value);
        if (error) throw new TagsError('validation', error);
        tag = found ?? ({ id: 'preview', name: normalizeTagName(value) } as Tag);
      }
    } else {
      tag = liveTag(draft, typeof reference === 'string' ? reference : reference.widen);
    }
    const bulk: BulkAction = {
      id: nextId('bulk'),
      at: iso(),
      actor,
      kind,
      tagId: tag.id,
      requestedAssetIds: requested,
      appliedAssetIds: [],
      alreadyTaggedAssetIds: [],
      notTaggedAssetIds: [],
      skippedAssets: [],
      summary: '',
    };
    for (const assetId of requested) {
      const links = draft.assetLinks.filter((link) => link.assetId === assetId);
      const has = links.some((link) => link.tagId === tag.id);
      if (kind === 'add') {
        if (has) bulk.alreadyTaggedAssetIds.push(assetId);
        else if (links.length >= TAG_CFG.maxTagsPerAsset) bulk.skippedAssets.push({ assetId, reason: 'At the tag limit' });
        else bulk.appliedAssetIds.push(assetId);
      } else if (has) bulk.appliedAssetIds.push(assetId);
      else bulk.notTaggedAssetIds.push(assetId);
    }
    bulk.summary =
      kind === 'add'
        ? `Added ${tag.name} to ${plural(bulk.appliedAssetIds.length, 'asset')}. Already tagged: ${plural(bulk.alreadyTaggedAssetIds.length, 'asset')}. Skipped: ${plural(bulk.skippedAssets.length, 'asset')}.`
        : `Removed ${tag.name} from ${plural(bulk.appliedAssetIds.length, 'asset')}. ${plural(bulk.notTaggedAssetIds.length, 'asset')} did not have this tag and were not changed.`;
    if (!write) return bulk;
    const at = iso();
    for (const assetId of bulk.appliedAssetIds) {
      if (kind === 'add') draft.assetLinks.push({ assetId, tagId: tag.id, source: 'Manual', addedAt: at, addedBy: actor });
      else draft.assetLinks = draft.assetLinks.filter((link) => !(link.assetId === assetId && link.tagId === tag.id));
      addAudit(draft, { action: kind === 'add' ? 'asset.tag.added' : 'asset.tag.removed', tagId: tag.id, tagName: tag.name, assetId, bulkId: bulk.id });
    }
    addAudit(draft, { action: 'bulk.applied', tagId: tag.id, tagName: tag.name, bulkId: bulk.id, after: bulk.summary });
    draft.bulkActions.unshift(bulk);
    return bulk;
  }

  function sortRows(rows: TagRow[], sort: ListTagsSort): TagRow[] {
    const factor = sort.direction === 'desc' ? -1 : 1;
    const value = (row: TagRow): string | number => {
      switch (sort.key) {
        case 'assets':
          return row.assetCount;
        case 'events':
          return row.eventCount;
        case 'scopes':
          return row.scopes.length;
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
        .filter(
          (tag) =>
            (!key || tag.nameKey.includes(key)) &&
            (!filters.source || tag.source === filters.source) &&
            (!filters.status || tag.status === filters.status) &&
            (!filters.scope || usedOn(tag, filters.scope)),
        )
        .map((tag) => toRow(doc, tag));
      const sorted = sortRows(matching, sort);
      const items = page ? sorted.slice((page.page - 1) * page.pageSize, page.page * page.pageSize) : sorted;
      return { items, total: sorted.length, totalAll: all.length };
    },

    getTag: (id) => getTagById(doc, id),

    createTag(name, source = 'User created', scopes = [...TAG_CFG.tagScopes]) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => newTag(draft, name, source, 'Active', scopes));
    },

    setTagScopes(id, scopes) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const tag = liveTag(draft, id);
        const next = requireScopes(scopes);
        const [blocked] = blockedScopeRemovals(draft, id, next);
        if (blocked) throw new TagsError('in_use', scopeInUseMessage(tag.name, blocked.place, blocked.count), { ...blocked });
        return applyScopes(draft, tag, next);
      });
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

        const moveLinks = <L extends { tagId: string }>(links: L[], keyOf: (link: L) => string) => {
          const hasSurvivor = new Set(links.filter((link) => link.tagId === survivorId).map(keyOf));
          const affected = new Map<string, string[]>();
          const result: L[] = [];
          for (const link of links) {
            if (!mergedIds.has(link.tagId)) {
              result.push(link);
              continue;
            }
            const key = keyOf(link);
            affected.set(key, [...(affected.get(key) ?? []), link.tagId]);
            if (hasSurvivor.has(key)) continue;
            hasSurvivor.add(key);
            result.push({ ...link, tagId: survivorId });
          }
          return { result, affected };
        };

        const assets = moveLinks(draft.assetLinks, (link) => link.assetId);
        draft.assetLinks = assets.result;
        const events = moveLinks(draft.eventLinks, (link) => link.eventId);
        draft.eventLinks = events.result;

        for (const [assetId, tagIds] of assets.affected)
          addAudit(draft, { action: 'tag.merged', assetId, tagId: tagIds[0], tagName: nameOf(tagIds[0]), before: tagIds.map(nameOf).join(', '), after: survivor.name, mergeId });
        for (const [eventId, tagIds] of events.affected)
          addAudit(draft, { action: 'tag.merged', eventId, tagId: tagIds[0], tagName: nameOf(tagIds[0]), before: tagIds.map(nameOf).join(', '), after: survivor.name, mergeId });
        for (const tag of merged) {
          addAudit(draft, { action: 'tag.merged', tagId: tag.id, tagName: tag.name, before: tag.name, after: survivor.name, mergeId });
          replaceTag(draft, tag, { status: 'Merged', mergedIntoId: survivorId });
        }
        // The survivor can be used everywhere any of the merged tags could.
        const union = orderScopes([survivor, ...merged].flatMap((tag) => tag.scopes));
        replaceTag(draft, applyScopes(draft, survivor, union), {});
        return { mergeId, assets: assets.affected.size, events: events.affected.size };
      });
    },

    setTagStatus(id, status) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const tag = liveTag(draft, id);
        if (tag.status === 'Pending') throw new TagsError('validation', 'Approve or reject this tag first.');
        if (tag.status === status) return tag;
        addAudit(draft, { action: status === 'Inactive' ? 'tag.deactivated' : 'tag.reactivated', tagId: id, tagName: tag.name, before: tag.status, after: status });
        return replaceTag(draft, tag, { status });
      });
    },

    deleteTag(id) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const tag = liveTag(draft, id);
        // Deleted assets count too: restoring one must never bring back a deleted tag.
        const assets = new Set(draft.assetLinks.filter((link) => link.tagId === id).map((link) => link.assetId)).size;
        const events = new Set(draft.eventLinks.filter((link) => link.tagId === id).map((link) => link.eventId)).size;
        if ((assets || events) && !TAG_CFG.allowDeleteTagInUse) {
          throw new TagsError('in_use', inUseMessage(tag.name, assets, events), { assets, events });
        }
        for (const link of draft.assetLinks.filter((item) => item.tagId === id))
          addAudit(draft, { action: 'asset.tag.removed', tagId: id, tagName: tag.name, assetId: link.assetId });
        for (const link of draft.eventLinks.filter((item) => item.tagId === id))
          addAudit(draft, { action: 'event.tag.removed', tagId: id, tagName: tag.name, eventId: link.eventId });
        draft.assetLinks = draft.assetLinks.filter((link) => link.tagId !== id);
        draft.eventLinks = draft.eventLinks.filter((link) => link.tagId !== id);
        addAudit(draft, { action: 'tag.deleted', tagId: id, tagName: tag.name, before: tag.name });
        replaceTag(draft, tag, { status: 'Deleted' });
      });
    },

    approveTag(id) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const tag = liveTag(draft, id);
        if (tag.status !== 'Pending') throw new TagsError('validation', 'Only pending tags can be approved.');
        addAudit(draft, { action: 'tag.approved', tagId: id, tagName: tag.name, before: 'Pending', after: 'Active' });
        return replaceTag(draft, tag, { status: 'Active' });
      });
    },

    rejectTag(id) {
      return mutate('tagmanagement.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const tag = liveTag(draft, id);
        if (tag.status !== 'Pending') throw new TagsError('validation', 'Only pending tags can be rejected.');
        draft.assetLinks = draft.assetLinks.filter((link) => link.tagId !== id);
        draft.eventLinks = draft.eventLinks.filter((link) => link.tagId !== id);
        addAudit(draft, { action: 'tag.rejected', tagId: id, tagName: tag.name, before: tag.name });
        replaceTag(draft, tag, { status: 'Deleted' });
      });
    },

    getTagUsage: (id) => tagUsage(doc, id),

    suggestTags(text, target, limit = TAG_CFG.suggestionLimit) {
      const key = tagNameKey(text);
      const place = placeOf(target);
      return doc.tags
        .filter((tag) => tag.status === 'Active' && usedOn(tag, place) && (!key || tag.nameKey.includes(key)))
        .sort((a, b) => {
          const rank = (tag: Tag) => (key ? (tag.nameKey.startsWith(key) ? 0 : 1) : tag.source === 'Starting list' ? 0 : 1);
          return rank(a) - rank(b) || a.nameKey.localeCompare(b.nameKey);
        })
        .slice(0, limit);
    },

    listAssetTags: (assetId) => assetLinksOf(doc, assetId),

    addAssetTag(assetId, reference) {
      return mutate('tags.edit', TAG_MESSAGES.tagConflict, (draft) => addToAsset(draft, assetId, [reference]));
    },

    addAssetTags(assetId, references) {
      return mutate('tags.edit', TAG_MESSAGES.tagConflict, (draft) => addToAsset(draft, assetId, references));
    },

    removeAssetTag(assetId, tagId) {
      return mutate('tags.edit', TAG_MESSAGES.tagConflict, (draft) => {
        const link = draft.assetLinks.find((item) => item.assetId === assetId && item.tagId === tagId);
        if (!link) throw new TagsError('not_found', 'This tag is no longer on the asset.');
        if (link.source === 'Device detected' && !TAG_CFG.allowRemoveDeviceDetectedTag)
          throw new TagsError('forbidden', 'Device detected tags cannot be removed.');
        draft.assetLinks = draft.assetLinks.filter((item) => item !== link);
        addAudit(draft, { action: 'asset.tag.removed', tagId, tagName: getTagById(doc, tagId)?.name, assetId });
        return link;
      });
    },

    restoreAssetTag(link) {
      return mutate('tags.edit', TAG_MESSAGES.tagConflict, (draft) => {
        if (draft.assetLinks.some((item) => item.assetId === link.assetId && item.tagId === link.tagId)) return;
        const tag = liveTag(draft, link.tagId);
        if (draft.assetLinks.filter((item) => item.assetId === link.assetId).length >= TAG_CFG.maxTagsPerAsset)
          throw new TagsError('limit', TAG_MESSAGES.assetLimit);
        // Undo after the place was removed from the tag brings the place back with the link.
        applyScopes(draft, tag, [...tag.scopes, 'Asset']);
        draft.assetLinks.push(link);
        addAudit(draft, { action: 'asset.tag.added', tagId: tag.id, tagName: tag.name, assetId: link.assetId });
      });
    },

    bulkAssetTags(kind, assetIds, reference) {
      return mutate('tags.edit', TAG_MESSAGES.tagConflict, (draft) => computeBulk(draft, kind, assetIds, reference, true));
    },

    previewBulkAssetTags(kind, assetIds, reference) {
      return computeBulk(draftOf(doc), kind, assetIds, reference, false);
    },

    getTaggedAssetIds: (tagIds, match) => taggedAssetIds(doc, tagIds, match),

    getBulkAction: (id) => doc.bulkActions.find((bulk) => bulk.id === id),

    listEventTags: (eventId) => eventLinksOf(doc, eventId),

    addEventTag(eventId, reference) {
      return mutate('events.tag', TAG_MESSAGES.eventConflict, (draft) => {
        const { tag, created } = resolveForTagging(draft, reference, 'Event');
        const current = draft.eventLinks.filter((link) => link.eventId === eventId);
        if (current.some((link) => link.tagId === tag.id)) throw new TagsError('already_present', `${tag.name} is already on this event.`);
        if (current.length >= TAG_CFG.maxTagsPerEvent) throw new TagsError('limit', TAG_MESSAGES.eventLimit);
        draft.eventLinks.push({ eventId, tagId: tag.id, source: 'Manual', addedAt: iso(), addedBy: actor });
        addAudit(draft, { action: 'event.tag.added', tagId: tag.id, tagName: tag.name, eventId });
        return { added: [tag], created: created ? [tag] : [], alreadyPresent: [] };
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
        if (draft.eventLinks.filter((item) => item.eventId === link.eventId).length >= TAG_CFG.maxTagsPerEvent)
          throw new TagsError('limit', TAG_MESSAGES.eventLimit);
        applyScopes(draft, tag, [...tag.scopes, 'Event']);
        draft.eventLinks.push(link);
        addAudit(draft, { action: 'event.tag.added', tagId: tag.id, tagName: tag.name, eventId: link.eventId });
      });
    },

    getTaggedEventIds: (tagIds) => taggedEventIds(doc, tagIds),

    getRiskReview: (assetId) => currentReviewOf(doc, assetId),

    saveRiskReview(assetId: string, level: RiskLevel, note?: string, acknowledged = true) {
      return mutate('risk.review', TAG_MESSAGES.tagConflict, (draft) => {
        if (!TAG_CFG.riskLevels.includes(level)) throw new TagsError('validation', 'Choose a risk level.');
        if (!acknowledged) throw new TagsError('validation', 'Confirm that you reviewed this asset.');
        const trimmed = note?.trim();
        if (trimmed && trimmed.length > TAG_CFG.riskNoteMaxLength)
          throw new TagsError('validation', `Notes can have up to ${TAG_CFG.riskNoteMaxLength} characters.`);
        const previous = [...draft.riskReviews].reverse().find((review) => review.assetId === assetId);
        const review: RiskReview = { id: nextId('risk'), assetId, level, reviewedAt: iso(), reviewedBy: actor, acknowledged: true, ...(trimmed ? { note: trimmed } : {}) };
        draft.riskReviews.push(review);
        addAudit(draft, { action: 'risk.reviewed', assetId, before: previous?.level, after: level });
        return review;
      });
    },

    listRiskHistory: (assetId) => riskHistoryOf(doc, assetId),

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

    simulateDeviceDetection(assetId, tagId) {
      return mutate(null, TAG_MESSAGES.tagConflict, (draft) => {
        const tag = draft.tags.find((item) => item.id === tagId);
        if (!tag || tag.status !== 'Active') throw new TagsError('validation', 'Detection can only use an existing active tag.');
        if (!usedOn(tag, 'Asset')) throw new TagsError('validation', notUsedOnMessage(tag.name, 'Asset'));
        const at = iso();
        const existing = draft.assetLinks.find((link) => link.assetId === assetId && link.tagId === tagId);
        if (existing) {
          draft.assetLinks = draft.assetLinks.map((link) => (link === existing ? { ...link, lastDetectedAt: at } : link));
          return 'updated' as const;
        }
        if (!TAG_CFG.reAddDeviceTagAfterRemoval) {
          const removed = draft.audit.find((entry) => entry.action === 'asset.tag.removed' && entry.assetId === assetId && entry.tagId === tagId);
          if (removed) throw new TagsError('validation', 'A person removed this tag, so detection does not add it again.');
        }
        if (draft.assetLinks.filter((link) => link.assetId === assetId).length >= TAG_CFG.maxTagsPerAsset)
          throw new TagsError('limit', TAG_MESSAGES.assetLimit);
        const link: AssetTagLink = { assetId, tagId, source: 'Device detected', addedAt: at, addedBy: 'System', lastDetectedAt: at };
        draft.assetLinks.push(link);
        addAudit(draft, { action: 'asset.tag.added', actor: 'System', tagId, tagName: tag.name, assetId });
        return 'added' as const;
      });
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
