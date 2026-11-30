import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalTagsAdapter } from '../features/tags/localAdapter.ts';
import { createMemoryStorage, parseDocument } from '../features/tags/storage.ts';
import { buildSeed, SEED_ASSETS, SAMPLE_ASSETS, SEED_EVENTS } from '../features/tags/seed.ts';
import { TAG_CFG, TAG_MESSAGES, TAGS_STORAGE_KEY } from '../features/tags/config.ts';
import { can, describeTag, resolveUrlTagIds, validateTagName, isTagsError } from '../features/tags/rules.ts';
import type { TagsApi } from '../features/tags/types.ts';

const fresh = (initial: string | null = null): { api: TagsApi; storage: ReturnType<typeof createMemoryStorage> } => {
  const storage = createMemoryStorage(initial);
  return { api: createLocalTagsAdapter({ storage, latencyMs: 0 }), storage };
};
const byName = (api: TagsApi, name: string) => api.getSnapshot().tags.find((tag) => tag.name === name)!;
async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'ok';
  } catch (error) {
    return isTagsError(error) ? error.code : 'unexpected';
  }
}

test('config matches the shared contract', () => {
  assert.equal(TAG_CFG.nameMaxLength, 40);
  assert.equal(TAG_CFG.maxTagsPerAsset, 20);
  assert.equal(TAG_CFG.maxTagsPerEvent, 20);
  assert.equal(TAG_CFG.maxBulkAssets, 100);
  assert.equal(TAG_CFG.suggestionLimit, 8);
  assert.equal(TAG_CFG.simulatedLatencyMs, 150);
  assert.deepEqual([...TAG_CFG.riskLevels], ['Low', 'Medium', 'High']);
  assert.equal(TAGS_STORAGE_KEY, 'falcon.tags.v1');
});

test('seed covers the scenarios in section 3.9', () => {
  const seed = buildSeed(new Date('2026-11-30T03:00:00Z'));
  const names = seed.tags.map((tag) => tag.name);
  for (const name of ['monkey', 'theft', 'construction', 'drone', 'person', 'CCTV present', 'fence damage', 'monkeys']) assert.ok(names.includes(name), name);
  assert.equal(new Set(seed.assetLinks.map((link) => link.assetId)).size >= 8, true);
  assert.equal(new Set(seed.eventLinks.map((link) => link.eventId)).size >= 6, true);
  assert.equal(seed.assetLinks.filter((link) => link.assetId === SEED_ASSETS.threeTags).length, 3);
  assert.equal(seed.assetLinks.filter((link) => link.assetId === SEED_ASSETS.nearLimit).length, TAG_CFG.maxTagsPerAsset - 1);
  assert.equal(seed.eventLinks.filter((link) => link.eventId === SEED_EVENTS.nearLimit).length, TAG_CFG.maxTagsPerEvent - 1);
  assert.equal(seed.tags.find((tag) => tag.name === 'CCTV present')?.status, 'Inactive');
  assert.equal(seed.riskReviews.length, 3 + SAMPLE_ASSETS.filter((sample) => sample.risk).length);
  assert.equal(seed.audit.length, 12);
});

test('rule 1: name length, uniqueness ignoring case, typing an existing name reuses it', async () => {
  const { api } = fresh();
  const tags = api.getSnapshot().tags;
  assert.equal(validateTagName(tags, '   '), TAG_MESSAGES.nameEmpty);
  assert.equal(validateTagName(tags, 'x'.repeat(41)), TAG_MESSAGES.nameTooLong);
  assert.equal(validateTagName(tags, 'x'.repeat(40)), undefined);
  assert.equal(validateTagName(tags, '  MONKEY '), TAG_MESSAGES.nameDuplicate);
  assert.equal(await code(api.createTag('Monkey')), 'duplicate');
  const before = api.getSnapshot().tags.length;
  const result = await api.addAssetTag(SEED_ASSETS.drone, 'Monkey');
  assert.equal(result.created.length, 0);
  assert.equal(result.added[0].name, 'monkey');
  assert.equal(api.getSnapshot().tags.length, before);
});

test('rule 2: rename changes the name everywhere and keeps before and after', async () => {
  const { api } = fresh();
  const monkey = byName(api, 'monkey');
  await api.renameTag(monkey.id, 'macaque');
  const entry = api.listAudit({ scope: 'tag' })[0];
  assert.equal(entry.action, 'tag.renamed');
  assert.equal(entry.before, 'monkey');
  assert.equal(entry.after, 'macaque');
  assert.equal(api.getTag(api.listAssetTags(SEED_ASSETS.threeTags)[0].tagId)?.name, 'macaque');
  assert.ok(api.listAudit({ eventId: SEED_EVENTS.monkey }).some((item) => item.action === 'tag.renamed'));
});

