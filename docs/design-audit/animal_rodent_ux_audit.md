# UX audit: Animal and rodent

19 December 2026. Covers every page under `/threats/animal`, checked in the code and in the browser at 1440 and
820 px, dark and light. P1 stops a task or misleads, P2 costs time, P3 is polish.

## Findings and fixes

| # | Page | Level | Finding | Fix |
| --- | --- | --- | --- | --- |
| 1 | Protected cables | P1 | "Roller records" linked to a page that does not exist | Links to Roller inventory. A test checks that the links of the Deterrent pages name real pages |
| 2 | History | P1 | The highest bar was drawn too short: its value label took part of the height, so 745 looked lower than 732 | The label sits above the bar and takes no height |
| 3 | Hotspots | P1 | A zone chosen in a table changed a map that was out of view | "Show on map" selects the zone and scrolls to the map |
| 4 | Schedule | P1 | Late installations looked the same as upcoming ones | Due column: "10 days late", "Today", "In 3 days". The page line counts the late ones |
| 5 | History | P2 | Tickets only by month | Dropdown Monthly, Weekly, Daily, with a year or month to step through. A click on a month or week opens its days |
| 6 | History | P2 | Time of day and day of week could not be combined | Dropdowns: every day, weekdays or weekend; and the part of the day |
| 7 | All tables | P2 | What a row does showed only on hover | A visible action button on each row that stays in view when the table scrolls sideways |
| 8 | All tables | P2 | No search or sorting | Search, sortable columns with arrows that always show, a count of rows, and a "no match" state with Clear filters |
| 9 | Every ticket (History) | P2 | No filters on the longest table | Search, restore time and cable location |
| 10 | Hotspots | P2 | Events could not be narrowed | Period and risk level, for the map, the list and the event tables. Fault tickets do not follow, and the page says so |
| 11 | Hotspots | P2 | Five tables under each other | Two cards, each with a level switch that follows the selection |
| 12 | History | P2 | A long page with no way to jump, and the filter scrolled out of view | Section bar that stays at the top with the place, years and ticket count |
| 13 | History | P2 | Going into a state or exchange could not be undone with Back | Each level is a step in the browser history, and the page lands on the table it opened |
| 14 | Installation requests | P2 | The next step of a request was one page away | The row button is the next step of the role: Review, Record installation or Open |
| 15 | Roller inventory | P2 | Request inspection asked again for the roller | "Request inspection" on the row fills in the roller, or says why it is blocked |
| 16 | Protected cables, Schedule, Requests | P3 | Columns that were always empty | Removed, replaced with the reason, or filled from the installation record |
| 17 | Effectiveness | P3 | The empty table was a dead end | "Record observation" in the empty table; search and result filter once there are records |
| 18 | History | P3 | Small shares read "0%", and Clear did not reset the year | "<1%", and Clear filters resets everything |

## Truthful data

TM publishes its national tickets by month, hour and weekday. Single tickets are in the project only for the exchanges
AAR and TPG. Weekly and daily counts, and hour by weekday, are therefore real for those two and **sample data**
everywhere else, dealt so they add up to the published totals. The chart says "Sample split" when that is the case.
Replace `animalTickets` with the ticket service to make them real.

## Left as it is

- **Events:** the inbox already has search, tabs and filters.
- **Predictive:** the period switch covers the need, and its model supports no finer step.
- **Live camera:** one camera. Add search when there are more than eight.
- **Design references:** reference material, nothing to search or act on.
