import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocked, chartRows, DEFAULT_EXPLORE, exploreFindings, exploreHeatmap, exploreParams, exploreRanked, explorerTickets, FIELDS, NO_PICK, parseExplore, pickedTickets, settle, viewTickets, asHistory, type ExploreQuery } from '../features/threats/history/explore/model.ts';
import { parseWorkspace, workspaceParams } from '../features/threats/history/workspace/query.ts';

const q = (change: Partial<ExploreQuery>): ExploreQuery => ({ ...DEFAULT_EXPLORE, ...change });

test('every ticket has a value for every field', () => {
  for (const t of explorerTickets().slice(0, 2000)) {
    for (const f of FIELDS) assert.ok(f.keyOf(t, DEFAULT_EXPLORE), `${f.id}`);
  }
});

test('a field used one way is not offered the others, and says why', () => {
  const view = q({ showBy: 'area', compare: 'placement' });
  assert.match(blocked('placement', 'showBy', view)!, /Already compared/);
  assert.match(blocked('area', 'compare', view)!, /columns/);
  assert.match(blocked('placement', 'filter', view)!, /Already compared/);
  assert.match(blocked('contractor', 'compare', view)!, /too many/);
  assert.match(blocked('placement', 'compare', q({ filters: { placement: ['Overhead'] } }))!, /one value/);
  assert.match(blocked('action', 'showBy', q({ measure: 'rate' }))!, /no rate/);
  assert.equal(blocked('rain', 'showBy', q({ measure: 'rate' })), null);
  assert.match(blocked('month', 'filter', DEFAULT_EXPLORE)!, /period/);
});

test('a change that uses a field twice settles back to a valid view', () => {
  assert.equal(settle(q({ showBy: 'placement', compare: 'placement' })).compare, null);
  assert.equal(settle(q({ showBy: 'placement', filters: { placement: ['Overhead'] } })).showBy, 'month');
});

test('the address round trip keeps the view and the picks', () => {
  const view = q({ measure: 'restore', showBy: 'area', compare: 'placement', filters: { contractor: ['Contractor 04', 'Contractor 07'] } });
  const pick = { bar: 'Rural', weekday: 2, block: 9 };
  const params = exploreParams(view, pick, workspaceParams(asHistory(view)));
  const { query: f } = parseWorkspace(params);
  assert.deepEqual(parseExplore(params, f.filters), { query: view, selection: pick });
});

test('the chart, heatmap and table add up to the same tickets', () => {
  for (const view of [q({}), q({ showBy: 'placement', compare: 'area' }), q({ showBy: 'contractor', filters: { sa: ['Service affecting'] } })]) {
    const total = viewTickets(view).length;
    assert.equal(chartRows(view, NO_PICK).reduce((s, r) => s + r.count, 0), total, `${view.showBy} chart`);
    assert.equal(exploreHeatmap(view, NO_PICK).total, total, `${view.showBy} heatmap`);
    assert.equal(exploreRanked(view, NO_PICK, 'state').reduce((s, r) => s + r.count, 0), total, `${view.showBy} table`);
  }
  // Compared series add up to their column.
  for (const row of chartRows(q({ showBy: 'area', compare: 'placement' }), NO_PICK)) assert.equal(row.series.reduce((s, x) => s + x.count, 0), row.count);
});

test('a chart pick narrows the other views but not its own chart', () => {
  const view = q({ showBy: 'placement' });
  const pick = { ...NO_PICK, bar: 'Underground' };
  assert.equal(chartRows(view, pick).length, chartRows(view, NO_PICK).length);
  assert.ok(pickedTickets(view, pick).length < viewTickets(view).length);
  assert.ok(exploreHeatmap(view, pick).total < exploreHeatmap(view, NO_PICK).total);
});

test('findings come with the view that shows them', () => {
  const found = exploreFindings(DEFAULT_EXPLORE);
  assert.ok(found.length > 0);
  for (const f of found) {
    assert.ok(f.ratio >= 1.3);
    assert.notEqual(f.apply.showBy, 'month');
    assert.ok(f.apply.measure === 'restore' || f.apply.measure === 'repeat');
  }
});
