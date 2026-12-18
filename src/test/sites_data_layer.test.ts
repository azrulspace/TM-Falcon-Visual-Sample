import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalSitesAdapter } from '../features/sites/localAdapter.ts';
import { buildRecordIndex } from '../features/sites/records.ts';
import { buildSitesSeed, BUKIT_RAJA_SITE_ID } from '../features/sites/seed.ts';
import { DEFAULT_SITE_ID, SITE_CFG, SITE_MESSAGES, SITES_STORAGE_KEY, UNASSIGNED_SITE_ID } from '../features/sites/config.ts';
import {
  canManageSites,
  describeSiteInUse,
  formatSiteCoordinates,
  getEventGroups,
  isSitesError,
  relatedEvents,
  renameBySeededName,
  resolveSiteParam,
  sortSites,
  validateCoordinateText,
  validateDistanceText,
  validateSiteName,
  validateWindowText,
} from '../features/sites/rules.ts';
import { createLinkedTextStorages, createMemoryTextStorage, type TextStorage } from '../lib/jsonStorage.ts';
import { allOverviewEvents } from '../data/overviewStagingFixtures.ts';

const records = buildRecordIndex();
const make = (storage: TextStorage = createMemoryTextStorage(SITES_STORAGE_KEY), tagged: string[] = []) =>
  createLocalSitesAdapter({ storage, records, latencyMs: 0, taggedEventIds: () => tagged });
const code = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 'ok';
  } catch (error) {
    return isSitesError(error) ? error.code : 'unexpected';
  }
};

test('seed rows match staging exactly', () => {
  const rows = sortSites(buildSitesSeed().sites, 'name', 'asc').map((site) => [site.name, formatSiteCoordinates(site), site.baselineStats.devices, site.baselineStats.assets, site.baselineStats.cables, site.groupingDistanceM, site.isSystem]);
  assert.deepEqual(rows, [
    ['Unassigned', '2.92239, 101.45717', 1, 0, 0, 100, true],
    ['Bukit Raja', '3.08740, 101.43330', 0, 7052, 15658, 100, false],
    ['Teluk Panglima Garang', '2.92239, 101.45717', 2, 2597, 5542, 100, false],
  ]);
  assert.equal(SITE_CFG.relatedWindowDefault, 15);
});

test('validation messages and limits', () => {
  const sites = buildSitesSeed().sites;
  assert.equal(validateSiteName(sites, '  '), SITE_MESSAGES.nameEmpty);
  assert.equal(validateSiteName(sites, 'x'.repeat(81)), 'Site names can have up to 80 characters.');
  assert.equal(validateSiteName(sites, 'x'.repeat(80)), undefined);
  assert.equal(validateSiteName(sites, ' bukit  RAJA '), 'A site with this name already exists.');
  assert.deepEqual(validateCoordinateText('', ''), { location: 'Pick a location on the map or enter coordinates.' });
  assert.equal(validateCoordinateText('91', '10').lat, 'Enter a latitude between negative 90 and 90.');
  assert.equal(validateCoordinateText('1', '181').lng, 'Enter a longitude between negative 180 and 180.');
  assert.deepEqual(validateCoordinateText('-90', '180'), { lat: undefined, lng: undefined });
  for (const bad of ['0', '10001', '1.5', '', 'abc']) assert.equal(validateDistanceText(bad), 'Enter a whole number from 1 to 10000.', bad);
  for (const bad of ['0', '1441']) assert.equal(validateWindowText(bad), 'Enter a whole number from 1 to 1440.', bad);
  assert.equal(validateDistanceText('10000'), undefined);
});

test('create, rename and grouping write audit entries with before and after', async () => {
  const api = make();
  const site = await api.createSite({ name: 'Klang Port', lat: 3.001, lng: 101.39 });
  assert.equal(await code(api.createSite({ name: 'klang port', lat: 1, lng: 1 })), 'duplicate');
  await api.updateSite(site.id, { name: 'Klang North', lat: 3.002, lng: 101.39 });
  await api.updateGrouping(site.id, 250, 5);
  const audit = api.listSiteAudit(site.id);
  assert.deepEqual(audit.map((entry) => entry.action), ['site.grouping.updated', 'site.updated', 'site.created']);
  assert.equal(audit[0].before, '100 m, 15 min');
  assert.equal(audit[0].after, '250 m, 5 min');
  assert.equal(audit[1].before, 'Klang Port, 3.00100, 101.39000');
  assert.equal(await code(api.updateGrouping(site.id, 0, 5)), 'validation');
});

