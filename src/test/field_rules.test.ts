import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMemoryAssetsAdapter } from '../features/assets/localAdapter.ts';
import { buildDeterrentSeed } from '../features/deterrent/seed.ts';
import { createLocalDeterrentApi } from '../features/deterrent/localAdapter.ts';
import { crossingSummary, protectedCables, rollerRows } from '../features/deterrent/rules.ts';
import { FIELD_CFG } from '../features/field/config.ts';
import { createFieldInspectionStore, FieldError, readOnlyFieldInspectionStore } from '../features/field/inspections.ts';
import {
  aiInsights,
  canOpenAdministration,
  deriveTasks,
  effectiveRole,
  FIELD_USERS,
  fieldActivity,
  isImpersonating,
  labelForRole,
  landingPathFor,
  splitLength,
  teamOf,
  userForAccount,
  validateFieldEvent,
  validateFieldRequest,
  validateInspectionItems,
  validateInstallation,
} from '../features/field/rules.ts';
import { createSessionStore } from '../features/field/session.ts';
import { buildManualEvent, canCreateFieldReport, canCreateManualEvent } from '../features/manualEvents/rules.ts';
import { createManualEventsStore } from '../features/manualEvents/localAdapter.ts';
import { PREDICTIONS } from '../features/predictive/data.ts';
import { createLocalPreventiveApi } from '../features/preventive/localAdapter.ts';
import { buildPreventiveSeed } from '../features/preventive/seed.ts';
import { canTakeAction } from '../features/preventive/rules.ts';
import { filterEvents } from '../data/eventSelectors.ts';
import { createMemoryTextStorage } from '../lib/jsonStorage.ts';
import { getRoleFromAccountLabel } from '../lib/permissions.ts';

const NOW = new Date('2026-12-19T10:00:00+08:00');
const TODAY = '2026-12-19';
const admin = userForAccount('Admin (sample)');
const operator = userForAccount('Operator (sample)');
const field = userForAccount('Field (sample)');

test('only Admin may view the system as another role; the label every page reads follows it', () => {
  assert.deepEqual(FIELD_USERS.filter((user) => user.canSwitchRole).map((user) => user.role), ['Admin']);
  assert.equal(effectiveRole(admin, 'Field'), 'Field');
  assert.equal(effectiveRole(operator, 'Field'), 'Operator');
  assert.equal(effectiveRole(null, 'Field'), 'Viewer');
  assert.ok(isImpersonating(admin, 'Operator'));
  assert.ok(!isImpersonating(admin, 'Admin'));
  assert.ok(!isImpersonating(field, 'Admin'));
  assert.equal(getRoleFromAccountLabel(labelForRole('Field')), 'Field');
  assert.equal(getRoleFromAccountLabel(labelForRole('Operator')), 'Operator');
  assert.equal(teamOf(admin, 'Field'), 'Field Team Alpha');
  assert.equal(teamOf(admin, 'Admin'), null);
  assert.equal(landingPathFor('Field'), '/field');
  assert.equal(landingPathFor('Operator'), '/overview');
  assert.ok(canOpenAdministration('Admin') && !canOpenAdministration('Operator') && !canOpenAdministration('Field'));
});

test('the session store keeps the role across reloads, survives bad storage and refuses a user who cannot switch', () => {
  const storage = createMemoryTextStorage(FIELD_CFG.sessionKey);
  const store = createSessionStore(storage);
  store.setViewAsRole('Field', admin);
  assert.equal(createSessionStore(storage).getSnapshot().viewAsRole, 'Field');
  assert.throws(() => store.setViewAsRole('Admin', field));
  assert.throws(() => store.setViewAsRole('Admin', null));
  store.setViewAsRole('Admin', admin);
  assert.equal(store.getSnapshot().viewAsRole, null);
  store.setViewAsRole('Operator', admin);
  store.resetRole();
  assert.equal(store.getSnapshot().viewAsRole, null);
  assert.equal(createSessionStore(createMemoryTextStorage('k', '{broken')).getSnapshot().viewAsRole, null);
  assert.equal(createSessionStore(createMemoryTextStorage('k', '{"viewAsRole":"System"}')).getSnapshot().viewAsRole, null);
});

