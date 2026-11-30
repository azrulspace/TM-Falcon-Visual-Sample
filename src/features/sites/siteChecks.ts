/**
 * Sites connection rows S1 to S14 (Sites run, section 6). Every DATA path runs on isolated
 * in memory copies of the site register and the tag layer, never the real data.
 */
import { initialPoles } from '../../data/poles.ts';
import { events } from '../../data/events.ts';
import { filterEvents } from '../../data/eventSelectors.ts';
import { createLocalTagsAdapter } from '../tags/localAdapter.ts';
import { createMemoryStorage } from '../tags/storage.ts';
import { matchesTags, assetLinksOf } from '../tags/rules.ts';
import { createLinkedTextStorages, type TextStorage } from '../../lib/jsonStorage.ts';
import { DEFAULT_SITE_ID, SITES_STORAGE_KEY } from './config.ts';
import { buildSiteEvents } from './eventData.ts';
import { applyRegister, canManageSites, getEventGroups, isSitesError, relatedEvents, resolveSiteParam } from './rules.ts';
import { BUKIT_RAJA_SITE_ID } from './seed.ts';
import { SITE_UI_INTEGRATIONS } from './uiIntegrations.ts';
import type { SitesApi } from './types.ts';
import type { TagsApi } from '../tags/types.ts';

export interface SiteCheckResult {
  id: string;
  kind: 'DATA' | 'UI';
  title: string;
  status: 'PASS' | 'FAIL' | 'SKIPPED';
  reason: string;
}

export type SitesFactory = (options?: { storage?: TextStorage; tagged?: () => string[] }) => SitesApi;

interface World {
  sites: SitesApi;
  tags: TagsApi;
  factory: SitesFactory;
}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** Poles as the Assets list sees them: site id and name come from the register. */
function registerPoles(sites: SitesApi) {
  return applyRegister(initialPoles, sites.getSnapshot(), 'asset', (pole) => ({ id: pole.identifier, siteId: pole.siteId }), (pole, site) => ({ ...pole, siteId: site.id, siteName: site.name }));
}

function polesWithTag(world: World, siteId: string, tagId: string) {
  const name = world.sites.getSite(siteId)?.name;
  const doc = world.tags.getSnapshot();
  return registerPoles(world.sites).filter((pole) => pole.siteName === name && matchesTags(assetLinksOf(doc, pole.identifier), [tagId], 'any'));
}

interface Row {
  id: string;
  kind: 'DATA' | 'UI';
  title: string;
  run?: (world: World) => Promise<string>;
}

