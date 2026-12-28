import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pageTitle } from '../config/pageTitle.ts';
import { rollerMeshes, sceneMeshes, stopperMeshes } from '../features/deterrent/design/models.ts';
import { toView, type Mesh } from '../features/deterrent/design/mesh.ts';
import { buildDeterrentSeed } from '../features/deterrent/seed.ts';
import { createLocalDeterrentApi, DeterrentError, readOnlyDeterrentApi } from '../features/deterrent/localAdapter.ts';
import { crossingSummary, latestInspection, nearbyRollers, observationStatus, protectedCables, rollerRows, validateInspection, validateObservation } from '../features/deterrent/rules.ts';
import { closestOnLine } from '../features/assets/geometry.ts';
import { createMemoryAssetsAdapter } from '../features/assets/localAdapter.ts';
import { buildPreventiveSeed } from '../features/preventive/seed.ts';
import { scheduledRequests } from '../features/preventive/rules.ts';
import { zoneOfPlace } from '../features/threats/eventZone.ts';
import { canThreat } from '../features/threats/rules.ts';

const NOW = new Date('2026-12-17T10:00:00+08:00');
const CAMERA = { lat: 2.923637, lng: 101.468205 };

/** The rollers of the seed, joined the way the pages join them. */
function seedRollers() {
  const assets = createMemoryAssetsAdapter().getSnapshot();
  return rollerRows(assets.protections, assets.cables, buildPreventiveSeed(NOW, { theft: [] }).requests);
}

test('the inventory matches staging: five rollers with their length, date, request and condition', () => {
  const { inspections } = buildDeterrentSeed();
  assert.deepEqual(
    seedRollers().map((row) => [row.code, row.cableCode, row.lengthM, row.installedAt, row.requestId, latestInspection(inspections, row.key)?.condition]),
    [
      ['ROL-0004', 'FD1', 1.5, '2026-11-30', null, 'Good'],
      ['ROL-0005', 'FD4', 20, '2026-12-08', 'PPR-0001', 'Under repair'],
      ['ROL-0006', 'FD4', 3, '2026-12-14', 'PPR-0003', 'Good'],
      ['ROL-0007', 'FD4', 2, '2026-12-15', 'PPR-0004', 'Good'],
      ['ROL-0008', 'FD4', 3, '2026-12-15', 'PPR-0005', 'Under repair'],
    ],
  );
});

test('protected cables and the schedule match staging', () => {
  assert.deepEqual(protectedCables(seedRollers()).map((row) => [row.cableCode, row.rollers, row.lengthM, row.lastInstalled]), [
    ['FD4', 4, 28, '2026-12-15'],
    ['FD1', 1, 1.5, '2026-11-30'],
  ]);
  assert.deepEqual(scheduledRequests(buildPreventiveSeed(NOW, { theft: [] }).requests).map((item) => [item.id, item.plannedFor]), [
    ['PPR-0002', '2026-12-09'],
    ['PPR-0006', '2026-12-17'],
  ]);
});

test('rollers near a place are listed by exact distance, without the open one', () => {
  const rows = seedRollers();
  const near = nearbyRollers(rows, CAMERA, rows[1].key);
  assert.ok(near.length > 0 && near.every((row) => row.metres <= 50 && row.code !== 'ROL-0005'));
  assert.ok(near.every((row, index) => index === 0 || near[index - 1].metres <= row.metres));
});

test('the closest point of a line is on its segments, not only its corners', () => {
  const found = closestOnLine([[101, 3], [101.002, 3]], { lat: 3.0001, lng: 101.001 });
  assert.ok(Math.abs(found.lng - 101.001) < 1e-9 && Math.abs(found.lat - 3) < 1e-9);
  assert.ok(Math.abs(found.metres - 11.1) < 0.2, String(found.metres));
  assert.equal(closestOnLine([[101, 3], [101.002, 3]], { lat: 3, lng: 101.01 }).lng, 101.002);
});

