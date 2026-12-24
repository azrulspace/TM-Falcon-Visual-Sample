import test from 'node:test';
import assert from 'node:assert/strict';
import { eventListOrigin } from '../features/threats/eventOrigin.ts';
import { movedThreatPath } from '../features/threats/moved.ts';
import { canThreat, eventListPath, preventiveStart, threatPagePath, threatSections, threatsWith } from '../features/threats/rules.ts';
import type { ThreatId } from '../features/threats/types.ts';

const A = '/threats/animal';

test('animal has three groups, the other threats keep theirs', () => {
  const shape = (id: ThreatId) => threatSections(id).map((s) => `${s.id}:${s.pages.map((p) => p.id)}`);
  assert.deepEqual(shape('animal'), ['patterns:hotspots,history,predictive', 'events:list,live', 'protection:requests,schedule,inventory,effectiveness,design']);
  assert.deepEqual(shape('theft'), ['analysis:events,predictive', 'deterrent:methods', 'preventive:workflow']);
  assert.deepEqual(shape('construction'), ['analysis:events,predictive']);
  assert.deepEqual([preventiveStart('animal'), preventiveStart('theft')], ['requests', 'workflow']);
});

test('links name a page, not its group', () => {
  assert.equal(threatPagePath('animal', 'predictive'), '/threats/animal/patterns/predictive');
  assert.equal(threatPagePath('theft', 'predictive'), '/threats/theft/analysis/predictive');
  assert.equal(eventListPath('animal'), '/threats/animal/events/list');
  assert.equal(eventListPath('theft'), '/threats/theft/analysis/events');
});

const MOVED: Array<[string, string]> = [
  ['analysis/history?by=weekday', 'patterns/history?by=weekday'],
  ['analysis/hotspots?via=history', 'patterns/hotspots?via=history'],
  ['analysis/predictive', 'patterns/predictive'],
  ['analysis/events?risk=high', 'events/list?risk=high'],
  ['analysis/live', 'events/live'],
  ['analysis', 'patterns/hotspots'],
  ['deterrent/inventory', 'protection/inventory'],
  ['deterrent/design/roller', 'protection/design/roller'],
  ['deterrent/effectiveness/ROL-0005', 'protection/effectiveness/ROL-0005'],
  ['preventive/requests?new=1', 'protection/requests?new=1'],
  ['preventive/requests/PPR-0002', 'protection/requests/PPR-0002'],
  ['preventive/requests/PPR-0002/record', 'protection/requests/PPR-0002/record'],
  ['preventive/schedule', 'protection/schedule'],
  ['deterrent', 'protection/requests'],
  ['preventive', 'protection/requests'],
  ['analytics', 'patterns/history'],
  ['configuration', 'patterns/history'],
  ['assets', 'patterns/history'],
  ['cases', 'events/list'],
  ['devices', 'events/live'],
  ['protections', 'protection/inventory'],
  ['deterrent/installations', 'protection/inventory'],
  ['deterrent/cables', 'protection/inventory?view=cables'],
];

test('every old animal address opens its new page in one step', () => {
  for (const [from, to] of MOVED) {
    const [path, query] = from.split('?');
    const moved = movedThreatPath(`${A}/${path}`, query ? `?${query}` : '');
    assert.equal(moved, `${A}/${to}`, from);
    assert.equal(movedThreatPath(moved!.split('?')[0], ''), null, `${from} moves once`);
  }
  assert.equal(movedThreatPath('/threats/theft/analysis/events', ''), null);
  assert.equal(movedThreatPath('/threats/theft/preventive/workflow', ''), null);
});

test('back to the event list works from an address saved before the move', () => {
  const origin = eventListOrigin(`${A}/analysis/events?risk=high`);
  assert.equal(origin.to, `${A}/events/list?risk=high`);
  assert.deepEqual(origin.crumbs.map((c) => c.label), ['Animal and rodent', 'Events', 'Event list']);
});

test('an operator requests rollers for animal only, and may approve', () => {
  assert.deepEqual(threatsWith('Operator', 'preventive.request'), ['animal']);
  assert.ok(canThreat('Operator', 'animal', 'preventive.approve'));
  assert.ok(!canThreat('Operator', 'animal', 'preventive.record'));
  assert.deepEqual(threatsWith('Viewer', 'preventive.request'), []);
  assert.deepEqual(threatsWith('Field', 'preventive.request'), ['animal']);
});
