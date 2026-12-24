import test from 'node:test';
import assert from 'node:assert/strict';
import { hotspotEvents } from '../features/threats/hotspots/zones.ts';
import { readFileSync } from 'node:fs';
import { threatPage } from '../features/threats/rules.ts';
import { dueState } from '../features/preventive/rules.ts';
import { matchesQuery, nextSort, sortRows } from '../features/threats/tabs/tableRules.ts';

test('tables: search matches every word and sort keeps empty values last', () => {
  assert.ok(matchesQuery('', ['x']));
  assert.ok(matchesQuery('tpg f00', ['TPG_F004', null]));
  assert.ok(!matchesQuery('tpg f9', ['TPG_F004']));
  const rows = [{ v: 2 }, { v: null }, { v: 10 }, { v: 1 }];
  assert.deepEqual(sortRows(rows, (row) => row.v, 'desc').map((row) => row.v), [10, 2, 1, null]);
  assert.deepEqual(sortRows(rows, (row) => row.v, 'asc').map((row) => row.v), [1, 2, 10, null]);
  const first = nextSort(null, 'tickets', 'desc');
  const second = nextSort(first, 'tickets', 'desc');
  assert.deepEqual([first, second, nextSort(second, 'tickets', 'desc')], [{ key: 'tickets', direction: 'desc' }, { key: 'tickets', direction: 'asc' }, null]);
});

test('schedule: an approved request past its date is overdue', () => {
  assert.deepEqual(dueState('2026-12-09', '2026-12-17'), { state: 'overdue', days: 8 });
  assert.deepEqual(dueState('2026-12-17', '2026-12-17'), { state: 'today', days: 0 });
  assert.deepEqual(dueState('2026-12-30', '2026-12-17'), { state: 'upcoming', days: 13 });
});

test('links between the deterrent pages name a page that exists', () => {
  for (const name of ['RollerInventoryPage', 'EffectivenessPage'])
    for (const [, section, page] of readFileSync(`src/features/deterrent/${name}.tsx`, 'utf8').matchAll(/threatPath\(\s*["']animal["'],\s*["'](\w+)["'],\s*["'](\w+)["']/g)) assert.ok(threatPage('animal', section, page), `${name}: ${section}/${page}`);
});

test('hotspot events keep the period and risk level that were chosen', () => {
  const now = new Date('2026-12-19T00:00:00Z');
  const events = [
    { captured: '2026-12-18T12:00:00Z', priority: 'High' },
    { captured: '2026-12-14T00:00:00Z', priority: 'Low' },
    { captured: '2026-10-01T00:00:00Z', priority: 'High' },
  ] as unknown as Parameters<typeof hotspotEvents>[0];
  assert.equal(hotspotEvents(events, 'all', 'all', now), events);
  assert.equal(hotspotEvents(events, '24h', 'all', now).length, 1);
  assert.equal(hotspotEvents(events, '7d', 'all', now).length, 2);
  assert.equal(hotspotEvents(events, 'all', 'High', now).length, 2);
  assert.equal(hotspotEvents(events, '7d', 'Low', now).length, 1);
});
