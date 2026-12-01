/**
 * The single AssetsApi instance. Development and the demo build use the local adapter in this browser
 * (turn off with VITE_ASSETS_PREVIEW=false). Other builds use the read only adapter.
 */
import { useSyncExternalStore } from 'react';
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { provideRecordCounts, sitesApi } from '@/features/sites/store';
import { ASSETS_STORAGE_KEY } from './config';
import { createLocalAssetsAdapter } from './localAdapter';
import { cachedCounts } from './rules';
import { readOnlyAssetsApi } from './readOnly';
import type { AssetsApi, AssetsSnapshot } from './types';

export const assetsPreview = (import.meta.env.DEV || import.meta.env.VITE_DEMO_DATA === 'true') && import.meta.env.VITE_ASSETS_PREVIEW !== 'false';

export const assetsApi: AssetsApi = assetsPreview
  ? createLocalAssetsAdapter({
      storage: createBrowserTextStorage(ASSETS_STORAGE_KEY),
      siteName: (id) => sitesApi.getSite(id)?.name ?? 'Deleted site',
      siteCentre: (id) => sitesApi.getSite(id),
    })
  : readOnlyAssetsApi;

if (assetsPreview) {
  provideRecordCounts((siteId) => {
    const snapshot = assetsApi.getSnapshot();
    const counts = cachedCounts(snapshot);
    return { assets: counts.assetsBySite[siteId] ?? 0, cables: counts.cablesBySite[siteId] ?? 0 };
  });
}

/** Subscribes to the whole register. Every asset hook builds on this. */
export function useAssetsSnapshot(): AssetsSnapshot {
  return useSyncExternalStore(assetsApi.subscribe, assetsApi.getSnapshot, assetsApi.getSnapshot);
}
