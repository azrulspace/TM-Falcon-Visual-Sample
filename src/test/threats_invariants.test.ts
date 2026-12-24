import test from 'node:test';
import assert from 'node:assert/strict';
import { runAllThreatChecks } from '../features/threats/threatChecks.ts';
import { canThreat, threatOfActivity, threatOfDevice, threatOfTag, threatSections, threatsWith, workflowNeedsEvent } from '../features/threats/rules.ts';
import { moveStage, nextId, validateSchedule, validateWorkflow } from '../features/preventive/rules.ts';

test('threat checks T1 to T15', async () => {
  for (const result of await runAllThreatChecks()) assert.equal(result.detail, 'Pass', `${result.id}: ${result.label}`);
});

test('threat of a device, an activity and a fixed tag', () => {
  assert.equal(threatOfDevice('DEV-001'), 'animal');
  assert.equal(threatOfDevice('DEV-002'), 'theft');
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

test('event to workflow: theft work must name its event, animal work may not', () => {
  assert.equal(workflowNeedsEvent('theft'), true);
  assert.equal(workflowNeedsEvent('animal'), false);
  assert.equal(workflowNeedsEvent('construction'), false);
  const base = { title: 'Patrol the poles', assignee: 'Field Team', dueDate: '2026-12-10', note: '' };
  assert.ok(validateWorkflow({ ...base, threatId: 'theft', sourceEventId: null }).sourceEventId);
  assert.equal(validateWorkflow({ ...base, threatId: 'theft', sourceEventId: 'EVT-0554' }).sourceEventId, undefined);
  assert.equal(validateWorkflow({ ...base, threatId: 'animal', sourceEventId: null }).sourceEventId, undefined);
});

test('every defined section is one of the known sections of its layout, in order', () => {
  assert.deepEqual(threatSections('animal').map((section) => section.id), ['patterns', 'events', 'protection']);
  const order = ['analysis', 'deterrent', 'preventive'];
  for (const threatId of ['theft', 'construction'] as const) {
    const ids = threatSections(threatId).map((section) => section.id);
    assert.deepEqual(ids, order.filter((id) => ids.includes(id as never)));
  }
});
