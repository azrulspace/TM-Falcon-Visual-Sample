import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryAssetsAdapter } from '../features/assets/localAdapter.ts';
import { rollerMeshes } from '../features/deterrent/design/models.ts';
import { buildStl } from '../features/deterrent/design/stl.ts';
import { changePercent, comparedChecks, crossingsPerHour, impactResult, impactRows, impactSummary, nextCheck, statusOfCheck } from '../features/deterrent/impact.ts';
import { SAMPLE_CHECKS } from '../features/deterrent/impactSamples.ts';
import { createLocalDeterrentApi } from '../features/deterrent/localAdapter.ts';
import { crossingSummary, observationStatus, openInspection, rollerRows, validateObservation } from '../features/deterrent/rules.ts';
import { buildDeterrentSeed } from '../features/deterrent/seed.ts';
import type { CrossingObservation } from '../features/deterrent/types.ts';
import { buildPreventiveSeed } from '../features/preventive/seed.ts';
import { eventListOrigin } from '../features/threats/eventOrigin.ts';
import { threatPage, threatSections, usesCases } from '../features/threats/rules.ts';

const NOW = new Date('2026-12-21T10:00:00+08:00');
const check = (phase: 'before' | 'after', day: string, animals: number, minutes: number | undefined = 60, damage = 0): CrossingObservation => ({
  id: `${phase}-${day}`, rollerKey: 'r', phase, minutes, animals, damage, status: 'under_observation', observedAt: `${day}T08:00:00+08:00`, sourceEventId: '', note: '', imageName: null, videoName: null, by: 'Field', at: day,
});
const rollers = () => {
  const assets = createMemoryAssetsAdapter().getSnapshot();
  return rollerRows(assets.protections, assets.cables, buildPreventiveSeed(NOW, { theft: [] }).requests);
};

test('before and after are compared per hour, the last before against the latest after', () => {
  assert.equal(crossingsPerHour({ animals: 4, minutes: 30 }), 8);
  assert.equal(crossingsPerHour({ animals: 4, minutes: undefined }), null);
  const checks = [check('before', '2026-11-01', 20), check('before', '2026-11-10', 5, 30), check('after', '2026-11-20', 9), check('after', '2026-12-01', 2)];
  const { before, after } = comparedChecks(checks);
  assert.deepEqual([before?.animals, after?.animals], [5, 2]);
  assert.equal(changePercent(before, after), -80);
});

test('the result follows the numbers, and new damage always counts against the roller', () => {
  const before = check('before', '2026-11-10', 10);
  assert.equal(impactResult([]), 'no_before');
  assert.equal(impactResult([before]), 'waiting');
  assert.equal(impactResult([check('after', '2026-11-20', 1)]), 'no_before');
  assert.equal(impactResult([before, check('after', '2026-11-20', 5)]), 'working');
  assert.equal(impactResult([before, check('after', '2026-11-20', 6)]), 'partly');
  assert.equal(impactResult([before, check('after', '2026-11-20', 10)]), 'not_working');
  assert.equal(impactResult([before, check('after', '2026-11-20', 0, 60, 1)]), 'not_working');
  assert.equal(impactResult([check('before', '2026-11-10', 0), check('after', '2026-11-20', 0)]), 'working');
  assert.equal(statusOfCheck(check('after', '2026-11-20', 1), before), 'successful');
  assert.equal(statusOfCheck(before, null), 'under_observation');
});

test('checks are due 7, 30 and 90 days after the installation', () => {
  assert.deepEqual(nextCheck('2026-12-01', [], '2026-12-10'), { day: 7, date: '2026-12-08', overdue: true });
  assert.deepEqual(nextCheck('2026-12-01', [check('after', '2026-12-08', 1)], '2026-12-10'), { day: 30, date: '2026-12-31', overdue: false });
  assert.equal(nextCheck('2026-01-01', [check('after', '2026-05-01', 1)], '2026-12-10'), null);
});

test('sample checks are marked and leave as soon as a person records one', () => {
  const rows = rollers();
  const sampled = impactRows(rows, [], SAMPLE_CHECKS, '2026-12-21');
  assert.ok(sampled.filter((row) => row.checks.length).every((row) => row.sample));
  assert.deepEqual(impactRows(rows, [], [], '2026-12-21').map((row) => row.result), rows.map(() => 'no_before'));
  const own = impactRows(rows, [{ ...check('before', '2026-11-29', 4), rollerKey: rows[0].key }], SAMPLE_CHECKS, '2026-12-21')[0];
  assert.deepEqual([own.sample, own.checks.length, own.result], [false, 1, 'waiting']);
  for (const item of SAMPLE_CHECKS) {
    const roller = rows.find((row) => row.key === item.rollerKey)!;
    const day = item.observedAt.slice(0, 10);
    assert.ok(item.phase === 'before' ? day <= roller.installedAt : day >= roller.installedAt, item.id);
  }
  assert.equal(impactSummary(sampled).total, rows.length);
});

test('a count from before the installation never changes the success rate', () => {
  assert.equal(crossingSummary([{ status: 'under_observation', phase: 'before' }, { status: 'successful', phase: 'after' }]).total, 1);
  const before = { ...check('before', '2026-12-20', 5), status: 'unsuccessful' as const };
  assert.equal(observationStatus({ observations: [before], rollerStatus: {} }, 'r'), null);
  assert.deepEqual(Object.keys(validateObservation({ ...before, observedAt: '2026-12-20T08:00', minutes: 0, damage: -1 }, '2026-12-21T08:00')).sort(), ['damage', 'minutes']);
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
  assert.deepEqual(threatSections('animal').find((item) => item.id === 'protection')?.pages.map((page) => page.id), ['requests', 'schedule', 'inventory', 'effectiveness', 'design']);
  assert.ok(!threatPage('animal', 'protection', 'cables') && !threatPage('animal', 'protection', 'installations'));
  assert.deepEqual([usesCases('animal'), usesCases('theft')], [false, true]);
  assert.equal(eventListOrigin('/threats/animal/events/list?risk=high').to, '/threats/animal/events/list?risk=high');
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
