import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_QUERY, drillFilters, NO_SELECTION, rankChoices, rankLevel, upOne, parseWorkspace, PERIODS, PRESETS, rateUnavailable, viewUnavailable, workspaceParams, type HistoryQuery } from '../features/threats/history/workspace/query.ts';
import { DATA_SOURCES, SOURCE_MISSING } from '../features/threats/history/workspace/sources.ts';
import { bandShare, dayBand, dayRain } from '../features/threats/history/workspace/weather.ts';
import { groupRows, heatmap, workspaceTickets, markRepeats, sharedMonths, placeTrends, rankedRows, recordsOf, sortRecords, ticketsFor, totalOf } from '../features/threats/history/workspace/aggregate.ts';
import { FIRST_DATE, LAST_DATE, LAST_FULL_MONTH, LAST_MONTH, LAST_MONTH_PARTIAL, monthIndex, PARTIAL_NOTE, RANGE_LABEL } from '../features/threats/history/workspace/range.ts';
import { findPatterns, RAIN_CAVEAT } from '../features/threats/history/workspace/patterns.ts';

const q = (change: Partial<HistoryQuery>, filters: Partial<HistoryQuery['filters']> = {}): HistoryQuery => ({ ...DEFAULT_QUERY, ...change, filters: { ...DEFAULT_QUERY.filters, ...filters } });