test('crossing counts leave out what is still under observation', () => {
  assert.deepEqual(crossingSummary([{ status: 'successful' }, { status: 'unsuccessful' }, { status: 'unsuccessful' }, { status: 'unsuccessful' }, { status: 'under_observation' }]), { total: 5, successful: 1, unsuccessful: 3, successRate: 25 });
  assert.equal(crossingSummary([]).successRate, null);
  assert.equal(observationStatus(buildDeterrentSeed(), seedRollers()[1].key), 'successful');
});

test('an observation needs an event, a decision and a past time, and the right role', async () => {
  const rollerKey = seedRollers()[0].key;
  const input = { rollerKey, status: 'unsuccessful' as const, observedAt: '2026-12-17T09:00', animals: 2, sourceEventId: 'EVT-1059', note: 'Two monkeys crossed.', imageName: null, videoName: null };
  const now = '2026-12-17T10:00';
  assert.deepEqual(validateObservation(input, now), {});
  assert.deepEqual(Object.keys(validateObservation({ ...input, observedAt: '2026-12-17T11:00', animals: null, sourceEventId: '', status: null }, now)).sort(), ['animals', 'observedAt', 'sourceEventId', 'status']);
  const api = createLocalDeterrentApi({ seed: buildDeterrentSeed, now: () => NOW });
  await assert.rejects(api.recordObservation(input), DeterrentError);
  api.setActor('Field', 'Field (sample)');
  const saved = await api.recordObservation(input);
  assert.equal(api.getSnapshot().observations[0].id, saved.id);
  assert.equal(saved.by, 'Field');
  await assert.rejects(readOnlyDeterrentApi.recordObservation(input), /Not available yet/);
  assert.ok(!canThreat('Viewer', 'animal', 'deterrent.observe'));
});

test('an inspection is requested, confirmed and completed, one at a time per roller', async () => {
  const rollerKey = seedRollers()[0].key;
  assert.ok(validateInspection({ rollerKey, reason: '   ' }).reason);
  const api = createLocalDeterrentApi({ seed: buildDeterrentSeed, now: () => NOW });
  api.setActor('Field', 'Field (sample)');
  const asked = await api.requestInspection({ rollerKey, reason: 'Two rollers are loose.' });
  assert.equal(asked.id, 'INS-0012');
  await assert.rejects(api.requestInspection({ rollerKey, reason: 'Again.' }), DeterrentError);
  // Sysadmin lets Field schedule an inspection request, always with a date and a team. A Viewer cannot.
  const plan = { date: '2026-12-31', team: 'Field Team Alpha' };
  await assert.rejects(api.reviewInspection(asked.id, 'Confirmed', ''), /Choose the inspection date/);
  await assert.rejects(api.reviewInspection(asked.id, 'Confirmed', '', { ...plan, date: '2020-01-01' }), /cannot be in the past/);
  api.setActor('Viewer', 'Viewer (sample)');
  await assert.rejects(api.reviewInspection(asked.id, 'Confirmed', '', plan), DeterrentError);
  api.setActor('Field', 'Field (sample)');
  const result = { condition: 'Broken' as const, inspectedAt: '2026-12-17', findings: 'One half is missing.' };
  await assert.rejects(api.completeInspection(asked.id, result), DeterrentError);
  api.setActor('Operator', 'Operator (sample)');
  await assert.rejects(api.reviewInspection(asked.id, 'Returned', ''), DeterrentError);
  api.setActor('Field', 'Field (sample)');
  const planned = await api.reviewInspection(asked.id, 'Confirmed', '', plan);
  assert.deepEqual([planned.plannedFor, planned.assignedTeam], [plan.date, plan.team]);
  await api.completeInspection(asked.id, result);
  assert.equal(latestInspection(api.getSnapshot().inspections, rollerKey)?.condition, 'Broken');
});

