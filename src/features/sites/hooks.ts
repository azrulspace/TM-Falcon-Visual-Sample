/** Shared site hooks. Every page that shows a site name or count reads through these. */
import { useMemo } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useSimulatedLoad } from '@/hooks/useSimulatedLoad';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { useTagState } from '@/features/tags/store';
import { buildRecordIndex } from './records';
import { canManageSites, sortSites } from './rules';
import { tagIdsOfSite, tagUsageBySite } from './tagSites';
import { sitesApi, useSitesState } from './store';

export function useSites() {
  const doc = useSitesState();
  return useMemo(
    () => ({
      doc,
      /** System site first, then by name. */
      sites: sortSites(doc.sites, 'name', 'asc'),
      getSite: (id: string) => doc.sites.find((site) => site.id === id),
    }),
    [doc],
  );
}

export function useSite(id: string | undefined) {
  const { sites } = useSites();
  return sites.find((site) => site.id === id);
}

export function useSiteUsage(id: string) {
  const doc = useSitesState();
  const tags = useTagState();
  // Both documents change identity on every write, so usage stays current.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => sitesApi.getSiteUsage(id), [id, doc, tags]);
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
const records = () => (recordIndex ??= buildRecordIndex());

/** "Used in" line of a tag: items using it per site (S5). */
export function useTagSites(tagId: string) {
  const sites = useSitesState();
  const tags = useTagState();
  return useMemo(() => tagUsageBySite(sites, records(), tags, tagId), [sites, tags, tagId]);
}

/** Tag ids used on a site, or undefined when no site is chosen (S6). */
export function useSiteTagIds(siteId: string | undefined) {
  const sites = useSitesState();
  const tags = useTagState();
  return useMemo(() => (siteId ? tagIdsOfSite(sites, records(), tags, siteId) : undefined), [sites, tags, siteId]);
}

export { sitesApi, useSitesState };
