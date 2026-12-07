import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalTagsAdapter } from '../features/tags/localAdapter.ts';
import { createMemoryStorage } from '../features/tags/storage.ts';
import { SAMPLE_EVENTS, SEED_EVENTS } from '../features/tags/seed.ts';
import { TAG_CFG, TAG_MESSAGES } from '../features/tags/config.ts';
import { describeAudit, filterAudit, isTagsError } from '../features/tags/rules.ts';
import { filterEvents, getStatusCounts } from '../data/eventSelectors.ts';
import { events } from '../data/events.ts';

const make = () => createLocalTagsAdapter({ storage: createMemoryStorage(), latencyMs: 0 });
const free = 'EVT-0001';

test('FR 1 to 4: suggestions, add existing, create new, existing name in any case', async () => {
  const api = make();
  assert.ok(api.suggestTags('').length <= TAG_CFG.suggestionLimit);
  await api.addEventTag(free, 'tag_theft');
  const created = await api.addEventTag(free, 'ladder');
  assert.equal(created.created, true);
  assert.equal(created.tag.source, 'User created');
  assert.ok(api.suggestTags('ladd').some((tag) => tag.name === 'ladder'));
  const count = api.getSnapshot().tags.length;
  await api.addEventTag(free, 'ANIMAL AND RODENT');
  assert.equal(api.getSnapshot().tags.length, count);
});

test('FR 5, 9 and 10: duplicate, limit and deactivated tag add nothing', async () => {
  const api = make();
  await assert.rejects(api.addEventTag(SEED_EVENTS.monkey, 'animal and rodent'), { message: 'Animal and rodent is already on this event.' });
  await api.addEventTag(SEED_EVENTS.nearLimit, 'loose cover');
  await assert.rejects(api.addEventTag(SEED_EVENTS.nearLimit, 'monkeys'), { message: TAG_MESSAGES.eventLimit });
  await assert.rejects(api.addEventTag(free, 'cctv PRESENT'), { message: TAG_MESSAGES.deactivated });
  assert.equal(api.listEventTags(free).length, 0);
});

test('FR 6 to 8: removal keeps the tag, viewer is refused, risk never changes', async () => {
  const api = make();
  const risk = events.map((event) => event.priority).join();
  const removed = await api.removeEventTag(SEED_EVENTS.monkey, 'tag_monkey');
  assert.ok(api.getTag('tag_monkey'));
  await api.restoreEventTag(removed);
  assert.equal(api.listEventTags(SEED_EVENTS.monkey).length, 1);
  assert.equal(events.map((event) => event.priority).join(), risk);
  api.setRole('Viewer', 'Viewer (sample)');
  await assert.rejects(api.addEventTag(free, 'theft'), (error: unknown) => isTagsError(error) && error.code === 'forbidden');
});

test('FR 11: event history reads added, removed, renamed and merged lines', async () => {
  const api = make();
  await api.addEventTag(free, 'monkeys');
  await api.mergeTags(['tag_monkeys'], 'tag_monkey');
  await api.renameTag('tag_monkey', 'macaque');
  await api.removeEventTag(free, 'tag_monkey');
  const doc = api.getSnapshot();
  const lines = filterAudit(doc, { eventId: free }).map((entry) => describeAudit(doc, entry));
  assert.ok(lines.includes('Tag removed: macaque'), lines.join(' | '));
  assert.ok(lines.includes('monkeys, merged into Animal and rodent'), lines.join(' | '));
  assert.ok(lines.includes('Tag added: monkeys, merged into macaque'), lines.join(' | '));
});

test('FR 13 to 16: any of filter, combined filters, deactivated tags, tab counts', async () => {
  const api = make();
  const ids = api.getTaggedEventIds(['tag_monkey', 'tag_theft']);
  assert.equal(new Set(ids).size, ids.length, 'each event once');
  const tagged = filterEvents(events, { tagEventIds: ids });
  assert.equal(tagged.length, ids.length);
  const combined = filterEvents(events, { tagEventIds: ids, risk: 'low', ack: 'pending' });
  assert.ok(combined.every((event) => event.riskLevel === 'low' && event.state === 'New' && ids.includes(event.id)));
  assert.deepEqual(api.getTaggedEventIds(['tag_cctv_present']).sort(), [SEED_EVENTS.withInactive, SAMPLE_EVENTS[3].id].sort());
  assert.equal(getStatusCounts(events, { tagEventIds: ids }).all, ids.length);
  assert.deepEqual(filterEvents(events, { tagEventIds: [] }), []);
});

test('TFV 334 FR 13: event history keeps rename and merge lines readable, also after removal', async () => {
  const api = make();
  await api.addEventTag(free, 'drone');
  await api.removeEventTag(free, 'tag_drone');
  await api.renameTag('tag_drone', 'quadcopter');
  await api.addEventTag(free, 'monkeys');
  await api.mergeTags(['tag_monkeys'], 'tag_monkey');
  const doc = api.getSnapshot();
  const lines = filterAudit(doc, { eventId: free }).map((entry) => describeAudit(doc, entry));
  assert.ok(lines.includes('Tag renamed from drone to quadcopter'), lines.join(' | '));
  assert.ok(lines.includes('Tag removed: quadcopter'), lines.join(' | '));
  assert.ok(lines.includes('monkeys, merged into Animal and rodent'), lines.join(' | '));
});