test('system site cannot be changed or deleted', async () => {
  const api = make();
  assert.equal(await code(api.updateSite(UNASSIGNED_SITE_ID, { name: 'Other', lat: 1, lng: 1 })), 'forbidden');
  assert.equal(await code(api.updateGrouping(UNASSIGNED_SITE_ID, 10, 10)), 'forbidden');
  assert.equal(await code(api.deleteSite(UNASSIGNED_SITE_ID)), 'forbidden');
});

test('delete is blocked while the site holds records and works when empty', async () => {
  const api = make();
  await assert.rejects(api.deleteSite(BUKIT_RAJA_SITE_ID), { message: 'Bukit Raja holds 7,052 assets and 15,658 cables. Move or remove them first.' });
  assert.equal(describeSiteInUse('A', { devices: 1, assets: 2, cables: 1 }), 'A holds 1 device, 2 assets and 1 cable. Move or remove them first.');
  const empty = await api.addEmptyDemoSite();
  await api.deleteSite(empty.id);
  assert.equal(api.getSite(empty.id), undefined);
  assert.equal(api.listSiteAudit(empty.id)[0].action, 'site.deleted');
});

test('moving a record changes both counts by one and moves the record', async () => {
  const api = make();
  const pole = records.records.find((record) => record.kind === 'asset' && record.siteId === DEFAULT_SITE_ID)!;
  await api.moveRecord({ kind: 'asset', fromSiteId: DEFAULT_SITE_ID, toSiteId: BUKIT_RAJA_SITE_ID, recordId: pole.id });
  assert.equal(api.getSite(DEFAULT_SITE_ID)!.baselineStats.assets, 2596);
  assert.equal(api.getSite(BUKIT_RAJA_SITE_ID)!.baselineStats.assets, 7053);
  assert.equal(api.getSnapshot().recordSites[`asset:${pole.id}`], BUKIT_RAJA_SITE_ID);
  assert.equal(await code(api.moveRecord({ kind: 'device', fromSiteId: BUKIT_RAJA_SITE_ID, toSiteId: DEFAULT_SITE_ID })), 'validation');
});

test('usage derives events and tagged events from records', async () => {
  const siteEvents = records.events.filter((event) => event.siteId === DEFAULT_SITE_ID).slice(0, 2).map((event) => event.id);
  const api = make(createMemoryTextStorage(SITES_STORAGE_KEY), [...siteEvents, siteEvents[0], 'EVT_UNKNOWN']);
  assert.equal(api.getSiteUsage(DEFAULT_SITE_ID).events, 803);
  assert.equal(api.getSiteUsage(DEFAULT_SITE_ID).taggedEvents, 2);
  assert.equal(api.getSiteUsage(BUKIT_RAJA_SITE_ID).taggedEvents, 0);
});

test('mock records: every category stays within the seed except the known device conflict', () => {
  const seed = buildSitesSeed();
  const over: string[] = [];
  for (const site of seed.sites) {
    for (const [kind, key] of [['device', 'devices'], ['asset', 'assets'], ['cable', 'cables']] as const) {
      const found = records.records.filter((record) => record.kind === kind && record.siteId === site.id).length;
      if (found > site.baselineStats[key]) over.push(`${site.name} ${key}`);
    }
  }
  // The staging seed says 2 devices for Teluk Panglima Garang; the registry mock holds 15. Reported to the product owner.
  assert.deepEqual(over, ['Teluk Panglima Garang devices']);
});

