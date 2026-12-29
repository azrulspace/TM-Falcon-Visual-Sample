import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_CFG } from '../features/field/config.ts';
import { FIELD_ACCESS, fieldCan, grantedAccess } from '../features/field/access.ts';
import { canOpenRequest, dueText, FIELD_USERS, groupPlaces, homeSummary, sentBy, sentOfKind, taskLists, teamOf, type MapItem } from '../features/field/rules.ts';
import { createSessionStore } from '../features/field/session.ts';
import type { Task } from '../features/field/types.ts';
import { createMemoryTextStorage } from '../lib/jsonStorage.ts';

const admin = FIELD_USERS.find((user) => user.role === 'Admin')!;
const field = FIELD_USERS.find((user) => user.role === 'Field')!;

test('Admin switches to Field as a chosen team; the team is kept and cleared with the role', () => {
  const storage = createMemoryTextStorage(FIELD_CFG.sessionKey);
  const store = createSessionStore(storage);
  store.setViewAsRole('Field', admin, 'Field Team Beta');
  assert.deepEqual(store.getSnapshot(), { viewAsRole: 'Field', viewAsTeam: 'Field Team Beta' });
  assert.equal(createSessionStore(storage).getSnapshot().viewAsTeam, 'Field Team Beta');
  store.setViewAsRole('Operator', admin, 'Field Team Beta');
  assert.equal(store.getSnapshot().viewAsTeam, null);
  store.setViewAsRole('Field', admin, 'Team X');
  assert.equal(store.getSnapshot().viewAsTeam, null);
  store.resetRole();
  assert.deepEqual(store.getSnapshot(), { viewAsRole: null, viewAsTeam: null });
});

test('the team in use: the chosen team for an Admin as Field, the own team for a Field user', () => {
  assert.equal(teamOf(admin, 'Field', 'Field Team Beta'), 'Field Team Beta');
  assert.equal(teamOf(admin, 'Field', null), 'Field Team Alpha');
  assert.equal(teamOf(admin, 'Admin', 'Field Team Beta'), null);
  assert.equal(teamOf(field, 'Field', 'Field Team Beta'), field.teamName);
});

const task = (id: string, status: Task['status'], dueDate: string): Task => ({ id, type: 'installation', title: id, code: id, place: null, spanId: null, dueDate, status, assigneeTeam: null, sourceId: id });

test('the role access is the one of sysadmin: 12 of 34, and no review, risk or live video', () => {
  const items = FIELD_ACCESS.flatMap((group) => [...group.items]);
  assert.equal(items.length, 34);
  assert.equal(items.filter((item) => item.granted).length, 12);
  assert.deepEqual(FIELD_ACCESS.map((group) => group.items.filter((item) => item.granted).length), [2, 0, 1, 6, 2, 1, 0, 0]);
  assert.ok(fieldCan('events.create') && fieldCan('inspection.schedule') && fieldCan('map.view'));
  assert.ok(!fieldCan('events.acknowledge') && !fieldCan('risk.view') && !fieldCan('protection.approve') && !fieldCan('devices.live'));
  assert.deepEqual(grantedAccess().map((group) => group.name), ['Event inbox', 'Assets', 'Passive protection', 'Devices', 'Asset and Device Maps']);
});

test('a due date reads as people say it', () => {
  const today = '2026-12-19';
  assert.deepEqual(dueText(task('a', 'in_progress', '2026-12-07'), today), { text: '12 days late', tone: 'late' });
  assert.equal(dueText(task('a', 'in_progress', '2026-12-18'), today).text, '1 day late');
  assert.equal(dueText(task('a', 'in_progress', today), today).text, 'Today');
  assert.equal(dueText(task('a', 'todo', '2026-12-20'), today).text, 'Tomorrow');
  assert.equal(dueText(task('a', 'todo', '2027-01-02'), today).text, 'In 14 days');
  assert.equal(dueText(task('a', 'done', '2026-12-07'), today).text, 'Done');
});

