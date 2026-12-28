# Animal and rodent: Today page and compact header (step 1)

28 Dec 2026. Status: approved and built, 28 Dec 2026. For a late installation the operator follows up with the field team; there is no Change date action.
Renamed after review: the tab and page are called **Needs action** and the list card **Waiting work**, because the page also
holds late work and a forecast. This document and the file names still say Today.

## 1. Intent

Operators clear waiting work first, then look into patterns (product owner, 28 Dec 2026). Today the
threat opens on History and patterns, its most complex page, and late work is only visible two tabs
away. Step 1 makes the first screen answer "what is waiting for me?".

**Goals**
- Opening the threat shows the waiting work, most urgent first, each row one click from where it is handled.
- Page content starts higher: the page title at about 290 px instead of 508 px (1440 x 900).

**Not in step 1**
- Renaming or regrouping Analysis, Deterrent and Preventive. That is step 2, after a test with 3 to 5 operators.
- Construction, Theft and vandalism, Overview and the field app (`/field`).
- Changes inside History, Hotspots or Predictive, other than the scope label.

**It fails if** Today becomes a second dashboard, repeats full tables, or shows a count that differs
from the page it opens.

## 2. Approaches

| Approach | Trade-off | Decision |
| --- | --- | --- |
| Shrink the header and open on Events | Smallest change, but 487 events hide the late installations | Rejected |
| **Today page, compact header, same three tabs** | One extra tab; the Deterrent and Preventive names stay unclear for now | **Chosen** |
| Regroup everything into Events, Patterns, Protection | Clearer names on paper, untested, reopens the agreed structure | Step 2, only if the test shows a need |

## 3. The Today page

Address: `/threats/animal`, which only redirects now. All other addresses stay the same. **Today** is
the first tab, with the number of rows that need action. Existing links to the threat land here.

```
Threats > Animal and rodent
Animal and rodent
[Today 4]  Analysis  Deterrent  Preventive
-----------------------------------------------------------------------
Today    What is waiting, most urgent first.             [Create event]

NEEDS ACTION                              | WHAT TO KNOW
 !  2 high risk events                    |  Pattern · All of Malaysia
    Not acknowledged yet        Review >  |   Faults in Sabah take 1.9 times
 !  2 installations late                  |   as long to restore as all faults.
    PPR-0002, 19 days late        Open >  |                    Open history >
 !  3 roller checks overdue               |  Next month · Teluk Panglima Garang
    ROL-0006, 7 days late         Open >  |   About 1 fault ticket (0 to 3)
    2 rollers under repair                |   Look first at TPG_C022
    Installed, not in good order  Open >  |                 Open prediction >
------------------------------------------|
 487 events not acknowledged in total   Open events >
```

The figures show the layout. Real ones are computed.

### Rows, in this order. A row with nothing in it is not shown.

| Row | Counts | Opens |
| --- | --- | --- |
| High risk events | High risk **and** not acknowledged | Events, both filters on |
| Cameras offline | Cameras of the threat that are not online | Live camera |
| Installations late | Approved requests past their date | Schedule |
| Requests to approve | Requests at step Requested | Installation requests |
| Inspections to schedule | Inspections at step Requested | Rollers and cables |
| Roller checks overdue | Same rule as Effectiveness | Effectiveness |
| Rollers broken | Last inspection says Broken | Rollers, filtered |
| Rollers under repair | Last inspection says Under repair | Rollers, filtered |

- The line under a row says how long the oldest item waits. Several late items still make one row.
- All unacknowledged events stay on one quiet line at the foot (the same count as the list it opens), so 485 low-risk events never bury a late installation.
- A row shows only when the role may view its page.
- Nothing waiting: "Nothing is waiting", with links to Events and History.
- Late and high risk rows use the existing status colours, always with an icon and text.
- Tablet: the two columns stack, Needs action first. Rows are at least 44 px high.

**Settled after review:**
- One line per kind of work, however much waits: the count, how long the oldest waits, and a link to the page
  where it is handled. Never more than eight lines.