test('every preset survives the address round trip', () => {
  for (const preset of PRESETS) {
    const selection = { group: '3', weekday: 2, hour: 6 };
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
  assert.match(rateUnavailable(q({ measure: 'rate', groupBy: 'place' }, { state: 'selangor', exchange: 'TPG' }))!, /by cable/);
  assert.match(rateUnavailable(q({ measure: 'rate', groupBy: 'month' }, { state: 'selangor', exchange: 'TPG', cable: 'TPG_F010' }))!, /inside a cable/);
  assert.equal(rateUnavailable(q({ measure: 'rate', groupBy: 'month' })), null);
});

test('sample rain is stable, seasonal and mostly known', () => {
  assert.equal(dayRain('kelantan', '2025-12-03'), dayRain('kelantan', '2025-12-03'));
  const share = bandShare('selangor');
  assert.ok(Math.abs(Object.values(share).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(share.unknown > 0.01 && share.unknown < 0.06, `unknown ${share.unknown}`);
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
      assert.equal(heatmap(query, NO_SELECTION).cells.flat().reduce((s, n) => s + n, 0), total, `${groupBy} heatmap`);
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
  assert.equal(heat.colTotals.length, 8);
  assert.equal(heat.total, total);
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

test('a heatmap selection is a 3-hour block', () => {
  assert.equal(parseWorkspace(new URLSearchParams('sh=7')).selection.hour, 6);
  const query = q({});
  const block = ticketsFor(query, { ...NO_SELECTION, hour: 6 });
  assert.ok(block.length > 0 && block.every((t) => t.hour >= 6 && t.hour < 9));
  assert.equal(block.length, ticketsFor(query, NO_SELECTION).filter((t) => t.hour >= 6 && t.hour < 9).length);
  // The rate keeps its own hour inside the block: grouped by hour, 07:00 is one hour, not three.
  const byHour = groupRows(q({ measure: 'rate', groupBy: 'hour' }), { ...NO_SELECTION, hour: 6 });
  assert.ok(byHour[7].value !== null && byHour[7].value > 0);
});

test('the date range comes from the tickets', () => {
  const dates = ticketsFor(DEFAULT_QUERY, NO_SELECTION).map((t) => t.date).sort();
  assert.equal(FIRST_DATE, dates[0]);
  assert.equal(LAST_DATE, dates.at(-1));
  assert.equal(LAST_MONTH, monthIndex(LAST_DATE));
  // Today's data stops on 11 November 2026, part way through the month.
  assert.equal(RANGE_LABEL, 'January 2025 to 11 November 2026');
  assert.equal(LAST_MONTH_PARTIAL, true);
  assert.equal(LAST_FULL_MONTH, LAST_MONTH - 1);
  assert.equal(PARTIAL_NOTE, 'Nov 2026 runs to the 11th');
});

test('ticket records sort by any column, empty values last', () => {
  const records = recordsOf(q({ groupBy: 'place' }), NO_SELECTION, 'selangor');
  const restore = sortRecords(records, 'restore', 'desc').map((t) => t.restoreHours);
  assert.deepEqual(restore, [...restore].sort((a, b) => b - a));
  const cabinets = sortRecords(records, 'cabinet', 'asc').map((t) => t.cabinet);
  const firstEmpty = cabinets.indexOf(null);
  assert.ok(firstEmpty > 0 && cabinets.slice(firstEmpty).every((c) => c === null));
  assert.equal(sortRecords(records, 'alarm', 'desc')[0].date, records[0].date);
  assert.equal(sortRecords(records, 'services', 'asc').length, records.length);
});

test('a missing source turns off what needs it, with the reason', () => {
  const noCoverage = { ...DATA_SOURCES, coverage: 'missing' as const };
  const noWeather = { ...DATA_SOURCES, weather: 'missing' as const };
  assert.equal(rateUnavailable(q({ measure: 'rate' }), noCoverage), SOURCE_MISSING.coverage);
  assert.equal(viewUnavailable(q({ groupBy: 'rain' }), noWeather), SOURCE_MISSING.weather);
  assert.equal(viewUnavailable(q({}, { rain: ['heavy'] }), noWeather), SOURCE_MISSING.weather);
  assert.equal(viewUnavailable(q({ groupBy: 'month' }), noWeather), null);
  // The rain finding needs both: with either missing it is never proposed.
  const rainView = q({ measure: 'rate', groupBy: 'rain' });
  const ids = (sources = DATA_SOURCES) => { const r = findPatterns(rainView, NO_SELECTION, sources); return [r.top, ...r.others].filter(Boolean).map((p) => p!.id); };
  assert.ok(ids().some((id) => id.startsWith('rain')));
  assert.ok(!ids(noWeather).some((id) => id.startsWith('rain')));
  assert.ok(!ids(noCoverage).some((id) => id.startsWith('rain')));
});

test('finding sentences come from the data, not fixed text', () => {
  // Whether a peak passes the threshold depends on the data, so look for one in any state.
  const peak = ['sabah', 'selangor', 'sarawak', 'pahang', 'perak', 'kelantan', 'kedah', 'johor']
    .map((state) => findPatterns(q({ groupBy: 'hour' }, { state }), NO_SELECTION))
    .flatMap((r) => [r.top, ...r.others])
    .find((p) => p?.id === 'peak');
  assert.ok(peak, 'a peak in some state');
  assert.match(peak!.sentence, /^\d{2}:00–\d{2}:00 holds \d+% of these tickets/);
  assert.ok(!peak!.sentence.includes('24:00'));
});

test('the year heatmap counts one year on the months both years have', () => {
  const query = PRESETS.find((p) => p.id === 'year')!.query;
  const months = sharedMonths(query);
  // The last month is partial, so it is never shared; every shared month is in the period in both years.
  assert.ok(months.length > 0);
  if (LAST_MONTH_PARTIAL) assert.ok(!months.includes(LAST_MONTH % 12));
  const [older, newer] = groupRows(query, NO_SELECTION)[0].series.map((s) => s.key);
  const sum = (year: string) => groupRows(query, NO_SELECTION).filter((r) => months.includes(Number(r.key))).reduce((n, r) => n + r.series.find((s) => s.key === year)!.count, 0);
  assert.equal(heatmap(query, NO_SELECTION, older).total, sum(older));
  assert.equal(heatmap(query, NO_SELECTION, newer).total, sum(newer));
  assert.equal(heatmap(query, NO_SELECTION).months, null);
});

test('quick periods sit inside the data and end where it ends', () => {
  for (const p of PERIODS) assert.ok(p.from >= monthIndex(FIRST_DATE) && p.to <= LAST_MONTH && p.from <= p.to, p.id);
  assert.equal(PERIODS.find((p) => p.id === 'last12')!.to, LAST_MONTH);
  assert.equal(PERIODS.find((p) => p.id === 'all')!.from, monthIndex(FIRST_DATE));
});

test('the two year heatmaps share one shade scale', () => {
  const query = PRESETS.find((p) => p.id === 'year')!.query;
  const [older, newer] = groupRows(query, NO_SELECTION)[0].series.map((s) => s.key);
  const a = heatmap(query, NO_SELECTION, older);
  const b = heatmap(query, NO_SELECTION, newer);
  const busiest = Math.max(...a.cells.flat(), ...b.cells.flat());
  assert.equal(a.scaleMax, busiest);
  assert.equal(b.scaleMax, busiest);
  assert.equal(heatmap(query, NO_SELECTION).scaleMax, null);
});

test('rain is matched by day only, and an old hourly link falls back to it', () => {
  const { query } = parseWorkspace(new URLSearchParams('w=hour&compare=rain2'));
  assert.equal('window' in query, false);
  assert.equal(workspaceParams(query).has('w'), false);
  for (const t of ticketsFor(query, NO_SELECTION).slice(0, 50)) assert.equal(t.rain, dayBand(t.stateId, t.date));
});

test('every feeder ticket sits on a cabinet and a DP; junctions on neither', () => {
  for (const t of workspaceTickets()) {
    if (t.element && /_F\d+$/.test(t.element)) {
      assert.ok(t.cabinet, `${t.element} has a cabinet`);
      assert.equal(t.dp?.startsWith(`${t.cabinet}_DP`), true, `${t.dp} under ${t.cabinet}`);
      assert.match(t.dp!, /_DP\d{4}$/);
    } else if (t.element && /_J$/.test(t.element)) {
      assert.equal(t.cabinet, null);
      assert.equal(t.dp, null);
    } else {
      assert.equal(t.dp === null, t.cabinet === null, 'a DP only under a cabinet');
    }
  }
});

test('the rank level follows where, and only goes down', () => {
  assert.deepEqual(rankChoices({ ...DEFAULT_QUERY.filters }), ['state', 'exchange', 'cable', 'cabinet', 'dp']);
  assert.deepEqual(rankChoices({ ...DEFAULT_QUERY.filters, state: 'selangor', exchange: 'TPG' }), ['cable', 'cabinet', 'dp']);
  assert.equal(rankLevel(q({}, { state: 'selangor' })), 'exchange');
  assert.equal(rankLevel(q({ rank: 'dp' }, { state: 'selangor' })), 'dp');
  // A rank at or above where (an old or edited link) is dropped.
  assert.equal(parseWorkspace(new URLSearchParams('exchange=TPG&rk=state')).query.rank, null);
});

test('cable, cabinet and rank survive the address round trip; a cable of another exchange is dropped', () => {
  const t = workspaceTickets().find((x) => x.exchange === 'TPG' && x.cabinet && x.element?.startsWith('TPG_F'))!;
  const query = q({}, { state: t.stateId, exchange: 'TPG', cable: t.element, cabinet: t.cabinet });
  assert.deepEqual(parseWorkspace(workspaceParams(q({ rank: 'dp' }, { state: t.stateId, exchange: 'TPG' }))).query.rank, 'dp');
  assert.deepEqual(parseWorkspace(workspaceParams(query)).query, query);
  assert.equal(parseWorkspace(new URLSearchParams('exchange=TPG&cable=AAR_F046')).query.filters.cable, null);
});

test('drilling and going up move one level at a time', () => {
  const t = workspaceTickets().find((x) => x.exchange === 'TPG' && x.cabinet && x.element?.startsWith('TPG_F'))!;
  const atCable = drillFilters({ ...DEFAULT_QUERY.filters, state: t.stateId, exchange: 'TPG' }, 'cable', t.element!);
  assert.equal(atCable.cable, t.element);
  const atCabinet = drillFilters(atCable, 'cabinet', t.cabinet!);
  assert.equal(atCabinet.cabinet, t.cabinet);
  assert.equal(upOne(atCabinet).cabinet, null);
  assert.equal(upOne(atCabinet).cable, t.element);
  // A DP ranked across Malaysia opens with its exchange and state set.
  const fromTop = drillFilters(DEFAULT_QUERY.filters, 'cabinet', t.cabinet!);
  assert.equal(fromTop.exchange, 'TPG');
  assert.equal(fromTop.state, t.stateId);
});

test('the table adds up at every rank level, and rows carry their last ticket', () => {
  for (const rank of ['exchange', 'cable', 'cabinet', 'dp'] as const) {
    const query = q({ rank }, { state: 'selangor' });
    const rows = rankedRows(query, NO_SELECTION);
    assert.equal(rows.reduce((s, r) => s + r.count, 0), ticketsFor(query, NO_SELECTION).length, rank);
    for (const row of rows) assert.match(row.last, /^\d{4}-\d{2}-\d{2}$/);
  }
  const dpRow = rankedRows(q({ rank: 'dp' }), NO_SELECTION).find((r) => r.key !== 'none')!;
  assert.equal(recordsOf(q({ rank: 'dp' }), NO_SELECTION, dpRow.key).length, dpRow.count);
});

test('tickets with no place at the rank level are listed last', () => {
  const rows = rankedRows(q({ rank: 'dp' }, { state: 'kelantan' }), NO_SELECTION);
  assert.equal(rows.findIndex((r) => r.key === 'none'), rows.length - 1);
});
