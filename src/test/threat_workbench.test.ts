import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { events, type FalconEvent } from '../data/events.ts';
import { camerasOf, eventSourceText, matchEvent, sourceCounts } from '../data/eventSelectors.ts';
import { sampleNote, type ImpactRow } from '../features/deterrent/impact.ts';
import { buildPreventiveSeed } from '../features/preventive/seed.ts';
import { parseRequestView, requestsInOrder } from '../features/preventive/rules.ts';
import type { InstallationRequest, RequestStage } from '../features/preventive/types.ts';
import { DEFAULT_SITE_ID } from '../features/sites/config.ts';
import { ofSite } from '../features/sites/rules.ts';
import { BUKIT_RAJA_SITE_ID } from '../features/sites/seed.ts';
import { eventListOrigin } from '../features/threats/eventOrigin.ts';
import { parseExplore, viewTickets } from '../features/threats/history/explore/model.ts';
import { parseHistory } from '../features/threats/history/explore/query.ts';
import { hotspotPath, parseHotspotTarget } from '../features/threats/hotspots/zones.ts';
import { movedThreatPath } from '../features/threats/moved.ts';
import { canThreat, eventListPath, firstPage, groupCount, preventiveStart, threatPage, threatPagePath, threatSections, threatsWith, usesWorkbench } from '../features/threats/rules.ts';
import { busiestTime, parseSummaryScope, summaryFacts } from '../features/threats/summary.ts';
import type { ThreatId } from '../features/threats/types.ts';

const A = '/threats/animal';

test('animal has three groups, the other threats keep theirs', () => {
  const shape = (id: ThreatId) => threatSections(id).map((s) => `${s.id}:${s.pages.map((p) => p.id)}`);
  assert.deepEqual(shape('animal'), ['patterns:summary,hotspots,history,predictive', 'events:list,live', 'protection:requests,inventory,effectiveness,design']);
  assert.deepEqual(shape('theft'), ['analysis:events,predictive', 'deterrent:methods', 'preventive:workflow']);
  assert.deepEqual(shape('construction'), ['analysis:events,predictive']);
  assert.deepEqual([preventiveStart('animal'), preventiveStart('theft')], ['requests', 'workflow']);
});

test('links name a page, not its group', () => {
  assert.equal(threatPagePath('animal', 'predictive'), '/threats/animal/patterns/predictive');
  assert.equal(threatPagePath('theft', 'predictive'), '/threats/theft/analysis/predictive');
  assert.equal(eventListPath('animal'), '/threats/animal/events/list');
  assert.equal(eventListPath('theft'), '/threats/theft/analysis/events');
});

const MOVED: Array<[string, string]> = [
  ['analysis/history?by=weekday', 'patterns/history?by=weekday'],
  ['analysis/hotspots?via=history', 'patterns/hotspots?via=history'],
  ['analysis/predictive', 'patterns/predictive'],
  ['analysis/events?risk=high', 'events/list?risk=high'],
  ['analysis/live', 'events/live'],
  ['analysis', 'patterns/summary'],
  ['deterrent/inventory', 'protection/inventory'],
  ['deterrent/design/roller', 'protection/design/roller'],
  ['deterrent/effectiveness/ROL-0005', 'protection/effectiveness/ROL-0005'],
  ['preventive/requests?new=1', 'protection/requests?new=1'],
  ['preventive/requests/PPR-0002', 'protection/requests/PPR-0002'],
  ['preventive/requests/PPR-0002/record', 'protection/requests/PPR-0002/record'],
  ['preventive/schedule', 'protection/requests?view=calendar'],
  ['deterrent', 'protection/requests'],
  ['preventive', 'protection/requests'],
  ['analytics', 'patterns/history'],
  ['configuration', 'patterns/history'],
  ['assets', 'patterns/history'],
  ['cases', 'events/list'],
  ['devices', 'events/live'],
  ['protections', 'protection/inventory'],
  ['deterrent/installations', 'protection/inventory'],
  ['deterrent/cables', 'protection/inventory?view=cables'],
];

