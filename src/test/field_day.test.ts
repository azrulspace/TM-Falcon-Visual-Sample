import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalDeterrentApi } from '../features/deterrent/localAdapter.ts';
import { buildDeterrentSeed } from '../features/deterrent/seed.ts';
import { createBlockedStore, openBlocked, readOnlyBlockedStore } from '../features/field/blocked.ts';
import { createDraftStore } from '../features/field/drafts.ts';
import { awayText, checkParts, groupJobs, jobLists } from '../features/field/jobList.ts';
import { placeParts, streetPlace, forecastStreet } from '../features/field/place.ts';
import { addDays, clockTime, shortDay, waitingTaskIds } from '../features/field/rules.ts';
import { withSampleInspections, withSampleRequests } from '../features/field/sampleJobs.ts';
import type { Task } from '../features/field/types.ts';
import { createLocalPreventiveApi } from '../features/preventive/localAdapter.ts';
import { buildPreventiveSeed } from '../features/preventive/seed.ts';
import { createMemoryTextStorage } from '../lib/jsonStorage.ts';

const task = (id: string, status: Task['status'], dueDate: string): Task => ({ id, type: 'installation', title: id, code: id, place: null, spanId: null, dueDate, status, assigneeTeam: null, sourceId: id });

function memory(room = Infinity) {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => {
      if (value.length > room) throw new Error('QuotaExceededError');
      data.set(key, value);
    },
  };
}

test('a draft survives a reload, and is gone once it is cleared', () => {
  const storage = memory();
  createDraftStore(() => storage).write('job:a', { before: 'data:x', length: '28' });
  const reopened = createDraftStore(() => storage);
  assert.deepEqual(reopened.read('job:a'), { value: { before: 'data:x', length: '28' }, kept: true });
  assert.equal(reopened.read('job:b'), null, 'jobs do not share a draft');
  reopened.clear('job:a');
  assert.equal(createDraftStore(() => storage).read('job:a'), null);
});

test('a draft that does not fit stays in use and says it is not kept', () => {
  const store = createDraftStore(() => memory(10));
  store.write('job:a', { before: 'a photo that is far too large' });
  assert.deepEqual(store.read('job:a'), { value: { before: 'a photo that is far too large' }, kept: false });
});

test('a video is not stored with a draft, because its address ends with the page', () => {
  const storage = memory();
  createDraftStore(() => storage).write('report', { evidence: { photo: { url: 'data:x' }, video: { url: 'blob:1' } } });
  assert.deepEqual(createDraftStore(() => storage).read('report')?.value, { evidence: { photo: { url: 'data:x' }, video: null } });
});

test('a job that waits to be sent counts as done, so nobody records it twice', () => {
  const waiting = waitingTaskIds([
    { kind: 'installation', payload: { requestId: 'PPR-1' } },
    { kind: 'inspection', payload: { taskId: 'TSK-INSP-1' } },
    { kind: 'blocked', payload: { input: { taskId: 'b' } } },
    { kind: 'event', payload: {} },
  ]);
  assert.deepEqual([...waiting], ['TSK-INS-PPR-1', 'TSK-INSP-1'], 'a job that could not be done stays open');
  const tasks = [task('TSK-INS-PPR-1', 'in_progress', '2026-12-18'), task('b', 'todo', '2026-12-19'), task('d', 'done', '2026-12-10')];
  const { open, done } = jobLists(tasks, waiting);
  assert.deepEqual([open, done].map((list) => list.map((item) => item.id)), [['b'], ['TSK-INS-PPR-1', 'd']]);
});

const MANGGIS = { lat: 2.923637, lng: 101.468205 };
const KOKO = { lat: 2.9254, lng: 101.4555 };
const at = (id: string, dueDate: string, place: Task['place'], type: Task['type'] = 'installation'): Task => ({ ...task(id, 'todo', dueDate), place, type });

test('jobs at one place are together; the nearest or the most late place comes first', () => {
  const jobs = [at('a', '2026-12-20', MANGGIS), at('b', '2026-12-28', KOKO), at('c', '2026-12-28', { ...MANGGIS, lng: 101.46928 }, 'inspection'), at('d', '2026-12-29', null)];
  const ids = (options: Parameters<typeof groupJobs>[1]) => groupJobs(jobs, options).map((group) => group.jobs.map((job) => job.id));
  assert.deepEqual(ids({ from: null, sort: 'near' }), [['a', 'c'], ['b'], ['d']], 'no position: the most late first');
  assert.deepEqual(ids({ from: KOKO, sort: 'near' }), [['b'], ['a', 'c'], ['d']]);
  assert.deepEqual(ids({ from: KOKO, sort: 'late' }), [['a', 'c'], ['b'], ['d']]);
  assert.deepEqual(ids({ from: null, sort: 'late', blocked: new Set(['a', 'b']) }), [['c', 'a'], ['d'], ['b']], 'what waits for the Operator comes last');
  const [koko] = groupJobs(jobs, { from: KOKO, sort: 'near' });
  assert.deepEqual([koko.title, koko.metres], ['Jalan Koko', 0]);
});

