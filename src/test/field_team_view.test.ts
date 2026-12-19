import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_CFG } from '../features/field/config.ts';
import { addDays, FIELD_USERS, homeSummary, teamOf } from '../features/field/rules.ts';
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

test('addDays crosses months and years', () => {
  assert.equal(addDays('2026-12-29', 7), '2027-01-05');
  assert.equal(addDays('2026-02-27', 2), '2026-03-01');
});

test('home summary counts today, own open requests and the team installations of the next 7 days', () => {
  const task = (id: string, status: Task['status'], dueDate: string): Task => ({ id, type: 'installation', title: id, spanId: null, poleId: null, dueDate, status, assigneeTeam: null, sourceId: id });
  const tasks = [task('a', 'in_progress', '2026-12-18'), task('b', 'todo', '2026-12-19'), task('c', 'todo', '2026-12-25'), task('d', 'done', '2026-12-19')];
  const base = { threatId: 'animal' as const, siteId: 'site-tpg' };
  const requests = [
    { ...base, stage: 'Requested' as const, requestedBy: 'Admin' },
    { ...base, stage: 'Completed' as const, requestedBy: 'Admin' },
    { ...base, stage: 'Approved' as const, requestedBy: 'Field', plannedFor: '2026-12-22', assignedTeam: 'Field Team Alpha' },
    { ...base, stage: 'Approved' as const, requestedBy: 'Field', plannedFor: '2026-12-23', assignedTeam: 'Field Team Beta' },
    { ...base, stage: 'Approved' as const, requestedBy: 'Field', plannedFor: '2027-01-10', assignedTeam: 'Field Team Alpha' },
    { ...base, siteId: 'other', stage: 'Requested' as const, requestedBy: 'Admin' },
  ];
  assert.deepEqual(homeSummary(tasks, requests, { me: 'Admin', team: 'Field Team Alpha', siteId: 'site-tpg', today: '2026-12-19' }), { today: 2, myOpenRequests: 1, nextWeek: 1 });
});
