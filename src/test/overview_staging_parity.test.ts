import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allOverviewEvents,
  attentionDevices,
  getOverviewEvents,
  getOverviewMetrics,
  HEARTBEAT_THRESHOLD_MINUTES,
  stagingAssets,
  stagingAttentionEvents,
  stagingDevices,
  stagingRollers,
} from '../data/overviewStagingFixtures.ts';
import { buildOverviewMarkers } from '../data/overviewMarkers.ts';
import { findNetworkRecord, getOverviewNetwork, isNetworkCable, NETWORK_TOTALS } from '../data/overviewNetwork.ts';
import { buildStagingEvents } from '../data/events.ts';
import { MOCK_EXTRAS_ENABLED } from '../data/mockExtras.ts';
import { resolveEntityData } from '../lib/selection.ts';
import { formatId } from '../lib/utils.ts';
import { formatOverviewPopupMYT, formatOverviewRelativeMYT } from '../lib/dateTime.ts';
import { monthWeeks, pickDay, rangeLabel } from '../lib/calendar.ts';
import { OVERVIEW_Z_INDEX } from '../components/overview/overviewLayers.ts';
import { dispatchEventEvidence, getOrCreateEventEvidence, resetEventEvidenceStore } from '../stores/eventEvidenceStore.ts';

const NOW = new Date('2026-12-17T14:05:00+08:00');

test('Overview: z-index order', () => {
  const order = ['map', 'markers', 'markerHoverTooltip', 'toolbarAndLegend', 'mapControlsPanel', 'markerPopup', 'rightPanelsAndFloatingIcons', 'headerAndBars'] as const;
  order.slice(1).forEach((key, i) => assert.ok(OVERVIEW_Z_INDEX[order[i]] < OVERVIEW_Z_INDEX[key], `${order[i]} under ${key}`));
});

test('Overview: the old Kuching mock extras stay off', () => {
  assert.equal(MOCK_EXTRAS_ENABLED, false);
});

test('Overview: the summary row and badges match staging', () => {
  const metrics = getOverviewMetrics();
  assert.equal(HEARTBEAT_THRESHOLD_MINUTES, 60);
  assert.equal(metrics.eventsLabel, '30+');
  assert.equal(metrics.attentionDevicesCount, 2);
  assert.equal(metrics.bellBadgeLabel, '32+');
  assert.equal(metrics.assetsCount, 2597);
  assert.equal(metrics.cablesCount, 5542);
  assert.equal(metrics.devicesCount, 3);
  assert.equal(metrics.onlineDevicesCount, 1);
  assert.equal(metrics.totalAssetsBadgeCount, 8142);
});

test('Overview: History lists nothing until dates are picked', () => {
  assert.deepEqual(getOverviewEvents({ mode: 'History', range: null }), { list: [], total: null });
  assert.equal(getOverviewMetrics({ mode: 'History', range: null }).eventsInList, 0);
});

test('Overview: the event list holds the 30 newest events that nobody acknowledged', () => {
  assert.equal(stagingAttentionEvents.length, 30);
  assert.equal(stagingAttentionEvents[0].id, 'EVT-1147');
  for (const event of stagingAttentionEvents) {
    assert.match(event.id, /^EVT-\d{4}$/);
    assert.equal(event.clipState, 'not_requested', 'a clip is never requested by itself');
    assert.equal(event.hasLocation, true);
  }
});

test('Staging events: 490 animal events, 487 not acknowledged, 2 high, on the same days at any hour', () => {
  for (const time of ['2026-12-17T00:30:00+08:00', '2026-12-17T14:05:00+08:00', '2026-12-17T23:50:00+08:00']) {
    const animal = buildStagingEvents(new Date(time)).filter((event) => event.threatId === 'animal');
    assert.equal(animal.length, 490, time);
    assert.equal(animal.filter((event) => event.state === 'New').length, 487, time);
    assert.equal(animal.filter((event) => event.priority === 'High').length, 2, time);
    assert.equal(new Set(animal.map((event) => event.id)).size, 490, time);
  }
});

test('Overview: three devices, one online, two needing attention', () => {
  assert.deepEqual(stagingDevices.map((device) => [device.id, device.connectivity]), [['DEV-001', 'Online'], ['GS6306385', 'Offline'], ['GS6306423', 'Offline']]);
  assert.deepEqual(attentionDevices.map((device) => device.id), ['GS6306385', 'GS6306423']);
});

