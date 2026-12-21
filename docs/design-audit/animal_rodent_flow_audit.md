# Animal and rodent: flow audit (21 Dec 2026)

Follows `animal_rodent_ux_audit.md` (19 Dec 2026). Where they differ, this one is current. Scope: every page of the threat, with the flow event, request, approval, installation, inspection and
effectiveness. This is an expert review of the running prototype. **No users were interviewed.** The
user voice below is an assumption to test with the field team and operators.

## Do people understand Protected cables, Installation records and Roller inventory?

Likely not. The three pages listed the same five rollers, sorted by cable, by date and by condition.

> "I installed ROL-0005 last week. Is it in records, in inventory or under the cable? I open all three."

Solution: one page, **Rollers and cables**. Each roller shows its cable, installation date, request,
condition and inspection in one row. A switch groups the list by cable. The old addresses still open it.

## Findings and what changed

| # | Page | Problem | Change |
| --- | --- | --- | --- |
| 1 | Event detail | Model name, thresholds and vendor payload were shown to everyone | Plain summary for users. Raw data only for Admin and System, under More, Technical data |
| 2 | Event detail | Create case does not belong to this threat | Removed for animal events (page, table, gallery, bulk, shortcut) |
| 3 | Event detail | Back always went to the Event inbox, also when opened from the threat page | Breadcrumb and Back use the list it was opened from |
| 4 | Event detail | No way from an animal event to a protection request | Card "Protection for this place" with "Request rollers here" |
| 5 | Tables | Header and rows had almost the same colour | Header one step lighter, stronger line under it |
| 6 | Create event | Flat form, no sign of what was missing | Choice cards, two columns, action bar with "Still needed" |
| 7 | Deterrent | Three pages for one list | Rollers and cables |
| 8 | Rollers | Two buttons per row | Three dot menu: See roller, Request inspection, See before and after |
| 9 | Rollers | Unclear if a roller can be inspected again | Yes, once the open inspection is closed. Until then the menu shows "Open current inspection" |
| 10 | Rollers | "Installation requests" jumped to another section without warning | Dialog says it opens Preventive. That page has "Back to Rollers and cables" |
| 11 | Effectiveness | Only single observations, no comparison | Before and after per installation, see below |
| 12 | Design references | Long intro, narrow column, disabled downloads | Model and key figures first, notes last. CAD download (STL) and guide export (PDF) |
| 13 | Requests | Nine columns, and a button whose text changed per row | Six columns, "Waiting for" text at each step, all actions in the menu |
| 14 | Request detail | After approval nothing said what to do | Progress bar with the next step and its button |
| 15 | Record installation | Narrow form, no request details, breadcrumb went through Schedule | Two columns, request on top, fixed action bar. Cancel goes back to where it was opened |

## Effectiveness: how it works

1. **Before.** A person watches the cable (15 minutes to 2 hours) and counts the animals that cross.
   They enter it in Record installation, or later with Record a check.
2. **Installation.** Its date splits the counts.
3. **After.** The same check 7, 30 and 90 days later. The page shows which check is next or overdue.

Counts are compared per hour. The result is worked out, not chosen: working (50% fewer or better),
some improvement, or not working (no improvement, or any new damage). The 50% and the days are
assumptions in `IMPACT_CFG` that TM must confirm.

The current rows are **sample data** and are marked so. They leave when a real check is recorded.

## Route map

| From | Action | To | Way back |
| --- | --- | --- | --- |
| Event | Request rollers here | Installation requests, form open | Back to the event |
| Rollers and cables | Installation requests | Preventive, after a notice | Back to Rollers and cables |
| Request | Record installation | Form | Cancel or breadcrumb to the request |
| Schedule | Record installation | Form | Cancel or breadcrumb to Schedule |
| Completed request | See before and after | Comparison of the roller | Breadcrumb to Effectiveness |
| Roller | Effectiveness | Comparison of the roller | See roller |

## Still open

- Test the merged page and the words "check" and "crossing" with three to five real users.
- The CAD files hold the viewing model. The final print files must come from the design owner.
- Everything is saved in this browser only. A real service needs fields for the counts and photos.
