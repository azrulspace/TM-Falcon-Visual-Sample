# History and patterns: when a pattern warrants a finding

The brief asks the joint review to "agree when a pattern warrants a finding". This is the rule the
prototype uses, for that review to agree or change. Code: `exploreFindings` in
`src/features/threats/history/explore/model.ts`. The numbers are in `FINDING_CFG`, in one place.

Findings do not follow the measure on the chart. Every measure is checked on every view, so an engineer
looking at fault counts still hears that restoration is slow in Sabah. A finding is shown only when it
passes **all six** checks.

| # | Check | Rule | Why |
| --- | --- | --- | --- |
| 1 | Worth acting on | About a condition an engineer can act on: place (one level below the place in view), overhead or underground, urban, suburban or rural, cable type, day of week, time of day, rain (`FINDING_SUBJECTS`). Never about the repair itself: repair action, delay reason, service affecting, Mass or Manage. | A bigger repair takes longer by definition, so "pull and splice is slow" says nothing new. |
| 2 | Fair for size | Fault rate (faults per 100,000 asset-hours, only where monitored hours exist), median restore, repeat share, or services cut per fault. A fault count only as DPs that keep failing, or, when the fault rate is unavailable, for values of the same length of time (days, 3-hour blocks, against the average one). | A bigger area always has more faults: that is size, not a pattern. |
| 3 | Big enough | At least **1.3 times** what it is compared with (`ratio`). Only for the worse: higher rate, longer restore, more repeats, more services cut, more faults. | Small gaps are not worth an engineer's time. Findings point to problems. |
| 4 | Enough tickets | At least **30 tickets** in the group and 30 in the rest (`min`). A view with fewer than 60 tickets says "too few tickets". | Below that, a few tickets swing the result. |
| 5 | Holds over time | The same direction in **each year** of the period, or each half when the period is one year. A one-month period cannot be checked, so it shows no finding. | Stops a one-off spike being shown as a pattern. Engineers can check it themselves in the charts. |
| 6 | New information | Not a field the view is narrowed to one value of, grouped by, or compared by. | Do not tell users what they are already looking at. |

## What is compared with what

| Measure | The group | Compared with |
| --- | --- | --- |
| Fault count | Faults in one day or 3-hour block | The average day or block |
| Fault count, DPs | Share of later faults on the tenth of DPs with the most faults in the first year or half (`share`) | Their share of the DPs with faults |
| Fault rate | Faults per 100,000 asset-hours of one value | The whole view |
| Restoration time | Median restore of one value | All faults in the view |
| Repeat faults | Share of repeat tickets of one value | All faults in the view |
| Customer impact | Services cut per fault of one value | All faults in the view |

The DP check picks the DPs on the first part of the period and tests them on the later parts, so DPs are never
judged on the same faults that picked them. That answers the brief's question "do the same few assets keep failing?"

## What the user sees

- The bar shows the finding with the biggest difference, whatever its measure. Show in charts switches the chart
  to that measure and says so in its preview.
- All findings lists up to three per measure (`shown`), under a heading per measure, and names the measures
  where nothing passed.
- Each finding says what stands out, the two figures, the tickets behind it and where it held ("Held in 2025 and
  2026").
- With nothing to show, the bar says which case it is: no tickets, too few tickets, differences that did not hold
  in every year, or nothing that passes the checks.

## For the developers

Every check is a grouped count over the same tickets the charts read, so a finding always matches the charts and
the records. Return structured results (field, value, measure, the two figures, ticket counts, the parts it held
in) and let the front end write the sentence.
