import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalTagsAdapter } from '../features/tags/localAdapter.ts';
import { createMemoryStorage, parseDocument } from '../features/tags/storage.ts';
import { buildSeed, SAMPLE_EVENTS, SEED_EVENTS } from '../features/tags/seed.ts';
import { TAG_CFG, TAG_MESSAGES, TAGS_SCHEMA_VERSION, TAGS_STORAGE_KEY } from '../features/tags/config.ts';
import { can, describeTag, eventLinksOf, inUseMessage, resolveUrlTagIds, validateTagName, isTagsError } from '../features/tags/rules.ts';
import { readOnlyTagsApi } from '../features/tags/readOnly.ts';
import { events } from '../data/events.ts';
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

test('config holds the v3 values and nothing about assets, devices or approval', () => {
  assert.equal(TAG_CFG.nameMinLength, 1);
  assert.equal(TAG_CFG.nameMaxLength, 40);
  assert.equal(TAG_CFG.maxTagsPerEvent, 20);
  assert.equal(TAG_CFG.suggestionLimit, 8);
  assert.equal(TAG_CFG.deleteInUseBehavior, 'block');
  assert.deepEqual([...TAG_CFG.tagManagementRoles], ['Admin', 'Operator']);
  assert.deepEqual([...TAG_CFG.tagEventRoles], ['Admin', 'Operator']);
  assert.equal(TAG_CFG.eventInboxTagScanCap, 1000);
  assert.equal(TAG_CFG.simulatedLatencyMs, 150);
  assert.deepEqual([...TAG_CFG.taggableKinds], ['Event']);
  assert.equal(TAGS_STORAGE_KEY, 'falcon.tags.v1');
  assert.equal(TAGS_SCHEMA_VERSION, 3);
  assert.ok(!/asset|device|approval|bulk|scope/i.test(Object.keys(TAG_CFG).join()), Object.keys(TAG_CFG).join());
});

test('seed: events only, the listed tags, sample counts, every event state', () => {
  const seed = buildSeed(new Date('2026-11-30T03:00:00Z'));
  assert.deepEqual(Object.keys(seed).sort(), ['audit', 'eventLinks', 'lastWriteAt', 'revision', 'schemaVersion', 'tags']);
  const names = seed.tags.map((tag) => tag.name);
  for (const name of ['Animal and rodent', 'Theft and vandalism', 'Construction', 'person', 'drone', 'kite string', 'loose cover', 'CCTV present', 'monkeys']) assert.ok(names.includes(name), name);
  assert.deepEqual(seed.tags.filter((tag) => tag.source === 'Starting list').map((tag) => tag.name).sort(), ['Animal and rodent', 'CCTV present', 'Construction', 'Theft and vandalism']);
  assert.ok(seed.tags.every((tag) => tag.source === 'Starting list' || tag.source === 'User created'));
  const cctv = byName({ getSnapshot: () => seed } as TagsApi, 'CCTV present');
  assert.equal(cctv.status, 'Inactive');
  assert.ok(seed.eventLinks.some((link) => link.tagId === cctv.id), 'CCTV present is in use');
  assert.deepEqual(SAMPLE_EVENTS.map((sample) => eventLinksOf(seed, sample.id).length), [0, 1, 2, 3, 5, 0, 8, 10, 14, 17, 20, 2]);
  assert.equal(new Set(eventLinksOf(seed, SAMPLE_EVENTS[10].id).map((link) => link.tagId)).size, 20);
  assert.equal(eventLinksOf(seed, SEED_EVENTS.nearLimit).length, TAG_CFG.maxTagsPerEvent - 1);
  const states = new Set<string>(seed.eventLinks.flatMap((link) => events.find((event) => event.id === link.eventId)?.state ?? []));
  for (const state of ['New', 'Acknowledged', 'Resolved']) assert.ok(states.has(state), state);
  const ids = new Set(events.map((event) => event.id));
  assert.ok(seed.eventLinks.every((link) => ids.has(link.eventId)), 'every link uses an existing event');
});