test('Overview network: totals, unique ids and codes shown as they are', () => {
  const network = getOverviewNetwork();
  const count = (items: ReadonlyArray<{ kind: string }>, kind: string) => items.filter((item) => item.kind === kind).length;
  for (const kind of ['rt', 'fdc', 'fdp'] as const) assert.equal(count(network.assets, kind), NETWORK_TOTALS[kind], kind);
  for (const kind of ['fcbl', 'fdcbl', 'jnt'] as const) assert.equal(count(network.cables, kind), NETWORK_TOTALS[kind], kind);
  const ids = [...network.assets, ...network.cables].map((record) => record.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(stagingAssets.length, NETWORK_TOTALS.rt + NETWORK_TOTALS.fdc);
  assert.equal(formatId('TPG_F999-0033'), 'TPG_F999-0033');
  const cable = findNetworkRecord(network.cables[0].id);
  assert.ok(cable && isNetworkCable(cable) && cable.path.length >= 2);
});

test('Overview markers: one per camera with its latest event, one per manual event, one per roller', () => {
  const events = allOverviewEvents.filter((event) => event.deviceId === 'DEV-001').slice(0, 3);
  const markers = buildOverviewMarkers({ events, devices: stagingDevices, rollers: stagingRollers });
  assert.equal(markers.length, stagingDevices.length + stagingRollers.length);
  const camera = markers.find((marker) => marker.id === 'DEV-001')!;
  assert.deepEqual([camera.glyph, camera.title, camera.memberIds.length], ['!', events[0].id, 4]);
  assert.deepEqual(markers.filter((marker) => marker.glyph === 'D').map((marker) => marker.tone), ['offline', 'offline']);
  const manual = buildOverviewMarkers({ events: [], devices: [], rollers: [], manual: [{ id: 'EVT-2000', routeId: 'u1', title: 'Test', priority: 'High', lat: 2.9, lng: 101.4 }] });
  assert.deepEqual([manual[0].tone, manual[0].target], ['high', { route: 'u1' }]);
});

test('Calendar: a month starts on Sunday, and the second day closes the range in either direction', () => {
  const weeks = monthWeeks({ year: 2026, month: new Date(2026, 11, 1).getMonth() });
  assert.ok(weeks.every((week) => week.length === 7));
  const first = pickDay(null, '2026-12-10');
  const range = pickDay(first, '2026-12-04');
  assert.deepEqual([range.from, range.to], ['2026-12-04', '2026-12-10']);
  assert.ok(rangeLabel({ from: '2026-12-04', to: '2026-12-10' }).includes('2026'));
});

test('Overview: one evidence store per event, and no clip is requested by itself', () => {
  resetEventEvidenceStore();
  assert.equal(getOrCreateEventEvidence('EVT-1147').status, 'not_requested');
  dispatchEventEvidence('EVT-1147', { type: 'REQUEST_CLIP', payload: { hasPermission: true, deviceIsOnline: true, requestedBy: 'Operator', requestedAt: NOW.toISOString() } });
  assert.equal(getOrCreateEventEvidence('EVT-1147').status, 'requested');
  resetEventEvidenceStore();
});

test('Overview: absolute and relative times in Malaysia time', () => {
  assert.equal(formatOverviewPopupMYT('2026-11-25T14:49:00+08:00'), 'Nov 25, 2026, 2:49 PM MYT');
  const now = new Date('2026-11-25T15:15:00+08:00');
  assert.equal(formatOverviewRelativeMYT(new Date('2026-11-25T14:31:00+08:00'), now), '44 min ago');
  assert.equal(formatOverviewRelativeMYT(new Date('2026-11-25T12:00:00+08:00'), now), '3 h ago');
  assert.equal(formatOverviewRelativeMYT(new Date('2026-11-23T17:00:00+08:00'), now), '23 Nov');
});

test('Overview: events, devices, assets and cables resolve by id', () => {
  assert.equal(resolveEntityData('event', 'EVT-1147').coordinates?.lat, 2.923637);
  assert.equal(resolveEntityData('device', 'GS6306423').hasLocation, true);
  const cabinet = resolveEntityData('asset', 'TPG_C030');
  assert.deepEqual([cabinet.id, cabinet.hasLocation], ['TPG_C030', true]);
});
