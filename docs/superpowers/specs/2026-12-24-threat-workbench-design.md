# Animal and rodent as a workbench

Design agreed in conversation on 24 Dec 2026. Status: approved and built on 24 Dec 2026.
**Scope: the Animal and rodent threat only.** Construction and Theft and vandalism stay as they are.
Mockup: `assets/2026-12-24-threat-workbench-mockup.html` (open in a browser). Where the mockup and
this text differ, this text wins. *My call* marks a choice the project owner has not seen yet.

## Why

Operators are the main users. They open a threat to find patterns and prevent the same fault from
happening again. Today the Animal and rodent page is hard for a first-time user:

- 10 pages in 3 sections, grouped by feature. Roller work is split over Deterrent and Preventive.
- The header and two rows of tabs take about 490 of 900 px and are the same on every page.
- Nothing says where to start, and late installations only show on the last tab.
- The event list names a street for camera events, but the data only holds the place of the camera.
- An operator can approve a roller request but cannot start one from an event.

**Goals.** A new operator can tell where to start. The page follows the work: understand it, check the
evidence, act on it.

**Non-goals.** No change to the field app, the approval flow, the Overview, the sidebar, or the content
of History, Predictive, Live camera, Rollers and cables, Effectiveness and Design references. No new
kind of task such as a site check. No change to what Construction, Theft and vandalism or the all-threats
Event inbox show, their addresses or their permissions.

**What would make this a failure.** A page or filter disappears. A figure claims more than the data
holds. Events and fault tickets are added up or ranked together. Summary grows into another dashboard.

## What the data allows

| Source | Place it holds | Rule |
| --- | --- | --- |
| Camera events (485) | The place of the camera (one, `DEV-001`) | Never call it the place of the activity |
| Manual events (5) | A pin set by the person | Too few to rank places |
| TM fault tickets (28 at the site) | A cabinet on 16. No GPS point | Place by cabinet or feeder only |
| Roller checks | None on staging, samples only | Summary never counts a sample |

All 485 camera events show people, not animals. The layout cannot fix that. The ticket file stops on
11 Nov 2026, so ticket figures carry their date.

## Approaches

- **1. Tidy up.** Regroup the tabs and shrink the header. Smallest change, but still no starting point.
- **2. Start with a summary (chosen).** Option 1 plus one short page that leads to the others. It
  answers "where do I start?" and reuses existing data. Cost: one more page to keep short.
- **3. Work from the map.** Pick a place, see everything about it. Largest rebuild, close to the
  Overview, and the event data has no real place to pick.

A ranked "Places to look at first" list was tried and dropped, because the data cannot support it.

## Structure

| Group | Pages |
| --- | --- |
| **Patterns** (`patterns`) | Summary, Hotspots, History, Predictive |
| **Events** (`events`) | Event list, Live camera |
| **Protection** (`protection`) | Requests, Rollers and cables, Effectiveness, Design references |

- Animal and rodent opens on Summary. A role that cannot open it gets the first page it can open. The
  Field role is sent to the field app before it reaches a threat page. That stays, so its rules are
  covered by unit tests only.
- The other two threats keep Analysis, Deterrent and Preventive, their pages, header and addresses. The
  threat page is shared code, so it has to serve both layouts until they move over in a later scope.
- Page ids stay the same, except `events`, which becomes `list` (`/threats/animal/events/list`), and
  `schedule`, which is removed. `summary` is new and needs `analytics.view`.
- Counts on the group tabs: Events shows events not acknowledged ("487 new"). Protection shows open
  requests ("2 open"). No count when it is zero.

### Old addresses

Every `/threats/animal/...` address that works today still opens the right page and keeps its query, record id and router state:

| Old | New |
| --- | --- |
| `analysis/{history,hotspots,predictive}` | `patterns/...` |
| `analysis/events`, `analysis/live` | `events/list`, `events/live` |
| `deterrent/...`, `preventive/requests` with anything after it | `protection/...` |
| `preventive/schedule` | `protection/requests?view=calendar` |
| `analysis` alone | Summary |
| `deterrent`, `preventive` alone | The first page of `protection` |

The older redirects in `ThreatPage.tsx` (`analytics`, `devices`, `installations`...) point straight at the
new pages, with no chain. Links inside the app use the new addresses, including the path constants, the
record page routes and breadcrumbs, and the event list kept in the session for "Back to".

## Header

- One row: the threat name, and Create event for roles that may create one. Then the group tabs, then the
  page tabs. Aim for about 150 px at 1440 px wide.
- "At a glance", the icon tile, the description and the breadcrumb leave the Animal and rodent pages. The tabs
  already say where you are. Record pages keep their breadcrumb, with the new group names.
- *My call:* Create event shows in Patterns and Events. Protection pages have their own main action
  (New request, Record a check), and a screen should have one.

## Summary

*Changed after the owner's review of the built page, 24 Dec 2026.* Two strips of figures (`MetricStrip`), urgent
work first. Every figure is worked out from the stores or data files, never typed in, and opens its page.

1. **Needs attention**
   - High risk events not acknowledged. Opens Event list with both filters set.
   - Events not acknowledged, out of all. Opens Event list.
   - Late installations: how many, how late, which team. With none late: how many are scheduled. Opens
     Requests at Approved.
   - Cameras online, out of all. Opens Live camera.
