import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import {
  matchesTags,
  tagPermissions,
  type TagAdapter,
} from '../features/tags/model.ts';

test('Asset tag and risk acceptance in the preview adapter', async (t) => {
  const session = new Map<string, string>();
  const previousFlag = process.env.VITE_TAGS_PREVIEW;
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'sessionStorage',
  );
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => session.set(key, value),
    },
  });
  process.env.VITE_TAGS_PREVIEW = 'true';
  const server = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  try {
    const { tagStore: raw, tagTransaction } = await server.ssrLoadModule(
      '/src/features/tags/store.ts',
    );
    const store: TagAdapter = raw;
    const { TAG_CONFIG } = await server.ssrLoadModule(
      '/src/features/tags/model.ts',
    );
    const actor = 'Operator',
      asset = 'pole-A';
    const first = store.listTags().items[0].id,
      second = store.listTags().items[1].id;
    const tags = () => store.getAssetTags(asset);
    const custom = store.create('Fence', 'Admin', true);
    await t.test('AC-01 starting tag is manual', () => {
      store.add(asset, [first], actor);
      assert.equal(tags()[0].source, 'Manual');
    });
    await t.test('AC-02 free-text tag retains its normalized identity', () => {
      store.add(asset, [custom.id], actor);
      assert.equal(tags()[1].tagId, custom.id);
      assert.throws(() => store.create(' FENCE ', 'Admin'));
    });
    await t.test('AC-03 several assignments survive one operation', () => {
      store.add(asset, [first, second], actor);
      assert.equal(tags().length, 3);
    });
    await t.test(
      'AC-04 removing and undoing preserves the original assignment',
      () => {
        const original = tags()[0];
        store.remove(asset, original.tagId, actor);
        assert.equal(tags().length, 2);
        store.restore(asset, original, actor);
        assert.deepEqual(tags().at(-1), original);
      },
    );
    await t.test('AC-05 view-only roles lack asset edit capability', () => {
      for (const role of ['Field', 'System', 'Viewer'] as const)
        assert.equal(tagPermissions(role).canEditAsset, false);
    });
    await t.test('AC-06 one tag filters assets', () => {
      assert.ok(matchesTags(tags(), [first], 'any'));
      assert.equal(matchesTags([], [first], 'any'), false);
    });
    await t.test('AC-07 any and all differ on partial matches', () => {
      assert.ok(matchesTags(tags(), [first, 'missing'], 'any'));
      assert.equal(matchesTags(tags(), [first, 'missing'], 'all'), false);
    });
    await t.test(
      'AC-08 preview device assignments include source and System',
      () => {
        store.seedDetections(['pole-B']);
        assert.equal(store.getAssetTags('pole-B')[0].source, 'Device detected');
        assert.equal(store.getAudit('pole-B')[0].actor, 'System');
      },
    );
    await t.test('AC-09 repeated detection preview does not duplicate', () => {
      store.seedDetections(['pole-B']);
      assert.equal(store.getAssetTags('pole-B').length, 2);
    });
    await t.test(
      'AC-10 an absent detection does not expire an assignment',
      () => {
        store.seedDetections([]);
        assert.equal(store.getAssetTags('pole-B').length, 2);
      },
    );
    await t.test(
      'AC-11 only acknowledged reviews record time and reviewer',
      () => {
        assert.throws(() => store.review(asset, 'High', actor, false));
        store.review(asset, 'High', actor, true);
        assert.ok(Date.parse(store.getReview(asset)!.reviewedAt));
        assert.equal(store.getReview(asset)!.reviewer, actor);
      },
    );
    await t.test('AC-12 tags preserve the complete risk review', () => {
      const before = store.getReview(asset);
      store.remove(asset, first, actor);
      assert.deepEqual(store.getReview(asset), before);
    });
    await t.test('AC-13 changes retain actor, time and tag name', () => {
      const entry = store.getAudit(asset)[0];
      assert.equal(entry.actor, actor);
      assert.ok(Date.parse(entry.time));
      assert.ok(entry.tagName);
    });
    await t.test('AC-14 untouched assets have no review', () =>
      assert.equal(store.getReview('untouched'), undefined),
    );
    await t.test('AC-15 bulk adds manual tags on each selected asset', () => {
      store.bulk(['C', 'D'], [first], 'add', actor);
      for (const id of ['C', 'D'])
        assert.equal(store.getAssetTags(id)[0].source, 'Manual');
    });
    await t.test('AC-16 bulk removal changes only matching assets', () =>
      assert.deepEqual(
        store.bulk(['C', 'E'], [first], 'remove', actor).map((r) => r.status),
        ['changed', 'already'],
      ),
    );
    await t.test('AC-17 already-tagged assets retain one assignment', () => {
      assert.equal(
        store.bulk(['D'], [first], 'add', actor)[0].status,
        'already',
      );
      assert.equal(store.getAssetTags('D').length, 1);
    });
    await t.test('AC-18 configured limit skips only full assets', () => {
      TAG_CONFIG.maxTagsPerAsset = 1;
      assert.deepEqual(
        store.bulk(['D', 'E'], [second], 'add', actor).map((r) => r.status),
        ['skipped', 'changed'],
      );
      TAG_CONFIG.maxTagsPerAsset = null;
    });
    await t.test(
      'AC-19 preview covers entire selection before applying',
      () => {
        const results = store.bulk(
          ['C', 'D', 'E'],
          [second],
          'add',
          actor,
          true,
        );
        assert.equal(results.length, 3);
        assert.equal(store.getAssetTags('C').length, 0);
      },
    );
    await t.test('AC-20 maximum selection blocks the whole operation', () => {
      TAG_CONFIG.maxBulkAssets = 1;
      assert.throws(() => store.bulk(['C', 'D'], [second], 'add', actor));
      assert.equal(store.getAssetTags('C').length, 0);
      TAG_CONFIG.maxBulkAssets = null;
    });
    await t.test(
      'AC-21 shared audit ID identifies only affected assets',
      () => {
        store.bulk(['C', 'D', 'E'], [second], 'add', actor);
        const summary = store.getAudit('bulk')[0];
        assert.deepEqual(summary.bulkAssets, ['C', 'D']);
        assert.equal(store.getAudit('C')[0].bulkActionId, summary.bulkActionId);
      },
    );
    await t.test('failed, skipped and changed are distinct results', () =>
      assert.deepEqual(
        store.bulk(['', 'F'], [first], 'add', actor).map((r) => r.status),
        ['failed', 'changed'],
      ),
    );
    await t.test(
      'failed compound writes leave no orphan definition or audit',
      () => {
        assert.throws(() =>
          tagTransaction(() => {
            store.create('Rollback', actor);
            throw Error('rollback');
          }),
        );
        assert.equal(store.listTags({ search: 'Rollback' }).total, 0);
      },
    );
    await t.test(
      'pending tags require approval and rejection is audited',
      () => {
        TAG_CONFIG.requireApproval = true;
        const tag = store.create('Pending item', actor, true);
        assert.equal(tag.status, 'Pending');
        store.approve(tag.id, 'Admin', true);
        assert.equal(
          store.listTags({ search: tag.name }).items[0].status,
          'Active',
        );
        const other = store.create('Reject item', actor, true);
        store.approve(other.id, 'Admin', false);
        assert.equal(store.getAudit('tag')[0].action, 'Rejected');
      },
    );
    await t.test(
      'pending free text stays on the requesting asset until a decision',
      () => {
        TAG_CONFIG.requireApproval = true;
        const requested = tagTransaction(() => {
          const tag = store.create('New request', actor, true);
          store.add(asset, [tag.id], actor);
          return tag;
        });
        assert.ok(tags().some((a) => a.tagId === requested.id));
        store.add('other', [requested.id], actor);
        assert.equal(store.getAssetTags('other').length, 0);
        store.approve(requested.id, 'Admin', false);
        assert.equal(
          tags().some((a) => a.tagId === requested.id),
          false,
        );
        assert.equal(store.getAudit(asset)[0].action, 'Tag removed');
      },
    );
    await t.test(
      'catalog list supports paged counts, source, type, status and sort',
      () => {
        TAG_CONFIG.requireApproval = false;
        const page = store.listTags({
          source: 'Starting list',
          sort: 'assets',
          descending: true,
          pageSize: 1,
          page: 2,
        });
        assert.equal(page.total, 3);
        assert.equal(page.items.length, 1);
        assert.equal(
          page.items[0].assetCount,
          Object.values(
            JSON.parse([...session.values()][0]).assignments,
          ).filter((list) =>
            (list as { tagId: string }[]).some(
              (a) => a.tagId === page.items[0].id,
            ),
          ).length,
        );
        assert.equal(store.listTags({ type: 'unknown' }).total, 0);
        assert.equal(store.listTags({ status: 'Inactive' }).total, 0);
      },
    );
    await t.test(
      'definition changes audit the actor, time and previous and new values',
      () => {
        const tag = store.create('Track', actor);
        store.add(asset, [tag.id], actor);
        store.rename(tag.id, 'Track renamed', actor);
        assert.equal(
          store.getAudit(asset).find((e) => e.tagId === tag.id)?.tagName,
          'Track',
        );
        store.status(tag.id, actor);
        assert.ok(tags().some((a) => a.tagId === tag.id));
        store.status(tag.id, actor);
        assert.throws(() => store.removeDefinition(tag.id, actor));
        store.remove(asset, tag.id, actor);
        store.removeDefinition(tag.id, actor);
        const events = store
          .getAudit('tag')
          .filter((e) => e.tagId === tag.id)
          .reverse();
        assert.deepEqual(
          events.map((e) => [e.action, e.before, e.after]),
          [
            ['Created', undefined, 'Track'],
            ['Renamed', 'Track', 'Track renamed'],
            ['Deactivated', 'Active', 'Inactive'],
            ['Reactivated', 'Inactive', 'Active'],
            ['Deleted', 'Track renamed', undefined],
          ],
        );
        assert.ok(events.every((e) => e.actor === actor && Date.parse(e.time)));
      },
    );
  } finally {
    await server.close();
    if (previousFlag === undefined) delete process.env.VITE_TAGS_PREVIEW;
    else process.env.VITE_TAGS_PREVIEW = previousFlag;
    if (descriptor)
      Object.defineProperty(globalThis, 'sessionStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'sessionStorage');
  }
});
