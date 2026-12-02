import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_RISK_CFG, EVENT_RISK_MESSAGES, EVENT_RISK_STORAGE_KEY } from '../features/eventRisk/config.ts';
import { canAcknowledge, effectiveLevel, historyLine, levelText, reasonRequired, startLevel, validateAcknowledge } from '../features/eventRisk/rules.ts';
import { createEventRiskStore, EventRiskError } from '../features/eventRisk/localAdapter.ts';
import { SEED_RISK_EVENTS } from '../features/eventRisk/seed.ts';
import { createMemoryTextStorage } from '../lib/jsonStorage.ts';
import { events, UNRATED_EVENT_ID, type FalconEvent } from '../data/events.ts';
import { aiLevelOf, effectivePriority, filterEvents, getKpiCounts, getStatusCounts } from '../data/eventSelectors.ts';

const admin = { name: 'Aisha Rahman', role: 'Admin' as const };

test('config: three levels in the dialog, Admin and Operator acknowledge, no adjust outside acknowledge', () => {
  assert.deepEqual([...EVENT_RISK_CFG.levels], ['High', 'Medium', 'Low']);
  assert.deepEqual([...EVENT_RISK_CFG.acknowledgeRoles], ['Admin', 'Operator']);
  assert.equal(EVENT_RISK_CFG.allowAdjustOutsideAcknowledge, false);
  for (const role of ['Admin', 'Operator'] as const) assert.ok(canAcknowledge(role));
  for (const role of ['Viewer', 'Field', 'System'] as const) assert.ok(!canAcknowledge(role), role);
});

test('FR 1 to FR 4, FR 6: the dialog starts at the AI level and the reason rules', () => {
  assert.equal(startLevel('High'), 'High');
  assert.equal(startLevel('Critical'), 'High');
  assert.equal(startLevel(null), null);
  assert.equal(reasonRequired('High', 'High'), false);
  assert.equal(validateAcknowledge('High', 'High', ''), undefined, 'AC 2');
  assert.equal(validateAcknowledge('High', 'Low', '  '), EVENT_RISK_MESSAGES.reasonRequired, 'AC 3');
  assert.equal(validateAcknowledge('High', 'Low', 'Animals left'), undefined, 'AC 4');
  assert.equal(validateAcknowledge(null, null, ''), undefined, 'no AI level, no level');
  assert.equal(validateAcknowledge(null, 'Medium', ''), EVENT_RISK_MESSAGES.reasonRequired, 'AC 8 needs a reason');
  assert.equal(validateAcknowledge('High', 'High', 'x'.repeat(301)), EVENT_RISK_MESSAGES.reasonTooLong);
});

test('FR 8 and FR 9: display text and the history line', () => {
  assert.equal(levelText('High', { level: 'Low' }), 'Low (AI: High)');
  assert.equal(levelText(null, { level: 'Medium' }), 'Medium (AI: not rated)');
  assert.equal(levelText('High', { level: 'High' }), 'High');
  assert.equal(levelText('High', null), 'High');
  assert.equal(levelText(null, null), 'Not rated');
  assert.equal(effectiveLevel('High', { level: 'Low' }), 'Low');
  assert.equal(historyLine({ eventId: 'E', aiLevel: 'High', level: 'Low', reason: 'No damage.', by: 'Daniel Tan', at: '' }), 'AI: High, changed to Low by Daniel Tan. Reason: No damage.');
});

test('store: saves once, refuses a second acknowledge (FR 7), refuses roles without events.acknowledge, keeps the AI level (FR 5)', () => {
  const storage = createMemoryTextStorage(EVENT_RISK_STORAGE_KEY);
  const store = createEventRiskStore(storage);
  assert.equal(store.get(SEED_RISK_EVENTS.changed)?.level, 'Low');
  assert.throws(() => store.acknowledge({ eventId: 'EVT-0546', aiLevel: 'High', level: 'Low', reason: '' }, admin), { message: EVENT_RISK_MESSAGES.reasonRequired });
  assert.throws(() => store.acknowledge({ eventId: 'EVT-0546', aiLevel: 'High', level: 'High', reason: '' }, { name: 'V', role: 'Viewer' }), (error: unknown) => error instanceof EventRiskError && error.code === 'forbidden');
  const ack = store.acknowledge({ eventId: 'EVT-0546', aiLevel: 'High', level: 'Low', reason: ' Animals left ' }, admin);
  assert.deepEqual([ack.aiLevel, ack.level, ack.reason, ack.by], ['High', 'Low', 'Animals left', 'Aisha Rahman']);
  assert.throws(() => store.acknowledge({ eventId: 'evt-0546', aiLevel: 'High', level: 'Medium', reason: 'again' }, admin), { message: EVENT_RISK_MESSAGES.alreadyAcknowledged });
  assert.equal(createEventRiskStore(storage).get('EVT-0546')?.level, 'Low', 'reload keeps it');
  assert.equal(events.find((event) => event.id === 'EVT-0546')?.priority, 'High', 'the AI level never changes');
});

