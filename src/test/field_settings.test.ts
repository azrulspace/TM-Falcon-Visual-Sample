import test from 'node:test';
import assert from 'node:assert/strict';
import { successBySpan } from '../features/deterrent/rules.ts';
import { FIELD_CFG } from '../features/field/config.ts';
import { checklistSummary, FieldError, fieldChecklistOf, type FieldInspection } from '../features/field/inspections.ts';
import { aiInsights, eventsByArea, openRequestsByStreet, threatSiteSummary } from '../features/field/rules.ts';
import { canEditFieldSettings, createFieldSettingsStore, DEFAULT_FIELD_SETTINGS, readOnlyFieldSettingsStore, validateChecklist } from '../features/field/settings.ts';
import { PREDICTIONS } from '../features/predictive/data.ts';
import { createMemoryTextStorage } from '../lib/jsonStorage.ts';

const NOW = new Date('2026-12-19T10:00:00+08:00');
const admin = { name: 'Admin', role: 'Admin' as const };

test('the default checklist is the proposal of the execution prompt', () => {
  assert.deepEqual(DEFAULT_FIELD_SETTINGS.checklist, [...FIELD_CFG.checklist]);
  assert.deepEqual(DEFAULT_FIELD_SETTINGS.aiSources, { eventDensity: false, openRequests: false });
});

test('checklist rules: not empty, no blank item, at most 8, no item twice, length limit', () => {
  assert.equal(validateChecklist(['Roller terpasang lengkap']), undefined);
  assert.ok(validateChecklist([]));
  assert.ok(validateChecklist(['A', ' ']));
  assert.ok(validateChecklist(Array.from({ length: 9 }, (_, index) => `Item ${index}`)));
  assert.ok(validateChecklist(['Kabel', 'kabel ']));
  assert.ok(validateChecklist(['x'.repeat(61)]));
});

test('only Admin changes field settings, with history; the change persists', () => {
  assert.equal(canEditFieldSettings('Admin'), true);
  for (const role of ['Operator', 'Field', 'Viewer', 'System'] as const) assert.equal(canEditFieldSettings(role), false);
  const storage = createMemoryTextStorage(FIELD_CFG.settingsKey);
  const store = createFieldSettingsStore(storage, () => NOW);
  assert.throws(() => store.saveChecklist(['A'], { name: 'Op', role: 'Operator' }), (error: unknown) => error instanceof FieldError && error.code === 'forbidden');
  assert.throws(() => store.saveChecklist([''], admin), (error: unknown) => error instanceof FieldError && error.code === 'validation');
  store.saveChecklist([' Roller lengkap ', 'Kabel aman'], admin);
  store.saveAiSources({ eventDensity: true, openRequests: false }, admin);
  const again = createFieldSettingsStore(storage, () => NOW).getSnapshot();
  assert.deepEqual(again.checklist, ['Roller lengkap', 'Kabel aman']);
  assert.equal(again.aiSources.eventDensity, true);
  assert.deepEqual(again.history.map((item) => item.what), ['aiSources', 'checklist']);
  assert.equal(again.history[0].role, 'Admin');
});

test('a broken stored document falls back to the default', () => {
  const store = createFieldSettingsStore(createMemoryTextStorage(FIELD_CFG.settingsKey, '{not json'));
  assert.deepEqual(store.getSnapshot(), DEFAULT_FIELD_SETTINGS);
});

test('production adapter keeps the default and refuses writes', () => {
  assert.equal(readOnlyFieldSettingsStore.available, false);
  assert.throws(() => readOnlyFieldSettingsStore.saveChecklist(['A'], admin), (error: unknown) => error instanceof FieldError && error.code === 'not_available');
});

test('AI assist sources add facts to the reason and keep the forecast order', () => {
  const streets = PREDICTIONS.animal!.streets;
  const plain = aiInsights(streets);
  const first = streets[0].street;
  const withFacts = aiInsights(streets, undefined, {
    eventsByArea: eventsByArea(first.areas.map((code, index) => ({ id: code, events: index + 1 }))),
    openRequestsByStreet: openRequestsByStreet([
      { street: first.name, stage: 'Requested' },
      { street: first.name, stage: 'Completed' },
    ]),
  });
  assert.deepEqual(withFacts.map((item) => item.street), plain.map((item) => item.street));
  const total = first.areas.reduce((sum, _, index) => sum + index + 1, 0);
  assert.match(withFacts[0].reason, new RegExp(`${total} event Animal and rodent`));
  assert.match(withFacts[0].reason, /1 request roller masih terbuka/);
  assert.match(withFacts[1].reason, /Belum ada request roller terbuka/);
  assert.doesNotMatch(plain[0].reason, /request roller/);
});

test('site summary counts one threat on one site', () => {
  const events = [
    { threatId: 'animal', siteId: 'site-tpg', state: 'New', highRisk: true },
    { threatId: 'animal', siteId: 'site-tpg', state: 'Acknowledged', highRisk: true },
    { threatId: 'animal', siteId: 'site-other', state: 'New', highRisk: true },
    { threatId: 'theft', siteId: 'site-tpg', state: 'New', highRisk: false },
  ];
  const requests = [
    { threatId: 'animal' as const, siteId: 'site-tpg', stage: 'Requested' as const },
    { threatId: 'animal' as const, siteId: 'site-tpg', stage: 'Completed' as const },
  ];
  assert.deepEqual(threatSiteSummary(events, requests, 'animal', 'site-tpg'), { pending: 1, highRisk: 2, openRequests: 1 });
});

test('field checklist of an inspection and its summary', () => {
  const record: FieldInspection = {
    id: 'FIN-0001',
    taskId: 'TSK-INSP-INS-0003',
    spanId: null,
    items: [
      { label: 'A', result: 'pass', photo: null },
      { label: 'B', result: 'issue', photo: 'x' },
      { label: 'C', result: 'pass', photo: null },
    ],
    createdEventIds: ['EVT-2001'],
    by: 'Field',
    role: 'Field',
    at: NOW.toISOString(),
  };
  assert.equal(fieldChecklistOf([record], 'INS-0003'), record);
  assert.equal(fieldChecklistOf([record], 'INS-0004'), null);
  assert.equal(checklistSummary(record), '2 Pass, 1 Issue');
  assert.equal(checklistSummary({ items: record.items.filter((item) => item.result === 'pass') }), '2 Pass');
});

test('success rate per span groups the rollers of a span and leaves spans with no outcome without a rate', () => {
  const rows = [
    { key: 'r1', span: 'FD4', cableCode: 'FDCBL', cableId: 'c1' },
    { key: 'r2', span: 'FD4', cableCode: 'FDCBL', cableId: 'c1' },
    { key: 'r3', span: 'FD1', cableCode: 'FDCBL', cableId: 'c2' },
  ];
  const observations = [
    { rollerKey: 'r1', status: 'successful' as const },
    { rollerKey: 'r2', status: 'unsuccessful' as const },
    { rollerKey: 'r2', status: 'successful' as const },
    { rollerKey: 'r3', status: 'under_observation' as const },
    { rollerKey: 'gone', status: 'successful' as const },
  ];
  const result = successBySpan(observations, rows);
  assert.deepEqual(
    result.map((row) => [row.span, row.rollers, row.total, row.successRate]),
    [
      ['FD4', 2, 3, 67],
      ['FD1', 1, 1, null],
    ],
  );
});
