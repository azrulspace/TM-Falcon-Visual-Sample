/** Shared site hooks. Every page that shows a site name or count reads through these. */
import { useMemo } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cachedCounts } from '@/features/assets/rules';
import { assetsPreview, useAssetsSnapshot } from '@/features/assets/store';
import { useTagState } from '@/features/tags/store';
import { buildRecordIndex } from './records';
import { canManageSites, sortSites } from './rules';
import { tagIdsOfSite, tagUsageBySite } from './tagSites';
import { sitesApi, useSitesState } from './store';

export function useSites() {
  const doc = useSitesState();
  const register = useAssetsSnapshot();
  return useMemo(() => {
    // Asset and cable counts are derived from the register, so a moved or deleted record counts at once.
    const counts = assetsPreview ? cachedCounts(register) : undefined;
    const sites = counts
      ? doc.sites.map((site) => ({ ...site, baselineStats: { ...site.baselineStats, assets: counts.assetsBySite[site.id] ?? 0, cables: counts.cablesBySite[site.id] ?? 0 } }))
      : doc.sites;
    return {
      doc,
      /** System site first, then by name. */
      sites: sortSites(sites, 'name', 'asc'),
      getSite: (id: string) => sites.find((site) => site.id === id),
    };
  }, [doc, register]);
}

/** The site picked in the page header, or undefined when it no longer exists. */
export function useSelectedSite() {
  const { selectedSite } = useAppContext();
  const { sites } = useSites();
  return sites.find((site) => site.name === selectedSite);
}

export function useSiteUsage(id: string) {
  const doc = useSitesState();
  const tags = useTagState();
  const register = useAssetsSnapshot();
  // Each document changes identity on every write, so usage stays current.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => sitesApi.getSiteUsage(id), [id, doc, tags, register]);
}

export function useSiteAudit(id: string) {
  const doc = useSitesState();
  return useMemo(() => doc.audit.filter((entry) => entry.siteId === id), [doc, id]);
}

export function useCanManageSites(): boolean {
  const { accountLabel } = useAppContext();
  return canManageSites(getRoleFromAccountLabel(accountLabel));
}

const readSites = () => sitesApi.simulateRead();

export function useSitesLoad() {
  return useSimulatedLoad(readSites, 'Unable to load sites. Try again.');
}

let recordIndex: ReturnType<typeof buildRecordIndex> | undefined;
const sampleRecords = () => (recordIndex ??= buildRecordIndex());

/** Records and their sites: assets from the register, events from the sample data. */
function useSiteRecords() {
  const register = useAssetsSnapshot();
  return useMemo(() => {
    const sample = sampleRecords();
    if (!assetsPreview) return sample;
    return { ...sample, records: register.assets.filter((asset) => !asset.deleted).map((asset) => ({ kind: 'asset' as const, id: asset.id, siteId: asset.siteId })) };
  }, [register]);
}

/** "Used in" line of a tag: events using it per site (S5). */
export function useTagSites(tagId: string) {
  const sites = useSitesState();
  const tags = useTagState();
  const records = useSiteRecords();
  return useMemo(() => tagUsageBySite(sites, records, tags, tagId), [sites, records, tags, tagId]);
}

/** Tag ids used on a site, or undefined when no site is chosen (S6). */
export function useSiteTagIds(siteId: string | undefined) {
  const tags = useTagState();
  const records = useSiteRecords();
  return useMemo(() => (siteId ? tagIdsOfSite(records, tags, siteId) : undefined), [records, tags, siteId]);
}

export { sitesApi, useSitesState };
