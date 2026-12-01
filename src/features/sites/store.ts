/**
 * The single SitesApi instance. Development and the demo build use the local adapter in this browser
 * (turn off with VITE_SITES_PREVIEW=false). Other builds use the read only adapter.
 */
import { useSyncExternalStore } from 'react';
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { tagsApi, tagsPreview } from '@/features/tags/store';
import { SITES_STORAGE_KEY } from './config';
import { createLocalSitesAdapter } from './localAdapter';
import { readOnlySitesApi } from './readOnly';
import { buildRecordIndex } from './records';
import type { SitesApi, SitesDocument } from './types';

type RecordCounts = (siteId: string) => { assets: number; cables: number; taggedAssets: number } | undefined;
let recordCounts: RecordCounts | undefined;

/** The asset register hands over its counts here, so Sites never keeps its own asset numbers. */
export function provideRecordCounts(counts: RecordCounts) {
  recordCounts = counts;
}

export const sitesPreview = (import.meta.env.DEV || import.meta.env.VITE_DEMO_DATA === 'true') && import.meta.env.VITE_SITES_PREVIEW !== 'false';

export const sitesApi: SitesApi = sitesPreview
  ? createLocalSitesAdapter({
      storage: createBrowserTextStorage(SITES_STORAGE_KEY),
      records: buildRecordIndex(),
      recordCounts: (siteId) => recordCounts?.(siteId),
      taggedAssetIds: tagsPreview ? () => tagsApi.getSnapshot().assetLinks.map((link) => link.assetId) : undefined,
    })
  : readOnlySitesApi;

/** Subscribes to the whole sites document. Every sites hook builds on this. */
export function useSitesState(): SitesDocument {
  return useSyncExternalStore(sitesApi.subscribe, sitesApi.getSnapshot, sitesApi.getSnapshot);
}
