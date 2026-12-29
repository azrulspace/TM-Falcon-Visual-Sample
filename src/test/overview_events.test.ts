import test from 'node:test';
import assert from 'node:assert/strict';
import { events, type FalconEvent } from '../data/events.ts';
import { effectiveRiskKey } from '../data/eventSelectors.ts';
import { eventsInWindow, newestFirst, urgentFirst, type OverviewWindow } from '../data/overviewEvents.ts';
import { buildOverviewMarkers } from '../data/overviewMarkers.ts';
import { stagingDevices, stagingRollers } from '../data/overviewStagingFixtures.ts';
import { THREAT_IDS } from '../features/threats/config.ts';
import type { ThreatId } from '../features/threats/types.ts';

const NOW: OverviewWindow = { mode: 'Active now', range: null };
const waiting = eventsInWindow(events, NOW, THREAT_IDS);
const place = { lat: 2.9236, lng: 101.4682, coordinatesText: '' };
const event = (id: string, threatId: ThreatId, priority: string, over: Partial<FalconEvent> = {}) =>
  ({ id, threatId, priority, state: 'New', type: id, captured: '2026-12-17T10:00:00+08:00', location: place, ...over }) as FalconEvent;
const draw = (list: readonly FalconEvent[]) => buildOverviewMarkers({ events: list, devices: stagingDevices, rollers: stagingRollers });

test('Overview events: every threat is loaded, and the counts match the events page', () => {
  for (const id of THREAT_IDS) {
    const own = waiting.filter((item) => item.threatId === id).length;
    assert.ok(own > 0, id);
    assert.equal(own, events.filter((item) => item.threatId === id && item.state === 'New').length, id);
  }
});

test('Overview events: an acknowledged event leaves, and a role sees only its threats', () => {
  assert.deepEqual(eventsInWindow([event('A', 'animal', 'Low', { state: 'Acknowledged' }), event('B', 'theft', 'Low')], NOW, THREAT_IDS).map((item) => item.id), ['B']);
  assert.ok(eventsInWindow(events, NOW, ['construction']).every((item) => item.threatId === 'construction'));
  assert.deepEqual(eventsInWindow(events, NOW, []), []);
});

test('Overview events: History is empty until dates are picked, then holds every state of those days only', () => {
  const list = [event('in', 'animal', 'Low', { state: 'Acknowledged' }), event('out', 'animal', 'Low', { captured: '2026-12-01T10:00:00+08:00' })];
  assert.deepEqual(eventsInWindow(list, { mode: 'History', range: null }, THREAT_IDS), []);
  assert.deepEqual(eventsInWindow(list, { mode: 'History', range: { from: '2026-12-17', to: '2026-12-17' } }, THREAT_IDS).map((item) => item.id), ['in']);
});

test('Overview events: the list is newest first, the order for markers is most urgent first with not rated last', () => {
  const times = waiting.map((item) => new Date(item.captured).getTime());
  assert.ok(times.every((time, i) => i === 0 || time <= times[i - 1]));
  const list = [event('low', 'animal', 'Low'), event('unrated', 'theft', 'High', { aiRated: false }), event('high', 'theft', 'High'), event('newer', 'animal', 'Low', { captured: '2026-12-17T11:00:00+08:00' }), event('medium', 'construction', 'Medium')];
  assert.deepEqual(urgentFirst(list).map((item) => item.id), ['high', 'medium', 'newer', 'low', 'unrated']);
  assert.equal(newestFirst(list)[0].id, 'newer');
});

test('Overview markers: one per camera with its most urgent event, one per manual event, one per roller', () => {
  const camera = { device: 'DEV-001', location: { ...place, ...stagingDevices[0].coordinates } };
  const markers = draw([event('A', 'animal', 'Low', camera), event('B', 'theft', 'High', camera), event('M', 'animal', 'Medium')]);
  assert.equal(markers.length, stagingDevices.length + stagingRollers.length + 1);
  const own = markers.find((marker) => marker.id === 'DEV-001')!;
  assert.deepEqual([own.glyph, own.title, own.tone, own.memberIds], ['!', 'B', 'high', ['DEV-001', 'B', 'A']]);
  assert.deepEqual([markers.at(-1)!.id, markers.at(-1)!.tone], ['M', 'medium']);
  assert.equal(markers.filter((marker) => marker.glyph === 'D').length, stagingDevices.length - 1);
  assert.equal(markers.filter((marker) => marker.layer === 'assets').length, stagingRollers.length);
});

test('Overview markers: every waiting event with a place belongs to exactly one marker', () => {
  const members = draw(waiting).flatMap((marker) => marker.memberIds);
  for (const item of waiting.filter((entry) => entry.location)) assert.equal(members.filter((id) => id === item.id).length, 1, item.id);
  assert.equal(draw([event('B', 'animal', 'Low', { location: undefined })]).filter((marker) => marker.glyph === '!').length, 0);
});

test('Overview markers: an event made in this browser opens its own page, and one without a level says so', () => {
  const [marker] = buildOverviewMarkers({ events: [event('M', 'animal', 'Low', { uuid: 'u1', aiRated: false })], devices: [], rollers: [], opensPage: () => true });
  assert.deepEqual([marker.target, marker.tone], [{ route: 'u1' }, 'none']);
  assert.equal(effectiveRiskKey(event('U', 'theft', 'High', { aiRated: false })), 'none');
});

test('Every camera event stands at its camera, and every waiting one has its camera on the map', () => {
  const byId = new Map(stagingDevices.map((device) => [device.id, device.coordinates]));
  const places = new Map<string, Set<string>>();
  for (const item of events.filter((entry) => entry.device)) {
    const own = places.get(item.device!) ?? new Set<string>();
    own.add(`${item.location?.lat},${item.location?.lng}`);
    places.set(item.device!, own);
    const camera = byId.get(item.device!);
    if (item.state === 'New') assert.ok(camera, `${item.device} is not on the map`);
    if (camera) assert.deepEqual([item.location?.lat, item.location?.lng], [camera.lat, camera.lng], item.id);
  }
  for (const [device, own] of places) assert.equal(own.size, 1, device);
});
