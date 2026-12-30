/**
 * The single roller record API and its hooks. UI reads through the hooks and writes through
 * `deterrentApi`, never through storage.
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAssetsSnapshot } from '@/features/assets/store';
import { withSampleInspections } from '@/features/field/sampleJobs';
import { preventivePreview, usePreventive } from '@/features/preventive/store';
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { DETERRENT_CFG } from './config';
import { createLocalDeterrentApi, readOnlyDeterrentApi } from './localAdapter';
import { impactRows } from './impact';
import { SAMPLE_OBSERVATIONS } from './impactSamples';
import { localMinute, rollerRows } from './rules';
import { buildDeterrentSeed } from './seed';

export const deterrentApi = preventivePreview
  ? createLocalDeterrentApi({
      seed: () => withSampleInspections(buildDeterrentSeed(), new Date()),
      storage: createBrowserTextStorage(DETERRENT_CFG.storageKey),
      latencyMs: DETERRENT_CFG.simulatedLatencyMs,
    })
  : readOnlyDeterrentApi;

/** The roller records, kept in step with the signed in role for writes. */
export function useDeterrent() {
  const { accountLabel, actor } = useAppContext();
  useEffect(() => {
    deterrentApi.setActor(getRoleFromAccountLabel(accountLabel), actor.label);
  }, [accountLabel, actor.label]);
  return useSyncExternalStore(deterrentApi.subscribe, deterrentApi.getSnapshot, deterrentApi.getSnapshot);
}

/** Every installed roller, from the asset register, with the request each one came from. */
export function useRollers() {
  const { protections, cables } = useAssetsSnapshot();
  const { requests } = usePreventive();
  return useMemo(() => rollerRows(protections, cables, requests.filter((item) => item.threatId === 'animal')), [protections, cables, requests]);
}

/** The result of every installed roller, from its observations. Sample observations fill the gaps in preview only. */
export function useImpact() {
  const rollers = useRollers();
  const { observations } = useDeterrent();
  const today = localMinute(getServerNow()).slice(0, 10);
  return useMemo(() => impactRows(rollers, observations, deterrentApi.available ? SAMPLE_OBSERVATIONS : [], today), [rollers, observations, today]);
}
