/** Adapter used when no site service exists (production today): reads show the seed, writes are refused. */
import { SITE_MESSAGES } from './config.ts';
import { SitesError, sortSites } from './rules.ts';
import { buildSitesSeed } from './seed.ts';
import type { SitesApi } from './types.ts';

const seed = buildSitesSeed(new Date(0));
const unavailable = () => Promise.reject(new SitesError('failure', SITE_MESSAGES.notAvailable));

export const readOnlySitesApi: SitesApi = {
  available: false,
  listSites: () => sortSites(seed.sites, 'name', 'asc'),
  getSite: (id) => seed.sites.find((site) => site.id === id),
  createSite: unavailable,
  updateSite: unavailable,
  updateGrouping: unavailable,
  deleteSite: unavailable,
  getSiteUsage: (id) => ({ ...(seed.sites.find((site) => site.id === id)?.baselineStats ?? { devices: 0, assets: 0, cables: 0 }), events: 0, taggedAssets: 0 }),
  listSiteAudit: () => [],
  subscribe: () => () => {},
  getSnapshot: () => seed,
  simulateRead: () => Promise.resolve(),
  setRole: () => {},
  resetToSeed: () => {},
  injectFailure: () => {},
  addEmptyDemoSite: unavailable,
  moveRecord: unavailable,
  runSiteChecks: () => Promise.resolve([]),
};
