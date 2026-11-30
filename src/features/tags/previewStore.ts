import {
  normalizeTagName,
  validateTagName,
  TAG_CONFIG,
  type TagState,
  type RiskLevel,
  type Assignment,
  type TagAdapter,
  type BulkResult,
} from './model';

export function createPreviewStore() {
  const key = 'falcon-tags-preview-v1';
  const empty = (): TagState => ({
    tags: [],
    assignments: {},
    reviews: {},
    audit: [],
  });
  function initial(): TagState {
    try {
      const saved = sessionStorage.getItem(key);
      if (saved) {
        const value: TagState = JSON.parse(saved);
        if (
          Array.isArray(value?.tags) &&
          Array.isArray(value.audit) &&
          value.assignments &&
          value.reviews
        )
          return value;
      }
    } catch {
      /* start a fresh preview session */
    }
    const now = new Date().toISOString();
    return {
      ...empty(),
      tags: ['monkey', 'theft', 'construction'].map((name, i) => ({
        id: `starting-${i}`,
        name,
        source: 'Starting list',
        status: 'Active',
        createdBy: 'System',
        createdAt: now,
      })),
    };
  }
  let state = initial();
  let inTransaction = false;
  const requestedPending = new Set<string>();
  // Group definition creation and assignment into one storage write.
  function tagTransaction<T>(operation: () => T): T {
    if (inTransaction) return operation();
    const before = state;
    inTransaction = true;
    try {
      const result = operation();
      const next = state;
      state = before;
      inTransaction = false;
      commit(next);
      return result;
    } catch (error) {
      state = before;
      throw error;
    } finally {
      inTransaction = false;
      requestedPending.clear();
    }
  }
  const listeners = new Set<() => void>();
  function commit(next: TagState) {
    if (inTransaction) {
      state = next;
      return;
    }
    sessionStorage.setItem(key, JSON.stringify(next));
    state = next;
    listeners.forEach((fn) => fn());
  }
  function audit(
    actor: string,
    action: string,
    target: string,
    fields: Partial<TagState['audit'][number]> = {},
  ) {
    if (fields.tagName && action === 'Tag added') fields.after = fields.tagName;
    if (fields.tagName && action === 'Tag restored')
      fields.after = fields.tagName;
    if (fields.tagName && action === 'Tag removed')
      fields.before = fields.tagName;
    return {
      id: crypto.randomUUID(),
      time: new Date().toISOString(),
      actor,
      action,
      target,
      ...fields,
    };
  }
  function removeAssignments(id: string, name: string, actor: string) {
    const assignments = { ...state.assignments };
    const removed = [];
    for (const [asset, items] of Object.entries(assignments)) {
      if (!items.some((a) => a.tagId === id)) continue;
      assignments[asset] = items.filter((a) => a.tagId !== id);
      removed.push(
        audit(actor, 'Tag removed', asset, {
          tagId: id,
          tagName: name,
          before: name,
        }),
      );
    }
    return { assignments, removed };
  }
  const tagStore: TagAdapter = {
    listTags(query = {}) {
      const counts = new Map<string, number>();
      for (const assignments of Object.values(state.assignments)) {
        for (const { tagId } of assignments)
          counts.set(tagId, (counts.get(tagId) || 0) + 1);
      }
      const items = state.tags
        .filter(
          (tag) =>
            (!query.search ||
              tag.name
                .toLowerCase()
                .includes(normalizeTagName(query.search).toLowerCase())) &&
            (!query.type || tag.type === query.type) &&
            (!query.source || tag.source === query.source) &&
            (!query.status || tag.status === query.status),
        )
        .map((tag) => ({ ...tag, assetCount: counts.get(tag.id) || 0 }))
        .sort((a, b) => {
          const field = query.sort || 'name';
          const comparison =
            field === 'assets'
              ? a.assetCount - b.assetCount
              : a[field].localeCompare(b[field]);
          return query.descending ? -comparison : comparison;
        });
      const total = items.length,
        size = Math.max(1, query.pageSize || total),
        start = (Math.max(1, query.page || 1) - 1) * size;
      return { items: items.slice(start, start + size), total };
    },
    getAssetTags: (asset) => state.assignments[asset] || [],
    getReview: (asset) => state.reviews[asset],
    getAudit: (target) =>
      state.audit.filter((entry) => entry.target === target),
    seedDetections(assetIds: string[]) {
      if (state.seededDetections || assetIds.length === 0) return;
      const ids = [...new Set(assetIds)].slice(0, 2);
      const tags = state.tags.filter(
        (t) => t.id === 'starting-0' || t.id === 'starting-1',
      );
      const now = new Date().toISOString();
      const assignments = { ...state.assignments };
      const entries: TagState['audit'] = [];
      for (const asset of ids) {
        const current = assignments[asset] || [];
        const detected: Assignment[] = tags
          .filter((t) => !current.some((a) => a.tagId === t.id))
          .map((t) => ({
            tagId: t.id,
            source: 'Device detected',
            addedBy: 'System',
            addedAt: now,
          }));
        assignments[asset] = [...current, ...detected];
        for (const a of detected)
          entries.push(
            audit('System', 'Tag added', asset, {
              tagId: a.tagId,
              tagName: tags.find((t) => t.id === a.tagId)?.name,
            }),
          );
      }
      commit({
        ...state,
        seededDetections: true,
        assignments,
        audit: [...entries, ...state.audit],
      });
    },
    create(name: string, actor: string, freeText = false) {
      const error = validateTagName(state.tags, name);
      if (error) throw new Error(error);
      const tag = {
        id: crypto.randomUUID(),
        name: normalizeTagName(name),
        source: 'User created' as const,
        status: TAG_CONFIG.requireApproval
          ? ('Pending' as const)
          : ('Active' as const),
        createdBy: actor,
        createdAt: new Date().toISOString(),
      };
      commit({
        ...state,
        tags: [...state.tags, tag],
        audit: [
          audit(actor, 'Created', 'tag', {
            tagId: tag.id,
            tagName: tag.name,
            after: tag.name,
          }),
          ...state.audit,
        ],
      });
      if (freeText && inTransaction && tag.status === 'Pending')
        requestedPending.add(tag.id);
      return tag;
    },
    rename(id: string, name: string, actor: string) {
      const tag = state.tags.find((t) => t.id === id);
      if (!tag) throw new Error('Tag not found.');
      const error = validateTagName(state.tags, name, id);
      if (error) throw new Error(error);
      const next = normalizeTagName(name);
      commit({
        ...state,
        tags: state.tags.map((t) => (t.id === id ? { ...t, name: next } : t)),
        audit: [
          audit(actor, 'Renamed', 'tag', {
            tagId: id,
            tagName: tag.name,
            before: tag.name,
            after: next,
          }),
          ...state.audit,
        ],
      });
    },
    status(id: string, actor: string) {
      const tag = state.tags.find((t) => t.id === id);
      if (!tag || tag.status === 'Pending')
        throw new Error('Approve or reject this pending tag.');
      const status = tag.status === 'Active' ? 'Inactive' : 'Active';
      commit({
        ...state,
        tags: state.tags.map((t) => (t.id === id ? { ...t, status } : t)),
        audit: [
          audit(
            actor,
            status === 'Active' ? 'Reactivated' : 'Deactivated',
            'tag',
            { tagId: id, tagName: tag.name, before: tag.status, after: status },
          ),
          ...state.audit,
        ],
      });
    },
    approve(id: string, actor: string, approved: boolean) {
      const tag = state.tags.find((t) => t.id === id);
      if (!tag || tag.status !== 'Pending')
        throw new Error('Pending tag not found.');
      const { assignments, removed } = approved
        ? { assignments: state.assignments, removed: [] }
        : removeAssignments(id, tag.name, actor);
      commit({
        ...state,
        assignments,
        tags: approved
          ? state.tags.map((t) =>
              t.id === id ? { ...t, status: 'Active' } : t,
            )
          : state.tags.filter((t) => t.id !== id),
        audit: [
          ...removed,
          audit(actor, approved ? 'Approved' : 'Rejected', 'tag', {
            tagId: id,
            tagName: tag.name,
            before: 'Pending',
            after: approved ? 'Active' : 'Rejected',
          }),
          ...state.audit,
        ],
      });
    },
    removeDefinition(id: string, actor: string) {
      const tag = state.tags.find((t) => t.id === id);
      if (!tag) throw new Error('Tag not found.');
      if (
        !TAG_CONFIG.allowDeleteInUse &&
        Object.values(state.assignments).some((items) =>
          items.some((a) => a.tagId === id),
        )
      )
        throw new Error('This tag is used by assets. Deactivate it instead.');
      const { assignments, removed } = removeAssignments(id, tag.name, actor);
      commit({
        ...state,
        assignments,
        tags: state.tags.filter((t) => t.id !== id),
        audit: [
          ...removed,
          audit(actor, 'Deleted', 'tag', {
            tagId: id,
            tagName: tag.name,
            before: tag.name,
          }),
          ...state.audit,
        ],
      });
    },
    add(asset: string, ids: string[], actor: string) {
      const current = state.assignments[asset] || [];
      const additions: Assignment[] = [...new Set(ids)]
        .filter(
          (id) =>
            !current.some((a) => a.tagId === id) &&
            state.tags.some(
              (t) =>
                t.id === id &&
                (t.status === 'Active' || requestedPending.has(id)),
            ),
        )
        .map((tagId) => ({
          tagId,
          source: 'Manual',
          addedBy: actor,
          addedAt: new Date().toISOString(),
        }));
      if (
        TAG_CONFIG.maxTagsPerAsset !== null &&
        current.length + additions.length > TAG_CONFIG.maxTagsPerAsset
      )
        throw new Error('Tag limit reached.');
      commit({
        ...state,
        assignments: {
          ...state.assignments,
          [asset]: [...current, ...additions],
        },
        audit: [
          ...additions.map((a) =>
            audit(actor, 'Tag added', asset, {
              tagId: a.tagId,
              tagName: state.tags.find((t) => t.id === a.tagId)?.name,
            }),
          ),
          ...state.audit,
        ],
      });
    },
    bulk(
      assetIds: string[],
      tagIds: string[],
      operation: 'add' | 'remove',
      actor: string,
      previewOnly = false,
    ) {
      const assets = [...new Set(assetIds)];
      const ids = [...new Set(tagIds)];
      if (
        TAG_CONFIG.maxBulkAssets !== null &&
        assets.length > TAG_CONFIG.maxBulkAssets
      )
        throw new Error(`Select at most ${TAG_CONFIG.maxBulkAssets} assets.`);
      if (!assets.length || !ids.length)
        throw new Error('Select assets and tags.');
      if (
        ids.some(
          (id) =>
            !state.tags.some(
              (t) =>
                t.id === id &&
                (operation === 'remove' ||
                  t.status === 'Active' ||
                  requestedPending.has(id)),
            ),
        )
      )
        throw new Error('A selected tag is unavailable.');
      const bulkActionId = crypto.randomUUID();
      const assignments = { ...state.assignments };
      const entries: TagState['audit'] = [];
      const results: BulkResult[] = [];
      for (const asset of assets) {
        if (!asset.trim()) {
          results.push({
            asset,
            status: 'failed',
            reason: 'Missing asset identifier',
          });
          continue;
        }
        const current = assignments[asset] || [];
        if (
          operation === 'remove' &&
          !TAG_CONFIG.allowRemoveDetected &&
          current.some(
            (a) => ids.includes(a.tagId) && a.source === 'Device detected',
          )
        ) {
          results.push({
            asset,
            status: 'skipped',
            reason: 'Device detected tags cannot be removed',
          });
          continue;
        }
        const changed =
          operation === 'add'
            ? ids.filter((id) => !current.some((a) => a.tagId === id))
            : ids.filter((id) => current.some((a) => a.tagId === id));
        if (!changed.length) {
          results.push({
            asset,
            status: 'already',
            reason: operation === 'add' ? 'Already tagged' : 'No selected tags',
          });
          continue;
        }
        if (
          operation === 'add' &&
          TAG_CONFIG.maxTagsPerAsset !== null &&
          current.length + changed.length > TAG_CONFIG.maxTagsPerAsset
        ) {
          results.push({
            asset,
            status: 'skipped',
            reason: 'Tag limit reached',
          });
          continue;
        }
        const now = new Date().toISOString();
        assignments[asset] =
          operation === 'add'
            ? [
                ...current,
                ...changed.map((tagId) => ({
                  tagId,
                  source: 'Manual' as const,
                  addedBy: actor,
                  addedAt: now,
                })),
              ]
            : current.filter((a) => !changed.includes(a.tagId));
        results.push({
          asset,
          status: 'changed',
          reason: operation === 'add' ? 'Added' : 'Removed',
        });
        for (const id of changed)
          entries.push(
            audit(
              actor,
              operation === 'add' ? 'Tag added' : 'Tag removed',
              asset,
              {
                tagId: id,
                tagName: state.tags.find((t) => t.id === id)?.name,
                bulkActionId,
              },
            ),
          );
      }
      if (previewOnly) return results;
      const affected = results
        .filter((r) => r.status === 'changed')
        .map((r) => r.asset);
      commit({
        ...state,
        assignments,
        audit: [
          audit(
            actor,
            operation === 'add' ? 'Bulk tags added' : 'Bulk tags removed',
            'bulk',
            { bulkActionId, bulkAssets: affected },
          ),
          ...entries,
          ...state.audit,
        ],
      });
      return results;
    },
    merge(ids: string[], survivorId: string, actor: string) {
      const uniqueIds = [...new Set(ids)];
      const survivor = state.tags.find((t) => t.id === survivorId);
      if (
        uniqueIds.length < 2 ||
        !survivor ||
        !uniqueIds.includes(survivorId) ||
        uniqueIds.some((id) => !state.tags.some((t) => t.id === id))
      )
        throw new Error(
          'Select at least two existing tags and a surviving tag.',
        );
      const removed = state.tags.filter(
        (t) => uniqueIds.includes(t.id) && t.id !== survivorId,
      );
      const assignments = Object.fromEntries(
        Object.entries(state.assignments).map(([asset, items]) => {
          const matched = items.filter((a) => uniqueIds.includes(a.tagId));
          if (!matched.length) return [asset, items];
          const kept = matched.find((a) => a.tagId === survivorId) || {
            ...matched[0],
            tagId: survivorId,
          };
          return [
            asset,
            [...items.filter((a) => !uniqueIds.includes(a.tagId)), kept],
          ];
        }),
      );
      const events = removed.flatMap((tag) => [
        audit(actor, 'Merged', 'tag', {
          tagId: tag.id,
          tagName: tag.name,
          before: tag.name,
          after: survivor.name,
        }),
        ...Object.entries(state.assignments)
          .filter(([, items]) => items.some((a) => a.tagId === tag.id))
          .map(([asset]) =>
            audit(actor, 'Tag merged', asset, {
              tagId: tag.id,
              tagName: tag.name,
              before: tag.name,
              after: survivor.name,
            }),
          ),
      ]);
      commit({
        ...state,
        tags: state.tags.filter((t) => !removed.some((r) => r.id === t.id)),
        assignments,
        audit: [...events, ...state.audit],
      });
    },
    restore(asset: string, assignment: Assignment, actor: string) {
      if (
        (state.assignments[asset] || []).some(
          (item) => item.tagId === assignment.tagId,
        )
      )
        return;
      const tag = state.tags.find((item) => item.id === assignment.tagId);
      if (!tag) throw new Error('Tag no longer exists.');
      if (
        TAG_CONFIG.maxTagsPerAsset !== null &&
        (state.assignments[asset]?.length ?? 0) >= TAG_CONFIG.maxTagsPerAsset
      )
        throw new Error('Tag limit reached.');
      commit({
        ...state,
        assignments: {
          ...state.assignments,
          [asset]: [...(state.assignments[asset] || []), assignment],
        },
        audit: [
          audit(actor, 'Tag restored', asset, {
            tagId: tag.id,
            tagName: tag.name,
          }),
          ...state.audit,
        ],
      });
    },
    remove(asset: string, id: string, actor: string) {
      const tag = state.tags.find((t) => t.id === id);
      const existing = state.assignments[asset]?.find((a) => a.tagId === id);
      if (!existing) return;
      if (
        !TAG_CONFIG.allowRemoveDetected &&
        existing.source === 'Device detected'
      )
        throw new Error('Device detected tags cannot be removed.');
      commit({
        ...state,
        assignments: {
          ...state.assignments,
          [asset]: (state.assignments[asset] || []).filter(
            (a) => a.tagId !== id,
          ),
        },
        audit: [
          audit(actor, 'Tag removed', asset, { tagId: id, tagName: tag?.name }),
          ...state.audit,
        ],
      });
    },
    review(
      asset: string,
      level: RiskLevel,
      actor: string,
      acknowledged: boolean,
    ) {
      if (!acknowledged || !TAG_CONFIG.riskLevels.includes(level))
        throw new Error('Choose and confirm a risk level.');
      const previous = state.reviews[asset];
      const review = {
        level,
        reviewer: actor,
        reviewedAt: new Date().toISOString(),
        acknowledged: true as const,
      };
      commit({
        ...state,
        reviews: { ...state.reviews, [asset]: review },
        audit: [
          audit(
            actor,
            previous && previous.level !== level
              ? 'Risk level changed'
              : 'Risk reviewed',
            asset,
            { before: previous?.level, after: level },
          ),
          ...state.audit,
        ],
      });
    },
  };
  return {
    tagStore,
    tagTransaction,
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
