import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryAssetsAdapter } from '../features/assets/localAdapter.ts';
import { rollerMeshes } from '../features/deterrent/design/models.ts';
import { buildStl } from '../features/deterrent/design/stl.ts';
import { IMPACT_CFG, impactResult, impactRows, impactSummary, nearestCamera, nextObservation, statusOfCounts, summarise } from '../features/deterrent/impact.ts';
import { SAMPLE_OBSERVATIONS } from '../features/deterrent/impactSamples.ts';
import { createLocalDeterrentApi } from '../features/deterrent/localAdapter.ts';
import { crossingSummary, observationStatus, openInspection, rollerRows, validateObservation } from '../features/deterrent/rules.ts';
import { buildDeterrentSeed } from '../features/deterrent/seed.ts';
import type { CrossingObservation } from '../features/deterrent/types.ts';
import { buildPreventiveSeed } from '../features/preventive/seed.ts';
import { eventListOrigin } from '../features/threats/eventOrigin.ts';
import { threatPage, threatSections, usesCases } from '../features/threats/rules.ts';

const NOW = new Date('2026-12-21T10:00:00+08:00');
const visit = (day: string, turnedBack: number | undefined, animals: number, over: Partial<CrossingObservation> = {}): CrossingObservation => ({
  id: `visit-${day}`, rollerKey: 'r', phase: 'after', minutes: 60, turnedBack, animals, damage: 0, status: 'under_observation', observedAt: `${day}T08:00:00+08:00`, sourceEventId: '', note: '', imageName: null, videoName: null, by: 'Field', at: day, ...over,
});
const rollers = () => {
  const assets = createMemoryAssetsAdapter().getSnapshot();
  return rollerRows(assets.protections, assets.cables, buildPreventiveSeed(NOW, { theft: [] }).requests);
};

test('the result is the average of every observation, per animal and per hour of watching', () => {
  const summary = summarise([visit('2026-12-01', 1, 3), visit('2026-12-08', 7, 1, { minutes: 30 }), visit('2026-12-09', undefined, 2, { minutes: undefined })]);
  assert.deepEqual([summary.observations, summary.turnedBack, summary.crossed, summary.share], [3, 8, 6, 67], 'a record without both counts does not enter the share');
  assert.deepEqual([summary.perHour, summary.hours], [2.7, 1.5], '4 animals in one and a half hours');
  assert.deepEqual([summary.firstAt?.slice(0, 10), summary.lastAt?.slice(0, 10)], ['2026-12-01', '2026-12-09']);
  assert.equal(summarise([]).share, null);
});

test('no count from before the installation is needed, and one never changes the result', () => {
  assert.equal(impactResult([visit('2026-12-08', 9, 1)]), 'working');
  const before = visit('2026-11-01', 0, 20, { phase: 'before', status: 'unsuccessful' });
  assert.equal(impactResult([before]), 'waiting');
  assert.equal(summarise([before, visit('2026-12-08', 9, 1)]).crossed, 1);
  assert.equal(crossingSummary([before, { status: 'successful', phase: 'after' }]).total, 1);
  assert.equal(observationStatus({ observations: [before], rollerStatus: {} }, 'r'), null);
});

test('the result follows the average, and new damage at the latest visit always counts against the roller', () => {
  assert.equal(impactResult([]), 'waiting');
  assert.equal(impactResult([visit('2026-12-08', 0, 0)]), 'waiting', 'no animal came, so nothing is known');
  assert.equal(impactResult([visit('2026-12-08', IMPACT_CFG.workingShare, 100 - IMPACT_CFG.workingShare)]), 'working');
  assert.equal(impactResult([visit('2026-12-08', 1, 1)]), 'partly');
  assert.equal(impactResult([visit('2026-12-08', 1, 9)]), 'not_working');
  assert.equal(impactResult([visit('2026-12-08', 9, 0), visit('2026-12-15', 9, 0, { damage: 1 })]), 'not_working');
  assert.equal(impactResult([visit('2026-12-08', 9, 0, { damage: 1 }), visit('2026-12-15', 9, 0)]), 'working', 'older damage was seen already');
  assert.equal(impactResult([visit('2026-12-08', undefined, 0, { status: 'successful' })]), 'working', 'an older record counts by what the observer decided');
  assert.deepEqual([statusOfCounts({ turnedBack: 5, animals: 0 }), statusOfCounts({ turnedBack: 0, animals: 5 }), statusOfCounts({ turnedBack: 0, animals: 0 })], ['successful', 'unsuccessful', 'under_observation']);
});

