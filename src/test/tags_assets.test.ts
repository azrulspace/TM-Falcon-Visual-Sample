import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalTagsAdapter } from '../features/tags/localAdapter.ts';
import { createMemoryStorage } from '../features/tags/storage.ts';
import { SEED_ASSETS } from '../features/tags/seed.ts';
import { TAG_CFG, TAG_MESSAGES } from '../features/tags/config.ts';
import { filterAudit, isTagsError } from '../features/tags/rules.ts';

const make = () => createLocalTagsAdapter({ storage: createMemoryStorage(), latencyMs: 0 });

test('AC 1 to 4: suggestions, multi select, create, existing name in another case', async () => {
  const api = make();
  assert.ok(api.suggestTags('', 'asset').slice(0, 3).every((tag) => tag.source === 'Starting list'), 'starting list first when empty');
  assert.ok(api.suggestTags('', 'asset').length <= TAG_CFG.suggestionLimit);
  assert.ok(api.suggestTags('ONK', 'asset').every((tag) => tag.name.toLowerCase().includes('onk')));
  const result = await api.addAssetTags(SEED_ASSETS.extraB, ['tag_theft', 'Drone', 'ladder']);
  assert.deepEqual(result.added.map((tag) => tag.name), ['theft', 'drone', 'ladder']);
  assert.deepEqual(result.created.map((tag) => tag.name), ['ladder']);
});

test('AC 5: viewer cannot add, remove or review', async () => {
  const api = make();
  api.setRole('Viewer', 'Viewer (sample)');
  for (const write of [api.addAssetTag(SEED_ASSETS.drone, 'theft'), api.removeAssetTag(SEED_ASSETS.drone, 'tag_drone'), api.saveRiskReview(SEED_ASSETS.drone, 'Low')]) {
    await assert.rejects(write, (error: unknown) => isTagsError(error) && error.code === 'forbidden');
  }
});

test('removal keeps the original source for undo', async () => {
  const api = make();
  const removed = await api.removeAssetTag(SEED_ASSETS.deviceDetected, 'tag_fence_damage');
  assert.equal(removed.source, 'Device detected');
  await api.restoreAssetTag(removed);
  const link = api.listAssetTags(SEED_ASSETS.deviceDetected).find((item) => item.tagId === 'tag_fence_damage');
  assert.equal(link?.source, 'Device detected');
  assert.equal(link?.addedBy, 'System');
});

test('AC 19 and 20: bulk preview count and the 100 asset limit', async () => {
  const api = make();
  const ids = Array.from({ length: 40 }, (_, i) => `TGP_P${String(i + 1).padStart(3, '0')}`);
  const preview = api.previewBulkAssetTags('add', ids, 'brand new tag');
  assert.equal(preview.requestedAssetIds.length, 40);
  assert.equal(api.listTags('brand new tag').total, 0, 'preview creates nothing');
  assert.throws(() => api.previewBulkAssetTags('add', Array.from({ length: 101 }, (_, i) => `A${i}`), 'theft'), { message: TAG_MESSAGES.bulkLimit });
});

test('AC 21: every bulk history entry shares one bulkId and skips report a reason', async () => {
  const api = make();
  const bulk = await api.bulkAssetTags('add', [SEED_ASSETS.nearLimit, SEED_ASSETS.drone, SEED_ASSETS.person], 'fence damage');
  assert.deepEqual(bulk.appliedAssetIds, [SEED_ASSETS.nearLimit, SEED_ASSETS.drone, SEED_ASSETS.person]);
  const second = await api.bulkAssetTags('add', [SEED_ASSETS.nearLimit, SEED_ASSETS.extraA], 'monkeys');
  assert.deepEqual(second.skippedAssets, [{ assetId: SEED_ASSETS.nearLimit, reason: 'At the tag limit' }]);
  const doc = api.getSnapshot();
  for (const assetId of bulk.appliedAssetIds) {
    const entries = filterAudit(doc, { assetId }).filter((entry) => entry.bulkId === bulk.id);
    assert.equal(entries.length, 1, assetId);
  }
});

test('AC 9: device detection never duplicates and keeps System as the actor', async () => {
  const api = make();
  await api.simulateDeviceDetection(SEED_ASSETS.deviceDetected, 'tag_fence_damage');
  assert.equal(api.listAssetTags(SEED_ASSETS.deviceDetected).filter((link) => link.tagId === 'tag_fence_damage').length, 1);
  await api.simulateDeviceDetection(SEED_ASSETS.drone, 'tag_monkey');
  assert.equal(api.listAudit({ assetId: SEED_ASSETS.drone })[0].actor, 'System');
});

test('AC 14 to 18: risk review needs a level and acknowledgement, history keeps every review', async () => {
  const api = make();
  await assert.rejects(api.saveRiskReview(SEED_ASSETS.drone, 'High', '', false));
  await assert.rejects(api.saveRiskReview(SEED_ASSETS.drone, 'High', 'x'.repeat(301)));
  await api.saveRiskReview(SEED_ASSETS.threeTags, 'Medium', 'Fence repaired');
  assert.deepEqual(api.listRiskHistory(SEED_ASSETS.threeTags).map((review) => review.level), ['Medium', 'High']);
  assert.equal(api.getRiskReview(SEED_ASSETS.drone), undefined, 'unreviewed asset has no review');
});

test('filter by tags: any of and all of', () => {
  const api = make();
  const any = api.getTaggedAssetIds(['tag_monkey', 'tag_theft'], 'any');
  const all = api.getTaggedAssetIds(['tag_monkey', 'tag_theft'], 'all');
  assert.ok(all.length < any.length);
  assert.ok(all.every((id) => any.includes(id)));
  assert.ok(all.includes(SEED_ASSETS.threeTags));
});