test('a distance and a check read as people say them', () => {
  assert.deepEqual([5, 352, 1240, 12_400].map(awayText), ['You are here', '350 m away', '1.2 km away', '12 km away']);
  assert.deepEqual(checkParts('Cable: no bites, cuts or bare wire'), { name: 'Cable', good: 'No bites, cuts or bare wire' });
  assert.deepEqual(checkParts('Pole upright'), { name: 'Pole upright', good: null }, 'an item an Admin wrote in one piece');
});

test('a job that cannot be done needs a reason, waits for the Operator and closes with a new date', () => {
  const storage = createMemoryTextStorage('b');
  const store = createBlockedStore(storage, () => new Date('2026-12-28T08:00:00Z'));
  const field = { name: 'Field', role: 'Field' as const };
  const input = { taskId: 't', title: 'Install rollers', place: MANGGIS, reason: null, note: '', photo: null };
  assert.throws(() => store.save(input, field), /Choose why/);
  assert.throws(() => store.save({ ...input, reason: 'Something else' }, field), /few words/);
  assert.throws(() => store.save({ ...input, reason: 'Wrong place' }, { name: 'Viewer', role: 'Viewer' }), /cannot report/);
  store.save({ ...input, reason: 'Wrong place' }, field);
  store.save({ ...input, reason: 'Not safe now' }, field);
  assert.equal(openBlocked(store.getSnapshot().records).get('t')?.reason, 'Not safe now', 'the last reason counts, once');
  store.close('t', '2026-12-30');
  const reopened = createBlockedStore(storage).getSnapshot().records;
  assert.equal(openBlocked(reopened).size, 0);
  assert.equal(reopened[0].newDate, '2026-12-30');
  assert.throws(() => readOnlyBlockedStore.save({ ...input, reason: 'Wrong place' }, field), /Not available yet/);
});

test('only an Operator or Admin gives an approved job a new date, today or later', async () => {
  const now = new Date('2026-12-28T08:00:00Z');
  const events = [{ id: 'EVT-1001', type: 'Monkey', captured: '2026-12-26T00:00:00Z', priority: 'High' }];
  const preventive = createLocalPreventiveApi({ seed: () => withSampleRequests(buildPreventiveSeed(now, { theft: [] }), events, now), now: () => now });
  const sample = preventive.getSnapshot().requests[0];
  assert.deepEqual([sample.id, sample.stage, sample.plannedFor, preventive.getSnapshot().requests.length], ['PPR-0007', 'Approved', '2026-12-28', 7], 'a sample without its event is left out');
  preventive.setActor('Field', 'Field');
  await assert.rejects(preventive.rescheduleRequest(sample.id, '2026-12-30'));
  preventive.setActor('Operator', 'Operator');
  await assert.rejects(preventive.rescheduleRequest(sample.id, '2026-12-27'));
  assert.equal((await preventive.rescheduleRequest(sample.id, '2026-12-30')).history?.[0].action, 'New date');
  const deterrent = createLocalDeterrentApi({ seed: () => withSampleInspections(buildDeterrentSeed(), now), now: () => now });
  deterrent.setActor('Operator', 'Operator');
  assert.equal((await deterrent.rescheduleInspection('INS-0012', '2026-12-30')).plannedFor, '2026-12-30');
  await assert.rejects(deterrent.rescheduleInspection('INS-0014', '2026-12-30'), 'one that never had a date is scheduled, not moved');
});

test('days and times read as people say them, in Malaysia time', () => {
  assert.equal(shortDay('2026-12-28'), 'Mon 28 Dec');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(clockTime('2026-12-28T01:12:00Z'), '09:12');
});

test('a place has a headline and what comes after it', () => {
  assert.deepEqual(placeParts(null), { title: 'Place not known', near: null });
  assert.equal(placeParts({ lat: 3.2, lng: 101.7 }).title, 'Pin on the map');
  const parts = placeParts(streetPlace(forecastStreet('Jalan Balam')!.street));
  assert.ok(parts.title && !parts.title.includes(','));
});