test('observations are due 7, 30 and 90 days after the installation', () => {
  assert.deepEqual(nextObservation('2026-12-01', [], '2026-12-10'), { day: 7, date: '2026-12-08', overdue: true });
  assert.deepEqual(nextObservation('2026-12-01', [visit('2026-12-08', 1, 1)], '2026-12-10'), { day: 30, date: '2026-12-31', overdue: false });
  assert.equal(nextObservation('2026-01-01', [visit('2026-05-01', 1, 1)], '2026-12-10'), null);
});

test('sample observations are marked and leave as soon as a person records one', () => {
  const rows = rollers();
  const sampled = impactRows(rows, [], SAMPLE_OBSERVATIONS, '2026-12-28');
  assert.ok(sampled.filter((row) => row.records.length).every((row) => row.sample));
  assert.deepEqual(impactRows(rows, [], [], '2026-12-28').map((row) => row.result), rows.map(() => 'waiting'));
  const own = impactRows(rows, [{ ...visit('2026-12-20', 0, 4), rollerKey: rows[0].key }], SAMPLE_OBSERVATIONS, '2026-12-28')[0];
  assert.deepEqual([own.sample, own.records.length, own.result], [false, 1, 'not_working']);
  for (const item of SAMPLE_OBSERVATIONS) assert.ok(item.observedAt.slice(0, 10) >= rows.find((row) => row.key === item.rollerKey)!.installedAt, item.id);
  const summary = impactSummary(sampled);
  assert.equal(summary.total, rows.length);
  assert.equal(summary.all.observations, SAMPLE_OBSERVATIONS.length, 'the page figure and the record list agree');
});

test('an observation with a wrong count is refused', () => {
  const input = { ...visit('2026-12-20', -1, 5), observedAt: '2026-12-20T08:00', minutes: 0, damage: -1 };
  assert.deepEqual(Object.keys(validateObservation(input, '2026-12-21T08:00')).sort(), ['damage', 'minutes', 'turnedBack']);
});

test('the nearest camera is shown only when it stands close enough', () => {
  const roller = { lat: 2.9236, lng: 101.4693 };
  const [near, far] = [{ id: 'near', lat: 2.92364, lng: 101.4682 }, { id: 'far', lat: 2.945, lng: 101.477 }];
  assert.equal(nearestCamera(roller, [far, near])?.camera.id, 'near');
  assert.equal(nearestCamera(roller, [far]), null);
});

test('a roller can be inspected again once the open inspection is closed', async () => {
  const key = rollers()[0].key;
  const api = createLocalDeterrentApi({ seed: buildDeterrentSeed, now: () => NOW });
  api.setActor('Admin', 'Admin');
  assert.equal(openInspection(api.getSnapshot().inspections, key), null);
  const asked = await api.requestInspection({ rollerKey: key, reason: 'Loose.' });
  await assert.rejects(api.requestInspection({ rollerKey: key, reason: 'Again.' }));
  await api.reviewInspection(asked.id, 'Rejected', 'Seen yesterday.');
  assert.ok((await api.requestInspection({ rollerKey: key, reason: 'Loose again.' })).id);
});

test('one page lists rollers and cables, and animal events have no cases', () => {
  assert.deepEqual(threatSections('animal').find((item) => item.id === 'deterrent')?.pages.map((page) => page.id), ['inventory', 'effectiveness', 'design']);
  assert.ok(!threatPage('animal', 'deterrent', 'cables') && !threatPage('animal', 'deterrent', 'installations'));
  assert.deepEqual([usesCases('animal'), usesCases('theft')], [false, true]);
  assert.equal(eventListOrigin('/threats/animal/analysis/events?risk=high').to, '/threats/animal/analysis/events?risk=high');
  assert.ok(eventListOrigin(null).to.startsWith('/events'));
});

test('the CAD file is a valid binary STL of the model', () => {
  const { halfA } = rollerMeshes();
  const file = buildStl(halfA, 'half-a');
  const view = new DataView(file);
  const triangles = halfA.positions.length / 9;
  assert.equal(view.getUint32(80, true), triangles);
  assert.equal(file.byteLength, 84 + triangles * 50);
  assert.equal(view.getFloat32(84 + 12, true), Math.fround(halfA.positions[0]));
});