test('writes are refused for other roles, failures and conflicts are injected once', async () => {
  const api = make();
  assert.equal(canManageSites('Operator'), false);
  api.setRole('Operator', 'Operator (sample)');
  assert.equal(await code(api.createSite({ name: 'No', lat: 1, lng: 1 })), 'forbidden');
  api.setRole('Admin', 'Admin (sample)');
  api.injectFailure('conflict');
  await assert.rejects(api.createSite({ name: 'Yes', lat: 1, lng: 1 }), { message: 'A site with this name was just created by someone else.' });
  api.injectFailure('fail');
  assert.equal(await code(api.createSite({ name: 'Yes', lat: 1, lng: 1 })), 'failure');
  assert.equal(await code(api.createSite({ name: 'Yes', lat: 1, lng: 1 })), 'ok');
});

test('second tab updates and reload keeps data; broken data falls back to the seed', async () => {
  const [tabA, tabB] = createLinkedTextStorages(SITES_STORAGE_KEY, null);
  const first = make(tabA);
  const second = make(tabB);
  let calls = 0;
  second.subscribe(() => calls++);
  await first.createSite({ name: 'Shared', lat: 1, lng: 1 });
  assert.equal(calls, 1);
  assert.ok(second.listSites().some((site) => site.name === 'Shared'));
  assert.ok(make(tabA).listSites().some((site) => site.name === 'Shared'));
  assert.equal(make(createMemoryTextStorage(SITES_STORAGE_KEY, '{bad')).listSites().length, 3);
});

test('unknown or deleted site ids in a URL are reported as missing', () => {
  const sites = buildSitesSeed().sites;
  assert.equal(resolveSiteParam(sites, 'site-gone').missing, true);
  assert.equal(resolveSiteParam(sites, BUKIT_RAJA_SITE_ID).site?.name, 'Bukit Raja');
  assert.equal(resolveSiteParam(sites, null).missing, false);
});

test('grouping distance and window change the groups and related events', () => {
  const located = allOverviewEvents.map((event) => ({ id: event.id, siteId: DEFAULT_SITE_ID, at: event.capturedAt, location: event.location }));
  const start = Date.parse('2026-12-17T04:00:00Z');
  const burst = [0, 4, 9, 14, 40].map((minutes, i) => ({ id: `b${i}`, siteId: 'a', at: new Date(start + minutes * 60_000).toISOString(), location: { lat: 3, lng: 101 } }));
  assert.equal(relatedEvents(burst[0], burst, 100, 15).length, 3);
  assert.equal(relatedEvents(burst[0], burst, 100, 5).length, 1);
  // The newest staging event stands alone within 15 minutes, as its page says.
  assert.equal(relatedEvents(located[0], located, 100, 15).length, 0);
  const points = [0, 0.0005, 0.003].map((offset, i) => ({ id: `e${i}`, siteId: 'a', at: '2026-01-01T00:00:00Z', location: { lat: 3 + offset, lng: 101 } }));
  assert.equal(getEventGroups('a', points, 100).length, 2);
  assert.equal(getEventGroups('a', points, 1000).length, 1);
  assert.equal(getEventGroups('a', points, 10).length, 3);
  assert.equal(getEventGroups('b', points, 100).length, 0);
});

test('site checks: every DATA row passes on isolated copies', async () => {
  const storage = createMemoryTextStorage(SITES_STORAGE_KEY);
  const api = make(storage);
  const before = storage.read();
  const results = await api.runSiteChecks();
  assert.equal(results.length, 13);
  assert.deepEqual(results.filter((row) => row.status === 'FAIL'), []);
  for (const row of results.filter((item) => item.kind === 'DATA')) assert.equal(row.status, 'PASS', row.id);
  assert.equal(storage.read(), before, 'checks never touch the real data');
});

test('a rename follows records that only carry the site name', async () => {
  const api = make();
  const site = api.getSite(DEFAULT_SITE_ID)!;
  await api.updateSite(DEFAULT_SITE_ID, { name: 'Panglima Hub', lat: site.lat, lng: site.lng });
  const names = new Map([['Teluk Panglima Garang', DEFAULT_SITE_ID]]);
  const renamed = renameBySeededName([{ site: 'Teluk Panglima Garang' }, { site: 'Kuching Central' }, {}], api.getSnapshot(), names);
  assert.deepEqual(renamed, [{ site: 'Panglima Hub' }, { site: 'Kuching Central' }, {}]);
});