test('the zone belongs to the camera place only', () => {
  const zone = zoneOfPlace(CAMERA);
  assert.deepEqual([zone?.cabinets[0].code, zone?.nearestPoint.code, zone?.nearestPoint.metres], ['TPG_C016', 'TPG_C016_DP0095', 75]);
  assert.equal(zoneOfPlace({ lat: 2.9, lng: 101.4 }), null);
  assert.equal(zoneOfPlace(null), null);
});

test('the header names the list by its sidebar item and a record by its code', () => {
  const names: Record<string, string> = { 'cable-1': 'FD4', 'roller-1': 'ROL-0004', 'uuid-1': 'EVT-1059' };
  const title = (path: string) => pageTitle(path, { section: 'Animal and rodent', name: (_kind, id) => names[id] });
  assert.deepEqual(title('/threats/animal/deterrent/design/roller'), { title: 'Animal and rodent', record: true });
  assert.deepEqual(title('/threats/animal/preventive/requests'), { title: 'Animal and rodent', record: true });
  assert.equal(title('/threats/theft/analysis/events').record, false);
  assert.deepEqual(title('/threats/animal/preventive/requests/PPR-0001'), { title: 'PPR-0001', record: true });
  assert.deepEqual(title('/threats/animal/preventive/requests/PPR-0002/record'), { title: 'Record installation for PPR-0002', record: true });
  assert.deepEqual(title('/cables/cable-1'), { title: 'FD4', record: true });
  assert.deepEqual(title('/assets/rollers/roller-1'), { title: 'ROL-0004', record: true });
  assert.equal(title('/assets/rollers/roller-1/edit').title, 'Edit ROL-0004');
  assert.equal(title('/events/uuid-1').title, 'EVT-1059');
  assert.equal(title('/assets/categories').record, false);
});

test('the design models have their stated size and no broken corner', () => {
  const range = (mesh: Mesh, axis: number) => {
    const values = mesh.positions.filter((_, index) => index % 3 === axis);
    return Math.max(...values) - Math.min(...values);
  };
  const { halfA, halfB } = rollerMeshes();
  assert.equal(range(halfA, 0).toFixed(1), '200.0');
  assert.equal(range(halfA, 2).toFixed(0), '63');
  assert.equal(halfA.positions.length, halfB.positions.length);
  assert.equal(range(stopperMeshes().bracketA, 0).toFixed(1), '22.0');
  assert.equal(range(stopperMeshes().bracketA, 1).toFixed(1), '30.0');
  for (const mesh of [...Object.values(rollerMeshes()), ...Object.values(stopperMeshes()), sceneMeshes().rollersA]) {
    assert.ok(mesh.positions.every(Number.isFinite) && mesh.normals.every(Number.isFinite));
    assert.equal(mesh.positions.length, mesh.normals.length);
    assert.equal(mesh.positions.length % 9, 0);
  }
  assert.deepEqual(toView({ yaw: 0, pitch: 0, zoom: 1, centre: [1, 0, 0] }, [2, 3, 4]), [1, 3, 4]);
});

test('roller, preventive and animal analysis UI follows the style contract', () => {
  const files = (folder: string): string[] => readdirSync(folder).flatMap((name) => (statSync(join(folder, name)).isDirectory() ? files(join(folder, name)) : [join(folder, name)]));
  const pages = ['RollerRecordPage', 'RequestRecordPage', 'RecordInstallationPage'].map((name) => join('src/pages', `${name}.tsx`));
  for (const file of [...['threats/tabs', 'threats/history', 'threats/hotspots', 'deterrent', 'preventive'].flatMap((folder) => files(join('src/features', folder))), ...pages]) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /#[0-9a-fA-F]{6}\b|backdrop-blur|\btext-(base|lg|xl)\b|text-\[\d|\bshadow-(sm|md|lg|xl|2xl)\b|\bdark:|bg-(card|popover|background)\//, file);
  }
});
