/**
 * Shared asset register hooks. Every page that shows an asset, cable, category or feature state
 * reads through these, so a change shows everywhere at once. The older useAssets in
 * AssetsContext belongs to the pole and device pages.
 */
import { useCallback, useMemo } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { useSites } from '@/features/sites/hooks';
import { useAssetDirectory, useTagFilter } from '@/features/tags/hooks';
import { assetLinksOf, currentReviewOf } from '@/features/tags/rules';
import { tagsPreview, useTagState } from '@/features/tags/store';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { countRecords, getAssetRegisterPermissions, queryProtections, queryRecords, stateLabel, type ListQuery } from './rules';
import { assetsApi, useAssetsSnapshot } from './store';

/** Site names for lists, forms and details, from the one Sites register. */
export function useSiteLabel() {
  const { getSite } = useSites();
  return useCallback((id: string) => getSite(id)?.name ?? 'Deleted site', [getSite]);
}

export function useCategories() {
  const { categories } = useAssetsSnapshot();
  return useMemo(
    () => ({ categories, getCategory: (code: string) => categories.find((category) => category.code === code) }),
    [categories],
  );
}

export function useFeatureStates() {
  const { featureStates } = useAssetsSnapshot();
  return useMemo(() => ({ featureStates, label: (code: string | null) => stateLabel(featureStates, code) }), [featureStates]);
}

function useRecordQuery<K extends 'assets' | 'cables'>(kind: K, query: ListQuery, also?: (record: { id: string }) => boolean) {
  const snapshot = useAssetsSnapshot();
  const site = useSiteLabel();
  const { label } = useFeatureStates();
  const records = snapshot[kind];
  const tags = useTagState();
  // Only a sort by tags depends on the tag layer.
  const tagSort = query.sort === 'tags' ? tags : null;
  return useMemo(() => {
    const tagCount = tagSort ? (id: string) => assetLinksOf(tagSort, id).length : undefined;
    return queryRecords<(typeof records)[number]>(records, query, { site, featureState: label, tagCount }, also);
  }, [records, query, site, label, also, tagSort]);
}

/** The tag and risk filters, read from the one tag layer. A merged tag in an address means its survivor. */
function useTagCondition(query: ListQuery) {
  const doc = useTagState();
  const directory = useAssetDirectory();
  const { tags, tagMatch, risk, tagged } = query;
  const matching = useTagFilter(tags, tagMatch);
  return useMemo(() => {
    if (!tagsPreview || (!tags.length && !risk && !tagged)) return undefined;
    return (record: { id: string }) =>
      (!matching || matching(record.id)) &&
      (!tagged || assetLinksOf(doc, record.id).length > 0) &&
      (!risk || (currentReviewOf(doc, record.id)?.level ?? 'none') === risk);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, directory, matching, risk, tagged]);
}

/** Assets that match the list query, filtered and sorted, before paging. */
export function useAssets(query: ListQuery) {
  const condition = useTagCondition(query);
  return useRecordQuery('assets', query, condition) as ReturnType<typeof useAssetsSnapshot>['assets'];
}
export const useCables = (query: ListQuery) => useRecordQuery('cables', query) as ReturnType<typeof useAssetsSnapshot>['cables'];

export function usePassiveProtections(query: Pick<ListQuery, 'search' | 'siteId' | 'status'>) {
  const { protections, cableById } = useAssetsSnapshot();
  return useMemo(() => queryProtections(protections, query, (id) => cableById.get(id)?.code ?? ''), [protections, cableById, query]);
}

export const useProtection = (id: string | undefined) => useAssetsSnapshot().protections.find((item) => item.id === id);

export const useImports = () => useAssetsSnapshot().imports;

export const useAsset = (id: string | undefined) => {
  const { assetById } = useAssetsSnapshot();
  return id ? assetById.get(id) : undefined;
};

export const useCable = (id: string | undefined) => {
  const { cableById } = useAssetsSnapshot();
  return id ? cableById.get(id) : undefined;
};

export function useAssetAudit(entityId: string) {
  const { audit } = useAssetsSnapshot();
  return useMemo(() => audit.filter((entry) => entry.entityId === entityId), [audit, entityId]);
}

export function useRecordCounts() {
  const snapshot = useAssetsSnapshot();
  return useMemo(() => countRecords(snapshot), [snapshot]);
}

export function useAssetPermissions() {
  const { accountLabel } = useAppContext();
  const permissions = getAssetRegisterPermissions(getRoleFromAccountLabel(accountLabel));
  return { canEdit: permissions.canEdit && assetsApi.available, canAdmin: permissions.canAdmin && assetsApi.available };
}

const readAssets = () => assetsApi.simulateRead();

export function useAssetsLoad() {
  return useSimulatedLoad(readAssets, 'Unable to load assets. Try again.');
}

export { assetsApi, useAssetsSnapshot };