test('the AI risk areas read the forecast: Jalan Balam 41% is high, Merbuk 39% and Kampung Medan 38% are medium', () => {
  const insights = aiInsights(PREDICTIONS.animal!.streets);
  assert.deepEqual(
    insights.map((item) => [item.kind, item.street, item.chanceYearPct]),
    [
      ['high_risk_zone', 'Jalan Balam', 41],
      ['priority_site', 'Jalan Merbuk', 39],
      ['priority_site', 'Jalan Kampung Medan', 38],
    ],
  );
  // No cable length, which is not known, and no chance, which the Field role may not see.
  for (const item of insights) assert.doesNotMatch(item.reason, /km|%/);
  assert.match(insights[0].reason, new RegExp(insights[0].cabinets[0]));
});

test('tasks come from the records: PPR-0002 and PPR-0006 are scheduled installations, nothing is invented', () => {
  const doc = buildPreventiveSeed(NOW, { theft: [] });
  const tasks = deriveTasks({ requests: doc.requests, inspections: buildDeterrentSeed().inspections, fieldInspections: [], events: [], rollerCable: new Map(), today: TODAY }, 'Field Team Alpha');
  assert.deepEqual(
    tasks.filter((task) => task.status !== 'done').map((task) => [task.sourceId, task.type, task.dueDate, task.status]),
    [
      ['PPR-0002', 'installation', '2026-12-09', 'in_progress'],
      ['PPR-0006', 'installation', '2026-12-17', 'in_progress'],
    ],
  );
  assert.equal(tasks.filter((task) => task.status === 'done').length, 4);
  // A request given to another team leaves this team's list.
  const other = doc.requests.map((item) => (item.id === 'PPR-0006' ? { ...item, assignedTeam: 'Field Team Beta' } : item));
  const mine = deriveTasks({ requests: other, inspections: [], fieldInspections: [], events: [], rollerCable: new Map(), today: TODAY }, 'Field Team Alpha');
  assert.ok(!mine.some((task) => task.sourceId === 'PPR-0006'));
  // Work without a team waits with the Operator. Only the Admin panel lists it, and the reports to verify.
  const loose = doc.requests.map((item) => ({ ...item, assignedTeam: undefined }));
  const report = { id: 'EVT-1200', source: 'Field report', state: 'New', captured: NOW.toISOString(), type: 'Monkey' };
  const sources = { requests: loose, inspections: [], fieldInspections: [], events: [report], rollerCable: new Map(), today: TODAY };
  assert.equal(deriveTasks(sources, 'Field Team Alpha').length, 0);
  assert.ok(deriveTasks(sources).some((task) => task.type === 'verify_event'));
  const activity = fieldActivity(tasks);
  assert.deepEqual([activity.running.length, activity.scheduled.length, activity.done.length], [2, 0, 4]);
});

test('a Field report needs a photo or a video, a place, an allowed threat and a level; the field app forms check their fields', () => {
  const draft = { hasEvidence: true, lat: 2.92, lng: 101.46, threatId: 'animal', level: 'Medium', note: '' };
  assert.deepEqual(validateFieldEvent(draft, ['animal', 'theft']), {});
  assert.deepEqual(Object.keys(validateFieldEvent({ ...draft, hasEvidence: false, lat: null, threatId: 'construction', level: null }, ['animal', 'theft'])).sort(), ['evidence', 'level', 'location', 'threat']);
  assert.deepEqual(Object.keys(validateFieldRequest({ eventId: null, reason: '  ' })).sort(), ['event', 'reason']);
  assert.equal(validateInspectionItems([{ label: 'a', result: 'pass', photo: null }, { label: 'b', result: null, photo: null }]), 'Answer every check with OK or Issue.');
  assert.equal(validateInspectionItems([{ label: 'a', result: 'issue', photo: null }]), 'An Issue item needs a photo.');
  assert.equal(validateInspectionItems([{ label: 'a', result: 'issue', photo: 'p' }]), undefined);
  assert.deepEqual(Object.keys(validateInstallation({ spanId: null, rollerCount: 0, protectedLengthM: null, photoBefore: null, photoAfter: 'x' })).sort(), ['length', 'photos', 'rollers', 'span']);
});