test('rule 3: merge moves links without duplicates and writes one entry per item', async () => {
  const { api } = fresh();
  const monkey = byName(api, 'monkey');
  const monkeys = byName(api, 'monkeys');
  const { mergeId, assets, events } = await api.mergeTags([monkeys.id, monkey.id], monkey.id);
  assert.equal(api.listAssetTags(SEED_ASSETS.mergeCandidate).filter((link) => link.tagId === monkey.id).length, 1);
  assert.equal(api.getTag(monkeys.id)?.status, 'Merged');
  assert.equal(api.getTag(monkeys.id)?.mergedIntoId, monkey.id);
  const entries = api.getSnapshot().audit.filter((entry) => entry.mergeId === mergeId);
  assert.equal(entries.filter((entry) => entry.assetId).length, assets);
  assert.equal(entries.filter((entry) => entry.eventId).length, events);
  assert.equal(describeTag(api.getSnapshot(), monkeys.id), 'monkeys, merged into monkey');
  assert.equal(api.listTags('monkeys').total, 0);
});

test('rule 4: deactivate hides from suggestions, keeps links, can be reactivated', async () => {
  const { api } = fresh();
  const theft = byName(api, 'theft');
  await api.setTagStatus(theft.id, 'Inactive');
  assert.equal(api.suggestTags('theft', 'asset').length, 0);
  assert.ok(api.listAssetTags(SEED_ASSETS.threeTags).some((link) => link.tagId === theft.id));
  assert.equal(await code(api.addEventTag(SEED_EVENTS.person, 'theft')), 'deactivated');
  await api.setTagStatus(theft.id, 'Active');
  assert.equal(api.suggestTags('theft', 'asset').length, 1);
});

test('rule 5: delete is blocked in use with counts and allowed when unused', async () => {
  const { api } = fresh();
  const monkey = byName(api, 'monkey');
  await assert.rejects(api.deleteTag(monkey.id), (error: Error) => /is used by \d+ assets and \d+ events and cannot be deleted\./.test(error.message));
  const unused = await api.createTag('spare');
  await api.deleteTag(unused.id);
  assert.equal(api.getTag(unused.id)?.status, 'Deleted');
  assert.equal(validateTagName(api.getSnapshot().tags, 'spare'), undefined, 'tombstone names can be reused');
});

test('rule 6: tag writes never change risk reviews', async () => {
  const { api } = fresh();
  const risk = JSON.stringify(api.getSnapshot().riskReviews);
  await api.addAssetTag(SEED_ASSETS.threeTags, 'drone');
  await api.addEventTag(SEED_EVENTS.monkey, 'drone');
  await api.bulkAssetTags('remove', [SEED_ASSETS.threeTags], byName(api, 'drone').id);
  assert.equal(JSON.stringify(api.getSnapshot().riskReviews), risk);
});

test('rule 7: device detection adds once, updates last detected, uses active tags only', async () => {
  let clock = new Date('2026-11-30T01:00:00Z').getTime();
  const storage = createMemoryStorage();
  const api = createLocalTagsAdapter({ storage, latencyMs: 0, now: () => new Date(clock) });
  const fence = byName(api, 'fence damage');
  assert.equal(await api.simulateDeviceDetection(SEED_ASSETS.drone, fence.id), 'added');
  clock += 60_000;
  assert.equal(await api.simulateDeviceDetection(SEED_ASSETS.drone, fence.id), 'updated');
  const links = api.listAssetTags(SEED_ASSETS.drone).filter((link) => link.tagId === fence.id);
  assert.equal(links.length, 1);
  assert.equal(links[0].addedBy, 'System');
  assert.equal(links[0].lastDetectedAt, new Date(clock).toISOString());
  await api.removeAssetTag(SEED_ASSETS.drone, fence.id);
  assert.equal(await api.simulateDeviceDetection(SEED_ASSETS.drone, fence.id), 'added', 'detection may add it again');
  assert.equal(await code(api.simulateDeviceDetection(SEED_ASSETS.drone, byName(api, 'CCTV present').id)), 'validation');
});

test('rule 8: limits per asset, per event and per bulk action', async () => {
  const { api } = fresh();
  await api.addAssetTag(SEED_ASSETS.nearLimit, 'fence damage');
  await assert.rejects(api.addAssetTag(SEED_ASSETS.nearLimit, 'monkeys'), { message: TAG_MESSAGES.assetLimit });
  await api.addEventTag(SEED_EVENTS.nearLimit, 'crowd');
  await assert.rejects(api.addEventTag(SEED_EVENTS.nearLimit, 'monkeys'), { message: TAG_MESSAGES.eventLimit });
  const many = Array.from({ length: 101 }, (_, i) => `asset_${i}`);
  await assert.rejects(api.bulkAssetTags('add', many, 'monkey'), { message: TAG_MESSAGES.bulkLimit });
});

