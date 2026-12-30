# History and patterns: chart rules

How the main chart of History and patterns picks its form, and why. Code:
`src/features/threats/history/explore/` (`resolvedChart` and `seriesOf` in `model.ts`, `TimeChart` and
`CategoryBars` in `Charts.tsx`), and `HistoryPage.tsx` for how many bars are shown.

The form depends on what **Group by** puts along the chart. There are three cases.

## 1. A timeline (month): line

Months follow each other, so the line between two points means something: it is the change from one month
to the next. This is the one case where the question is "is it going up or down?".

- The last month is dashed when it is not over yet, so a short month does not look like a drop.
- A month a compared value has no tickets in is a gap, never a drop to zero.

## 2. A repeating cycle (quarter, day of week, time of day): columns

These are not a timeline. Q1 gathers every Q1 of the years in view, and Sunday does not lead into Monday.
Each one is a bucket to compare ("are Tuesdays worse?"), so each gets a column. A line would suggest a
trend between buckets that is not there.

- **Exception:** with more than 5 compared values (`BAR_SERIES`), columns get too thin to read (8 values
  × 7 days is 56 slivers), so Auto draws lines instead. This is for readability only.

## 3. Categories (every other field): horizontal bars, biggest first

Location, placement, repair action and the other fields have no order, so the bars are sorted by size to
answer "which is worst?". Horizontal bars leave room for long names such as Negeri Sembilan.

- **Ordered bands keep their order:** restoration time, rain and rain amount (`ORDERED_FIELDS`), because
  "under 4 h" to "over 24 h" reads better than a shuffle.
- **Top 12:** at most 12 groups are drawn. With Compare, fewer (60 bars in total, at least 4 groups).
  The note under the chart says so, and the ranked table lists every group.

## Line and Bars

In cases 1 and 2 the chart switch shows **Auto (line)** or **Auto (bars)**, so the user can see what Auto
picked, and **Line** or **Bars** overrides it. Case 3 has no switch: bars are the only fit.

## Compare and colours

- One line or bar per compared value, each in its own colour token, with a legend whose entries are
  buttons that pick the value.
- **Over 8 values (`MAX_COMPARE`):** past eight, colours can no longer be told apart. The 7 values with
  the most tickets get a colour and **Other** adds up the rest, so totals still match. A note under the
  chart says this; filter the field to compare other values.
- **Month is never a Compare value:** months already run along the chart. The menu says to group by
  month and compare by another field.
- **Baseline** (the place one level up, scaled to this view's total) is a second grey series with a
  static legend; it cannot be picked.

## Time of day

- **When faults start** is the view to read the time from: the four parts of the day (night, morning,
  afternoon, evening), one bar per hour, and the tickets behind the pick with their own time.
- **An hour is written as a whole range**, "09:00 to 09:59". A fault at 09:03 belongs to that bar, and
  nobody has to guess what "9 AM" means. Always the 24-hour clock.
- **The exact minute** is shown in the ticket list as soon as the import gives it. The staging file only
  has the hour, so the prototype shows the range and never invents minutes.
- **Week at a glance** (day by 3-hour block) is a short summary under it, not the place to read values.

## Clicks

A click on a point, a column or a bar picks that group; a click on a legend entry picks that value.
Either one narrows the heatmap and the table, and the rest of the chart is muted. Click again, or press
Esc, to clear it. The tooltip names the full period (with "partial"), lists compared values biggest
first, and says what a click does.
