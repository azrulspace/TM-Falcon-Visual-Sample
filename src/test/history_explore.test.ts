import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  asHistory,
  baselineRows,
  blocked,
  chartRows,
  DEFAULT_EXPLORE,
  exploreFindings,
  exploreHeatmap,
  exploreHours,
  exploreParams,
  exploreRanked,
  explorerTickets,
  FIELDS,
  hoursOf,
  NO_PICK,
  parseExplore,
  pickedTickets,
  quarterCoverage,
  rateBlocked,
  resolvedChart,
  seriesOf,
  settle,
  unknownRain,
  timePickLabel,
  viewTickets,
  OTHER,
  FINDING_CFG,
  type ExploreQuery,
} from '../features/threats/history/explore/model.ts';
import { exposureHours } from '../features/threats/history/explore/aggregate.ts';
import { hourRange, parseHistory, historyParams, startLabel } from '../features/threats/history/explore/query.ts';
import { TICKET_STATES } from '../features/threats/history/places.ts';

const q = (change: Partial<ExploreQuery>): ExploreQuery => ({ ...DEFAULT_EXPLORE, ...change });
const state = TICKET_STATES[0].id;

test('every ticket has a value for every field', () => {
  for (const t of explorerTickets().slice(0, 2000)) {
    for (const f of FIELDS) assert.ok(f.keyOf(t, DEFAULT_EXPLORE), `${f.id}`);
  }
});

test('group by and compare cannot be the same field, and every block says why', () => {
  const view = q({ groupBy: 'area', compare: 'placement' });
  assert.match(blocked('area', 'compare', view)!, /Already used in Group by/);
  assert.equal(blocked('placement', 'filter', view), null, 'a compared field can still be filtered');
  assert.equal(blocked('placement', 'groupBy', q({ filters: { placement: ['Overhead'] } })), null, 'a filtered field can still be the groups');
  assert.match(blocked('month', 'compare', view)!, /Months run along the chart/);
  assert.equal(blocked('weekday', 'compare', view), null, 'seven days can be compared');
  assert.equal(blocked('block', 'compare', view), null, 'eight time blocks can be compared');
  assert.match(blocked('quarter', 'compare', DEFAULT_EXPLORE)!, /one quarter/);
  assert.equal(blocked('year', 'compare', view), null);
  assert.match(blocked('placement', 'compare', q({ filters: { placement: ['Overhead'] } }))!, /one value/);
  assert.match(blocked('action', 'groupBy', q({ measure: 'rate' }))!, /no fault rate/);
  assert.equal(blocked('rain', 'groupBy', q({ measure: 'rate' })), null);
  assert.match(blocked('month', 'filter', DEFAULT_EXPLORE)!, /period/);
  assert.match(blocked('baseline', 'compare', DEFAULT_EXPLORE)!, /Pick a place/);
  assert.equal(blocked('baseline', 'compare', q({ where: { ...DEFAULT_EXPLORE.where, state } })), null);
});

test('the rate needs monitored hours for every filter', () => {
  assert.match(rateBlocked(q({ filters: { action: ['Re-splice'] } }))!, /repair action/);
  assert.equal(rateBlocked(q({ filters: { rain: ['rainy'] } })), null);
  assert.equal(settle(q({ measure: 'rate', filters: { placement: ['Overhead'] } })).measure, 'count');
});

test('a change that no longer fits settles back to a valid view', () => {
  assert.equal(settle(q({ groupBy: 'placement', compare: 'placement' })).compare, null);
  assert.deepEqual(settle(q({ compare: 'area', years: ['2025'] })).years, []);
  assert.equal(settle(q({ groupBy: 'area', chart: 'line' })).chart, 'auto');
});

test('auto picks a line for months and bars for the rest; the switch overrides it', () => {
  assert.equal(resolvedChart(DEFAULT_EXPLORE), 'line');
  assert.equal(resolvedChart(q({ groupBy: 'area' })), 'bars');
  assert.equal(resolvedChart(q({ chart: 'bars' })), 'bars');
  assert.equal(resolvedChart(q({ groupBy: 'weekday', chart: 'line' })), 'line');
});

