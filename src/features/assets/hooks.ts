/**
 * Shared asset register hooks. Every page that shows an asset, cable, category or feature state
 * reads through these, so a change shows everywhere at once. The older useAssets in
 * AssetsContext belongs to the pole and device pages.
 */
import { useCallback, useMemo } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { useSites } from '@/features/sites/hooks';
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

function useRecordQuery<K extends 'assets' | 'cables'>(kind: K, query: ListQuery) {
  const snapshot = useAssetsSnapshot();
  const site = useSiteLabel();
  const { label } = useFeatureStates();
  const records = snapshot[kind];
  return useMemo(() => queryRecords<(typeof records)[number]>(records, query, { site, featureState: label }), [records, query, site, label]);
}

/** Assets that match the list query, filtered and sorted, before paging. */
export const useAssets = (query: ListQuery) => useRecordQuery('assets', query) as ReturnType<typeof useAssetsSnapshot>['assets'];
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
