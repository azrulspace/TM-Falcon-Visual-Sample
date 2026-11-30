import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryAssetsAdapter } from '../features/assets/localAdapter.ts';
import { DEFAULT_LIST_QUERY, queryRecords, stateLabel } from '../features/assets/rules.ts';
import { sortEvents } from '../data/eventSelectors.ts';
import { events } from '../data/events.ts';
import { TAG_CFG, TAG_MESSAGES, TAGS_SCHEMA_VERSION } from '../features/tags/config.ts';
import { createLocalTagsAdapter } from '../features/tags/localAdapter.ts';
import { assetLinksOf, describeAudit, eventLinksOf, formatScopes, scopeInUseMessage, usedOn } from '../features/tags/rules.ts';
import { SAMPLE_ASSETS, SAMPLE_EVENTS, SEED_ASSETS, SEED_EVENTS, buildSeed } from '../features/tags/seed.ts';
import { createMemoryStorage, parseDocument } from '../features/tags/storage.ts';

const make = (initial: string | null = null) => createLocalTagsAdapter({ storage: createMemoryStorage(initial), latencyMs: 0, now: () => new Date('2026-12-01T03:00:00Z') });
const byName = (api: ReturnType<typeof make>, name: string) => api.getSnapshot().tags.find((tag) => tag.name === name)!;

test('stored version 2 data keeps everything and every tag gets every place', () => {
  const seed = buildSeed(new Date('2026-11-30T03:00:00Z'));
  const old = { ...seed, schemaVersion: 2, tags: seed.tags.map(({ scopes: _scopes, ...tag }) => tag) };
  const { doc, notice } = parseDocument(JSON.stringify(old));
  assert.equal(notice, undefined);
  assert.equal(doc?.schemaVersion, TAGS_SCHEMA_VERSION);
  assert.equal(doc?.tags.length, seed.tags.length);
  assert.deepEqual(doc?.assetLinks, seed.assetLinks);
  assert.deepEqual(doc?.eventLinks, seed.eventLinks);
  assert.deepEqual(doc?.audit, seed.audit);
  assert.ok(doc?.tags.every((tag) => tag.scopes.join() === TAG_CFG.tagScopes.join()));
});

test('seed places: no link sits on a tag that is not used there, and the list is varied', () => {
  const seed = buildSeed(new Date('2026-11-30T03:00:00Z'));
  const tag = (id: string) => seed.tags.find((item) => item.id === id)!;
  assert.ok(seed.assetLinks.every((link) => usedOn(tag(link.tagId), 'Asset')));
  assert.ok(seed.eventLinks.every((link) => usedOn(tag(link.tagId), 'Event')));
  const places = (name: string) => seed.tags.find((item) => item.name === name)!.scopes.join();
  for (const name of ['monkey', 'theft', 'construction', 'fire risk', 'illegal connection']) assert.equal(places(name), 'Asset,Event', name);
  for (const name of ['fence damage', 'cable sag', 'bird nest', 'rust', 'tree growth', 'lightning']) assert.equal(places(name), 'Asset', name);
  for (const name of ['kite string', 'flooding', 'graffiti']) assert.equal(places(name), 'Event', name);
  assert.ok(seed.tags.filter((item) => item.scopes.includes('Asset')).length >= 24);
});