test('activity lists what this person sent from this site, newest first, in words a field person needs', () => {
  const roller = { code: 'ROL-0001', cableId: 'c1', siteId: 'site-tpg' };
  const event = { type: 'Monkey', source: 'Field report', createdBy: 'Field', captured: '2026-12-10T00:00:00Z', siteId: 'site-tpg' };
  const request = { requestedBy: 'Field', siteId: 'site-tpg', lat: 2.92, lng: 101.46, event: { id: 'EVT-1', type: 'Monkey', capturedAt: '', device: null, level: null }, plannedFor: '2026-12-29' };
  const inspection = { rollerKey: 'r1', requestedBy: 'Field', plannedFor: undefined };
  const sent = sentBy(
    {
      events: [{ ...event, id: 'EVT-1', state: 'New' }, { ...event, id: 'EVT-2', state: 'New', createdBy: 'Admin' }, { ...event, id: 'EVT-3', state: 'New', siteId: 'other' }],
      requests: [{ ...request, id: 'PPR-1', stage: 'Approved', requestedAt: '2026-12-12T00:00:00Z' }, { ...request, id: 'PPR-2', stage: 'Requested', requestedAt: '2026-12-13T00:00:00Z' }],
      inspections: [
        { ...inspection, id: 'INS-1', status: 'Returned', reason: 'Loose', requestedAt: '2026-12-11T00:00:00Z' },
        { ...inspection, id: 'INS-2', status: 'Completed', reason: 'Installed in good condition', requestedAt: '2026-12-14T00:00:00Z' },
      ],
      observations: [{ id: 'OBS-1', rollerKey: 'r1', by: 'Field', at: '2026-12-15T00:00:00Z' }],
      rollers: new Map([['r1', roller]]),
    },
    { me: 'Field', siteId: 'site-tpg' },
  );
  assert.deepEqual(sent.map((item) => [item.id, item.status]), [['OBS-1', 'Saved'], ['PPR-2', 'Waiting for approval'], ['PPR-1', 'Scheduled 29 Dec'], ['INS-1', 'Returned to you'], ['EVT-1', 'Waiting for review']]);
  const tasks = [task('a', 'in_progress', '2026-12-18'), task('b', 'todo', '2026-12-19'), task('c', 'todo', '2026-12-25'), task('d', 'done', '2026-12-19')];
  const ids = (lists: ReturnType<typeof taskLists>) => [lists.today, lists.upcoming, lists.done].map((list) => list.map((item) => item.id));
  assert.deepEqual(ids(taskLists(tasks, '2026-12-19')), [['a', 'b'], ['c'], ['d']]);
  assert.deepEqual(ids(taskLists(tasks, '2026-12-19', new Set(['b']), new Set(['a']))), [['a'], ['c'], ['b', 'd']], 'a record that waits to be sent counts as done');
  assert.deepEqual(ids(taskLists(tasks, '2026-12-19', new Set(), new Set(['a']))), [['b', 'a'], ['c'], ['d']], 'what waits for the Operator comes last');
  assert.deepEqual(homeSummary(taskLists(tasks, '2026-12-19'), sent), { today: 2, upcoming: 1, waiting: 2 });
});

test('a task that could not be done shows in Activity with its own kind of work', () => {
  const job = { title: 'Install rollers', place: null, note: '', photo: null, reason: 'Not safe now' as const, by: 'Field', at: '2026-12-10T00:00:00Z' };
  const sent = sentBy(
    {
      events: [], requests: [], inspections: [], observations: [], rollers: new Map(),
      blocked: [{ ...job, id: 'CND-0001', taskId: 'TSK-INS-PPR-0001' }, { ...job, id: 'CND-0002', taskId: 'TSK-INSP-INS-0001', closedAt: '2026-12-11T00:00:00Z', newDate: '2026-12-30' }, { ...job, id: 'CND-0003', taskId: 'x', by: 'Other' }],
    },
    { me: 'Field', siteId: 'site-tpg' },
  );
  assert.deepEqual(sent.map((item) => [item.id, item.status]), [['CND-0002', 'Scheduled 30 Dec'], ['CND-0001', 'Waiting for a new date']]);
  assert.deepEqual(sentOfKind(sent, 'roller').map((item) => item.id), ['CND-0001']);
  assert.deepEqual(sentOfKind(sent, 'check').map((item) => item.id), ['CND-0002']);
  assert.deepEqual([sentOfKind(sent, 'event').length, sentOfKind(sent, null).length], [0, 2]);
});

test('a request opens for the person who sent it and for the team that does it, for nobody else', () => {
  const request = { requestedBy: 'Field', assignedTeam: 'Field Team Beta' };
  assert.ok(canOpenRequest(request, 'Field', 'Field Team Alpha'));
  assert.ok(canOpenRequest(request, 'Other', 'Field Team Beta'));
  assert.ok(!canOpenRequest(request, 'Other', 'Field Team Alpha'));
  assert.ok(!canOpenRequest({ requestedBy: 'Field' }, 'Other', null));
});

test('things at one place share one circle on the map, and none is lost', () => {
  const item = (id: string, layer: MapItem['layer'], lat: number): MapItem => ({ id, layer, lat, lng: 101.46, title: id, detail: '', to: null });
  const places = groupPlaces([item('a', 'tasks', 2.92), item('b', 'rollers', 2.92005), item('c', 'devices', 2.93)]);
  assert.deepEqual(places.map((place) => place.items.map((entry) => entry.id)), [['a', 'b'], ['c']]);
});