test('the address round trip keeps the question and the picks', () => {
  const view = q({ measure: 'restore', groupBy: 'month', compare: 'year', years: ['2025', '2026'], chart: 'bars', rainWindow: 'day', filters: { action: ['Re-splice', 'Transfer core'], rain: ['rainy'] } });
  const pick = { bar: '3', series: '2026', weekday: 2, block: 9, hour: null };
  const params = exploreParams(view, pick, historyParams(asHistory(view)));
  const { query: f } = parseHistory(params);
  assert.deepEqual(parseExplore(params, f.filters), { query: view, selection: pick });
});

test('the chart, heatmap and table add up to the same tickets', () => {
  for (const view of [q({}), q({ groupBy: 'placement', compare: 'area' }), q({ groupBy: 'delay', filters: { sa: ['Service affecting'] } })]) {
    const total = viewTickets(view).length;
    assert.equal(chartRows(view, NO_PICK).reduce((s, r) => s + r.count, 0), total, `${view.groupBy} chart`);
    assert.equal(exploreHeatmap(view, NO_PICK).total, total, `${view.groupBy} heatmap`);
    assert.equal(exploreRanked(view, NO_PICK, 'state').reduce((s, r) => s + r.count, 0), total, `${view.groupBy} table`);
  }
  for (const row of chartRows(q({ groupBy: 'area', compare: 'placement' }), NO_PICK)) assert.equal(row.series.reduce((s, x) => s + x.count, 0), row.count);
});

test('comparing years lines months up by calendar month, for the years picked', () => {
  const view = q({ compare: 'year', years: ['2026'] });
  const rows = chartRows(view, NO_PICK);
  assert.ok(rows.length <= 12);
  assert.deepEqual(seriesOf(view).map((s) => s.key), ['2026']);
  const all = chartRows(q({ compare: 'year' }), NO_PICK);
  assert.equal(all.reduce((s, r) => s + r.count, 0), viewTickets(DEFAULT_EXPLORE).length);
  assert.deepEqual(all[0].series.map((s) => s.key), ['2025', '2026']);
});

test('a baseline is the place one level up, labelled, with counts scaled to this view', () => {
  const view = q({ compare: 'baseline', where: { ...DEFAULT_EXPLORE.where, state } });
  const rows = chartRows(view, NO_PICK);
  const base = baselineRows(view, NO_PICK, rows)!;
  assert.match(base.label, /scaled to this total/);
  const here = base.rows.reduce((s, r) => s + (r.series[0].value ?? 0), 0);
  const there = base.rows.reduce((s, r) => s + (r.series[1].value ?? 0), 0);
  assert.ok(Math.abs(here - there) < 1e-6);
  assert.equal(baselineRows(q({ ...view, measure: 'restore' }), NO_PICK, rows)!.label.includes('scaled'), false);
});

test('rain splits monitored hours, and unknown weather is kept apart', () => {
  for (const rainWindow of ['hour', 'day'] as const) {
    const view = q({ groupBy: 'rain', rainWindow, measure: 'rate' });
    const wet = hoursOf(view, { wet: 'rainy' });
    const dry = hoursOf(view, { wet: 'dry' });
    const known = exposureHours(asHistory(view), { bands: ['none', 'light', 'moderate', 'heavy', 'veryHeavy'] });
    assert.ok(Math.abs(wet + dry - known) / known < 1e-9, `${rainWindow}: wet and dry hours make up the known hours`);
    const rows = chartRows(view, NO_PICK);
    assert.equal(rows.reduce((s, r) => s + r.count, 0) + unknownRain(view, NO_PICK), viewTickets(view).length);
  }
  assert.equal(unknownRain(DEFAULT_EXPLORE, NO_PICK), 0, 'no count when rain is not used');
});

test('a chart pick narrows the other views but not its own chart', () => {
  const view = q({ groupBy: 'placement' });
  const pick = { ...NO_PICK, bar: 'Underground' };
  assert.equal(chartRows(view, pick).length, chartRows(view, NO_PICK).length);
  assert.ok(pickedTickets(view, pick).length < viewTickets(view).length);
  assert.ok(exploreHeatmap(view, pick).total < exploreHeatmap(view, NO_PICK).total);
  const years = q({ compare: 'year' });
  assert.ok(pickedTickets(years, { ...NO_PICK, series: '2025' }).every((t) => t.date.startsWith('2025')));
});