test('every old animal address opens its new page in one step', () => {
  for (const [from, to] of MOVED) {
    const [path, query] = from.split('?');
    const moved = movedThreatPath(`${A}/${path}`, query ? `?${query}` : '');
    assert.equal(moved, `${A}/${to}`, from);
    assert.equal(movedThreatPath(moved!.split('?')[0], ''), null, `${from} moves once`);
  }
  assert.equal(movedThreatPath('/threats/theft/analysis/events', ''), null);
  assert.equal(movedThreatPath('/threats/theft/preventive/workflow', ''), null);
});

test('back to the event list works from an address saved before the move', () => {
  const origin = eventListOrigin(`${A}/analysis/events?risk=high`);
  assert.equal(origin.to, `${A}/events/list?risk=high`);
  assert.deepEqual(origin.crumbs.map((c) => c.label), ['Animal and rodent', 'Events', 'Event list']);
});

test('Create event opened outside a list leads back to that page', () => {
  const origin = eventListOrigin(hotspotPath('ticketCabinets', 'TPG_C022'));
  assert.equal(origin.to, `${A}/patterns/hotspots?level=ticketCabinets&zone=TPG_C022`);
  assert.deepEqual(origin.crumbs.map((c) => c.label), ['Animal and rodent', 'Patterns', 'Hotspots']);
  // The button is on every page of Patterns and Events, so it must save where it was pressed.
  const page = readFileSync(new URL('../pages/ThreatPage.tsx', import.meta.url), 'utf8');
  assert.match(page, /setItem\('last_inbox_url', location\.pathname \+ location\.search\);\s+navigate\(`\/events\/new/);
});

test('an operator requests rollers for animal only, and may approve', () => {
  assert.deepEqual(threatsWith('Operator', 'preventive.request'), ['animal']);
  assert.ok(canThreat('Operator', 'animal', 'preventive.approve'));
  assert.ok(!canThreat('Operator', 'animal', 'preventive.record'));
  assert.deepEqual(threatsWith('Viewer', 'preventive.request'), []);
  assert.deepEqual(threatsWith('Field', 'preventive.request'), ['animal']);
});

const req = (id: string, stage: RequestStage, requestedAt: string, plannedFor?: string) => ({ id, stage, requestedAt, plannedFor }) as InstallationRequest;

test('requests: waiting for approval, then the most late, then the rest newest first', () => {
  const list = [
    req('done-old', 'Completed', '2026-12-08T14:25:00+08:00', '2026-12-09'),
    req('soon', 'Approved', '2026-12-16T16:42:00+08:00', '2026-12-17'),
    // 23:00 on the 14th in UTC is 07:00 on the 15th in MYT, so it is newer than 06:00 MYT.
    req('utc', 'Rejected', '2026-12-14T23:00:00.000Z'),
    req('myt', 'Completed', '2026-12-15T06:00:00+08:00', '2026-12-17'),
    req('late', 'Approved', '2026-12-08T14:30:00+08:00', '2026-12-09'),
    req('new', 'Requested', '2026-12-20T09:00:00+08:00'),
  ];
  assert.deepEqual(requestsInOrder(list).map((r) => r.id), ['new', 'late', 'soon', 'utc', 'myt', 'done-old']);
});

test('the requests address: unknown values fall back to the full list', () => {
  const read = (q: string) => parseRequestView(new URLSearchParams(q));
  assert.deepEqual(read('stage=Approved'), { view: 'list', stage: 'Approved' });
  assert.deepEqual(read('view=calendar'), { view: 'calendar', stage: null });
  assert.deepEqual(read('stage=Late&view=map'), { view: 'list', stage: null });
});

test('an old schedule link opens the calendar and keeps its query', () => {
  assert.equal(movedThreatPath(`${A}/preventive/schedule`, '?from=mail'), `${A}/protection/requests?view=calendar&from=mail`);
});

test('group tabs count open work and stay quiet at zero', () => {
  assert.equal(groupCount('events', { pending: 487, openRequests: 2 }), '487 new');
  assert.equal(groupCount('protection', { pending: 487, openRequests: 2 }), '2 open');
  assert.equal(groupCount('patterns', { pending: 487, openRequests: 2 }), undefined);
  assert.equal(groupCount('events', { pending: 0, openRequests: 0 }), undefined);
  assert.deepEqual((['animal', 'theft', 'construction'] as const).map(usesWorkbench), [true, false, false]);
});

const animalEvents = events.filter((e) => e.threatId === 'animal');

test('the line under an event id says where the event came from', () => {
  assert.equal(eventSourceText({ origin: 'camera', source: 'Edge service', device: 'DEV-001' }), 'Camera DEV-001');
  assert.equal(eventSourceText({ origin: 'manual', source: 'Manual', device: '' }), 'Reported by a person');
  assert.equal(eventSourceText({ origin: 'manual', source: 'Field report', device: '' }), 'Field report');
  assert.equal(eventSourceText({ origin: undefined, source: 'Edge service', device: '' }), 'Camera');
});

test('people holds manual events and field reports', () => {
  assert.deepEqual(sourceCounts(animalEvents), { all: 490, camera: 485, manual: 5 });
  const field = { ...animalEvents[0], origin: 'manual', source: 'Field report' } as FalconEvent;
  assert.ok(matchEvent(field, { origin: 'manual' }) && matchEvent(field, { origin: 'field' }) && !matchEvent(field, { origin: 'camera' }));
});

test('the camera filter needs two cameras', () => {
  assert.deepEqual(camerasOf(animalEvents), ['DEV-001']);
  assert.deepEqual(camerasOf([...animalEvents, { ...animalEvents[0], device: 'DEV-003' }]), ['DEV-001', 'DEV-003']);
});

test('hotspots open on a level and place from the address', () => {
  const read = (path: string) => parseHotspotTarget(new URLSearchParams(path.split('?')[1]));
  assert.ok(hotspotPath('ticketCabinets', 'TPG_C022').startsWith(`${A}/patterns/hotspots?`));
  assert.deepEqual(read(hotspotPath('ticketCabinets', 'TPG_C022')), { level: 'ticketCabinets', id: 'TPG_C022' });
  assert.equal(read('x?zone=TPG_C022'), null);
  assert.equal(read('x?level=cabinets&zone=TPG_C022'), null);
  assert.deepEqual(read('x?level=streets'), { level: 'streets', id: null });
});

const requests = buildPreventiveSeed(new Date('2026-12-24T10:00:00+08:00'), { theft: [] }).requests;
const cameras = [{ type: 'Camera', connectivityState: 'online' }, { type: 'Camera', connectivityState: 'offline' }, { type: 'Sensor', connectivityState: 'online' }];
const facts = (over: Partial<Parameters<typeof summaryFacts>[0]> = {}) => summaryFacts({ role: 'Operator', events: animalEvents, requests, devices: cameras, today: '2026-12-24', siteId: DEFAULT_SITE_ID, ...over });

test('summary: the figures and where they lead', () => {
  const { patterns, events: review, cameras: watching, protection } = facts();
  // Each scope keeps to one place, and its links open History, Hotspots and Predictive on that place.
  assert.deepEqual(patterns?.national, {
    tickets: 10103,
    busiest: { start: 9, end: 12, tickets: 1995, to: `${A}/patterns/history?f.block=9` },
    state: { name: 'Sabah', tickets: 2778, to: `${A}/patterns/history?state=sabah` },
    exchange: { code: 'KGU', name: 'Keningau', tickets: 246, to: `${A}/patterns/history?exchange=KGU` },
  });
  assert.deepEqual(patterns?.site, {
    tickets: 28,
    busiest: { start: 6, end: 12, tickets: 16, to: `${A}/patterns/history?exchange=TPG&f.block=6%7C9` },
    cabinet: { id: 'TPG_C022', tickets: 4, noCabinet: 12, to: hotspotPath('ticketCabinets', 'TPG_C022') },
    forecast: { about: 'About 1', chance: '69%', tickets: 15, period: 'Nov 2025 to Oct 2026', to: `${A}/patterns/predictive` },
  });
  assert.deepEqual(review, { highPending: 2, pending: 487, total: 490, toHigh: `${A}/events/list?risk=high&ack=pending`, toPending: `${A}/events/list?ack=pending` });
  assert.deepEqual(watching, { online: 1, total: 2, to: `${A}/events/live` });
  assert.deepEqual(protection, { late: { count: 2, days: [15, 7], teams: ['Field Team Alpha'] }, scheduled: 2, toApproved: `${A}/protection/requests?stage=Approved` });
});

test('summary: nothing to do, no team and no camera are said as they are', () => {
  const none = facts({ events: [], requests: [], devices: [] });
  assert.deepEqual([none.events?.pending, none.protection?.late.count, none.protection?.scheduled, none.cameras?.total], [0, 0, 0, 0]);
  const noTeam = facts({ requests: requests.map((r) => ({ ...r, assignedTeam: undefined })) });
  assert.deepEqual(noTeam.protection?.late, { count: 2, days: [15, 7], teams: [] });
});

test('every pattern link to History opens the tickets of its figure', () => {
  const { national, site } = facts().patterns!;
  for (const { tickets, to } of [national.busiest, national.state, national.exchange, site!.busiest]) {
    const params = new URLSearchParams(to.split('?')[1]);
    const { query } = parseExplore(params, parseHistory(params).query.filters);
    assert.equal(viewTickets(query).length, tickets, to);
  }
});

test('busiest time joins blocks next to each other with the same count', () => {
  const at = (...hours: number[]) => hours.map((hour) => ({ hour }));
  assert.deepEqual(busiestTime(at(7, 8, 10, 11, 20)), { start: 6, end: 12, tickets: 4 });
  assert.deepEqual(busiestTime(at(1, 9, 10)), { start: 9, end: 12, tickets: 2 });
  assert.deepEqual(busiestTime(at(22, 23)), { start: 21, end: 24, tickets: 2 });
  // Two separate peaks are not one time: the first is named.
  assert.deepEqual(busiestTime(at(1, 9)), { start: 0, end: 3, tickets: 1 });
});

test('summary scope: the site of the header unless the address asks for all of Malaysia', () => {
  assert.equal(parseSummaryScope(new URLSearchParams()), 'site');
  assert.equal(parseSummaryScope(new URLSearchParams('scope=national')), 'national');
  assert.equal(parseSummaryScope(new URLSearchParams('scope=nope')), 'site');
});

test('a site without fault tickets never shows the figures of another site', () => {
  for (const siteId of [BUKIT_RAJA_SITE_ID, undefined]) {
    const { patterns } = facts({ siteId });
    assert.equal(patterns?.site, null);
    assert.equal(patterns?.national.tickets, 10103);
  }
});

test('the page keeps to the records of the site in the header', () => {
  const at = (siteId: string | undefined) => facts({ siteId, events: ofSite(animalEvents, siteId), requests: ofSite(requests, siteId), devices: [] });
  assert.equal(at(DEFAULT_SITE_ID).events?.total, 490);
  assert.equal(at(DEFAULT_SITE_ID).protection?.late.count, 2);
  // A site without records, and a site that no longer exists, show nothing of another site.
  for (const siteId of [BUKIT_RAJA_SITE_ID, undefined]) {
    assert.deepEqual([at(siteId).events?.pending, at(siteId).events?.total, at(siteId).protection?.late.count, at(siteId).protection?.scheduled], [0, 0, 0, 0]);
  }
  assert.deepEqual(ofSite([{ siteId: undefined }, { siteId: null }], undefined), []);
});

test('effectiveness says when its figures come from sample checks', () => {
  const row = (sample: boolean, result = 'working') => ({ result, next: null, sample }) as ImpactRow;
  assert.equal(sampleNote([row(true), row(true)]), 'Sample figures: no real check is recorded yet.');
  assert.equal(sampleNote([row(true), row(false)]), '1 of 2 compared installations uses sample counts.');
  assert.equal(sampleNote([row(true), row(true), row(false)]), '2 of 3 compared installations use sample counts.');
  assert.equal(sampleNote([row(false)]), null);
  assert.equal(sampleNote([]), null);
});

test('animal opens on Summary for every role that may see it', () => {
  const [patterns] = threatSections('animal');
  for (const role of ['Admin', 'Operator', 'System', 'Viewer', 'Field'] as const) assert.equal(firstPage(role, 'animal', patterns).id, 'summary', role);
  assert.equal(threatPage('animal', 'patterns', 'summary')?.requires, 'analytics.view');
});