test('rule 9: free text tags are created at once and active', async () => {
  const { api } = fresh();
  const { created } = await api.addEventTag(SEED_EVENTS.theft, 'ladder');
  assert.equal(created[0].status, 'Active');
  assert.equal(created[0].source, 'User created');
  assert.equal(await code(api.addEventTag(SEED_EVENTS.theft, 'LADDER')), 'already_present');
});

test('bulk results list applied, already tagged and skipped assets with one bulkId', async () => {
  const { api } = fresh();
  const theft = byName(api, 'theft');
  const preview = api.previewBulkAssetTags('add', [SEED_ASSETS.threeTags, SEED_ASSETS.drone, SEED_ASSETS.nearLimit, SEED_ASSETS.extraA], theft.id);
  assert.equal(api.getSnapshot().bulkActions.length, 0, 'preview writes nothing');
  const bulk = await api.bulkAssetTags('add', [SEED_ASSETS.threeTags, SEED_ASSETS.drone, SEED_ASSETS.nearLimit, SEED_ASSETS.extraA], theft.id);
  assert.deepEqual(bulk.appliedAssetIds, preview.appliedAssetIds);
  assert.deepEqual(bulk.alreadyTaggedAssetIds, [SEED_ASSETS.threeTags, SEED_ASSETS.nearLimit]);
  assert.deepEqual(bulk.appliedAssetIds, [SEED_ASSETS.drone, SEED_ASSETS.extraA]);
  const removal = await api.bulkAssetTags('remove', [SEED_ASSETS.drone, SEED_ASSETS.person], byName(api, 'drone').id);
  assert.deepEqual(removal.notTaggedAssetIds, [SEED_ASSETS.person]);
  assert.equal(api.getBulkAction(bulk.id)?.id, bulk.id);
});

test('risk review requires acknowledgement and keeps history', async () => {
  const { api } = fresh();
  assert.equal(await code(api.saveRiskReview(SEED_ASSETS.drone, 'High', undefined, false)), 'validation');
  await api.saveRiskReview(SEED_ASSETS.drone, 'High', 'Near a school');
  await api.saveRiskReview(SEED_ASSETS.drone, 'Low');
  assert.equal(api.getRiskReview(SEED_ASSETS.drone)?.level, 'Low');
  assert.deepEqual(api.listRiskHistory(SEED_ASSETS.drone).map((review) => review.level), ['Low', 'High']);
  assert.equal(api.listAudit({ assetId: SEED_ASSETS.drone })[0].before, 'High');
});

test('writes are atomic: a failed rule writes nothing', async () => {
  const { api, storage } = fresh();
  const before = storage.read();
  await assert.rejects(api.addAssetTags(SEED_ASSETS.nearLimit, ['brand new one', 'brand new two']));
  assert.equal(storage.read(), before, 'the created tag was rolled back with the failed assignment');
});

test('permissions follow section 3.7', () => {
  assert.equal(can('Viewer', 'tags.view'), true);
  assert.equal(can('Viewer', 'tags.edit'), false);
  assert.equal(can('Operator', 'events.tag'), true);
  assert.equal(can('Operator', 'tagmanagement.view'), false);
  assert.equal(can('Admin', 'tagmanagement.edit'), true);
});

test('broken or older stored data falls back to the seed with a notice', () => {
  assert.ok(parseDocument('{not json').notice);
  assert.ok(parseDocument(JSON.stringify({ ...buildSeed(), schemaVersion: 1 })).notice);
  const { api } = fresh('{not json');
  assert.ok(api.getStorageStatus().notice);
  assert.ok(api.listTags().total > 0);
});

test('URL tag ids: merged resolve to the survivor, unknown and deleted are ignored', async () => {
  const { api } = fresh();
  const monkey = byName(api, 'monkey');
  const monkeys = byName(api, 'monkeys');
  await api.mergeTags([monkeys.id], monkey.id);
  const { valid, ignored } = resolveUrlTagIds(api.getSnapshot(), ['nope', monkeys.id]);
  assert.deepEqual(valid, [monkey.id]);
  assert.deepEqual(ignored, ['nope', monkeys.id]);
});

test('connection checks: every DATA row passes on an isolated copy', async () => {
  const { api, storage } = fresh();
  const before = storage.read();
  const results = await api.runConnectionChecks();
  assert.equal(results.length, 30);
  const failures = results.filter((row) => row.status === 'FAIL');
  assert.deepEqual(failures, []);
  for (const row of results.filter((item) => item.kind === 'DATA')) assert.equal(row.status, 'PASS', row.id);
  assert.equal(storage.read(), before, 'checks never touch the real data');
});
