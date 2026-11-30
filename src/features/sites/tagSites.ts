/** Which sites use a tag, and which tags a site uses. Derived from tag links, never stored. */
import { recordSiteId } from './rules.ts';
import type { SiteRecordIndex } from './records.ts';
import type { SitesDocument } from './types.ts';

interface Links {
  assetLinks: Array<{ assetId: string; tagId: string }>;
  eventLinks: Array<{ eventId: string; tagId: string }>;
}

function siteLookups(sites: SitesDocument, index: SiteRecordIndex) {
  const assets = new Map(index.records.filter((record) => record.kind === 'asset').map((record) => [record.id, recordSiteId(sites, 'asset', record.id, record.siteId)]));
  const events = new Map(index.events.map((event) => [event.id, event.siteId]));
  return { assets, events };
}

/** Items (assets and events) using the tag, counted per registered site, ordered by site name. */
export function tagUsageBySite(sites: SitesDocument, index: SiteRecordIndex, links: Links, tagId: string) {
  const { assets, events } = siteLookups(sites, index);
  const counts = new Map<string, number>();
  const add = (siteId: string | undefined) => siteId && counts.set(siteId, (counts.get(siteId) ?? 0) + 1);
  for (const link of links.assetLinks) if (link.tagId === tagId) add(assets.get(link.assetId));
  for (const link of links.eventLinks) if (link.tagId === tagId) add(events.get(link.eventId));
  return sites.sites
    .filter((site) => counts.has(site.id))
    .map((site) => ({ siteId: site.id, name: site.name, count: counts.get(site.id)! }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Tag ids used by any asset or event of the site. */
export function tagIdsOfSite(sites: SitesDocument, index: SiteRecordIndex, links: Links, siteId: string): Set<string> {
  const { assets, events } = siteLookups(sites, index);
  const found = new Set<string>();
  for (const link of links.assetLinks) if (assets.get(link.assetId) === siteId) found.add(link.tagId);
  for (const link of links.eventLinks) if (events.get(link.eventId) === siteId) found.add(link.tagId);
  return found;
}
