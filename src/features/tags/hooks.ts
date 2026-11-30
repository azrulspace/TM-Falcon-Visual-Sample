/**
 * Shared hooks (shared contract, section 3.2 item 6).
 * Every hook subscribes to the adapter, so a change made anywhere re renders every consumer.
 * Components never read storage and never keep their own copy of tags.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { getRoleFromAccountLabel, type UserRole } from '@/lib/permissions';
import { TAG_CFG } from './config';
import {
  activeTags,
  assetLinksOf,
  can,
  currentReviewOf,
  eventLinksOf,
  filterAudit,
  getTagById,
  riskHistoryOf,
  tagUsage,
  visibleTags,
  type TagPermission,
} from './rules';
import { tagsApi, useTagState } from './store';
import type { AssetTagLink, AuditFilter, EventTagLink, Tag } from './types';

/** Current role and the name written into history. */
export function useTagSession(): { role: UserRole; actor: string } {
  const { accountLabel } = useAppContext();
  return { role: getRoleFromAccountLabel(accountLabel), actor: accountLabel || 'Admin (sample)' };
}

/** The only way a component decides to show or hide a tag control. */
export function useCan(permission: TagPermission): boolean {
  const { role } = useTagSession();
  return can(role, permission);
}

export function useTags() {
  const doc = useTagState();
  return useMemo(
    () => ({
      doc,
      /** Live tags (no tombstones). Used by filters. */
      tags: visibleTags(doc),
      /** Tags offered in pickers and suggestions. */
      active: activeTags(doc),
      getTag: (id: string) => getTagById(doc, id),
    }),
    [doc],
  );
}

export function useTagUsage(tagId: string) {
  const doc = useTagState();
  return useMemo(() => tagUsage(doc, tagId), [doc, tagId]);
}

export interface ResolvedLink<L> {
  link: L;
  tag: Tag;
}

function resolve<L extends { tagId: string }>(doc: ReturnType<typeof useTagState>, links: L[]): ResolvedLink<L>[] {
  return links.flatMap((link) => {
    const tag = getTagById(doc, link.tagId);
    return tag ? [{ link, tag }] : [];
  });
}

export function useAssetTags(assetId: string) {
  const doc = useTagState();
  return useMemo(() => {
    const items = resolve<AssetTagLink>(doc, assetLinksOf(doc, assetId));
    return { items, count: items.length, limit: TAG_CFG.maxTagsPerAsset };
  }, [doc, assetId]);
}

export function useEventTags(eventId: string) {
  const doc = useTagState();
  return useMemo(() => {
    const items = resolve<EventTagLink>(doc, eventLinksOf(doc, eventId));
    return { items, count: items.length, limit: TAG_CFG.maxTagsPerEvent };
  }, [doc, eventId]);
}

export function useTagAudit(filter: AuditFilter) {
  const doc = useTagState();
  const key = JSON.stringify(filter);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => filterAudit(doc, filter), [doc, key]);
}

export function useRiskReview(assetId: string) {
  const doc = useTagState();
  return useMemo(() => ({ review: currentReviewOf(doc, assetId), history: riskHistoryOf(doc, assetId) }), [doc, assetId]);
}

/** Storage status for Prototype tools. Re renders on every write. */
export function useTagStorageStatus() {
  const doc = useTagState();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => tagsApi.getStorageStatus(), [doc]);
}

/**
 * Loading state for a screen that reads tags: waits like a network read,
 * shows an error when Prototype tools inject a failure, and retries on demand.
 */
export function useTagsLoad() {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; message?: string }>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    tagsApi.simulateRead().then(
      () => !cancelled && setState({ status: 'ready' }),
      (error: unknown) => !cancelled && setState({ status: 'error', message: error instanceof Error ? error.message : 'Unable to load tags. Try again.' }),
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  }, []);
  return { ...state, retry };
}

export { tagsApi, useTagState };
