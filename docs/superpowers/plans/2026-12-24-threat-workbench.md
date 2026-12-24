# Animal and rodent workbench Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Regroup the Animal and rodent page into Patterns, Events and Protection, with a short header and a Summary page that tells an operator where to start.

**Architecture:** `THREAT_STRUCTURE` stays the one source of groups and pages, and only the `animal` entry changes. One pure function, `movedThreatPath`, maps every old address. Links ask `threatPagePath(threatId, pageId)` instead of naming a section, so code shared with the other threats needs no threat checks. Summary is one pure function plus one page.

**Tech Stack:** React 19, TypeScript, react-router-dom v7, Tailwind v4 tokens, base-ui, `node --test`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-24-threat-workbench-design.md`. The text wins over the mockup in `specs/assets/`.

## Global Constraints

- Animal and rodent only. Construction, Theft and vandalism, the all-threats Event inbox, the field app, the Overview and the sidebar look and work as before.
- `AGENTS.md` §0 and §5: semantic token classes only, no opacity on a token, no `dark:`, sizes `text-2xl`, `text-sm`, `text-xs`, Lucide icons, sentence case, both themes, 44 px targets on tablet.
- Never raise a number in `docs/design-system/style-baseline.json` or weaken a style test. Update tests that hold the old structure, never delete them.
- Files reached by tests use relative runtime imports with the `.ts` extension.
- Never call a camera's place the place of the activity. Never add up or rank events and fault tickets together. Never count a sample check.
- Before each commit: `npm test`, `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`. Known before this work: `devices_invariants.test.ts` "scales smoothly across 500 devices" can miss its 250 ms limit in the full run. Rerun that file alone, where it passes. Any other failure is ours.
- Commits: `type(scope): summary`, 50 characters, no Claude attribution. Do not add `pnpm-lock.yaml`.

## Review Focus

1. An old link with its own query (`preventive/schedule?from=mail`) keeps it next to `view=calendar`. Task 3.
2. The session still holds an old event list address, so "Back to Events" must open the new list with its filters. Task 1.
3. An unknown `stage`, `level` or `zone` in the address falls back to the normal view, never an empty page. Task 3 and 6.
4. Request times are stored with `+08:00` in the seed and as `Z` when made in the app, so "newest first" must compare instants, not text. Task 3.
5. No late work, no events, a late request without a team, or only sample checks: Summary says so plainly, without "undefined" or a false result. Task 7.

## Files

| File | Responsibility |
| --- | --- |
| `src/features/threats/types.ts`, `config.ts`, `rules.ts` | Groups, pages, grants, page paths |
| `src/features/threats/moved.ts` (new) | Old address to new address |
| `src/features/threats/ThreatCompactHeader.tsx` (new) | One row header of the animal page |
| `src/features/threats/summary.ts`, `pages/SummaryPage.tsx` (new) | Summary facts, Summary page |
| `src/pages/ThreatPage.tsx` | Redirects, header choice, tab counts, page switch |
| `src/data/eventSelectors.ts`, `components/events/*`, `pages/Events.tsx` | Event source, source switch, camera filter |
| `src/features/preventive/RequestsPage.tsx`, `rules.ts`, `StageBadge.tsx` | Joined Requests page |
| `src/test/threat_workbench.test.ts` (new) | All new tests of this plan |

---

### Task 1: Groups, addresses and links

**Files:**
- Create: `src/features/threats/moved.ts`, `src/test/threat_workbench.test.ts`
- Modify: `src/features/threats/{types,config,rules,eventOrigin,threatChecks}.ts`, `src/pages/ThreatPage.tsx`, `src/App.tsx:163-170`, `src/features/preventive/paths.ts`
- Modify links: `HotspotsPage.tsx:151,155`, `HistoryPage.tsx:202`, `FromHistoryNote.tsx:44`, `LiveCameraPage.tsx:211`, `EventPreventiveCard.tsx:28,30`, `DesignReferencesPage.tsx:19`, `InstallationGuide.tsx:133-134`, `EventPopupContent.tsx:74-78`, `pages/Predictive.tsx:54,101`, `FieldActivityPanel.tsx:17`
- Modify breadcrumbs: `RecordInstallationPage.tsx`, `RequestRecordPage.tsx`, `RollerRecordPage.tsx`, `InstallationImpactPage.tsx`; check `AppShell.tsx:220-228,1080`
- Test: `src/test/threat_workbench.test.ts`; update `threats_invariants.test.ts:45-51`, `roller_impact.test.ts:87-92`, `animal_structure.test.ts:124-127`, `animal_ux.test.ts:29`

**Interfaces:**
- Produces: `ThreatSection` gains `'patterns' | 'events' | 'protection'`; `ThreatPageId` gains `'list'`.
- Produces in `rules.ts`: `threatPagePath(threatId: ThreatId, pageId: ThreatPageId): string` (path of the page in whichever group has it, else `/threats/{id}`), `eventListPath(threatId: ThreatId): string` (page `list` or `events`).
- Produces in `moved.ts`: `movedThreatPath(pathname: string, search: string): string | null` (null when the address is not an old one).

- [ ] **Step 1: Write the failing tests**

```ts
test('animal has three groups, the other threats keep theirs', () => {
  const shape = (id: ThreatId) => threatSections(id).map((s) => `${s.id}:${s.pages.map((p) => p.id)}`);
  assert.deepEqual(shape('animal'), ['patterns:hotspots,history,predictive', 'events:list,live', 'protection:requests,schedule,inventory,effectiveness,design']);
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

const A = '/threats/animal';
const MOVED: Array<[string, string]> = [
  ['analysis/history?by=weekday', 'patterns/history?by=weekday'],
  ['analysis/hotspots?via=history', 'patterns/hotspots?via=history'],
  ['analysis/predictive', 'patterns/predictive'],
  ['analysis/events?risk=high', 'events/list?risk=high'],
  ['analysis/live', 'events/live'],
  ['analysis', 'patterns/hotspots'], // Task 7 changes this to patterns/summary
  ['deterrent/inventory', 'protection/inventory'],
  ['deterrent/design/roller', 'protection/design/roller'],
  ['deterrent/effectiveness/ROL-0005', 'protection/effectiveness/ROL-0005'],
  ['preventive/requests?new=1', 'protection/requests?new=1'],
  ['preventive/requests/PPR-0002', 'protection/requests/PPR-0002'],
  ['preventive/requests/PPR-0002/record', 'protection/requests/PPR-0002/record'],
  ['preventive/schedule', 'protection/schedule'], // Task 3 changes this row
  ['deterrent', 'protection/requests'],
  ['preventive', 'protection/requests'],
  ['analytics', 'patterns/history'], ['configuration', 'patterns/history'], ['assets', 'patterns/history'],
  ['cases', 'events/list'], ['devices', 'events/live'], ['protections', 'protection/inventory'],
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
```

- [ ] **Step 2: Run** `node --test src/test/threat_workbench.test.ts`. Expected: FAIL, `moved.ts` not found.
- [ ] **Step 3: Change the structure.** Labels: groups "Patterns", "Events", "Protection"; pages "Hotspots", "History", "Predictive", "Event list", "Live camera", "Requests", "Schedule", "Rollers and cables", "Effectiveness", "Design references". `preventiveStart` looks in every section of the threat. `hasWorkflow` and `workflowNeedsEvent` stay as they are.
- [ ] **Step 4: Write `movedThreatPath`.** A group alone goes to the first page of its new group, read from `THREAT_STRUCTURE`. An unknown page under an old group does the same. A query the mapping adds comes first, followed by the query of the address. `eventListOrigin` passes the stored address through it.
- [ ] **Step 5: Use it in `ThreatPage`** before any other redirect: `<Navigate to={moved} state={location.state} replace />`. The local `LEGACY` and `JOINED` tables keep serving the other threats; remove what only animal used.
- [ ] **Step 6: Routes.** Record routes move to `/threats/animal/protection/...`. Old record addresses with one id already reach `ThreatPage` through `/:section/:page/:reference`; add one route `/threats/animal/preventive/requests/:requestId/record` that renders `ThreatPage` so it can redirect.
- [ ] **Step 7: Links.** Replace each listed link with `threatPagePath` or `eventListPath`, and the constants in `preventive/paths.ts` with their `protection` addresses (names unchanged). Breadcrumb group label becomes "Protection". Then `grep -rnE "threats/animal/(analysis|deterrent|preventive)|'animal', *'(analysis|deterrent|preventive)'" src` may show only `moved.ts`, the redirect route and tests.
- [ ] **Step 8: Update the four older tests and check T2 in `threatChecks.ts`** to the new shape. In `threats_invariants` the order becomes `patterns, events, protection` for animal and stays as is for the others. The `animal_ux` test must also accept `threatPagePath('animal', 'x')` and check that the page exists. T3 and T4 do not change.
- [ ] **Step 9: Run** the three checks. Expected: PASS.
- [ ] **Step 10: Commit** `feat(threats): regroup the animal pages`

---

### Task 2: Operators can request rollers

**Files:**
- Modify: `src/features/threats/config.ts` (`THREAT_ROLE_GRANTS.Operator` and its comment), `src/features/threats/threatChecks.ts` (T9), `src/features/preventive/config.ts:32`, `RequestsPage.tsx` (`blocked`)
- Test: `src/test/threat_workbench.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
test('an operator requests rollers for animal only, and may approve', () => {
  assert.deepEqual(threatsWith('Operator', 'preventive.request'), ['animal']);
  assert.ok(canThreat('Operator', 'animal', 'preventive.approve'));
  assert.ok(!canThreat('Operator', 'animal', 'preventive.record'));
  assert.deepEqual(threatsWith('Viewer', 'preventive.request'), []);
  assert.deepEqual(threatsWith('Field', 'preventive.request'), ['animal']);
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, `[]` is not `['animal']`.
- [ ] **Step 3: Add** `animal: ['preventive.request']` beside `'*': OPERATE`, and flip T9 to expect the grant. Copy: `STEP_SHORT.Requested` becomes "Rollers requested", `blocked` becomes "Your role cannot send a request." Search for other text that says only the field team requests: `grep -rniE "field team (request|can request)|come from the field team" src`.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat(threats): let operators request rollers`

---

### Task 3: Requests with the calendar

**Files:**
- Modify: `src/features/preventive/RequestsPage.tsx`, `rules.ts`, `paths.ts`, `StageBadge.tsx` (gets `DueBadge` from `SchedulePage`), `src/pages/RecordInstallationPage.tsx:141`, `src/pages/ThreatPage.tsx`, `src/features/threats/{types,config,moved,threatChecks}.ts`
- Delete: `src/features/preventive/SchedulePage.tsx`
- Test: `src/test/threat_workbench.test.ts`

**Interfaces:**
- Produces in `preventive/rules.ts`: `requestsInOrder(requests: readonly InstallationRequest[]): InstallationRequest[]`, `parseRequestView(params: URLSearchParams): { view: 'list' | 'calendar'; stage: RequestStage | null }`.
- Produces: `DueBadge({ plannedFor, today }: { plannedFor: string; today: string })` in `StageBadge.tsx`; `SCHEDULE_PATH = '/threats/animal/protection/requests?view=calendar'`.

- [ ] **Step 1: Write the failing tests**

```ts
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
```

Also change the `preventive/schedule` row of `MOVED` to `protection/requests?view=calendar`, and drop `schedule` from the shape test and T2.

- [ ] **Step 2: Run them.** Expected: FAIL, `requestsInOrder` is not exported.
- [ ] **Step 3: Implement the two rules and the mapping row.** Remove `schedule` from `ThreatPageId`, `PAGE` and the structure.
- [ ] **Step 4: Change `RequestsPage`.** `SegmentedRadio` List or Calendar in the page bar. In List, stage tabs with counts (All, Requested, Approved, Completed, Rejected) replace the flow card, as the segmented `role="tablist"` of `AGENTS.md` §8.4. Columns: Request, Why and where, Event, Step, Installation date, Field team, Actions. `DueBadge` sits under the date of an approved request only. The team shows `EMPTY_VALUE` when unset. Calendar is `ScheduleCalendar` with `scheduledRequests(requests)`, without tabs or search. The row menu does not change.
- [ ] **Step 5: Delete `SchedulePage.tsx`** after moving `DueBadge`. "Back to" on the record form still names the schedule when the user came from the calendar.
- [ ] **Step 6: Run** the three checks. Expected: PASS.
- [ ] **Step 7: Commit** `feat(threats): join requests and schedule`

---

### Task 4: Compact header

**Files:**
- Create: `src/features/threats/ThreatCompactHeader.tsx`
- Modify: `src/pages/ThreatPage.tsx`, `src/features/threats/rules.ts`
- Test: `src/test/threat_workbench.test.ts`

**Interfaces:**
- Produces in `rules.ts`: `usesWorkbench(threatId: ThreatId): boolean` (true when the threat has the `patterns` group), `groupCount(section: ThreatSection, counts: { pending: number; openRequests: number }): string | undefined`.
- Produces: `ThreatCompactHeader({ name, action }: { name: string; action?: ReactNode })`.

- [ ] **Step 1: Write the failing test**

```ts
test('group tabs count open work and stay quiet at zero', () => {
  assert.equal(groupCount('events', { pending: 487, openRequests: 2 }), '487 new');
  assert.equal(groupCount('protection', { pending: 487, openRequests: 2 }), '2 open');
  assert.equal(groupCount('patterns', { pending: 487, openRequests: 2 }), undefined);
  assert.equal(groupCount('events', { pending: 0, openRequests: 0 }), undefined);
  assert.deepEqual((['animal', 'theft', 'construction'] as const).map(usesWorkbench), [true, false, false]);
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, `groupCount` is not exported.
- [ ] **Step 3: Implement the rules and the header:** one row with the name as `h1` (`text-2xl font-semibold tracking-tight`) and the action on the right.
- [ ] **Step 4: Use it in `ThreatPage` when `usesWorkbench(id)`.** Tabs come from `threatSections(id)`, not `ALL_SECTIONS`. `TabNavItem` gains an optional `badge?: string`, drawn in the count pill, so `count` keeps its look elsewhere. Count only what the role may view (`events.view`, `preventive.view`). Create event sits in the header for Patterns and Events when `canCreate`, and leaves the page bar of the animal list so it shows once. Other threats keep `ThreatPageHeader`, `ALL_SECTIONS` and their Create event button.
- [ ] **Step 5: Measure** in the browser at 1440 px: page content starts about 150 px below the top of the header. Compare `/threats/theft` with the same page on commit `df85fd9`: no difference.
- [ ] **Step 6: Run** the three checks. Expected: PASS.
- [ ] **Step 7: Commit** `feat(threats): shorten the animal page header`

---

### Task 5: Event list by source

**Files:**
- Modify: `src/data/eventSelectors.ts`, `src/components/events/EventTableView.tsx` (115-150, 329-352, 397-408, 624, 724), `src/components/events/InboxToolbar.tsx`, `src/pages/Events.tsx`
- Test: `src/test/threat_workbench.test.ts`

**Interfaces:**
- Produces in `eventSelectors.ts`: `eventSourceText(event: Pick<FalconEvent, 'origin' | 'source' | 'device'>): string`, `sourceCounts(events: readonly FalconEvent[]): { all: number; camera: number; manual: number }`, `camerasOf(events: readonly FalconEvent[]): string[]` (sorted, camera events only).
- Produces: prop `bySource?: boolean` (default false) on `EventTableView` and `InboxToolbar`, set by `EventInbox` when `threatId === 'animal'`.

- [ ] **Step 1: Write the failing tests**

```ts
const animalEvents = events.filter((e) => e.threatId === 'animal');

test('the line under an event id says where the event came from', () => {
  assert.equal(eventSourceText({ origin: 'camera', source: 'Edge-service', device: 'DEV-001' }), 'Camera DEV-001');
  assert.equal(eventSourceText({ origin: 'manual', source: 'Manual', device: '' }), 'Reported by a person');
  assert.equal(eventSourceText({ origin: 'manual', source: 'Field report', device: '' }), 'Field report');
  assert.equal(eventSourceText({ origin: undefined, source: 'Edge-service', device: '' }), 'Camera');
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
```

- [ ] **Step 2: Run them.** Expected: FAIL, `eventSourceText` is not exported.
- [ ] **Step 3: Implement the three functions.**
- [ ] **Step 4: Table with `bySource`:** the line under the id is `eventSourceText`, with the device id as a link to the device (`stopPropagation`, same target as `DeviceChip`). `ManualMark`, the street and the repeated source under Activity go. The Device column goes; on tablet the column stays for the asset alone, headed "Asset". The card layout for small screens follows the same rule. Without `bySource`, nothing changes.
- [ ] **Step 5: Toolbar with `bySource`:** a `SegmentedRadio` All, Cameras, People, with counts from `sourceCounts` of the unfiltered animal events, replaces the Source filter and writes `source=camera`, `source=manual` or nothing. With `source=field`, People is selected and a removable chip "Field report" shows. A `FilterChip` "Camera" writes `device` when `camerasOf(events).length > 1`. Clear filters also clears the camera here, and a `device` set by the user does not switch the page to its scoped device view.
- [ ] **Step 6: Run** the three checks, and look at `/events` and `/threats/theft/analysis/events`: unchanged.
- [ ] **Step 7: Commit** `feat(events): show the source in the animal list`

---

### Task 6: Hotspots from the address

**Files:**
- Modify: `src/features/threats/hotspots/HotspotsPage.tsx`, `zones.ts`
- Test: `src/test/threat_workbench.test.ts`

**Interfaces:**
- Produces in `zones.ts`: `parseHotspotTarget(params: URLSearchParams): { level: HotspotLevel; id: string | null } | null`, `hotspotPath(level: HotspotLevel, id: string): string` (`/threats/animal/patterns/hotspots?level=...&zone=...`).

- [ ] **Step 1: Write the failing test**

```ts
test('hotspots open on a level and place from the address', () => {
  const read = (path: string) => parseHotspotTarget(new URLSearchParams(path.split('?')[1]));
  assert.deepEqual(read(hotspotPath('ticketCabinets', 'TPG_C022')), { level: 'ticketCabinets', id: 'TPG_C022' });
  assert.equal(read('x?zone=TPG_C022'), null);
  assert.equal(read('x?level=cabinets&zone=TPG_C022'), null);
  assert.deepEqual(read('x?level=streets'), { level: 'streets', id: null });
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, `parseHotspotTarget` is not exported.
- [ ] **Step 3: Implement.** The page reads the target once as its starting state: the level is on alone, the place is selected, the map fits it and the ticket table shows that level. An id with no row in that level is dropped, the level stays. No target: Street zones on, as today. The page does not write to the address. The `via=history` note keeps working.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat(threats): open hotspots on a place`

---

### Task 7: Summary

**Files:**
- Create: `src/features/threats/summary.ts`, `src/features/threats/pages/SummaryPage.tsx`
- Modify: `src/features/threats/{types,config,threatChecks}.ts`, `src/pages/ThreatPage.tsx`
- Test: `src/test/threat_workbench.test.ts`

**Interfaces:**
- Consumes: `threatPagePath`, `eventListPath`, `hotspotPath`, `sourceCounts`, `ackStateOf`, `effectiveRiskKey`, `scheduledRequests`, `dueState`, `impactSummary`, `siteForecast(predictionOf('animal'), 'month', null)`, `historyTickets()`, `blockOf`, `TICKET_CABINETS`, `FAULT_TICKETS`.
- Produces:

```ts
export interface SummaryFacts {
  patterns: {
    block: { start: number; tickets: number; total: number; to: string };
    cabinet: { id: string; tickets: number; noCabinet: number; total: number; to: string };
    forecast: { about: string; chance: string; to: string } | null;
  } | null;
  events: { highPending: number; pending: number; camera: number; people: number; toHigh: string; toPending: string } | null;
  protection: {
    late: { count: number; days: number[]; teams: string[] };
    scheduled: number; completed: number;
    /** Installations with a recorded comparison. Samples never count. */
    checks: { compared: number; working: number };
    toApproved: string; toEffectiveness: string;
  } | null;
}
export function summaryFacts(input: { role: UserRole; events: readonly FalconEvent[]; requests: readonly InstallationRequest[]; impact: readonly ImpactRow[]; today: string }): SummaryFacts;
```

- [ ] **Step 1: Write the failing tests**

```ts
const requests = buildPreventiveSeed(new Date('2026-12-24T10:00:00+08:00'), { theft: [] }).requests;
const facts = (over: Partial<Parameters<typeof summaryFacts>[0]> = {}) =>
  summaryFacts({ role: 'Operator', events: animalEvents, requests, impact: [], today: '2026-12-24', ...over });

