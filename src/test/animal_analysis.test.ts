import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStagingEvents } from '../data/events.ts';
import { parseTicketFilter, ticketFilterParams, ticketSummary } from '../features/threats/history/summary.ts';
import { animalTickets } from '../features/threats/history/tickets.ts';
import { FAULT_TICKETS, TICKET_CABINETS, TICKET_FEEDERS } from '../features/threats/hotspots/faultTickets.ts';
import { boundsOf, cabinetArea, hotspotShapes, zoneKey } from '../features/threats/hotspots/geometry.ts';
import { hotspotMarkers } from '../features/threats/hotspots/markers.ts';
import { dayTone, gapText, zoneTables, type HotspotLevel, type ZoneTable } from '../features/threats/hotspots/zones.ts';

const eventsAt = (time: string) => buildStagingEvents(new Date(time)).filter((event) => event.threatId === 'animal');
const events = eventsAt('2026-12-17T14:05:00+08:00');
const rowsOf = (table: ZoneTable) => [...table.rows, table.unassigned].map((row) => [row.label, row.days, row.events, row.high, row.medium, row.low, row.repeats, gapText(row.gap), row.last].join(' '));

const STREETS = ['Jalan Manggis 10 486 0 11 475 9 1 d 2026-12-17', 'Jalan Koko 3 3 1 1 1 2 8 d 2026-12-15', 'Unassigned 1 1 1 0 0 0 — 2026-12-08'];

test('hotspots: the three event tables match staging', () => {
  const tables = zoneTables(events);
  assert.deepEqual(rowsOf(tables.streets), STREETS);
  assert.deepEqual(rowsOf(tables.areas), [
    'TPG_C016 10 485 0 10 475 9 1 d 2026-12-17',
    'TPG_C030 3 4 1 2 1 2 8 d 2026-12-15',
    'TPG_C001 1 1 1 0 0 0 — 2026-12-08',
    'Unassigned 0 0 0 0 0 0 — ',
  ]);
  assert.deepEqual(rowsOf(tables.boxes), [
    'TPG_C016_DP0095 10 485 0 10 475 9 1 d 2026-12-17',
    'TPG_C030_DP0005 3 3 1 1 1 2 8 d 2026-12-15',
    'TPG_C030_DP0041 1 1 0 1 0 0 — 2026-12-15',
    'TPG_C001_DP17 1 1 1 0 0 0 — 2026-12-08',
    'Unassigned 0 0 0 0 0 0 — ',
  ]);
  assert.deepEqual([tables.streets.assigned, tables.areas.assigned, tables.boxes.assigned], [489, 490, 490]);
});

test('hotspots: event days do not depend on the hour the page loads', () => {
  for (const time of ['2026-12-17T00:30:00+08:00', '2026-12-17T09:00:00+08:00', '2026-12-17T23:50:00+08:00']) assert.deepEqual(rowsOf(zoneTables(eventsAt(time)).streets).slice(1), STREETS.slice(1), time);
});

test('hotspots: the fault ticket tables add up to the 28 tickets', () => {
  for (const table of [TICKET_CABINETS, TICKET_FEEDERS]) {
    const rows = [...table.rows, table.unassigned];
    assert.equal(rows.reduce((sum, row) => sum + row.tickets, 0), FAULT_TICKETS);
    assert.equal(rows.reduce((sum, row) => sum + row.services, 0), 1883);
    assert.equal(rows.reduce((sum, row) => sum + row.overDay, 0), 2);
  }
});

test('hotspots: every zone of every level is on the map, and the chosen one is drawn last', () => {
  const tables = zoneTables(events);
  const levels = new Set<HotspotLevel>(['streets', 'areas', 'boxes', 'ticketCabinets', 'ticketFeeders']);
  const chosen = zoneKey('areas', 'TPG_C030');
  const shapes = hotspotShapes(levels, tables, chosen);
  const rows: Array<[HotspotLevel, ReadonlyArray<{ id: string }>]> = [['streets', tables.streets.rows], ['areas', tables.areas.rows], ['boxes', tables.boxes.rows], ['ticketCabinets', TICKET_CABINETS.rows], ['ticketFeeders', TICKET_FEEDERS.rows]];
  for (const [level, own] of rows) for (const row of own) assert.ok(boundsOf(shapes, zoneKey(level, row.id)), `${level} ${row.id}`);
  assert.equal(shapes.features.at(-1)?.properties.key, chosen);
  assert.equal(hotspotShapes(new Set(), tables, null).features.length, 0);
  assert.equal(boundsOf(shapes, 'areas:none'), null);
  const area = cabinetArea('TPG_C030');
  assert.ok(area.fill.length > 0 && area.outline.length > 0);
});

test('hotspots: one marker per camera and per manual event, the most serious on top', () => {
  const markers = hotspotMarkers(events);
  assert.equal(markers.reduce((sum, marker) => sum + marker.memberIds.length, 0), events.length);
  assert.equal(markers.at(-1)?.tone, 'high');
  assert.deepEqual([dayTone(10, 10), dayTone(3, 10), dayTone(1, 10), dayTone(1, 1)], ['most', 'several', 'one', 'one']);
});

test('history: the national figures match staging and the tickets never change between loads', () => {
  assert.equal(animalTickets().length, 10_103);
  const all = ticketSummary({ state: null, exchange: null, year: 'both' });
  assert.equal(all.tickets, 10_103);
  assert.equal(all.places.reduce((sum, row) => sum + row.tickets, 0), all.tickets);
  const tpg = ticketSummary({ state: 'selangor', exchange: 'TPG', year: 'both' });
  assert.deepEqual([tpg.tickets, tpg.servicesCut, tpg.few], [28, 1883, true]);
});

test('history: the filter keeps its state, exchange and year in the URL', () => {
  const filter = { state: 'selangor', exchange: 'TPG', year: '2026' as const };
  assert.deepEqual(parseTicketFilter(ticketFilterParams(filter)), filter);
  assert.deepEqual(parseTicketFilter(new URLSearchParams('state=nowhere&year=1999')), { state: null, exchange: null, year: 'both' });
});