test('the protected length is split over the rollers and adds up exactly', () => {
  assert.deepEqual(splitLength(28, 4), [7, 7, 7, 7]);
  assert.deepEqual(splitLength(10, 3), [3.4, 3.3, 3.3]);
  assert.equal(splitLength(1.5, 1)[0], 1.5);
  assert.deepEqual(splitLength(5, 0), []);
});

test('Field may send a Field report but not the web manual event; it shows in the inbox as Field report', () => {
  assert.ok(canCreateFieldReport('Field') && !canCreateManualEvent('Field'));
  assert.ok(!canCreateFieldReport('Viewer'));
  const store = createManualEventsStore(undefined, () => NOW);
  const input = { siteId: 'site-tpg', lat: 2.92364, lng: 101.46714, tagIds: ['tag_monkey'], happenedAt: NOW.toISOString(), reportedAt: NOW.toISOString(), description: 'Monyet di kabel FD4', level: 'Medium' as const, acknowledge: false, photo: null, video: null };
  assert.throws(() => store.create(input, { name: 'Field', role: 'Field' }, { seq: 1200, uuid: 'u1' }));
  // Evidence is required: a photo, a video from any phone, or both.
  const video = { name: 'a.mov', type: 'video/quicktime', size: 1000, url: 'blob:x' };
  const report = { ...input, reportSource: 'field_report' as const };
  assert.throws(() => store.create(report, { name: 'Field', role: 'Field' }, { seq: 1200, uuid: 'u1' }), /Add a photo or a video/);
  assert.throws(() => store.create({ ...report, video: { ...video, type: 'video/webm' } }, { name: 'Field', role: 'Field' }, { seq: 1200, uuid: 'u1' }), /MP4 or MOV/);
  const record = store.create({ ...report, video }, { name: 'Admin', role: 'Field' }, { seq: 1200, uuid: 'u1' });
  const event = buildManualEvent(record);
  assert.equal(event.source, 'Field report');
  // The line the app adds about the AI risk area stays out of the title.
  assert.equal(buildManualEvent({ ...record, description: 'Animal and rodent\nChecked the AI risk area Jalan Balam.' }).type, 'Animal and rodent');
  assert.equal(event.threatId, 'animal');
  assert.match(event.timeline![0].text, /as Field/);
  assert.equal(filterEvents([event], { origin: 'field', now: NOW }).length, 1);
  assert.equal(filterEvents([{ ...event, source: 'Manual' }], { origin: 'field', now: NOW }).length, 0);
});

