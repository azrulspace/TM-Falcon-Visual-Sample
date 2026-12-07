import test from 'node:test';
import assert from 'node:assert/strict';
import { events } from '../data/events.ts';
import { getCapturedInstant } from '../lib/dateTime.ts';
import { canViewTagEvents, listTagEvents, searchTagEvents, tagEventHref, TAG_EVENTS_STEP } from '../features/tags/tagEvents.ts';
import { createLocalTagsAdapter } from '../features/tags/localAdapter.ts';
import { createMemoryStorage } from '../features/tags/storage.ts';

const newApi = () => createLocalTagsAdapter({ storage: createMemoryStorage(), latencyMs: 0 });

test('the events dialog lists exactly the events counted in Tag Management', () => {
  const api = newApi();
  for (const row of api.listTags().items) assert.equal(listTagEvents(api.getTaggedEventIds([row.id]), events).length, row.eventCount, row.name);
});

const NOW = new Date('2026-12-01T12:00:00+08:00');

test('tagged events are listed by captured time, newest first, whatever the id order', () => {
  const at = (id: string, captured: string) => ({ ...events[0], id, captured });
  const mixed = [
    at('EVT-0009', '2026-10-21T12:00:00+08:00'), // 41 days before NOW
    at('EVT-0001', '44m ago'),
    at('EVT-0005', '2d ago'),
    at('EVT-0003', '1h 10m ago'),
    at('EVT-0002', '2026-12-01T11:30:00+08:00'), // 30 minutes before NOW
    at('EVT-0004', '44m ago'),
  ];
  const order = listTagEvents(mixed.map((event) => event.id), mixed, NOW).map((event) => event.id);
  assert.deepEqual(order, ['EVT-0002', 'EVT-0004', 'EVT-0001', 'EVT-0003', 'EVT-0005', 'EVT-0009']);
});

test('seed events: the newest capture comes first, whatever the order asked', () => {
  const [newest, older] = [events[0], events[200]];
  const list = listTagEvents([older.id, newest.id], events, NOW);
  assert.deepEqual(list.map((event) => event.id), [newest.id, older.id]);
});

test('a capture age is counted back from now and is not exact, a stored date is', () => {
  assert.deepEqual(getCapturedInstant('1h 10m ago', NOW), { date: new Date('2026-12-01T10:50:00+08:00'), exact: false });
  assert.deepEqual(getCapturedInstant('2d ago', NOW), { date: new Date('2026-11-29T12:00:00+08:00'), exact: false });
  assert.equal(getCapturedInstant('2026-10-20T15:06:00+08:00', NOW)?.exact, true);
  assert.equal(getCapturedInstant('not supplied', NOW), null);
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
  const [monkey, monkeys, theft] = ['Animal and rodent', 'monkeys', 'Theft and vandalism'].map((name) => api.listTags().items.find((row) => row.name === name)!);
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