test('FR 10, AC 6, AC 7: risk filter, High tile and tab counts use the effective level', () => {
  const target = events.find((event) => event.id === 'EVT-0546')!;
  const merged: FalconEvent[] = events.map((event) => (event.id === target.id ? { ...event, riskAck: { level: 'Low', aiLevel: 'High', reason: 'x', by: 'A', at: '' } } : event));
  assert.equal(effectivePriority(merged.find((event) => event.id === target.id)!), 'Low');
  assert.ok(filterEvents(merged, { priority: ['Low'] }).some((event) => event.id === target.id), 'AC 6');
  assert.ok(!filterEvents(merged, { priority: ['High'] }).some((event) => event.id === target.id), 'AC 7');
  assert.equal(getKpiCounts(merged).highAndCritical, getKpiCounts(events).highAndCritical - 1, 'High count drops by one');
  assert.equal(getStatusCounts(merged, { priority: ['High'] }).all, getStatusCounts(events, { priority: ['High'] }).all - 1);
});

test('AC 8 seed: one event has no AI level and is not counted under any level', () => {
  const unrated = events.find((event) => event.id === UNRATED_EVENT_ID)!;
  assert.equal(aiLevelOf(unrated), null);
  assert.equal(unrated.state, 'New');
  for (const level of ['Critical', 'High', 'Medium', 'Low']) assert.ok(!filterEvents(events, { priority: [level] }).some((event) => event.id === UNRATED_EVENT_ID), level);
});

test('seed events exist: Low (AI: High), Medium (AI: not rated), and a level kept at acknowledge', () => {
  const store = createEventRiskStore(createMemoryTextStorage(EVENT_RISK_STORAGE_KEY));
  const changed = events.find((item) => item.id === SEED_RISK_EVENTS.changed)!;
  assert.equal(changed.state, 'Acknowledged');
  assert.equal(aiLevelOf(changed), 'High');
  assert.equal(levelText('High', store.get(changed.id)), 'Low (AI: High)');
  const noAi = events.find((item) => item.id === SEED_RISK_EVENTS.noAi)!;
  assert.equal(aiLevelOf(noAi), null);
  assert.equal(levelText(null, store.get(noAi.id)), 'Medium (AI: not rated)');
  const kept = store.get(SEED_RISK_EVENTS.kept)!;
  assert.equal(kept.level, kept.aiLevel);
});

test('migration from version 1 keeps user acknowledgements of existing events and drops the rest', async () => {
  const { migrateRiskDocument } = await import('../features/eventRisk/localAdapter.ts');
  const { buildRiskSeed } = await import('../features/eventRisk/seed.ts');
  const old = JSON.stringify({ schemaVersion: 1, revision: 4, acknowledgements: [
    { eventId: 'EVT-0215', aiLevel: 'High', level: 'Low', by: 'A', at: '' },
    { eventId: 'EVT-0300', aiLevel: null, level: null, by: 'A', at: '' },
  ] });
  const ids = new Set(events.map((event) => event.id));
  const doc = migrateRiskDocument(old, buildRiskSeed(), ids)!;
  assert.ok(doc.acknowledgements.some((ack) => ack.eventId === 'EVT-0300') || doc.acknowledgements.filter((ack) => ack.eventId === 'EVT-0300').length === 1);
  assert.ok(!doc.acknowledgements.some((ack) => ack.eventId === 'EVT-0215'));
  assert.match(doc.migration ?? '', /Data migrated to version 2/);
});
