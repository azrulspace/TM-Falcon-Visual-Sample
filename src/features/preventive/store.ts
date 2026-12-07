/**
 * The single preventive work API and its hooks. UI reads through the hooks and writes through
 * `preventiveApi`, never through storage.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { events } from '@/data/events';
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { PREVENTIVE_CFG } from './config';
import { createLocalPreventiveApi, readOnlyPreventiveApi } from './localAdapter';
import { buildPreventiveSeed } from './seed';

export const preventivePreview = (import.meta.env.DEV || import.meta.env.VITE_DEMO_DATA === 'true') && import.meta.env.VITE_TAGS_PREVIEW !== 'false';

const idsOf = (threatId: 'animal' | 'theft') => events.filter((event) => event.threatId === threatId).map((event) => event.id);

export const preventiveApi = preventivePreview
  ? createLocalPreventiveApi({
      seed: () => buildPreventiveSeed(new Date(), { animal: idsOf('animal'), theft: idsOf('theft') }),
      storage: createBrowserTextStorage(PREVENTIVE_CFG.storageKey),
      latencyMs: PREVENTIVE_CFG.simulatedLatencyMs,
    })
  : readOnlyPreventiveApi;

/** The preventive document, kept in step with the signed in role for writes. */
export function usePreventive() {
  const { accountLabel } = useAppContext();
  useEffect(() => {
    preventiveApi.setActor(getRoleFromAccountLabel(accountLabel), accountLabel || 'Viewer (sample)');
  }, [accountLabel]);
  return useSyncExternalStore(preventiveApi.subscribe, preventiveApi.getSnapshot, preventiveApi.getSnapshot);
}