const ROWS: Row[] = [
  {
    id: 'S1',
    kind: 'DATA',
    title: 'Assets list takes siteId and combines it with the tag filter',
    run: async (world) => {
      const before = polesWithTag(world, DEFAULT_SITE_ID, 'tag_monkey').length;
      expect(before > 0, 'no monkey poles on the default site');
      expect(polesWithTag(world, BUKIT_RAJA_SITE_ID, 'tag_monkey').length === 0, 'Bukit Raja should start with no tagged poles');
      const pole = polesWithTag(world, DEFAULT_SITE_ID, 'tag_monkey')[0].identifier;
      await world.sites.moveRecord({ kind: 'asset', fromSiteId: DEFAULT_SITE_ID, toSiteId: BUKIT_RAJA_SITE_ID, recordId: pole });
      expect(polesWithTag(world, BUKIT_RAJA_SITE_ID, 'tag_monkey').length === 1, 'moved pole not found on Bukit Raja');
      return `Site plus tag returns ${before} poles, and a moved pole appears under Bukit Raja with monkey.`;
    },
  },
  {
    id: 'S2',
    kind: 'DATA',
    title: 'Event inbox takes siteId and combines it with tags, risk level, status and search',
    run: async (world) => {
      const tagEventIds = world.tags.getTaggedEventIds(['tag_monkey']);
      const found = filterEvents(events, { siteId: DEFAULT_SITE_ID, tagEventIds, priority: ['High'], tab: 'new', search: 'monkey' });
      expect(found.length > 0 && found.every((event) => event.siteId === DEFAULT_SITE_ID && event.priority === 'High' && event.state === 'New' && tagEventIds.includes(event.id)), 'combined filter is wrong');
      expect(filterEvents(events, { siteId: BUKIT_RAJA_SITE_ID }).length === 0, 'Bukit Raja has no mock events');
      return `${found.length} events match site, tag, High, New and search together.`;
    },
  },
  {
    id: 'S3',
    kind: 'DATA',
    title: 'Tagged assets of a site come from the tag links, zero without a tag layer',
    run: async (world) => {
      const tagged = new Set(world.tags.getSnapshot().assetLinks.map((link) => link.assetId));
      const expected = registerPoles(world.sites).filter((pole) => pole.siteId === DEFAULT_SITE_ID && tagged.has(pole.identifier)).length;
      const count = world.sites.getSiteUsage(DEFAULT_SITE_ID).taggedAssets;
      expect(count === expected && count > 0, `expected ${expected}, got ${count}`);
      expect(world.factory().getSiteUsage(DEFAULT_SITE_ID).taggedAssets === 0, 'without a tag layer the count must be zero');
      await world.tags.addAssetTag('TGP_P010', 'monkey');
      expect(world.sites.getSiteUsage(DEFAULT_SITE_ID).taggedAssets === count + 1, 'a new tag link did not raise the count');
      return `${count} tagged assets derived from links, zero without the tag layer.`;
    },
  },
  { id: 'S4', kind: 'UI', title: 'Edit page shows Tagged assets and links to the filtered list' },
  { id: 'S5', kind: 'UI', title: 'Tag popover shows the sites a tag is used in' },
  { id: 'S6', kind: 'UI', title: 'Tag Management filters by site' },
  { id: 'S7', kind: 'UI', title: 'Settings shows Sites first and Tag Management below it, for allowed roles only' },
  {
    id: 'S8',
    kind: 'DATA',
    title: 'Renaming a site changes its name everywhere at once',
    run: async (world) => {
      let notified = 0;
      const unsubscribe = world.sites.subscribe(() => notified++);
      const site = world.sites.getSite(DEFAULT_SITE_ID)!;
      await world.sites.updateSite(DEFAULT_SITE_ID, { name: 'Panglima Hub', lat: site.lat, lng: site.lng });
      unsubscribe();
      expect(notified === 1, 'subscribers were not told');
      expect(registerPoles(world.sites).some((pole) => pole.siteName === 'Panglima Hub'), 'poles keep the old name');
      expect(world.sites.listSites().some((item) => item.name === 'Panglima Hub'), 'register keeps the old name');
      return 'Pole records and every subscriber read the new name by site id.';
    },
  },
  {
    id: 'S9',
    kind: 'DATA',
    title: 'Deleting an empty site removes it, and its URL id reports that it no longer exists',
    run: async (world) => {
      const empty = await world.sites.addEmptyDemoSite();
      await world.sites.deleteSite(empty.id);
      expect(!world.sites.listSites().some((site) => site.id === empty.id), 'still listed');
      expect(resolveSiteParam(world.sites.listSites(), empty.id).missing, 'URL id not reported as missing');
      return 'Removed from every list, and the old URL id resolves as missing.';
    },
  },
  {
    id: 'S10',
    kind: 'DATA',
    title: 'Moving the centre point changes no counts, tags or events',
    run: async (world) => {
      const before = JSON.stringify([world.sites.getSiteUsage(DEFAULT_SITE_ID), world.tags.getSnapshot().assetLinks.length, events.filter((event) => event.siteId === DEFAULT_SITE_ID).length]);
      await world.sites.updateSite(DEFAULT_SITE_ID, { name: 'Teluk Panglima Garang', lat: 2.93, lng: 101.46 });
      const after = JSON.stringify([world.sites.getSiteUsage(DEFAULT_SITE_ID), world.tags.getSnapshot().assetLinks.length, events.filter((event) => event.siteId === DEFAULT_SITE_ID).length]);
      expect(before === after, 'counts changed');
      return 'Counts, tagged assets and events are unchanged after moving the point.';
    },
  },
  {
    id: 'S11',
    kind: 'DATA',
    title: 'A second tab updates after a change, and reset updates every subscriber',
    run: async (world) => {
      const [tabA, tabB] = createLinkedTextStorages(SITES_STORAGE_KEY, JSON.stringify(world.sites.getSnapshot()));
      const first = world.factory({ storage: tabA });
      const second = world.factory({ storage: tabB });
      let notified = 0;
      const unsubscribe = second.subscribe(() => notified++);
      await first.createSite({ name: 'Check tab', lat: 1, lng: 1 });
      expect(notified === 1 && second.listSites().some((site) => site.name === 'Check tab'), 'second tab did not update');
      second.resetToSeed();
      unsubscribe();
      expect((notified as number) === 2 && second.listSites().length === 3, 'reset did not update');
      return 'The other tab refreshed through the storage event, and reset notified subscribers.';
    },
  },
  { id: 'S12', kind: 'UI', title: 'Failure, conflict and slow network states use the existing patterns' },
  {
    id: 'S13',
    kind: 'DATA',
    title: 'Changing the grouping distance or window changes groups and related events',
    run: async (world) => {
      const all = buildSiteEvents();
      const target = all.find((event) => event.id === 'EVT-0393')!;
      const measure = () => {
        const site = world.sites.getSite(DEFAULT_SITE_ID)!;
        return { groups: getEventGroups(site.id, all, site.groupingDistanceM).length, related: relatedEvents(target, all, site.groupingDistanceM, site.relatedWindowMin).length };
      };
      const before = measure();
      await world.sites.updateGrouping(DEFAULT_SITE_ID, 250, 5);
      const after = measure();
      expect(after.groups !== before.groups, 'group count did not change');
      expect(after.related < before.related, 'related list did not shrink');
      return `Groups ${before.groups} to ${after.groups}, related events ${before.related} to ${after.related}.`;
    },
  },
  {
    id: 'S14',
    kind: 'DATA',
    title: 'Only the allowed role can open, create, edit or delete',
    run: async (world) => {
      for (const role of ['Operator', 'Viewer'] as const) {
        expect(!canManageSites(role), `${role} can open Sites`);
        world.sites.setRole(role, role);
        for (const write of [
          () => world.sites.createSite({ name: `By ${role}`, lat: 1, lng: 1 }),
          () => world.sites.updateSite(BUKIT_RAJA_SITE_ID, { name: 'X', lat: 1, lng: 1 }),
          () => world.sites.deleteSite(BUKIT_RAJA_SITE_ID),
        ]) {
          await write().then(
            () => expect(false, `${role} could write`),
            (error: unknown) => expect(isSitesError(error) && error.code === 'forbidden', `unexpected error for ${role}`),
          );
        }
      }
      expect(canManageSites('Admin'), 'Admin cannot open Sites');
      return 'Operator and Viewer are refused, Admin is allowed.';
    },
  },
];

/** Runs every row. Each row gets a fresh isolated site register and tag layer from the seed. */
export async function runSiteChecks(factory: SitesFactory): Promise<SiteCheckResult[]> {
  const results: SiteCheckResult[] = [];
  for (const row of ROWS) {
    const ui = SITE_UI_INTEGRATIONS[row.id];
    if (!row.run) {
      results.push({ id: row.id, kind: row.kind, title: row.title, status: ui?.status ?? 'SKIPPED', reason: ui?.reason ?? 'Page not found.' });
      continue;
    }
    const tags = createLocalTagsAdapter({ storage: createMemoryStorage(), latencyMs: 0 });
    const sites = factory({ tagged: () => tags.getSnapshot().assetLinks.map((link) => link.assetId) });
    try {
      results.push({ id: row.id, kind: row.kind, title: row.title, status: 'PASS', reason: await row.run({ sites, tags, factory }) });
    } catch (error) {
      results.push({ id: row.id, kind: row.kind, title: row.title, status: 'FAIL', reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return results;
}

export function formatSiteChecks(results: SiteCheckResult[]): string {
  return results.map((row) => `${row.id} ${row.kind} ${row.status}: ${row.title}. ${row.reason}`).join('\n');
}
