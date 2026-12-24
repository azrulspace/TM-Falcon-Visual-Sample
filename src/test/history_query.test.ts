import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_QUERY, drillFilters, NO_SELECTION, rankChoices, rankLevel, upOne, parseHistory, PERIODS, historyParams, type HistoryQuery } from '../features/threats/history/explore/query.ts';
import { bandShare, dayBand, dayRain } from '../features/threats/history/explore/weather.ts';
import { historyTickets, markRepeats, rankTickets, recordsOf, sortRecords, ticketsFor } from '../features/threats/history/explore/aggregate.ts';
import { FIRST_DATE, LAST_DATE, LAST_FULL_MONTH, LAST_MONTH, LAST_MONTH_PARTIAL, monthIndex, PARTIAL_NOTE, RANGE_LABEL } from '../features/threats/history/explore/range.ts';

const ranked = (query: HistoryQuery) => rankTickets(ticketsFor(query, NO_SELECTION), rankLevel(query), query.measure, () => 0);
const q = (change: Partial<HistoryQuery>, filters: Partial<HistoryQuery['filters']> = {}): HistoryQuery => ({ ...DEFAULT_QUERY, ...change, filters: { ...DEFAULT_QUERY.filters, ...filters } });

test('unknown address values fall back to the defaults', () => {
  const { query, selection } = parseHistory(new URLSearchParams('m=foo&g=bar&state=atlantis&hours=9-3&from=99&sw=9'));
  assert.deepEqual(query, DEFAULT_QUERY);
  assert.deepEqual(selection, NO_SELECTION);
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

test('a heatmap selection is a 3-hour block', () => {
  assert.equal(parseHistory(new URLSearchParams('sh=7')).selection.hour, 6);
  const query = q({});
  const block = ticketsFor(query, { ...NO_SELECTION, hour: 6 });
  assert.ok(block.length > 0 && block.every((t) => t.hour >= 6 && t.hour < 9));
  assert.equal(block.length, ticketsFor(query, NO_SELECTION).filter((t) => t.hour >= 6 && t.hour < 9).length);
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

test('quick periods sit inside the data and end where it ends', () => {
  for (const p of PERIODS) assert.ok(p.from >= monthIndex(FIRST_DATE) && p.to <= LAST_MONTH && p.from <= p.to, p.id);
  assert.equal(PERIODS.find((p) => p.id === 'last12')!.to, LAST_MONTH);
  assert.equal(PERIODS.find((p) => p.id === 'all')!.from, monthIndex(FIRST_DATE));
});

test('rain is matched by day only, and an old hourly link falls back to it', () => {
  const { query } = parseHistory(new URLSearchParams('w=hour&compare=rain2'));
  assert.equal('window' in query, false);
  assert.equal(historyParams(query).has('w'), false);
  for (const t of ticketsFor(query, NO_SELECTION).slice(0, 50)) assert.equal(t.rain, dayBand(t.stateId, t.date));
});

test('every feeder ticket sits on a cabinet and a DP; junctions on neither', () => {
  for (const t of historyTickets()) {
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
  assert.equal(parseHistory(new URLSearchParams('exchange=TPG&rk=state')).query.rank, null);
});

test('cable, cabinet and rank survive the address round trip; a cable of another exchange is dropped', () => {
  const t = historyTickets().find((x) => x.exchange === 'TPG' && x.cabinet && x.element?.startsWith('TPG_F'))!;
  const query = q({}, { state: t.stateId, exchange: 'TPG', cable: t.element, cabinet: t.cabinet });
  assert.deepEqual(parseHistory(historyParams(q({ rank: 'dp' }, { state: t.stateId, exchange: 'TPG' }))).query.rank, 'dp');
  assert.deepEqual(parseHistory(historyParams(query)).query, query);
  assert.equal(parseHistory(new URLSearchParams('exchange=TPG&cable=AAR_F046')).query.filters.cable, null);
});

test('drilling and going up move one level at a time', () => {
  const t = historyTickets().find((x) => x.exchange === 'TPG' && x.cabinet && x.element?.startsWith('TPG_F'))!;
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
    const rows = ranked(query);
    assert.equal(rows.reduce((s, r) => s + r.count, 0), ticketsFor(query, NO_SELECTION).length, rank);
    for (const row of rows) assert.match(row.last, /^\d{4}-\d{2}-\d{2}$/);
  }
  const dpRow = ranked(q({ rank: 'dp' })).find((r) => r.key !== 'none')!;
  assert.equal(recordsOf(q({ rank: 'dp' }), NO_SELECTION, dpRow.key).length, dpRow.count);
});

test('tickets with no place at the rank level are listed last', () => {
  const rows = ranked(q({ rank: 'dp' }, { state: 'kelantan' }));
  assert.equal(rows.findIndex((r) => r.key === 'none'), rows.length - 1);
});
