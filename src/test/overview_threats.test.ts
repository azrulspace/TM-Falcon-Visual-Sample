import test from 'node:test';
import assert from 'node:assert/strict';
import { events, type FalconEvent } from '../data/events.ts';
import { effectiveRiskKey } from '../data/eventSelectors.ts';
import { countByThreat, eventsInWindow, groupEvents, joinRepeats, newestFirst, onlyCameraOf, project, raisedBy, SEPARATE_ZOOM, STACK_PX, placesOf, type OverviewWindow } from '../data/overviewEvents.ts';
import { buildOverviewMarkers } from '../data/overviewMarkers.ts';
import { stagingDevices, stagingRollers } from '../data/overviewStagingFixtures.ts';
import { THREAT_IDS } from '../features/threats/config.ts';
import type { ThreatId } from '../features/threats/types.ts';

const NOW: OverviewWindow = { mode: 'Waiting', range: null };
const waiting = eventsInWindow(events, NOW, THREAT_IDS)!;
const place = { lat: 2.9236, lng: 101.4682, coordinatesText: '' };
const event = (id: string, threatId: ThreatId, priority: string, over: Partial<FalconEvent> = {}) =>
  ({ id, threatId, priority, state: 'New', type: id, captured: '2026-12-17T10:00:00+08:00', location: place, ...over }) as FalconEvent;
const draw = (list: readonly FalconEvent[], zoom = 14.3) => buildOverviewMarkers({ events: list, devices: stagingDevices, rollers: stagingRollers, zoom, threatName: (id) => id });

test('Overview events: every threat is loaded, and the counts match the events page', () => {
  const counts = countByThreat(waiting);
  for (const id of THREAT_IDS) {
    assert.ok(counts[id] > 0, id);
    assert.equal(counts[id], events.filter((item) => item.threatId === id && item.state === 'New').length, id);
  }
  assert.equal(counts.animal + counts.construction + counts.theft, waiting.length);
});

test('Overview events: an acknowledged event leaves, and a role sees only its threats', () => {
  assert.deepEqual(eventsInWindow([event('A', 'animal', 'Low', { state: 'Acknowledged' }), event('B', 'theft', 'Low')], NOW, THREAT_IDS)?.map((item) => item.id), ['B']);
  assert.ok(eventsInWindow(events, NOW, ['construction'])!.every((item) => item.threatId === 'construction'));
  assert.deepEqual(eventsInWindow(events, NOW, []), []);
});

test('Overview events: the highest priority first, then the newest, not rated last', () => {
  const list = [event('low', 'animal', 'Low'), event('unrated', 'theft', 'High', { aiRated: false }), event('high', 'theft', 'High'), event('newer', 'animal', 'Low', { captured: '2026-12-17T11:00:00+08:00' }), event('medium', 'construction', 'Medium')];
  assert.deepEqual(eventsInWindow(list, NOW, THREAT_IDS)?.map((item) => item.id), ['high', 'medium', 'newer', 'low', 'unrated']);
  assert.equal(effectiveRiskKey(waiting[0]), 'high');
});

test('Overview events: History waits for dates, then holds every state of those days', () => {
  assert.equal(eventsInWindow(events, { mode: 'History', range: null }, THREAT_IDS), null);
  const list = [event('in', 'animal', 'Low', { state: 'Acknowledged' }), event('out', 'animal', 'Low', { captured: '2026-12-01T10:00:00+08:00' })];
  assert.deepEqual(eventsInWindow(list, { mode: 'History', range: { from: '2026-12-17', to: '2026-12-17' } }, THREAT_IDS)?.map((item) => item.id), ['in']);
});

test('Overview markers: joining never mixes threats and never loses an event', () => {
  for (const zoom of [11, 13, 14.5, 16, 17, 20]) {
    const groups = groupEvents(waiting, zoom);
    assert.equal(groups.reduce((sum, group) => sum + group.events.length, 0), waiting.length, `zoom ${zoom}`);
    for (const group of groups) assert.ok(group.events.every((item) => item.threatId === group.threatId));
  }
  const places = (zoom: number) => groupEvents(waiting, zoom).length;
  const distinct = new Set(waiting.map((item) => `${item.threatId} ${item.location?.lat} ${item.location?.lng}`)).size;
  assert.equal(places(SEPARATE_ZOOM), distinct, 'every place on its own when close');
  // 300 reports spread over the site join when zoomed out, each threat on its own.
  const spread = Array.from({ length: 300 }, (_, i) => event(`S${i}`, THREAT_IDS[i % 3], 'Low', { location: { ...place, lat: place.lat + ((i * 7) % 20) / 1000, lng: place.lng + ((i * 13) % 23) / 1000 } }));
  assert.ok(groupEvents(spread, 14.3).length < spread.length / 2, 'joined when zoomed out');
});

