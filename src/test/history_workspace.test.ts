import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_QUERY, NO_SELECTION, parseWorkspace, PRESETS, rateUnavailable, workspaceParams, type HistoryQuery } from '../features/threats/history/workspace/query.ts';
import { bandShare, dayBand, dayRain } from '../features/threats/history/workspace/weather.ts';
import { groupRows, heatmap, markRepeats, placeTrends, rankedRows, ticketsFor, totalOf } from '../features/threats/history/workspace/aggregate.ts';
import { findPatterns, RAIN_CAVEAT } from '../features/threats/history/workspace/patterns.ts';

const q = (change: Partial<HistoryQuery>, filters: Partial<HistoryQuery['filters']> = {}): HistoryQuery => ({ ...DEFAULT_QUERY, ...change, filters: { ...DEFAULT_QUERY.filters, ...filters } });

test('every preset survives the address round trip', () => {
  for (const preset of PRESETS) {
    const selection = { group: '3', weekday: 2, hour: 7 };
    assert.deepEqual(parseWorkspace(workspaceParams(preset.query, selection)), { query: preset.query, selection });
  }
});

test('unknown address values fall back to the defaults', () => {
  const { query, selection } = parseWorkspace(new URLSearchParams('m=foo&g=bar&state=atlantis&hours=9-3&from=99&sw=9'));
  assert.deepEqual(query, DEFAULT_QUERY);
  assert.deepEqual(selection, NO_SELECTION);
});

test('the rate says why it is unavailable', () => {
  assert.match(rateUnavailable(q({ measure: 'rate', groupBy: 'animal' }))!, /not available/);
  assert.match(rateUnavailable(q({ measure: 'rate', groupBy: 'place' }, { state: 'selangor', exchange: 'TPG' }))!, /element level/);
  assert.equal(rateUnavailable(q({ measure: 'rate', groupBy: 'month' })), null);
});

test('sample rain is stable, seasonal and mostly known', () => {
  assert.equal(dayRain('kelantan', '2025-12-03'), dayRain('kelantan', '2025-12-03'));
  for (const window of ['day', 'hour'] as const) {
    const share = bandShare('selangor', window);
    assert.ok(Math.abs(Object.values(share).reduce((a, b) => a + b, 0) - 1) < 1e-9);
    assert.ok(share.unknown > 0.01 && share.unknown < 0.06, `unknown ${share.unknown}`);
  }
  const rainy = (month: string) => Array.from({ length: 28 }, (_, d) => dayBand('kelantan', `2025-${month}-${String(d + 1).padStart(2, '0')}`)).filter((b) => b !== 'none' && b !== 'unknown').length;
  assert.ok(rainy('12') > rainy('06'));
});

test('a repeat is the second ticket on an element within 90 days', () => {
  const list = [
    { element: 'X_F001', date: '2026-01-01', repeat: false },
    { element: 'X_F001', date: '2026-01-31', repeat: false },
    { element: 'X_F001', date: '2026-08-01', repeat: false },
  ];
  markRepeats(list);
  assert.deepEqual(list.map((t) => t.repeat), [false, true, false]);
});

test('the chart, heatmap and table add up to the same tickets', () => {
  for (const groupBy of ['month', 'place', 'rain', 'hour'] as const) {
    for (const filters of [{}, { state: 'selangor' }, { state: 'selangor', exchange: 'TPG' }]) {
      const query = q({ groupBy }, filters);
      const total = ticketsFor(query, NO_SELECTION).length;
      assert.equal(groupRows(query, NO_SELECTION).reduce((s, r) => s + r.count, 0), total, `${groupBy} chart`);
      assert.equal(heatmap(query, NO_SELECTION).counts.flat().reduce((s, n) => s + n, 0), total, `${groupBy} heatmap`);
      assert.equal(rankedRows(query, NO_SELECTION).reduce((s, r) => s + r.count, 0), total, `${groupBy} table`);
    }
  }
  assert.equal(ticketsFor(DEFAULT_QUERY, NO_SELECTION).length, 10_103);
});

test('a selection narrows the other views but not its own chart', () => {
  const query = q({ groupBy: 'month' });
  const selection = { group: '5', weekday: null, hour: null };
  assert.equal(groupRows(query, selection).length, groupRows(query, NO_SELECTION).length);
  assert.ok(totalOf(query, selection).count < totalOf(query, NO_SELECTION).count);
});

test('an empty view gives no numbers that break', () => {
  const query = q({ measure: 'restore' }, { exchange: 'AAR', state: 'pahang', hours: [0, 1] });
  assert.equal(totalOf(query, NO_SELECTION).count, 0);
  assert.equal(totalOf(query, NO_SELECTION).value, null);
  assert.equal(totalOf(q({ measure: 'rate' }, { exchange: 'AAR', state: 'pahang', hours: [0, 1] }), NO_SELECTION).value, 0);
});

test('findings tell empty, too few and found apart', () => {
  assert.equal(findPatterns(q({}, { exchange: 'AAR', state: 'pahang', hours: [0, 1] }), NO_SELECTION).state, 'empty');
  assert.equal(findPatterns(q({}, { exchange: 'AAR', state: 'pahang' }), NO_SELECTION).state, 'few');
  const national = findPatterns(DEFAULT_QUERY, NO_SELECTION);
  assert.equal(national.state, 'found');
  for (const pattern of [national.top!, ...national.others]) {
    assert.ok(pattern.changes.length > 0, pattern.id);
    if (pattern.id === 'rain') assert.equal(pattern.caveat, RAIN_CAVEAT);
    if (pattern.kind === 'comparison') assert.ok(pattern.caveat);
  }
});

test('the heatmap totals and the place trends add up to the view', () => {
  const query = q({ groupBy: 'place' }, { state: 'selangor' });
  const total = ticketsFor(query, NO_SELECTION).length;
  const heat = heatmap(query, NO_SELECTION);
  assert.equal(heat.rowTotals.reduce((s, n) => s + n, 0), total);
  assert.equal(heat.colTotals.reduce((s, n) => s + n, 0), total);
  const { months, lines } = placeTrends(query, NO_SELECTION);
  assert.equal(lines.length, 5);
  assert.equal(months.at(-1)!.partial, true);
  const top = groupRows(query, NO_SELECTION).slice(0, 5);
  lines.forEach((line, i) => assert.equal(line.points.reduce<number>((s, n) => s + (n ?? 0), 0), top[i].count, line.key));
});

test('a selected place outside the top five still gets its line', () => {
  const query = q({ groupBy: 'place' }, { state: 'selangor' });
  const last = groupRows(query, NO_SELECTION).at(-1)!.key;
  assert.ok(placeTrends(query, { ...NO_SELECTION, group: last }).lines.some((line) => line.key === last));
});