2. **What the patterns show**, for one place at a time. The heading names the place, the number of fault
   tickets and the period. A switch picks the place; all of Malaysia is kept in the address as
   `scope=national`.
   - **The site picked in the page header** (first, the default): the busiest time (History), the
     cabinet with the most fault tickets and how many name none (Hotspots), and the tickets expected next month (Predictive). The forecast says its own, shorter period.
     A site without fault tickets (Bukit Raja) says so and never shows another site's figures.
   - **All of Malaysia:** the busiest time, the state and the exchange with the most fault tickets. Each opens
     History on that filter. It is not in the header picker, because the asset pages need one real site.
   - Busiest time is the 3-hour block with the most tickets, joined with the next block when it has as many.

   *Owner's rule, 24 Dec 2026:* a person who may view all sites gets the switch; a person with one site sees that
   site only. **Accounts do not carry their sites yet, so everyone gets the switch.** The limit has to be a rule of
   the whole system, because History and Predictive show other places too. To confirm with TM: does an account have
   a list of sites, and may a person with one site still see national totals?

A figure the role may not view is left out. A zero is said plainly. The facts are one pure function with a
test. No charts and no more strips.

## After the review

- Animal and rodent keeps to the site picked in the page header: Summary, the tab counts, Event list, Live
  camera, Requests, Rollers and cables, Effectiveness. Create event starts with that site filled in. Hotspots and
  Predictive have data for Teluk Panglima Garang only and say so for another site. History covers all of
  Malaysia with its own Location, and Design references are the same everywhere, so neither follows the header.
- No previous and next bar: the pages are tools, not steps. The other threats keep theirs, at the bottom.
- Both tab rows stay in view while the page scrolls (100 px on desktop, 120 px on tablet), so any page can be
  reached from anywhere. A new page opens at its top.
- The page name is not repeated under its selected tab (it stays for screen readers).
- Hotspots starts with the levels and the map. The figures on what the map can place come below it.
- Event list leaves out the tag of the threat, and the column reads "Other tags".
- Effectiveness says when its figures come from sample checks.
- Rollers and cables has no Requests button, and shows Inspection checklist only to a role that may edit it.

## Hotspots

The same content: five levels with Street zones on at the start, period and risk filters, map, list and tables.
*My call:* the level and chosen place can also come from the address, which the Summary link needs. The
page keeps them only in its own state today.

## Event list

These changes apply to the Animal and rodent list only. The table is shared, so they are switched on by the
page that uses it.

- The line under the event id says where the event came from: "Camera DEV-001", "Reported by a person"
  or "Field report". It replaces the street, and the separate Manual mark next to the id.
- The Device column goes, because the id now sits under the event and links to the device as the column
  did. On tablet that column also holds the asset, which stays visible.
- The Source filter becomes a switch: All, Cameras, People, each with its count. People holds manual
  events and field reports. The address keeps `source`. An old `source=field` link still
  shows only field reports, as a filter that can be removed.
- A Camera filter (the existing `device` filter) shows when the list has events from two or more cameras.
- Snapshot, tags, row menu, bulk actions, search and the other filters stay.
- Left out, and worth its own fix: `src/data/events.ts` labels every camera event "Jalan Manggis, Teluk
  Panglima Garang", so events of other cameras show the wrong street in the other lists.

**The event page keeps its layout and its Zone card**, which comes from the platform.

## Requests (with Schedule)

- One page with a List and Calendar switch, kept in the address as `view=calendar`.
- List: stage tabs with counts (All, Requested, Approved, Completed, Rejected) replace the flow card.
  They use the existing `stage` parameter.
- Columns: Request, Why and where, Event, Step, Installation date, Field team, Actions. An approved
  request shows its due badge ("15 days late", "Today", "In 3 days") under the date.
- *My call:* default order is Requested first, then Approved with the earliest date first, then the rest,
  newest first. Late work is therefore near the top.
- Calendar: the current `ScheduleCalendar`, approved requests only, without the stage tabs or search.
- Record installation stays in the row menu.

## Permission

Operators get `preventive.request` for Animal and rodent only. "Request rollers here" on the event page and New
request then work for them. Nothing else changes: a request still starts from an event, and the same
operator may approve it. Text that says only the field team can request is corrected.
TM still has to confirm this against the roles in sysadmin.

## Constraints

- `AGENTS.md` §0 and §5: existing components and semantic tokens only, no opacity on tokens, both themes,
  tablet targets of 44 px, sentence case. Reuse `TabNav`, `BentoCard`, `SegmentedRadio`, `TableCard`,
  `ScheduleCalendar` and `DueBadge`.
- The current three sections were agreed with the developers and follow staging. They need to see this
  document before the platform follows it.

## Done when

- Construction, Theft and vandalism and the all-threats Event inbox look and work as before.
- Every Animal and rodent page listed today can still be reached, and every row of the old address table has a test.
- The Summary facts, the default order of requests, the operator grant and the start page per role
  have tests. Existing tests that hold the old structure are updated to the new one, not removed.
- `npm test`, `npm run lint` and `npx tsc -p tsconfig.app.json --noEmit` pass.
- Checked in the browser as Operator, Admin and Viewer, in both themes, at 1440 and 820 px.
- `AGENTS.md` §7, `docs/threats/threat_pages_handoff.md` and the `verify_*` scripts use the new structure.
- After release, three to five operators try it: find the worst cabinet, find the high risk reports,
  request rollers from an event.

## Left to the builder

File layout, exact copy of empty states, how the page tabs scroll on narrow screens, and the order of work.
