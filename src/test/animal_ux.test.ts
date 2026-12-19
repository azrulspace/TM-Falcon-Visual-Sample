import test from 'node:test';
import assert from 'node:assert/strict';
import { hotspotEvents } from '../features/threats/hotspots/zones.ts';
import { readFileSync } from 'node:fs';
import { threatPage } from '../features/threats/rules.ts';
import { dueState } from '../features/preventive/rules.ts';
import { hourCounts, isSampleSplit, pickWindow, seriesWindows, ticketSeries, weekdayCounts } from '../features/threats/history/series.ts';
import { parseTicketFilter, ticketSummary } from '../features/threats/history/summary.ts';
import { matchesQuery, nextSort, sortRows } from '../features/threats/tabs/tableRules.ts';

const filterOf = (query: string) => parseTicketFilter(new URLSearchParams(query));
const total = (points: ReadonlyArray<{ value: number }>) => points.reduce((sum, point) => sum + point.value, 0);

test('history: weeks and days add up to the months of the same filter', () => {
  for (const query of ['', 'state=pahang', 'exchange=TPG', 'year=2026']) {
    const filter = filterOf(query);
    const months = ticketSeries(filter, 'month', null);
    assert.equal(total(months), ticketSummary(filter).tickets, query);
    assert.equal(seriesWindows(filter, 'week').reduce((sum, item) => sum + total(ticketSeries(filter, 'week', item.value)), 0), total(months), `weeks ${query}`);
    const windows = seriesWindows(filter, 'day');
    assert.equal(windows.length, months.length);
    for (const [index, item] of windows.entries()) {
      assert.equal(months[index].month, item.value);
      assert.equal(total(ticketSeries(filter, 'day', item.value)), months[index].value, `${query} ${item.label}`);
    }
  }
});

test('history: the series stops on the last day of the data and marks short weeks', () => {
  const days = ticketSeries(filterOf(''), 'day', '2026-11');
  assert.deepEqual([days.length, days[0].title, days.at(-1)!.title], [11, '1 Nov 2026', '11 Nov 2026']);
  const weeks = ticketSeries(filterOf(''), 'week', '2025');
  assert.deepEqual([weeks[0].title, weeks[0].partial, weeks[1].title, weeks[1].partial], ['1 Jan 2025 to 5 Jan 2025', true, '6 Jan 2025 to 12 Jan 2025', false]);
  assert.equal(ticketSeries(filterOf(''), 'week', '2026').at(-1)!.title, '9 Nov 2026 to 11 Nov 2026');
});

test('history: an unknown stretch falls back to the latest one', () => {
  const windows = seriesWindows(filterOf('year=2025'), 'day');
  assert.equal(pickWindow(windows, '2026-10'), '2025-12');
  assert.equal(pickWindow(windows, '2025-03'), '2025-03');
  assert.equal(pickWindow(seriesWindows(filterOf(''), 'month'), null), null);
});

test('history: the parts of the week and of the day add up to the published counts', () => {
  const filter = filterOf('');
  const summary = ticketSummary(filter);
  const [weekdays, weekend] = [hourCounts(filter, 'weekdays'), hourCounts(filter, 'weekend')];
  assert.deepEqual(hourCounts(filter, 'all'), summary.hours);
  assert.deepEqual(weekdays.map((value, hour) => value + weekend[hour]), summary.hours);
  const parts = (['night', 'morning', 'afternoon', 'evening'] as const).map((part) => weekdayCounts(filter, part));
  assert.deepEqual(parts[0].map((_, day) => parts.reduce((sum, part) => sum + part[day], 0)), summary.weekdays);
  assert.deepEqual([isSampleSplit(filter), isSampleSplit(filterOf('exchange=TPG'))], [true, false]);
});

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
  for (const name of ['ProtectedCablesPage', 'RollerInventoryPage', 'EffectivenessPage'])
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
