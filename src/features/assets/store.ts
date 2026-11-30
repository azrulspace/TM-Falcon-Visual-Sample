/**
 * The single AssetsApi instance. Development builds use the local adapter in this browser
 * (turn off with VITE_ASSETS_PREVIEW=false). Production builds use the read only adapter.
 */
import { useSyncExternalStore } from 'react';
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { setAssetDirectory } from '@/features/tags/rules';
import { sitesApi } from '@/features/sites/store';
import { ASSETS_STORAGE_KEY } from './config';
import { createLocalAssetsAdapter } from './localAdapter';
import { readOnlyAssetsApi } from './readOnly';
import type { AssetsApi, AssetsSnapshot } from './types';

export const assetsPreview = import.meta.env.DEV && import.meta.env.VITE_ASSETS_PREVIEW !== 'false';

export const assetsApi: AssetsApi = assetsPreview
  ? createLocalAssetsAdapter({
      storage: createBrowserTextStorage(ASSETS_STORAGE_KEY),
      siteName: (id) => sitesApi.getSite(id)?.name ?? 'Deleted site',
      siteCentre: (id) => sitesApi.getSite(id),
    })
  : readOnlyAssetsApi;

/** Tells the tag layer which assets are deleted and what each one is called. */
function publishAssetDirectory() {
  const hidden = new Set(assetsApi.getSnapshot().assets.filter((asset) => asset.deleted).map((asset) => asset.id));
  setAssetDirectory({ hidden, label: (id) => assetsApi.getSnapshot().assetById.get(id)?.code ?? id });
}

if (assetsPreview) {
  publishAssetDirectory();
  assetsApi.subscribe(publishAssetDirectory);
}

/** Subscribes to the whole register. Every asset hook builds on this. */
export function useAssetsSnapshot(): AssetsSnapshot {
  return useSyncExternalStore(assetsApi.subscribe, assetsApi.getSnapshot, assetsApi.getSnapshot);
}
