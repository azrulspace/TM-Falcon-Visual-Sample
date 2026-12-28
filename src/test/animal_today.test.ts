import test from 'node:test';
import assert from 'node:assert/strict';
import type { FalconEvent } from '../data/events.ts';
import { impactRows } from '../features/deterrent/impact.ts';
import { SAMPLE_CHECKS } from '../features/deterrent/impactSamples.ts';
import { rollerRows } from '../features/deterrent/rules.ts';
import { buildDeterrentSeed } from '../features/deterrent/seed.ts';
import { createMemoryAssetsAdapter } from '../features/assets/localAdapter.ts';
import { buildPreventiveSeed } from '../features/preventive/seed.ts';
import { allPending, animalReports, comingUp, REPORTS_PATH, todayRows, waitingCount, type TodayInput } from '../features/threats/today.ts';
import { threatPage } from '../features/threats/rules.ts';

const TODAY = '2026-12-28';
const event = (id: string, state: string, priority: string) => ({ id, state, priority, captured: '2026-12-27T10:00:00Z' }) as FalconEvent;
const EVENTS = [event('EVT-1', 'New', 'High'), event('EVT-2', 'Acknowledged', 'High'), event('EVT-3', 'New', 'Low')];

function input(over: Partial<TodayInput> = {}): TodayInput {
  const assets = createMemoryAssetsAdapter().getSnapshot();
  const { requests } = buildPreventiveSeed(new Date(`${TODAY}T10:00:00+08:00`), { theft: [] });
  const rollers = rollerRows(assets.protections, assets.cables, requests);
  const { inspections, observations } = buildDeterrentSeed();
  return { role: 'Operator', today: TODAY, events: EVENTS, cameras: [{ identifier: 'DEV-001', connectivityState: 'online' }], requests, rollers, inspections, impact: impactRows(rollers, observations, SAMPLE_CHECKS, TODAY), ...over };
}

test('today lists the waiting work in order and leaves out what is empty', () => {
  assert.deepEqual(todayRows(input()).map((row) => row.title), ['1 high risk event', '2 installations late', '3 effectiveness checks overdue', '2 rollers under repair']);
  assert.deepEqual(todayRows(input({ events: [], requests: [], rollers: [], inspections: [], impact: [] })), []);
});

test('today: an acknowledged high risk event is not waiting, and the rest stay on their own line', () => {
  assert.equal(todayRows(input({ events: [EVENTS[1]] })).some((row) => row.key === 'high'), false);
  assert.equal(allPending(EVENTS), 2, 'the same count as the list it opens');
  assert.equal(allPending([EVENTS[0]]), 0, 'only high risk events: the row above says it');
});

test('today: an installation is late from the day after its date', () => {
  const late = (over?: Partial<TodayInput>) => todayRows(input(over)).find((row) => row.key === 'late');
  assert.equal(late()?.summary, 'Oldest 19 days');
  assert.equal(late({ today: '2026-12-09' }), undefined, 'due today is not late');
  assert.equal(late({ today: '2026-12-10' })?.title, '1 installation late');
});

test('today: overdue checks name the oldest', () => {
  assert.equal(todayRows(input()).find((row) => row.key === 'checks')?.summary, 'Oldest 7 days');
});

test('today: the tab counts records', () => {
  assert.equal(waitingCount(todayRows(input())), 8);
});

test('today: hundreds of records stay one line per kind that names the longest wait', () => {
  const base = input();
  const many = Array.from({ length: 500 }, (_, i) => ({ ...event(`EVT-${i}`, 'New', 'High'), captured: new Date(Date.parse('2026-12-01T00:00:00Z') + i * 3_600_000).toISOString() }));
  const requests = Array.from({ length: 200 }, (_, i) => ({ ...base.requests[0], id: `PPR-${i}`, stage: 'Approved' as const, plannedFor: i % 2 ? '2026-11-13' : '2026-12-20', assignedTeam: `Team ${i % 3}` }));
  const rows = todayRows({ ...base, events: [...many].reverse(), requests });
  assert.deepEqual(rows.map((row) => row.key), ['high', 'late', 'checks', 'repair']);
  assert.deepEqual([rows[0].title, rows[0].summary], ['500 high risk events', 'Oldest 27 days']);
  assert.deepEqual([rows[1].title, rows[1].summary], ['200 installations late', 'Oldest 45 days']);
});

