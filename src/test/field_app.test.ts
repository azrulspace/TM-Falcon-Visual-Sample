import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { FIELD_PATHS, fieldScreen, taskLink, trackerStep } from '../features/field/paths.ts';
import { forecastStreet, streetPlace } from '../features/field/place.ts';
import { createQueueStore } from '../features/field/queue.ts';
import { canOpenAdministration } from '../features/field/rules.ts';
import { createLocalTagsAdapter } from '../features/tags/localAdapter.ts';
import { createMemoryStorage } from '../features/tags/storage.ts';
import { createMemoryTextStorage } from '../lib/jsonStorage.ts';
import type { Task } from '../features/field/types.ts';

test('the offline queue sends in order, stops at a failure and keeps progress for the retry', async () => {
  const storage = createMemoryTextStorage('q');
  const queue = createQueueStore(storage, () => new Date('2026-12-19T02:00:00Z'));
  queue.enqueue('event', 'one', { n: 1 });
  const second = queue.enqueue('installation', 'two', { step: 0 });
  queue.enqueue('request', 'three', { n: 3 });
  assert.equal(createQueueStore(storage).getSnapshot().items.length, 3, 'kept in storage');
  const sent: string[] = [];
  let fail = true;
  const handlers = {
    event: async () => void sent.push('one'),
    installation: async (payload: unknown, item: { id: string }) => {
      queue.update(item.id, { step: 1 });
      if (fail) throw new Error('offline again');
      assert.deepEqual(payload, { step: 1 });
      sent.push('two');
    },
    request: async () => void sent.push('three'),
  };
  assert.deepEqual(await queue.flush(handlers), { sent: 1, failed: 1 });
  assert.deepEqual(queue.getSnapshot().items.map((item) => item.label), ['two', 'three']);
  assert.equal(queue.getSnapshot().items[0].error, 'offline again');
  assert.deepEqual(queue.getSnapshot().items[0].payload, { step: 1 });
  fail = false;
  assert.deepEqual(await queue.flush(handlers), { sent: 2, failed: 0 });
  assert.deepEqual(sent, ['one', 'two', 'three']);
  assert.equal(queue.getSnapshot().items.length, 0);
  assert.equal(second.kind, 'installation');
});

test('field screens have a title, a tab and a way back on sub screens', () => {
  assert.deepEqual(fieldScreen('/field'), { title: 'Field Team', tab: 'home', back: null });
  assert.equal(fieldScreen('/field/requests/new').back, FIELD_PATHS.requests);
  assert.equal(fieldScreen('/field/requests/PPR-0002').title, 'PPR-0002');
  assert.equal(fieldScreen('/field/schedule/PPR-0002/record').title, 'Record installation');
  assert.equal(fieldScreen('/field/inspect/TSK-INSP-INS-0001').tab, 'tasks');
  assert.deepEqual([trackerStep(null), trackerStep('Requested'), trackerStep('Approved'), trackerStep('Completed'), trackerStep('Rejected')], [0, 1, 3, 4, 0]);
  const task = (patch: Partial<Task>): Task => ({ id: 't', type: 'installation', title: '', spanId: null, poleId: null, dueDate: '2026-12-19', status: 'in_progress', assigneeTeam: null, sourceId: 'PPR-0002', ...patch });
  assert.equal(taskLink(task({})), '/field/schedule/PPR-0002/record');
  assert.equal(taskLink(task({ status: 'done' })), '/field/requests/PPR-0002');
  assert.equal(taskLink(task({ type: 'inspection', id: 'TSK-INSP-INS-0003' })), '/field/inspect/TSK-INSP-INS-0003');
  assert.equal(taskLink(task({ type: 'verify_event' })), null);
});

test('an AI assist street gets the middle of its first drawn cabinet area as its place', () => {
  const balam = forecastStreet('Jalan Balam');
  assert.equal(balam?.year, 0.41);
  const place = streetPlace(balam!.street);
  assert.ok(place, 'Jalan Balam has a place');
  assert.ok(place!.lat > 2.8 && place!.lat < 3.0 && place!.lng > 101.4 && place!.lng < 101.6);
  assert.equal(forecastStreet('Jalan Tiada'), null);
  assert.equal(streetPlace({ areas: ['TPG_NONE'] }), null);
});

test('Operator and Field do not see Administration; the routes close it to them', () => {
  for (const role of ['Admin', 'System', 'Viewer'] as const) assert.ok(canOpenAdministration(role));
  for (const role of ['Operator', 'Field'] as const) assert.ok(!canOpenAdministration(role));
  assert.match(readFileSync('src/config/navAccess.ts', 'utf8'), /permission === 'administration'\) return canOpenAdministration\(role\)/);
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /path="\/settings\/tags" element=\{<ProtectedRoute admin>/);
  assert.match(app, /if \(role === 'Field'\) return <Navigate to=\{landingPathFor\(role\)\}/);
});

test('Field may put the existing threat tag on its Field report, and nothing else', async () => {
  const api = createLocalTagsAdapter({ storage: createMemoryStorage(null), latencyMs: 0 });
  api.setRole('Field', 'Field (sample)');
  await api.addReportTag('EVT-9001', 'tag_monkey');
  assert.deepEqual(api.listEventTags('EVT-9001').map((link) => link.tagId), ['tag_monkey']);
  await assert.rejects(api.addReportTag('EVT-9001', 'tag_monkey'), /already has tags/);
  await assert.rejects(api.addReportTag('EVT-9002', 'New field tag'), /no longer exists/);
  await assert.rejects(api.addEventTag('EVT-9002', 'tag_monkey'), (error: Error & { code?: string }) => error.code === 'forbidden');
});