test('sample rows are the first twelve of each list and hold the listed numbers of tags', () => {
  const seed = buildSeed(new Date('2026-11-30T03:00:00Z'));
  const assets = createMemoryAssetsAdapter().getSnapshot();
  const rows = queryRecords(assets.assets, DEFAULT_LIST_QUERY, { site: (id) => id, featureState: (code) => stateLabel(assets.featureStates, code) });
  assert.deepEqual(rows.slice(0, 12).map((row) => [row.id, row.code]), SAMPLE_ASSETS.map((sample) => [sample.id, sample.code]));
  assert.deepEqual(SAMPLE_ASSETS.map((sample) => assetLinksOf(seed, sample.id).length), [0, 1, 2, 3, 4, 0, 6, 9, 12, 15, 18, 20]);
  // EVT 0440 is the staging detail event the inbox adds ahead of the generated list.
  const ids = ['EVT-0440', ...sortEvents(events, 'captured', 'desc').slice(0, 11).map((event) => event.id)];
  assert.deepEqual(SAMPLE_EVENTS.map((sample) => sample.id), ids);
  assert.deepEqual(SAMPLE_EVENTS.map((sample) => eventLinksOf(seed, sample.id).length), [0, 1, 2, 3, 5, 0, 8, 10, 14, 17, 20, 2]);
  for (const sample of [...SAMPLE_ASSETS, ...SAMPLE_EVENTS]) {
    const links = [...assetLinksOf(seed, sample.id), ...eventLinksOf(seed, sample.id)];
    assert.equal(new Set(links.map((link) => link.tagId)).size, links.length, `${sample.id} repeats a tag`);
  }
});

test('creating from a picker limits the tag to that place, widening adds the place with one history entry', async () => {
  const api = make();
  await api.addAssetTag(SEED_ASSETS.drone, 'ladder');
  const ladder = byName(api, 'ladder');
  assert.deepEqual(ladder.scopes, ['Asset']);
  await assert.rejects(api.addEventTag(SEED_EVENTS.person, 'ladder'), { message: 'ladder is not used on events.' });
  await api.addEventTag(SEED_EVENTS.person, { widen: ladder.id });
  assert.deepEqual(byName(api, 'ladder').scopes, ['Asset', 'Event']);
  const entry = api.listAudit({ tagId: ladder.id }).find((item) => item.action === 'tag.scope.changed')!;
  assert.equal(describeAudit(api.getSnapshot(), entry), 'Used on changed from Assets to Assets, Events');
});

test('a deactivated tag is not widened, and a place in use cannot be removed', async () => {
  const api = make();
  const narrow = await api.createTag('check narrow', 'User created', ['Event']);
  await api.setTagStatus(narrow.id, 'Inactive');
  await assert.rejects(api.addAssetTag(SEED_ASSETS.drone, { widen: narrow.id }), { message: TAG_MESSAGES.deactivated });
  await assert.rejects(api.createTag('check none', 'User created', []), { message: TAG_MESSAGES.scopeEmpty });
  const theft = byName(api, 'theft');
  const count = api.getTaggedEventIds([theft.id]).length;
  await assert.rejects(api.setTagScopes(theft.id, ['Asset']), { message: scopeInUseMessage('theft', 'Event', count) });
  assert.equal(scopeInUseMessage('monkey', 'Event', 4), 'monkey is on 4 events. Remove it from those events first, or keep Events selected.');
  assert.equal(formatScopes(['Event', 'Asset'], 'and'), 'Assets and Events');
});

test('sorting by number of scopes', async () => {
  const api = make();
  const rows = api.listTags('', {}, { key: 'scopes', direction: 'asc' }).items;
  assert.deepEqual(rows.map((row) => row.scopes.length), [...rows.map((row) => row.scopes.length)].sort());
  assert.ok(api.listTags('', { scope: 'Event' }).items.every((row) => row.scopes.includes('Event')));
});

test('both tables sort by number of tags', () => {
  const assets = createMemoryAssetsAdapter().getSnapshot();
  const seed = buildSeed(new Date('2026-11-30T03:00:00Z'));
  const sorted = queryRecords(assets.assets, { ...DEFAULT_LIST_QUERY, sort: 'tags', direction: 'desc' }, { site: (id) => id, featureState: () => '', tagCount: (id) => assetLinksOf(seed, id).length });
  assert.deepEqual(sorted.slice(0, 2).map((row) => assetLinksOf(seed, row.id).length), [20, 19]);
  const inbox = sortEvents(events, 'tags', 'desc', (id) => eventLinksOf(seed, id).length);
  assert.deepEqual(inbox.slice(0, 3).map((event) => eventLinksOf(seed, event.id).length), [20, 19, 17]);
});
