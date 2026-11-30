/**
 * The single TagsApi instance used by every page.
 * Development builds (npm run dev) use the local adapter in this browser.
 * Set VITE_TAGS_PREVIEW=false to see the production behaviour in development.
 * Production builds use the read only adapter, and the local adapter and seed are not bundled.
 */
import { useSyncExternalStore } from 'react';
import { createLocalTagsAdapter } from './localAdapter';
import { createBrowserStorage } from './storage';
import { readOnlyTagsApi } from './readOnly';
import type { TagsApi, TagsDocument } from './types';

/** True when tag data is served by the local prototype adapter. */
export const tagsPreview = import.meta.env.DEV && import.meta.env.VITE_TAGS_PREVIEW !== 'false';

export const tagsApi: TagsApi = tagsPreview ? createLocalTagsAdapter({ storage: createBrowserStorage() }) : readOnlyTagsApi;

/** Subscribes to the whole tags document. Every hook builds on this. */
export function useTagState(): TagsDocument {
  return useSyncExternalStore(tagsApi.subscribe, tagsApi.getSnapshot, tagsApi.getSnapshot);
}