test('migration from version 2: drops asset data, maps sources and statuses, never crashes', () => {
  const old = {
    schemaVersion: 2,
    revision: 7,
    lastWriteAt: '2026-11-01T00:00:00.000Z',
    tags: [
      { id: 'a', name: 'fence damage', nameKey: 'fence damage', source: 'Device detected', status: 'Active', scopes: ['Asset'], createdAt: '', createdBy: '', updatedAt: '', updatedBy: '' },
      { id: 'b', name: 'ladder', nameKey: 'ladder', source: 'User created', status: 'Pending', createdAt: '', createdBy: '', updatedAt: '', updatedBy: '' },
    ],
    assetLinks: [{ assetId: 'TGP_P001', tagId: 'a' }],
    eventLinks: [{ eventId: 'EVT-0200', tagId: 'b', source: 'Manual', addedAt: '', addedBy: 'Aisha' }],
    riskReviews: [{ id: 'r', assetId: 'TGP_P001' }],
    audit: [
      { id: '1', at: '', actor: 'System', action: 'asset.tag.added', assetId: 'TGP_P001', tagId: 'a' },
      { id: '2', at: '', actor: 'Aisha', action: 'event.tag.added', eventId: 'EVT-0200', tagId: 'b' },
      { id: '3', at: '', actor: 'Admin', action: 'tag.approved', tagId: 'b' },
    ],
    bulkActions: [{ id: 'bulk' }],
  };
  const result = parseDocument(JSON.stringify(old));
  assert.equal(result.notice, TAG_MESSAGES.migrated);
  assert.deepEqual(Object.keys(result.doc!).sort(), ['audit', 'eventLinks', 'lastWriteAt', 'revision', 'schemaVersion', 'tags']);
  assert.equal(result.doc!.schemaVersion, 3);
  assert.equal(result.doc!.revision, 7);
  assert.deepEqual(result.doc!.tags.map((tag) => [tag.source, tag.status, 'scopes' in tag]), [['User created', 'Active', false], ['User created', 'Active', false]]);
  assert.deepEqual(result.doc!.eventLinks, [{ eventId: 'EVT-0200', tagId: 'b', addedAt: '', addedBy: 'Aisha' }]);
  assert.deepEqual(result.doc!.audit.map((entry) => entry.id), ['2']);
  // A refinement build stored version 3 with scopes and asset data: it migrates too.
  assert.equal(parseDocument(JSON.stringify({ ...old, schemaVersion: 3 })).notice, TAG_MESSAGES.migrated);
  // A clean version 3 document loads with no notice.
  assert.equal(parseDocument(JSON.stringify(buildSeed())).notice, undefined);
  assert.equal(parseDocument('not json').doc, null);
  assert.equal(parseDocument(JSON.stringify({ tags: 'x' })).doc, null);
});

test('the adapter writes a migrated document back once and shows the notice in Prototype tools', () => {
  const old = { ...buildSeed(), schemaVersion: 2, assetLinks: [], riskReviews: [], bulkActions: [] };
  const { api, storage } = fresh(JSON.stringify(old));
  assert.equal(api.getStorageStatus().notice, TAG_MESSAGES.migrated);
  assert.ok(!('assetLinks' in JSON.parse(storage.read()!)));
});

test('rules: name length, uniqueness ignoring case, typing an existing name reuses it', async () => {
  const { api } = fresh();
  const tags = api.getSnapshot().tags;
  assert.equal(validateTagName(tags, '   '), TAG_MESSAGES.nameEmpty);
  assert.equal(validateTagName(tags, 'x'.repeat(41)), TAG_MESSAGES.nameTooLong);
  assert.equal(validateTagName(tags, 'x'.repeat(40)), undefined);
  assert.equal(validateTagName(tags, '  ANIMAL and rodent '), TAG_MESSAGES.nameDuplicate);
  assert.equal(await code(api.createTag('Animal And Rodent')), 'duplicate');
  const before = api.getSnapshot().tags.length;
  const result = await api.addEventTag(SEED_EVENTS.person, 'animal and rodent');
  assert.equal(result.created, false);
  assert.equal(result.tag.name, 'Animal and rodent');
  assert.equal(api.getSnapshot().tags.length, before);
});

