import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('preview mutations preserve risk, deduplicate merges, and audit bulk actions', async () => {
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'sessionStorage', {configurable:true, value:{getItem:(key:string)=>storage.get(key) ?? null, setItem:(key:string,value:string)=>storage.set(key,value)}});
  const previousFlag = process.env.VITE_TAGS_PREVIEW;
  process.env.VITE_TAGS_PREVIEW = 'true';
  const server = await createServer({server:{middlewareMode:true}, appType:'custom', logLevel:'silent'});
  try {
    const {tagStore, tagsPreview} = await server.ssrLoadModule('/src/features/tags/store.ts');
    assert.equal(tagsPreview, true);
    tagStore.seedDetections(['asset-a','asset-b']);
    const seeded = JSON.parse(storage.get('falcon-tags-preview-v1')!);
    assert.equal(seeded.assignments['asset-a'].length, 2);
    tagStore.review('asset-a', 'High', 'Operator', true);
    const custom = tagStore.create('Road work', 'Admin');
    tagStore.add('asset-a', [custom.id, custom.id], 'Operator');
    tagStore.merge(['starting-0', custom.id], 'starting-0', 'Admin');
    const results = tagStore.bulk(['asset-a','asset-b'], ['starting-0'], 'add', 'Operator');
    assert.deepEqual(results.map((result:{status:string})=>result.status), ['already','already']);
    tagStore.bulk(['asset-a','asset-b'], ['starting-1'], 'remove', 'Operator');
    const state = JSON.parse(storage.get('falcon-tags-preview-v1')!);
    assert.equal(state.reviews['asset-a'].level, 'High');
    assert.equal(state.assignments['asset-a'].filter((item:{tagId:string})=>item.tagId==='starting-0').length, 1);
    const removals = state.audit.filter((entry:{action:string;bulkActionId?:string})=>entry.action==='Tag removed' && entry.bulkActionId);
    assert.equal(removals.length, 2);
    assert.equal(removals[0].bulkActionId, removals[1].bulkActionId);
    assert.ok(state.audit.some((entry:{action:string})=>entry.action==='Tag merged'));
    const { TAG_CONFIG } = await server.ssrLoadModule('/src/features/tags/model.ts');
    TAG_CONFIG.maxBulkAssets = 1;
    assert.throws(() => tagStore.bulk(['asset-a','asset-b'], ['starting-0'], 'remove', 'Operator'), /at most 1/);
    TAG_CONFIG.maxBulkAssets = null;
    TAG_CONFIG.maxTagsPerAsset = 1;
    const limited = tagStore.bulk(['asset-a','asset-c'], ['starting-1'], 'add', 'Operator');
    assert.deepEqual(limited.map((result:{status:string})=>result.status), ['skipped','changed']);
    TAG_CONFIG.maxTagsPerAsset = null;
  } finally {
    await server.close();
    if (previousFlag === undefined) delete process.env.VITE_TAGS_PREVIEW; else process.env.VITE_TAGS_PREVIEW = previousFlag;
  }
});