test('findings say empty, too few or nothing apart, and preview what Show in charts sets', () => {
  const result = exploreFindings(DEFAULT_EXPLORE);
  assert.equal(result.state, 'found');
  for (const f of [result.top!, ...result.others]) {
    assert.ok(f.ratio >= 1.3);
    assert.notEqual(f.apply.groupBy, 'month');
    assert.ok(f.changes.some((c) => c.startsWith('Group by')));
    assert.ok(f.basis.length > 0);
  }
  assert.equal(exploreFindings(q({ from: 0, to: 0, where: { state: 'nowhere', exchange: null, cable: null, cabinet: null } })).state, 'empty');
});

test('more than five series draw as lines; a compared chart has a colour for each', () => {
  assert.equal(resolvedChart(q({ groupBy: 'quarter', compare: 'weekday' })), 'line');
  assert.equal(resolvedChart(q({ groupBy: 'quarter', compare: 'area' })), 'bars');
  const keys = seriesOf(q({ groupBy: 'placement', compare: 'block' })).map((s) => s.swatch);
  assert.equal(new Set(keys).size, 8);
});

test('quarters gather every year, compare year by year, and say when they differ in length', () => {
  const view = q({ groupBy: 'quarter' });
  const rows = chartRows(view, NO_PICK);
  assert.deepEqual(rows.map((r) => r.key), ['Q1', 'Q2', 'Q3', 'Q4']);
  assert.equal(rows.reduce((s, r) => s + r.count, 0), viewTickets(view).length);
  // The data stops in November 2026, so Q4 has fewer full months than Q1.
  const coverage = quarterCoverage(view)!;
  assert.ok(coverage.find((c) => c.quarter === 'Q4')!.months < coverage.find((c) => c.quarter === 'Q1')!.months);
  // Year by year, the quarter that is not complete has no count rather than a low one.
  const years = chartRows(q({ groupBy: 'quarter', compare: 'year' }), NO_PICK);
  assert.equal(years.find((r) => r.key === 'Q4')!.series.find((s) => s.key === '2026')!.value, null);
  assert.ok((years.find((r) => r.key === 'Q1')!.series.find((s) => s.key === '2026')!.value ?? 0) > 0);
  assert.equal(quarterCoverage(q({ groupBy: 'quarter', compare: 'year' })), null);
  // The rate of a quarter counts the monitored hours of its three months.
  const rate = chartRows(q({ groupBy: 'quarter', measure: 'rate' }), NO_PICK);
  assert.ok(rate.every((r) => r.value !== null && r.value > 0));
});

test('more values than colours: the top seven by tickets, then Other, and totals still match', () => {
  const view = q({ groupBy: 'month', compare: 'location' });
  const series = seriesOf(view);
  assert.equal(series.length, 8);
  assert.equal(series[7].key, OTHER);
  const rows = chartRows(view, NO_PICK);
  for (const r of rows) assert.equal(r.series.reduce((n, x) => n + (x.value ?? 0), 0), r.value, r.key);
  const other = pickedTickets(view, { ...NO_PICK, series: OTHER });
  const named = series.slice(0, 7).reduce((n, x) => n + pickedTickets(view, { ...NO_PICK, series: x.key }).length, 0);
  assert.equal(other.length + named, viewTickets(view).length, 'Other picks every ticket outside the named seven');
});

const all = (r: ReturnType<typeof exploreFindings>) => [r.top, ...r.others].filter((f) => f !== null);

test('finding check 1: never about the repair itself', () => {
  for (const m of ['count', 'rate', 'restore', 'repeat', 'impact'] as const) {
    for (const f of all(exploreFindings(q({ measure: m })))) assert.ok(!['Repair action', 'Delay reason', 'Service affecting', 'Mass or Manage'].includes(f.fieldLabel), f.sentence);
  }
});