test('today: a camera that is not online, a request and an inspection each get a row', () => {
  const base = input();
  const rows = todayRows({
    ...base,
    cameras: [{ identifier: 'DEV-001', connectivityState: 'offline' }],
    requests: [{ ...base.requests[0], stage: 'Requested' }],
    inspections: [{ ...base.inspections[0], status: 'Requested', condition: null }],
  });
  assert.deepEqual(rows.slice(0, 4).map((row) => row.key), ['high', 'cameras', 'approve', 'inspections']);
  const broken = todayRows({ ...base, requests: [{ ...base.requests[0], stage: 'Requested' }], inspections: base.inspections.map((item) => ({ ...item, condition: 'Broken' as const })) });
  assert.deepEqual(broken.map((row) => row.key), ['high', 'broken', 'approve', 'checks'], 'a broken roller comes before a request');
});

test('today: every subtitle follows one rule, and is left out without a date', () => {
  for (const row of todayRows(input())) assert.match(row.summary ?? '', /^Oldest (today|1 day|\d+ days)$/, row.key);
  const camera = (lastContactAt: string | null) => todayRows(input({ cameras: [{ identifier: 'DEV-001', connectivityState: 'offline', lastContactAt }] })).find((row) => row.key === 'cameras')?.summary;
  assert.equal(camera('2026-12-25T10:00:00+08:00'), 'Oldest 3 days');
  assert.equal(camera('2026-12-28T01:00:00+08:00'), 'Oldest today');
  assert.equal(camera(null), undefined);
});

test('today: every row opens a page that exists, and a role sees only the rows it may open', () => {
  for (const row of todayRows(input())) {
    const [, , , section, page] = row.to.split('?')[0].split('/');
    assert.ok(threatPage('animal', section, page), row.to);
  }
  assert.deepEqual(todayRows(input({ role: 'Nobody' as never })), []);
});

test('coming up: planned work of the next 14 days, the soonest first, and never what is late', () => {
  const base = input();
  const items = comingUp(base);
  assert.deepEqual(items.map((item) => [item.title, item.days]), [['Effectiveness check, ROL-0004', 2], ['Effectiveness check, ROL-0005', 10]]);
  const plan = (id: string, plannedFor: string) => ({ ...base.requests[0], id, stage: 'Approved' as const, plannedFor });
  const requests = [plan('PPR-1', '2026-12-28'), plan('PPR-2', '2026-12-27'), plan('PPR-3', '2027-01-11'), plan('PPR-4', '2027-01-12')];
  assert.deepEqual(comingUp({ ...base, requests, impact: [] }).map((item) => item.key), ['PPR-1', 'PPR-3'], 'today and day 14 count, late and day 15 do not');
  const inspections = [{ ...base.inspections[0], status: 'Confirmed' as const, plannedFor: '2026-12-29' }];
  assert.match(comingUp({ ...base, requests: [], impact: [], inspections })[0].title, /^Inspect roller ROL-/);
  assert.deepEqual(comingUp({ ...base, role: 'Nobody' as never }), []);
});

test('animal reports: what people reported, newest first, the same events as the list it opens', () => {
  const at = (id: string, origin: string, captured: string) => ({ ...event(id, 'New', 'Low'), origin, captured }) as FalconEvent;
  const list = [at('EVT-1', 'manual', '2026-12-20T10:00:00Z'), at('EVT-2', 'camera', '2026-12-27T10:00:00Z'), at('EVT-3', 'manual', '2026-12-26T10:00:00Z')];
  assert.deepEqual(animalReports(list).map((item) => item.id), ['EVT-3', 'EVT-1']);
  assert.equal(new URLSearchParams(REPORTS_PATH.split('?')[1]).get('source'), 'manual');
});