test('summary: the figures and where they lead', () => {
  const { patterns, events: review, protection } = facts();
  assert.deepEqual(patterns?.block, { start: 9, tickets: 1995, total: 10103, to: `${A}/patterns/history?sh=9` });
  assert.deepEqual(patterns?.cabinet, { id: 'TPG_C022', tickets: 4, noCabinet: 12, total: 28, to: hotspotPath('ticketCabinets', 'TPG_C022') });
  assert.deepEqual(patterns?.forecast, { about: 'About 1', chance: '69%', to: `${A}/patterns/predictive` });
  assert.deepEqual(review, { highPending: 2, pending: 487, camera: 485, people: 5, toHigh: `${A}/events/list?risk=high&ack=pending`, toPending: `${A}/events/list?ack=pending` });
  assert.deepEqual(protection?.late, { count: 2, days: [15, 7], teams: ['Field Team Alpha'] });
  assert.deepEqual([protection?.scheduled, protection?.completed, protection?.toApproved], [2, 4, `${A}/protection/requests?stage=Approved`]);
});

test('summary: nothing to do, no team and sample checks are said as they are', () => {
  const none = facts({ events: [], requests: [] });
  assert.deepEqual([none.events?.pending, none.protection?.late.count, none.protection?.scheduled], [0, 0, 0]);
  const noTeam = facts({ requests: requests.map((r) => ({ ...r, assignedTeam: undefined })) });
  assert.deepEqual(noTeam.protection?.late, { count: 2, days: [15, 7], teams: [] });
  const row = (sample: boolean) => ({ result: 'working', next: null, sample }) as ImpactRow;
  assert.deepEqual(facts({ impact: [row(true)] }).protection?.checks, { compared: 0, working: 0 });
  assert.deepEqual(facts({ impact: [row(true), row(false)] }).protection?.checks, { compared: 1, working: 1 });
});