test('Overview markers: at the opening zoom no camera, roller or event is covered by another one', () => {
  const boxes = draw(waiting).map((marker) => ({ id: marker.id, x: project(marker, 14.3)[0], y: project(marker, 14.3)[1] + (marker.shift ?? 0) }));
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= 30 || Math.abs(a.y - b.y) >= 30, `${a.id} and ${b.id}`);
});

test('Overview markers: a joined marker shows its number and highest priority, and opens the list of its events', () => {
  const near = event('B', 'theft', 'High', { location: { ...place, lng: place.lng + 0.0002 } });
  const joined = draw([event('A', 'theft', 'Low'), near]).find((marker) => marker.layer === 'events')!;
  assert.deepEqual([joined.count, joined.tone, joined.mark, 'list' in joined.target], [2, 'high', 'theft', true]);
  const same = draw([event('A', 'theft', 'Low'), event('B', 'theft', 'Medium')]).find((marker) => marker.layer === 'events')!;
  assert.deepEqual([same.target, same.memberIds], [{ list: true }, ['B', 'A']], 'one place: the list too, the most urgent first');
  const own = buildOverviewMarkers({ events: [event('M', 'animal', 'Low', { uuid: 'u1' })], devices: [], rollers: [], zoom: 14, threatName: String, opensPage: () => true });
  assert.deepEqual(own[0].target, { route: 'u1' });
});

test('Overview markers: events do not depend on devices, and an event without a place is not drawn', () => {
  const list = [event('A', 'animal', 'Low', { device: 'DEV-001' }), event('B', 'animal', 'Low', { location: undefined })];
  const markers = draw(list);
  assert.equal(markers.filter((marker) => marker.layer === 'events').length, 1);
  assert.equal(markers.filter((marker) => marker.layer === 'devices').length, stagingDevices.length);
  assert.equal(markers.filter((marker) => marker.layer === 'rollers').length, stagingRollers.length);
});

test('Overview: the map opens on every place, and not at all without one', () => {
  assert.deepEqual(placesOf([event('A', 'animal', 'Low'), event('B', 'theft', 'Low', { location: { ...place, lat: 2.93 } })]), [place.lng, place.lat, place.lng, 2.93]);
  assert.equal(placesOf([event('A', 'animal', 'Low', { location: undefined })]), null);
});

test('Overview markers: a camera never leaves its place, and the events of its place stack above it', () => {
  const camera = stagingDevices[0];
  const at = THREAT_IDS.map((id) => event(id, id, 'Low', { location: { ...place, ...camera.coordinates } }));
  const three = draw(at, 17).filter((marker) => marker.layer === 'events').map((marker) => marker.shift);
  assert.deepEqual(three.sort((a, b) => b! - a!), [-STACK_PX, -2 * STACK_PX, -3 * STACK_PX]);
  for (const list of [[], at, waiting, waiting.filter((item) => item.threatId === 'theft')])
    for (const zoom of [11, 14.3, 17]) assert.ok(draw(list, zoom).filter((marker) => marker.layer === 'devices').every((marker) => marker.shift === 0));
});

test('Needs attention: the same alert of one camera is one row, and no event is lost', () => {
  const list = [event('A', 'animal', 'Low', { device: 'D1', type: 'Person' }), event('B', 'animal', 'High', { device: 'D1', type: 'Person' }), event('C', 'animal', 'Low', { device: 'D1', type: 'Person' }), event('D', 'animal', 'Low', { type: 'Person' }), event('E', 'animal', 'Low', { type: 'Person' })];
  assert.deepEqual(joinRepeats(list).map((row) => row.map((item) => item.id)), [['A', 'C'], ['B'], ['D'], ['E']]);
  const rows = joinRepeats(waiting);
  assert.equal(rows.flat().length, waiting.length);
  assert.ok(rows.length < 60, `${rows.length} rows`);
  const times = newestFirst(waiting).map((item) => new Date(item.captured).getTime());
  assert.ok(times.every((time, i) => i === 0 || time <= times[i - 1]));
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

test('Overview markers: a click on a number lists exactly that many events, and the inbox link the same ones', () => {
  for (const marker of draw(waiting).filter((item) => item.layer === 'events')) {
    assert.equal('list' in marker.target, marker.count! > 1, marker.id);
    assert.equal(marker.memberIds.length, marker.count);
  }
  const of = (device: string, threatId: ThreatId) => waiting.filter((item) => item.device === device && item.threatId === threatId);
  const animal = of('DEV-001', 'animal');
  assert.equal(onlyCameraOf(animal, waiting), 'DEV-001');
  assert.equal(onlyCameraOf(animal.slice(1), waiting), null, 'the inbox would list one more');
  const manual = waiting.filter((item) => !item.device);
  assert.equal(onlyCameraOf([...animal, ...manual], waiting), null);
  assert.deepEqual([raisedBy(animal), raisedBy(manual), raisedBy([...animal, ...manual])], ['Camera DEV-001', 'Manual reports', 'Camera DEV-001 and manual reports']);
});
