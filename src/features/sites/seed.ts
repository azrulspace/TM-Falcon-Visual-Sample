/** Seed rows exactly as shown on staging (Sites run, section 1 item 5). */
import { DEFAULT_SITE_ID, SITE_CFG, SITES_SCHEMA_VERSION, UNASSIGNED_SITE_ID } from './config.ts';
import { siteNameKey } from './rules.ts';
import type { Site, SitesDocument } from './types.ts';

export const BUKIT_RAJA_SITE_ID = 'site-bukit-raja';

/** Register ids by the site names the mock data was written with. */
export function seededSiteNames(): Map<string, string> {
  return new Map(buildSitesSeed().sites.map((site) => [site.name, site.id]));
}

export function buildSitesSeed(now: Date = new Date()): SitesDocument {
  const created = '2026-09-01T00:00:00.000Z';
  const site = (id: string, name: string, lat: number, lng: number, devices: number, assets: number, cables: number, isSystem = false): Site => ({
    id,
    name,
    nameKey: siteNameKey(name),
    lat,
    lng,
    isSystem,
    groupingDistanceM: SITE_CFG.groupingDistanceDefault,
    relatedWindowMin: SITE_CFG.relatedWindowDefault,
    createdAt: created,
    updatedAt: created,
    baselineStats: { devices, assets, cables },
  });
  return {
    schemaVersion: SITES_SCHEMA_VERSION,
    revision: 1,
    lastWriteAt: now.toISOString(),
    sites: [
      site(UNASSIGNED_SITE_ID, 'Unassigned', 2.92239, 101.45717, 1, 0, 0, true),
      site(BUKIT_RAJA_SITE_ID, 'Bukit Raja', 3.0874, 101.4333, 0, 7052, 15658),
      site(DEFAULT_SITE_ID, 'Teluk Panglima Garang', 2.92239, 101.45717, 2, 2597, 5542),
    ],
    audit: [],
    recordSites: {},
  };
}
