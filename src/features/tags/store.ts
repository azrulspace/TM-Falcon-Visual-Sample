import { useSyncExternalStore } from 'react';
import type { TagAdapter, TagState } from './model';
import { createPreviewStore } from './previewStore';

export const tagsPreview =
  import.meta.env.DEV && import.meta.env.VITE_TAGS_PREVIEW === 'true';
const preview = tagsPreview ? createPreviewStore() : undefined;
const empty: TagState = { tags: [], assignments: {}, reviews: {}, audit: [] };
const unavailable = (): never => {
  throw new Error('Not available yet');
};
const readOnly: TagAdapter = {
  listTags: () => ({ items: [], total: 0 }),
  getAssetTags: () => [],
  getAudit: () => [],
  getReview: () => undefined,
  seedDetections: () => {},
  create: unavailable,
  rename: unavailable,
  status: unavailable,
  approve: unavailable,
  removeDefinition: unavailable,
  add: unavailable,
  bulk: unavailable,
  merge: unavailable,
  restore: unavailable,
  remove: unavailable,
  review: unavailable,
};
export const tagStore = preview?.tagStore ?? readOnly;
export const tagTransaction = preview?.tagTransaction ?? unavailable;
const subscribe = preview?.subscribe ?? (() => () => {});
const getSnapshot = preview?.getSnapshot ?? (() => empty);
export function useTagState() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