test('findings cover every measure, whatever the chart shows', () => {
  for (const m of ['count', 'rate', 'restore', 'repeat', 'impact'] as const) {
    const found = all(exploreFindings(q({ measure: m })));
    assert.ok(new Set(found.map((f) => f.measure)).size > 1, `findings for ${m} span several measures`);
    assert.deepEqual(found.map((f) => f.sentence), all(exploreFindings(q({}))).map((f) => f.sentence));
  }
});

test('finding check 2: a fault count compares only values of equal time, or DPs, when the rate is off', () => {
  for (const f of all(exploreFindings(q({}))).filter((f) => f.measure === 'count')) assert.equal(f.fieldLabel, 'DP', f.sentence);
  const noRate = all(exploreFindings(q({ filters: { action: ['Re-splice', 'Pull and splice'] } })));
  assert.equal(noRate.filter((f) => f.measure === 'rate').length, 0, 'no rate finding when the rate is unavailable');
  for (const f of noRate.filter((f) => f.measure === 'count')) assert.ok(['Day of week', 'Time of day', 'DP'].includes(f.fieldLabel), f.sentence);
});

test('finding checks 3 and 4: big enough, and enough tickets on both sides', () => {
  for (const m of ['count', 'rate', 'restore', 'impact'] as const) {
    for (const f of all(exploreFindings(q({ measure: m })))) {
      assert.ok(f.ratio >= FINDING_CFG.ratio, f.sentence);
      assert.ok(f.group.value > f.other.value, 'only for the worse');
    }
  }
  assert.equal(exploreFindings(q({ from: 0, to: 0, where: { state: 'nowhere', exchange: null, cable: null, cabinet: null } })).state, 'empty');
});

test('finding check 5: held in each year, or each half; one month cannot be checked', () => {
  for (const f of all(exploreFindings(q({ measure: 'restore' })))) assert.match(f.basis, /Held in 2025 and 2026/);
  for (const f of all(exploreFindings(q({ measure: 'restore', from: 12, to: 22 })))) assert.match(f.basis, /both halves/);
  const oneMonth = exploreFindings(q({ measure: 'restore', from: 20, to: 20 }));
  assert.equal(oneMonth.top, null);
  assert.ok(oneMonth.unconfirmed > 0, 'a big difference in one month is counted as not confirmed');
});

test('finding check 6: not a field the view is narrowed to, grouped by or compared by', () => {
  const grouped = all(exploreFindings(q({ measure: 'restore', groupBy: 'location' })));
  assert.ok(grouped.every((f) => f.fieldLabel !== 'Location'));
  const rain = all(exploreFindings(q({ measure: 'rate', filters: { rain: ['rainy'] } })));
  assert.ok(rain.every((f) => f.fieldLabel !== 'Rainy or dry'));
});

test('the hour view counts every ticket once, and a day narrows it while a picked hour does not', () => {
  const all = exploreHours(DEFAULT_EXPLORE, NO_PICK);
  assert.equal(all.hours.length, 24);
  assert.equal(all.hours.reduce((sum, item) => sum + item.count, 0), viewTickets(DEFAULT_EXPLORE).length);
  assert.equal(all.parts.reduce((sum, item) => sum + item.count, 0), viewTickets(DEFAULT_EXPLORE).length, 'the four parts of the day add up too');
  const tuesday = exploreHours(DEFAULT_EXPLORE, { ...NO_PICK, weekday: 1 });
  assert.ok(tuesday.hours[9].count < all.hours[9].count);
  assert.equal(exploreHours(DEFAULT_EXPLORE, { ...NO_PICK, hour: 9 }).hours[10].count, all.hours[10].count);
  assert.equal(pickedTickets(DEFAULT_EXPLORE, { ...NO_PICK, hour: 9 }).length, all.hours[9].count, 'the list shows what the bar counts');
});

test('a time reads as its whole hour until the file gives the minute', () => {
  assert.equal(hourRange(9), '09:00 to 09:59');
  assert.equal(startLabel({ hour: 9 }), '09:00 to 09:59');
  assert.equal(startLabel({ hour: 9, minute: 3 }), '09:03');
  assert.equal(timePickLabel({ weekday: 1, block: null, hour: 9 }), 'Tue, 09:00 to 09:59');
  assert.equal(timePickLabel({ weekday: null, block: null, hour: null }), null);
});
