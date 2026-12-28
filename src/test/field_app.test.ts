import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { FIELD_PATHS, FIELD_TABS, fieldScreen, movedFieldPath, sentLink, taskForm, trackerStep } from '../features/field/paths.ts';
import { directionsUrl, forecastStreet, placeName, streetPlace } from '../features/field/place.ts';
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

test('the queue keeps a photo but not the page address of a video', () => {
  const storage = createMemoryTextStorage('q');
  createQueueStore(storage).enqueue('event', 'one', { photo: { url: 'data:image/jpeg;base64,x' }, video: { name: 'a.mov', url: 'blob:http://localhost/1' } });
  assert.deepEqual(createQueueStore(storage).getSnapshot().items[0].payload, { photo: { url: 'data:image/jpeg;base64,x' }, video: { name: 'a.mov', url: null } });
});

test('field screens have a title, a tab, a layout and a way back on sub screens', () => {
  assert.deepEqual(FIELD_TABS.map((tab) => tab.id), ['jobs', 'new', 'sent']);
  assert.deepEqual(fieldScreen('/field'), { title: 'Jobs', tab: 'jobs', back: null, layout: 'list' });
  assert.equal(fieldScreen('/field/map').layout, 'map');
  assert.deepEqual(fieldScreen('/field/create/event'), { title: 'Report a problem', tab: 'new', back: '/field/create', layout: 'job' });
  assert.equal(fieldScreen('/field/requests/PPR-0002').title, 'PPR-0002');
  assert.equal(fieldScreen(FIELD_PATHS.install('PPR-0002')).taskId, 'TSK-INS-PPR-0002');
  assert.equal(fieldScreen(FIELD_PATHS.install('PPR-0002')).back, '/field', 'back from the work goes to the jobs');
  assert.equal(fieldScreen(FIELD_PATHS.area('Jalan Balam')).title, 'Jalan Balam');
  assert.deepEqual([trackerStep(null), trackerStep('Requested'), trackerStep('Approved'), trackerStep('Completed'), trackerStep('Rejected')], [0, 1, 3, 4, 0]);
  const task = (patch: Partial<Task>): Task => ({ id: 't', type: 'installation', title: '', code: 'PPR-0002', place: null, spanId: null, dueDate: '2026-12-19', status: 'in_progress', assigneeTeam: null, sourceId: 'PPR-0002', ...patch });
  assert.equal(taskForm(task({})), '/field/tasks/TSK-INS-PPR-0002/install');
  assert.equal(taskForm(task({ status: 'done' })), null);
  assert.equal(taskForm(task({ type: 'inspection', id: 'TSK-INSP-INS-0003' })), '/field/tasks/TSK-INSP-INS-0003/inspect');
  assert.equal(taskForm(task({ type: 'verify_event' })), null);
  assert.equal(sentLink({ target: { type: 'request', id: 'PPR-0007' } }), '/field/requests/PPR-0007');
  assert.equal(sentLink({ target: null }), null);
});

test('addresses of the earlier field app open the same work', () => {
  assert.equal(movedFieldPath('/field/requests'), '/field/activity');
  assert.equal(movedFieldPath('/field/requests/new', '?event=EVT-0490'), '/field/create/roller?event=EVT-0490');
  assert.equal(movedFieldPath('/field/schedule'), '/field');
  assert.equal(movedFieldPath('/field/schedule/PPR-0002/record'), '/field/tasks/TSK-INS-PPR-0002/install');
  assert.equal(movedFieldPath('/field/inspect/TSK-INSP-INS-0003'), '/field/tasks/TSK-INSP-INS-0003/inspect');
  assert.equal(movedFieldPath('/field/tasks', '?show=done'), '/field?show=done');
  assert.equal(movedFieldPath('/field/create/work'), '/field');
  assert.equal(movedFieldPath('/field/anything'), null);
});

test('every field route of the paths file exists in App', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const patterns = [...app.matchAll(/path="(\/field[^"]*)"/g)].map((match) => match[1]).filter((path) => !path.endsWith('*'));
  const matches = (path: string) => patterns.some((pattern) => new RegExp(`^${pattern.replace(/:\w+/g, '[^/]+')}$`).test(path.split('?')[0]));
  const links = [FIELD_PATHS.home, FIELD_PATHS.jobsDone, FIELD_PATHS.task('T'), FIELD_PATHS.install('P'), FIELD_PATHS.inspect('T'), FIELD_PATHS.map, FIELD_PATHS.activity, FIELD_PATHS.create, FIELD_PATHS.newEvent(), FIELD_PATHS.newRequest(), FIELD_PATHS.newInspection(), FIELD_PATHS.newObservation(), FIELD_PATHS.area('Jalan Balam'), FIELD_PATHS.event('E'), FIELD_PATHS.request('P'), FIELD_PATHS.inspection('I'), FIELD_PATHS.span('c'), FIELD_PATHS.profile];
  for (const link of links) assert.ok(matches(link), `${link} has a route`);
});

test('an AI risk area gets the middle of its first drawn cabinet area as its place', () => {
  const balam = forecastStreet('Jalan Balam');
  assert.equal(balam?.year, 0.41);
  const place = streetPlace(balam!.street);
  assert.ok(place, 'Jalan Balam has a place');
  assert.ok(place!.lat > 2.8 && place!.lat < 3.0 && place!.lng > 101.4 && place!.lng < 101.6);
  assert.equal(forecastStreet('Jalan Tiada'), null);
  assert.equal(streetPlace({ areas: ['TPG_NONE'] }), null);
  assert.match(placeName(place)!, /C\d{3}/);
  assert.equal(placeName({ lat: 3.2, lng: 101.7 }), null);
  assert.equal(directionsUrl({ lat: 2.92, lng: 101.46 }), 'https://www.google.com/maps/dir/?api=1&destination=2.920000,101.460000');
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
