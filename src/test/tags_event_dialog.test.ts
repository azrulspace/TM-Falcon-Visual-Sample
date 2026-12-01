import test from 'node:test';
import assert from 'node:assert/strict';
import { events } from '../data/events.ts';
import { canViewTagEvents, listTagEvents, searchTagEvents, tagEventHref, TAG_EVENTS_STEP } from '../features/tags/tagEvents.ts';
import { createLocalTagsAdapter } from '../features/tags/localAdapter.ts';
import { createMemoryStorage } from '../features/tags/storage.ts';

const newApi = () => createLocalTagsAdapter({ storage: createMemoryStorage(), latencyMs: 0 });

test('the events dialog lists exactly the events counted in Tag Management', () => {
  const api = newApi();
  for (const row of api.listTags().items) assert.equal(listTagEvents(api.getTaggedEventIds([row.id]), events).length, row.eventCount, row.name);
});

test('tagged events are listed newest captured first', () => {
  const ids = ['EVT-0200', 'EVT-0258', 'EVT-0230'];
  assert.deepEqual(listTagEvents(ids, events).map((event) => event.id), ['EVT-0258', 'EVT-0230', 'EVT-0200']);
});

test('search matches the id or the type and ignores spacing', () => {
  const list = listTagEvents(['EVT-0258', 'EVT-0257'], events);
  assert.deepEqual(searchTagEvents(list, 'evt 0258').map((event) => event.id), ['EVT-0258']);
  assert.equal(searchTagEvents(list, list[0].type.toUpperCase()).length > 0, true);
  assert.equal(searchTagEvents(list, 'no such text').length, 0);
  assert.equal(searchTagEvents(list, '  ').length, 2);
  assert.equal(TAG_EVENTS_STEP, 10);
});

test('merged and deleted tags cannot open the dialog, inactive tags can', async () => {
  const api = newApi();
  const [monkey, monkeys, theft] = ['monkey', 'monkeys', 'theft'].map((name) => api.listTags().items.find((row) => row.name === name)!);
  await api.mergeTags([monkey.id, monkeys.id], monkey.id);
  await api.setTagStatus(theft.id, 'Inactive');
  const unused = await api.createTag('dialog check');
  await api.deleteTag(unused.id);
  assert.equal(canViewTagEvents(api.getTag(monkeys.id)), false);
  assert.equal(canViewTagEvents(api.getTag(unused.id)), false);
  assert.equal(canViewTagEvents(undefined), false);
  assert.equal(canViewTagEvents(api.getTag(theft.id)), true);
});

test('View leads to the event detail', () => {
  assert.equal(tagEventHref('EVT-0258'), '/events/EVT-0258');
});