test('animal opens on Summary for every role that may see it', () => {
  const [patterns] = threatSections('animal');
  for (const role of ['Admin', 'Operator', 'System', 'Viewer', 'Field'] as const) assert.equal(firstPage(role, 'animal', patterns).id, 'summary', role);
  assert.equal(threatPage('animal', 'patterns', 'summary')?.requires, 'analytics.view');
});
```

Also add `summary` first in the shape test and T2, and change the `analysis` row of `MOVED` to `patterns/summary`. No role lacks `analytics.view` today; `firstPage` already covers one that would.

- [ ] **Step 2: Run them.** Expected: FAIL, `summary.ts` not found.
- [ ] **Step 3: Implement `summaryFacts`.** Blocks need `analytics.view`, `events.view` and `preventive.view`; without the function the block is null.
- [ ] **Step 4: Build `SummaryPage`** from three `BentoCard`s: "What the patterns show", "Events to review", "Protection under way". Each line is one link with the answer first, then its scope. Source line of the first card: "From TM fault tickets, up to 11 November 2026", from `LAST_TICKET_DAY`. Scope words: "All of Malaysia" for the hours, "Teluk Panglima Garang" for the cabinet and forecast, read from the site register. Fixed copy: "No events to review", "No installation is late", "No checks recorded yet, so results are unknown". Late without a team: "no team given". No charts, no fourth block.
- [ ] **Step 5: Follow all seven links** in the browser: each opens with its filter, block, level or stage set, and the number there matches the line.
- [ ] **Step 6: Run** the three checks. Expected: PASS.
- [ ] **Step 7: Commit** `feat(threats): add the animal summary page`

---

### Task 8: Docs, scripts and full check

**Files:**
- Modify: `AGENTS.md` §7.4c, §7.4d, §7.4f, §7.4g; `docs/threats/threat_pages_handoff.md`; `scripts/verify_field.mjs:74,78,87,136`; `scripts/verify_field_team_view.mjs:27`; the status line of the spec

- [ ] **Step 1: Update the docs:** two layouts side by side, `movedThreatPath`, `threatPagePath`, `ThreatCompactHeader`, `SummaryPage`, `bySource`, the joined Requests page, and the operator grant with "TM must confirm this against sysadmin".
- [ ] **Step 2: Update the scripts** to the new addresses and run both against a dev server of this worktree on port 5199 (5173 belongs to the main checkout). Expected: they pass as they do on `df85fd9`.
- [ ] **Step 3: Browser check** as Operator, Admin and Viewer, dark and light, at 1440 and 820 px, all ten animal pages. No console error, no sideways page scroll, 44 px targets at 820, locked actions explain why. As Operator: open an event, choose "Request rollers here", send it, find it first in Requests.
- [ ] **Step 4: Compare** `/events`, all Theft and vandalism pages and all Construction pages with `df85fd9`: no difference.
- [ ] **Step 5: Run** the three checks and `npm run build`. Expected: PASS.
- [ ] **Step 6: Commit** `docs(threats): describe the animal workbench`

The user test with three to five operators in the spec happens after release and is not part of this plan.