test('suggestions: up to 8 active tags containing the text, ignoring case', () => {
  const { api } = fresh();
  assert.equal(api.suggestTags('').length, TAG_CFG.suggestionLimit);
  assert.deepEqual(api.suggestTags('AN').map((tag) => tag.name), ['Animal and rodent', 'animal nest', 'pole lean', 'Theft and vandalism', 'vandalism']);
  assert.ok(!api.suggestTags('cctv').length, 'inactive tag suggested');
});

test('rename reaches every event at once and the history keeps the old name', async () => {
  const { api } = fresh();
  const monkey = byName(api, 'Animal and rodent');
  await api.renameTag(monkey.id, 'macaque');
  assert.equal(api.getTag(api.listEventTags(SEED_EVENTS.monkey)[0].tagId)?.name, 'macaque');
  const entry = api.listAudit({ tagId: monkey.id }).find((item) => item.action === 'tag.renamed')!;
  assert.deepEqual([entry.before, entry.after], ['Animal and rodent', 'macaque']);
});

test('merge: no duplicates, one entry per event under one mergeId, catalog entry counts events', async () => {
  const { api } = fresh();
  const monkey = byName(api, 'Animal and rodent');
  const monkeys = byName(api, 'monkeys');
  const both = SEED_EVENTS.mergeCandidate;
  const result = await api.mergeTags([monkeys.id, monkey.id], monkey.id);
  assert.equal(api.listEventTags(both).filter((link) => link.tagId === monkey.id).length, 1);
  assert.equal(api.getTag(monkeys.id)?.status, 'Merged');
  const entries = api.getSnapshot().audit.filter((entry) => entry.mergeId === result.mergeId);
  assert.equal(entries.filter((entry) => entry.eventId).length, result.events);
  assert.equal(entries.find((entry) => !entry.eventId)?.events, result.events);
  assert.equal(describeTag(api.getSnapshot(), monkeys.id), 'monkeys, merged into Animal and rodent');
});

test('deactivate hides from suggestions, events keep it, reactivate brings it back', async () => {
  const { api } = fresh();
  const theft = byName(api, 'Theft and vandalism');
  await api.setTagStatus(theft.id, 'Inactive');
  assert.equal(api.suggestTags('theft').length, 0);
  assert.ok(api.listEventTags(SEED_EVENTS.theft).some((link) => link.tagId === theft.id));
  assert.equal(await code(api.addEventTag(SEED_EVENTS.person, 'Theft and vandalism')), 'deactivated');
  await api.setTagStatus(theft.id, 'Active');
  assert.equal(api.suggestTags('theft').length, 1);
});

test('delete: blocked in use with the count, unused tag becomes a tombstone', async () => {
  const { api } = fresh();
  const monkey = byName(api, 'Animal and rodent');
  const events = api.getTagUsage(monkey.id).events;
  await assert.rejects(api.deleteTag(monkey.id), { message: inUseMessage('Animal and rodent', events) });
  const unused = await api.createTag('spare');
  assert.deepEqual(await api.deleteTag(unused.id), { removedFrom: 0 });
  assert.equal(api.getTag(unused.id)?.status, 'Deleted');
  assert.equal(api.listTags('spare').items.length, 0);
});

test('URL ids: merged follows the survivor, unknown and deleted are ignored', async () => {
  const { api } = fresh();
  await api.mergeTags(['tag_monkeys'], 'tag_monkey');
  const gone = await api.createTag('gone');
  await api.deleteTag(gone.id);
  assert.deepEqual(resolveUrlTagIds(api.getSnapshot(), ['tag_monkeys', 'nope', gone.id, 'tag_theft']), { valid: ['tag_monkey', 'tag_theft'], ignored: ['tag_monkeys', 'nope', gone.id] });
});

