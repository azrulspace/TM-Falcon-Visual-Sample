import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildEvents } from '../data/events.ts';
import { buildDeterrentSeed } from '../features/deterrent/seed.ts';
import { createLocalDeterrentApi, DeterrentError, readOnlyDeterrentApi } from '../features/deterrent/localAdapter.ts';
import { crossingSummary, latestInspection, protectedCables, rollerRows, validateInspection, validateObservation } from '../features/deterrent/rules.ts';
import { actionHistory, installationSchedule } from '../features/preventive/history.ts';
import { buildPreventiveSeed } from '../features/preventive/seed.ts';
import { activityPattern, behaviourOf, behaviourSummary, hotspots, interactionOf, nearestCable } from '../features/threats/animalAnalysis.ts';
import { eventsOfThreat } from '../features/threats/analytics.ts';
import { canThreat } from '../features/threats/rules.ts';

const NOW = new Date('2026-12-08T10:00:00+08:00');
const animal = eventsOfThreat(buildEvents('demo', NOW).events, 'animal');

test('behaviour and cable interaction are read from the activity', () => {
  assert.equal(behaviourOf({ type: 'Monkey on the power cable' }), 'On the cable');
  assert.equal(interactionOf({ type: 'Monkey climbing the pole' }), 'Approached the cable');
  assert.equal(interactionOf({ type: 'Monkeys on the ground near the pole' }), 'No contact');
  assert.equal(behaviourOf({ type: 'Motion detection' }), 'Not classified');
});

test('every animal event lands in one behaviour, group and interaction bucket', () => {
  const data = behaviourSummary(animal);
  for (const rows of [data.behaviours, data.species, data.groups, data.interactions]) {
    assert.equal(rows.reduce((sum, row) => sum + row.count, 0), animal.length);
  }
  assert.ok(data.largestGroup! >= 2);
});

test('peak hour uses MYT', () => {
  const pattern = activityPattern([{ captured: '2026-12-07T23:30:00Z' }, { captured: '2026-12-08T07:10:00+08:00' }]);
  assert.equal(pattern.peakHour, 7);
  assert.equal(pattern.peakCount, 2);
});

test('hotspots keep every located event and sort by size', () => {
  const spots = hotspots(animal);
  assert.equal(spots.reduce((sum, spot) => sum + spot.total, 0), animal.length);
  assert.ok(spots.length >= 2 && spots[0].total >= spots[1].total);
  const near = nearestCable({ lat: 0, lng: 0.001 }, [
    { code: 'far', points: [[0, 1], [1, 1]] },
    { code: 'near', points: [[0, 0.0005], [0.002, 0.0005]] },
  ]);
  assert.equal(near?.code, 'near');
});

test('roller records: latest condition, crossing share and role checks', async () => {
  const seed = buildDeterrentSeed(NOW);
  assert.equal(latestInspection(seed.inspections, 'REQ-0004')?.condition, 'Needs maintenance');
  assert.deepEqual(crossingSummary([{ result: 'successful' }, { result: 'unsuccessful' }, { result: 'unsuccessful' }, { result: 'unsuccessful' }]), { total: 4, successful: 1, unsuccessful: 3, stoppedShare: 75 });
  assert.equal(crossingSummary([]).stoppedShare, null);
  const input = { rollerKey: 'REQ-0004', result: 'unsuccessful' as const, observedAt: '2026-12-08', animals: 2, sourceEventId: null, note: '' };
  assert.ok(validateObservation({ ...input, observedAt: '2026-12-09' }, '2026-12-08').observedAt);
  assert.ok(validateObservation({ ...input, animals: 0 }, '2026-12-08').animals);
  const api = createLocalDeterrentApi({ seed: () => buildDeterrentSeed(NOW), now: () => NOW });
  await assert.rejects(api.recordObservation(input), DeterrentError);
  api.setActor('Field', 'Field (sample)');
  const saved = await api.recordObservation(input);
  assert.equal(api.getSnapshot().observations[0].id, saved.id);
  await assert.rejects(readOnlyDeterrentApi.recordObservation(input), /Not available yet/);
  assert.ok(!canThreat('Viewer', 'animal', 'deterrent.observe'));
});

test('an inspection sets Good or Needs maintenance and always has a remark', () => {
  const base = { rollerKey: 'REQ-0004', condition: 'Needs maintenance' as const, inspectedAt: '2026-12-08', note: 'Two rollers are loose.' };
  assert.deepEqual(validateInspection(base, '2026-12-08'), {});
  assert.ok(validateInspection({ ...base, note: '   ' }, '2026-12-08').note);
  assert.ok(validateInspection({ ...base, inspectedAt: '2026-12-09' }, '2026-12-08').inspectedAt);
});

test('protected cables keep the register rollers that Asset Maps draws', () => {
  const cable = { id: 'c1', code: 'BRA_C001A_FD6', spanLabel: 'FD6' } as never;
  const protection = { id: 'p1', code: 'ROL-0002', cableId: 'c1', siteId: 's', spanLabel: 'FD6', lengthM: 1, installedAt: '2026-11-19', deleted: false } as never;
  const request = { id: 'REQ-0004', threatId: 'animal', siteId: 's', cableCode: 'TPG_C001A_FD1', record: { protectionId: null, lengthM: 6, installedAt: '2026-12-01' } } as never;
  const rows = rollerRows([protection], [cable], [request]);
  assert.equal(rows.length, 2);
  const mapped = protectedCables(rows.filter((row) => row.protectionId), []);
  assert.deepEqual(mapped.map((row) => [row.cableCode, row.protectionIds]), [['BRA_C001A_FD6', ['p1']]]);
});

test('schedule and action history come from the requests and work items', () => {
  const doc = buildPreventiveSeed(NOW, { animal: animal.map((event) => event.id), theft: [] });
  const requests = doc.requests.filter((item) => item.threatId === 'animal');
  const schedule = installationSchedule(requests);
  assert.deepEqual([schedule.waiting.length, schedule.scheduled.length], [1, 1]);
  const history = actionHistory(requests, doc.workflow);
  assert.equal(history.length, [...requests, ...doc.workflow].reduce((sum, item) => sum + item.history.length, 0));
  assert.ok(history.every((entry, index) => index === 0 || history[index - 1].at >= entry.at));
  assert.equal(new Set(history.map((entry) => entry.key)).size, history.length);
});

test('roller and animal analysis UI follows the style contract', () => {
  const tabs = ['AnalyticsTab', 'BehaviourTab', 'HotspotsTab', 'HotspotPopup', 'charts', 'ObservedChip', 'InstallationRecordsTab'].map((name) => join('src/features/threats/tabs', `${name}.tsx`));
  const deterrent = readdirSync('src/features/deterrent').map((name) => join('src/features/deterrent', name));
  const preventive = ['SchedulePage', 'ActionHistoryPage'].map((name) => join('src/features/preventive', `${name}.tsx`));
  for (const file of [...tabs, ...deterrent, ...preventive]) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /#[0-9a-fA-F]{6}\b|backdrop-blur|\btext-(base|lg|xl)\b|text-\[\d|\bshadow-(sm|md|lg|xl|2xl)\b|\bdark:|bg-(card|popover|background)\//, file);
  }
});