test('every request step writes history with the person and the role in use; Field records the installation', async () => {
  const api = createLocalPreventiveApi({ seed: () => buildPreventiveSeed(NOW, { theft: [] }), now: () => NOW });
  api.setActor('Field', 'Admin (sample)');
  const created = await api.createRequest({
    threatId: 'animal',
    siteId: 'site-tpg',
    event: { id: 'EVT-1059', type: 'Person on the ground', capturedAt: NOW.toISOString(), device: 'DEV-001', level: 'Low', lat: 2.923637, lng: 101.468205 },
    reason: 'Banyak monyet di Jalan Merbuk',
    source: 'ai_priority_site',
    cableId: 'cable-1',
    street: 'Jalan Merbuk',
  });
  assert.equal(created.id, 'PPR-0007');
  assert.deepEqual(created.history?.map((entry) => [entry.action, entry.by, entry.role]), [['Requested', 'Admin', 'Field']]);
  api.setActor('Operator', 'Operator (sample)');
  const approved = await api.actOnRequest(created.id, 'approve', { date: TODAY, team: 'Field Team Beta' });
  assert.equal(approved.assignedTeam, 'Field Team Beta');
  assert.deepEqual(approved.history?.map((entry) => [entry.action, entry.role]), [['Approved and scheduled', 'Operator'], ['Requested', 'Field']]);
  assert.ok(canTakeAction('Field', approved, 'record'));
  api.setActor('Field', 'Field (sample)');
  const recorded = await api.actOnRequest(created.id, 'record', { record: { rollerCode: 'ROL-0009', protectionId: 'p9', rollerCount: 2, protectedLengthM: 6, rollerCodes: ['ROL-0009', 'ROL-0010'], photosBefore: ['a'], photosAfter: ['b'] } });
  assert.equal(recorded.stage, 'Completed');
  assert.equal(recorded.record?.protectedLengthM, 6);
  assert.equal(recorded.history?.[0].action, 'Installation recorded');
  // Staging requests keep reading without history.
  assert.equal(api.getSnapshot().requests.find((item) => item.id === 'PPR-0002')?.history, undefined);
});

test('the field app records an installation and an observation: Protected cables and the success rate change', async () => {
  const assets = createMemoryAssetsAdapter();
  assets.setRole('Field', 'Field (sample)');
  const fd1 = assets.getSnapshot().cables.find((cable) => cable.code === 'FD1')!;
  for (const lengthM of splitLength(3, 2)) {
    await assets.createProtection({ typeCode: 'ROL', siteId: fd1.siteId, cableId: fd1.id, lat: 2.923624, lng: 101.46928, lengthM, installedAt: TODAY, note: '' });
  }
  const snapshot = assets.getSnapshot();
  const rows = rollerRows(snapshot.protections, snapshot.cables, []);
  const fd1Line = protectedCables(rows).find((item) => item.cableCode === 'FD1')!;
  assert.deepEqual([fd1Line.rollers, fd1Line.lengthM], [3, 4.5]);
  const deterrent = createLocalDeterrentApi({ seed: buildDeterrentSeed, now: () => NOW });
  deterrent.setActor('Field', 'Admin (sample)');
  assert.equal(crossingSummary(deterrent.getSnapshot().observations).successRate, null);
  await deterrent.recordObservation({ rollerKey: rows[0].key, status: 'successful', observedAt: '2026-12-19T09:00', animals: 0, sourceEventId: '', note: 'No animals crossed.', imageName: null, videoName: null, fromField: true });
  const saved = deterrent.getSnapshot().observations[0];
  assert.equal(saved.role, 'Field');
  assert.equal(crossingSummary(deterrent.getSnapshot().observations).successRate, 100);
});

test('a field inspection saves its four items and the events its issues created', () => {
  const store = createFieldInspectionStore(undefined, () => NOW);
  const items = FIELD_CFG.checklist.map((label, index) => ({ label, result: index === 2 ? ('issue' as const) : ('pass' as const), photo: index === 2 ? 'p' : null }));
  assert.throws(() => store.save({ taskId: 't', spanId: null, items, createdEventIds: [] }, { name: 'Viewer', role: 'Viewer' }), FieldError);
  const saved = store.save({ taskId: 'TSK-INSP-INS-0012', spanId: 'c', items, createdEventIds: ['EVT-1200'] }, { name: 'Admin', role: 'Field' });
  assert.equal(saved.id, 'FIN-0001');
  assert.deepEqual(saved.createdEventIds, ['EVT-1200']);
  assert.throws(() => readOnlyFieldInspectionStore.save({ taskId: 't', spanId: null, items, createdEventIds: [] }, { name: 'Admin', role: 'Admin' }), /Not available yet/);
});

test('field prototype data stays out of production: the stores are gated and read only there', () => {
  const inspection = readFileSync('src/features/field/inspectionStore.ts', 'utf8');
  assert.match(inspection, /preventivePreview \?/);
  assert.match(inspection, /readOnlyFieldInspectionStore/);
});