test('permissions: Admin and Operator tag events and manage tags, others only view', () => {
  for (const role of ['Admin', 'Operator'] as const) for (const permission of ['events.tag', 'tagmanagement.view', 'tagmanagement.edit'] as const) assert.ok(can(role, permission), `${role} ${permission}`);
  for (const role of ['Viewer', 'Field', 'System'] as const) {
    assert.ok(can(role, 'events.view'));
    assert.ok(!can(role, 'events.tag') && !can(role, 'tagmanagement.view'), role);
  }
});

test('writes are atomic: a failure or conflict writes nothing', async () => {
  const { api, storage } = fresh();
  const before = storage.read();
  api.injectFailure('fail');
  assert.equal(await code(api.createTag('alpha')), 'failure');
  api.injectFailure('conflict');
  assert.equal(await code(api.addEventTag(SEED_EVENTS.person, 'alpha')), 'conflict');
  assert.equal(storage.read(), before);
});

test('the read only adapter rejects every write with Not available yet', async () => {
  await assert.rejects(readOnlyTagsApi.createTag('x'), { message: TAG_MESSAGES.notAvailable });
  await assert.rejects(readOnlyTagsApi.addEventTag('EVT-0200', 'x'), { message: TAG_MESSAGES.notAvailable });
  assert.deepEqual(readOnlyTagsApi.getTagUsage('x'), { events: 0 });
});

test('every connection check passes on an isolated copy', async () => {
  const { api, storage } = fresh();
  const before = storage.read();
  const rows = await api.runConnectionChecks();
  assert.deepEqual(rows.filter((row) => row.status === 'FAIL').map((row) => `${row.id} ${row.reason}`), []);
  assert.equal(storage.read(), before);
});

test('delete in use with the "remove" rule takes the tag off every event first', async () => {
  const config = TAG_CFG as { deleteInUseBehavior: 'block' | 'remove' };
  config.deleteInUseBehavior = 'remove';
  try {
    const { api } = fresh();
    const monkey = byName(api, 'Animal and rodent');
    const events = api.getTaggedEventIds([monkey.id]);
    const result = await api.deleteTag(monkey.id);
    assert.equal(result.removedFrom, events.length);
    assert.equal(api.getTaggedEventIds([monkey.id]).length, 0);
    assert.equal(api.getTag(monkey.id)?.status, 'Deleted');
    for (const eventId of events) assert.ok(api.listAudit({ eventId }).some((entry) => entry.action === 'event.tag.removed' && entry.tagId === monkey.id), eventId);
    assert.equal(api.listAudit({ tagId: monkey.id }).find((entry) => entry.action === 'tag.deleted')?.events, events.length);
  } finally {
    config.deleteInUseBehavior = 'block';
  }
});

test('Tag Management rules: rename and merge copy counts, create appears in suggestions at once', async () => {
  const { api } = fresh();
  const created = await api.createTag('nest box');
  assert.equal(created.source, 'User created');
  assert.equal(created.status, 'Active');
  assert.ok(api.suggestTags('nest').some((tag) => tag.id === created.id));
  assert.equal(await code(api.createTag('NEST BOX')), 'duplicate');
  assert.equal(await code(api.createTag('x'.repeat(41))), 'validation');
  assert.equal(await code(api.createTag('   ')), 'validation');
  api.setRole('Operator', 'Operator (sample)');
  const merged = await api.mergeTags(['tag_monkeys', 'tag_monkey', 'tag_theft'], 'tag_monkey');
  assert.ok(merged.events > 0);
  assert.equal(api.listAudit({ tagId: 'tag_theft' }).find((entry) => entry.action === 'tag.merged')?.actor, 'Operator (sample)');
});
