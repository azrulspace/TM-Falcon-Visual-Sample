import test from 'node:test';
import assert from 'node:assert/strict';
import { runAllThreatChecks } from '../features/threats/threatChecks.ts';
import { canThreat, threatOfActivity, threatOfDevice, threatOfTag, threatsWith } from '../features/threats/rules.ts';
import { moveStage, nextId, validateSchedule } from '../features/preventive/rules.ts';

test('threat checks T1 to T15', async () => {
  for (const result of await runAllThreatChecks()) assert.equal(result.detail, 'Pass', `${result.id}: ${result.label}`);
});

test('threat of a device, an activity and a fixed tag', () => {
  assert.equal(threatOfDevice('DEV-001'), 'theft');
  assert.equal(threatOfDevice('DEV-002'), 'animal');
  assert.equal(threatOfActivity('Monkey on the power cable'), 'animal');
  assert.equal(threatOfActivity('Excavator digging near the cable route'), 'construction');
  assert.equal(threatOfTag('tag_monkey'), 'animal');
  assert.equal(threatOfTag('tag_drone'), null);
});

test('permissions are configurable by threat and by function', () => {
  assert.ok(canThreat('Admin', 'animal', 'preventive.record'));
  assert.ok(!canThreat('Operator', 'animal', 'preventive.record'));
  assert.deepEqual(threatsWith('Field', 'preventive.request'), ['animal']);
  assert.deepEqual(threatsWith('Field', 'events.view'), ['animal', 'theft']);
});

test('preventive rules: workflow stages, ids and schedule dates', () => {
  assert.equal(moveStage('To do', 1), 'In progress');
  assert.equal(moveStage('Done', 1), null);
  assert.equal(nextId('REQ', ['REQ-0003', 'REQ-0001']), 'REQ-0004');
  assert.ok(validateSchedule('2026-12-01', '2026-12-02'));
  assert.equal(validateSchedule('2026-12-02', '2026-12-02'), undefined);
});
