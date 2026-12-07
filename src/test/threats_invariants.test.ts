import test from 'node:test';
import assert from 'node:assert/strict';
import { runThreatChecks } from '../features/threats/threatChecks.ts';
import { canThreat, threatOfActivity, threatOfDevice, threatsWith } from '../features/threats/rules.ts';
import { THREAT_IDS } from '../features/threats/config.ts';

for (const result of runThreatChecks()) {
  test(`${result.id}: ${result.label}`, () => {
    assert.equal(result.detail, 'Pass');
  });
}

test('every threat has its own events in the seed, and the activity follows its camera', () => {
  for (const id of THREAT_IDS) assert.ok(threatOfDevice(id === 'theft' ? 'DEV-001' : id === 'animal' ? 'DEV-002' : 'DEV-003') === id);
  assert.equal(threatOfActivity('Monkey on the power cable'), 'animal');
  assert.equal(threatOfActivity('Excavator digging near the cable route'), 'construction');
  assert.equal(threatOfActivity('People walking on the ground'), 'theft');
});

test('permissions are configurable by threat and by function', () => {
  assert.ok(canThreat('Admin', 'construction', 'threats.configure'));
  assert.ok(!canThreat('Operator', 'theft', 'threats.configure'));
  assert.deepEqual(threatsWith('Field', 'cases.view'), ['animal']);
  assert.deepEqual(threatsWith('Field', 'events.view'), ['animal', 'theft']);
});