- The subtitle has one rule for every line: "Oldest N days". The backend sends a count and the oldest date, nothing
  else. A camera counts from its last contact, a broken or repaired roller from the inspection that found it.
  Without a date there is no subtitle. Team and cable names are on the page the line opens.
- Order: something is wrong or late (red), waits for a decision or a check (amber), already being handled (blue).
- The tab counts records and stops at "99+". No Sample marks on this page (product owner), although
  the pattern and two of the three overdue checks rest on sample data.
- Tried and removed: records listed under each line, first always and then in lines that open, with three patterns
  and three areas beside them. It was more to read, and the full list is one click away.
- Checked with made-up records: nothing, quiet, normal, all eight kinds with about 800 records, 500 events of
  one kind, long names, no pattern and no forecast.

**Changed after a review of the two cards (28 Dec 2026).** This replaces the right column of the sketch above:
- Waiting work has the full width, and three cards stand in one row under it. Beside a list that has one to eight
  lines, a column of cards never ends at the same height.
- Pattern left the page: it was national, and the site has too few tickets for a pattern of its own. It stays in History.
- Animal reports: the latest three events that people reported. All 485 camera events describe people, so the real
  reports were hard to find.
- Coming up: installations, inspections and effectiveness checks of the next 14 days. Late work stays in Waiting work.
- Where to look first: three areas with their chance of a fault, because the chances are close (10%, 8% and 7%).
- Each card shows three lines at most and links to its full list. Nothing scrolls inside a card.
- Words: "effectiveness check", not "roller check", which reads like an inspection. Links say "View", because "Open
  checks" also reads as checks that are not finished.
- Considered and left out: roller results and weather (sample data today), a map and a camera picture (other pages
  have them), and events per day (it would count people).

### Facts found while preparing this
- **An operator cannot fix a late installation.** After approval, the only possible step is Record
  installation, for the field team or Admin. Nobody can change the date. The row opens the schedule,
  so the operator can see the team and follow up. A "Change date" action is a separate decision.
- **Two of the three overdue checks rest on sample checks**. The Effectiveness page marks them.
- **The top pattern is national**, because the site has only 28 tickets. The card says "All of Malaysia".

## 4. Compact header

The four "At a glance" tiles leave the animal pages, since Today holds that information. This removes
about 218 px from every page. The other two threats keep their tiles.

Added after review: both tab rows stay at the top while the page scrolls (93 px on desktop, 113 px on
tablet), and the Previous and Next cards at the foot are gone. A page opened from the tabs starts at its
top. The other two threats keep their cards.

## 5. Which place the numbers cover

- No place label beside the titles. It was tried and removed after review.
- The site picker in the top bar is hidden on animal pages, because it changes nothing there.

## 6. How it is built

- `src/features/threats/today.ts`: pure function that returns the rows. It calls the existing rules
  (`dueState`, `impactSummary`, `latestInspection`, `effectiveRiskKey`) and does not recount anything its own way.
- `src/features/threats/pages/TodayPage.tsx`: composed from `ThreatPageBar`, `BentoCard`
  and the linked list rows Predictive already uses.
- `ThreatPage.tsx`: shows Today when no section is given, adds the tab, leaves out the tiles for animal.
- `pageTitle.ts`: hides the site picker on animal pages.
- shadcn: no new component. The installed ones and the shared cards cover this.
- Update section 7 of `AGENTS.md`.

## 7. Checks

- Tests for `today.ts`: order, empty rows left out, high risk excludes acknowledged events, late uses
  the MYT day, roles see only their rows, and each count equals the count on the page it opens.
- Test that `/threats/animal` opens Today and that older addresses still work.
- `npm test`, `npm run lint`, type check, and screenshots at 820, 1180 and 1440 in dark and light.
- Measured: page title at 300 px or higher up on every animal page at 1440 x 900.

## 8. Step 2 test

Ask 3 to 5 operators, without help: find the late installation; say whether a roller is working; find
where faults repeat; say what to expect next month. Note the first tab each person opens. Regroup the
tabs only if people often open the wrong one first.

## 9. Outside this work, needs an owner

At least 485 of the 490 animal events describe people, not animals. Someone should check the threat
setting or the detection filter of camera DEV-001. No layout makes that queue useful.
