/** Which sites use a tag, and which tags a site uses. Derived from event tag links, never stored. */
import type { SiteRecordIndex } from './records.ts';
import type { SitesDocument } from './types.ts';

interface Links {
  eventLinks: Array<{ eventId: string; tagId: string }>;
}

const siteOfEvent = (index: SiteRecordIndex) => new Map(index.events.map((event) => [event.id, event.siteId]));

/** Events using the tag, counted per registered site, ordered by site name. */
export function tagUsageBySite(sites: SitesDocument, index: SiteRecordIndex, links: Links, tagId: string) {
  const events = siteOfEvent(index);
  const counts = new Map<string, number>();
  for (const link of links.eventLinks) {
    const siteId = link.tagId === tagId ? events.get(link.eventId) : undefined;
    if (siteId) counts.set(siteId, (counts.get(siteId) ?? 0) + 1);
  }
  return sites.sites
    .filter((site) => counts.has(site.id))
    .map((site) => ({ siteId: site.id, name: site.name, count: counts.get(site.id)! }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Tag ids used by any event of the site. */
export function tagIdsOfSite(index: SiteRecordIndex, links: Links, siteId: string): Set<string> {
  const events = siteOfEvent(index);
  const found = new Set<string>();
  for (const link of links.eventLinks) if (events.get(link.eventId) === siteId) found.add(link.tagId);
  return found;
}
