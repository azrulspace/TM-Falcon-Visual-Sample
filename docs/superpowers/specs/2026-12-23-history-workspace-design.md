# History and patterns: linked workspace (Animal and rodent)

Date: 23 Dec 2026. Branch: `feature/animal-history-patterns-redesign`.
Source brief: *Falcon analysis requirements* (TM FALCON design and development brief, 2 pages).

## 1. Intent

Regional operations and field engineers need one place to **test a question** about animal and rodent
fault tickets, follow a pattern down to single network elements and the ticket records behind them,
and change the question without scrolling through a long list of fixed charts.

The guiding question from the brief: *"Is the morning peak spread across the region, or do the same
few assets keep failing?"*

The current History and patterns page shows everything at once (about 15 cards, plus 8 static national
findings). The new design shows **one configurable view** that the engineer steers. **Presets** give
starting questions so nobody has to build filters one at a time.

The brief is a direction, not a fixed spec. The prototype exists to show the journey and be reviewed.

## 2. Goals, non-goals, anti-goals

**Goals**
- One linked workspace: query bar, one finding line, main chart, weekday × hour heatmap, and a ranked
  table that drills down to ticket records.
- Every control in the brief: measure, group by, compare by, filters and chart type.
- Linked selection: clicking a month, an hour cell or an exchange narrows every other view.
- Presets, plus "Return to my view" and saved views.
- A weather (rain band) dimension, and fault rate per asset-hour, both on marked sample data.
- A path to GIS (Hotspots) and back, which carries the date range and compatible filters.

**Non-goals**
- Real weather or asset coverage data. It is sample data now; CHIRPS v3 comes later.
- Other threats. The workspace is for Animal and rodent only; other threats keep what they have.
- Rain intensity as a continuous measure, and "time since last rain". The brief says "later".
- Removing the current page. It stays as the other layout variation.

**Anti-goals (a failure even if it works)**
- Findings that claim cause ("rain causes faults"). Every comparison finding carries the brief's caveat.
- Changing the view behind the engineer's back. Only an explicit action changes the query.
- Totals that disagree between the chart, the heatmap and the table for the same selection.
- Sample figures that are not visibly marked as sample. *Builder's call:* every result outside AAR and
  TPG (records, element rows, findings) carries a sample flag through `aggregate.ts` and `patterns.ts`,
  shown as the "Sample data" pill, the same way the current page says "sample outside AAR and TPG".
- *Builder's call:* `elementType` is feeder vs junction vs other, read from the NE ID (`elementKind`).

## 3. Constraints

- All of AGENTS.md: semantic tokens only, `text-2xl/sm/xs`, Lucide, base-ui primitives, Bento card
  frame (`BentoCard`, `MetricStrip`, `InfoTip`, `Details`, `SourceNote`), no new libraries, and no
  chart library (the charts are hand-built SVG/div, like `history/charts.tsx`).
- Pure logic goes in `.ts` modules with relative `.ts` imports, tested with `node:test`.
- Tablet: 44px targets; the side panel becomes a bottom sheet; the heatmap stacks under the main chart.
- Data: `animalTickets()` (about 10,100 records; AAR and TPG are real, the rest are sample records dealt
  from the national counts). Each ticket has date, hour, exchange, state, element, cabinet, restore
  hours, services cut, placement, area and animal. It has **no coordinates, weather or asset coverage**.

## 4. Approaches considered

| Approach | Trade-off | Decision |
| --- | --- | --- |
| **A. One linked workspace.** Preset strip, query bar, finding, main chart and heatmap, ranked table; one query object in the URL | Most behaviour on one screen, so the query bar must stay very clear | **Chosen.** It matches the brief's layout, and presets, saved views and "Return to my view" are all just stored query objects |
| B. Question cards first, then the workspace | Friendlier the first time, but an extra click on every visit and the data stays hidden | Rejected. A's preset strip gives the same guidance |
| C. Build-your-own panels (notebook) | Most flexible and most work. Goes against the brief's "predefined layout", and linking gets messy | Rejected |

**Variation, not replacement** (user decision): the current page stays as is. The page bar of History
and patterns gets a segmented switch, **Layout: Current | Workspace**, stored as `?layout=workspace`.
The workspace is the default for Animal and rodent in this branch (builder's call if reviewers prefer
otherwise). Other threats do not show the switch.

## 5. The design

### 5.1 Layout

```
Page bar: title · description · [Layout: Current | Workspace]          [See hotspots] [Save view]
Preset strip: Overview · Morning peak · Repeat elements · Rain bands · Slow restores · 2026 vs 2025 · Biggest impact · My views ▾
Query bar:   Measure ▾   Group by ▾   Compare ▾   Chart ▾      ↺ Return to my view
Filter chips: [Jan 2025 – Nov 2026] [Selangor ×] [06:00–09:00 ×] [Heavy rain ×]  + Add filter   Clear all
Selection:   Selected: [Mar 2026 ×] [TPG ×]                                         (Esc clears)
┌ Finding ─────────────────────────────────────────────────────────────────────────────┐
│ "4 elements carry 61% of the 06:00–09:00 tickets at TPG."   [Investigate ▾] [Evidence ▸] │
└──────────────────────────────────────────────────────────────────────────────────────┘
┌ Main chart (xl: 8 cols) ───────────────────┐ ┌ Weekday × hour (xl: 4 cols) ─────┐
│ measure by group; click = select           │ │ 7 × 24 cells; click cell / row /  │
│                                            │ │ column = select                   │
└────────────────────────────────────────────┘ └───────────────────────────────────┘
┌ Ranked table ────────────────────────────────────────────────────────────────────────┐
│ Trail: Malaysia › Selangor › TPG                                                      │
│ Rank · Place · measure (bar) · share · vs baseline · [+ expand records] · Open in map   │
│   └ expanded: ticket records of that row (date, hour, element, restore, services,     │
│     rain band, window)                                                                │
└──────────────────────────────────────────────────────────────────────────────────────┘
Source note · Sample data pill (when weather or rate is used)
```

The evidence side panel is a right `Sheet` (a bottom sheet on tablet). It contains the underlying
counts, the comparison table, other findings, the weather matching window and "About this data"
(today's "Read with care" lines).

### 5.2 Query model (one object, held in the URL)

```ts
interface HistoryQuery {
  measure: 'count' | 'rate' | 'restore' | 'repeat' | 'impact';
  groupBy: 'month' | 'week' | 'weekday' | 'hour' | 'place' | 'elementType' | 'placement' | 'area' | 'animal' | 'rain';
  compare: 'none' | 'rain2' | 'rainBands' | 'year' | 'placement' | 'baseline';
  chart: 'auto' | 'line' | 'bars' | 'grouped' | 'stacked';
  window: 'day' | 'hour';            // weather matching window
  filters: { from; to; state; exchange; element; hours: [from, to] | null; weekdays; rain: RainBand[]; placement; area; animal };
}
interface Selection { month?; weekday?; hour?; place?; group? }   // linked selection, also in the URL
```

- `place` grouping follows the trail: no state, so group by state; a state, so group by exchange; an
  exchange, so group by element. This is the brief's drill from region to exchange to asset.
- The URL is the single source. A shared link reproduces the view exactly.

### 5.3 Measures (units and definitions shown in the measure menu and in an `InfoTip`)

| Measure | Unit | Definition |
| --- | --- | --- |
| Fault count | tickets | Distinct animal tickets by alarm start time |
| Fault rate | per 100,000 asset-hours | Faults ÷ in-service asset-hours in the same places, period and condition × 100,000. Includes hours without faults. **Sample coverage** |
| Restoration time | hours (median) | Alarm start to restoration (TM Duration 2) |
| Repeat faults | tickets (and % of tickets) | Tickets on an element that had another animal ticket in the 90 days before |
| Customer impact | services cut | Sum of #MASS. A service cut twice counts twice |

*Builder's call:* sample coverage exists per exchange and band, so rate works when grouping by time,
place down to exchange, placement, area and rain. It is disabled for element and animal grouping (no
exposure figure exists for those). When rate coverage is missing for a selection, the measure is disabled and the tooltip says why
("Rate not available: no asset coverage for this period"). The brief requires this behaviour.

### 5.4 Weather: rain bands (user decision)

Weather is a **category** to group, compare and filter by, not a measured quantity.

| Band | Daily window (mm per day, MET Malaysia) | Hourly window (mm per hour) |
| --- | --- | --- |
| No rain | < 1 | < 0.1 |
| Light | 1–10 | 0.1–2.5 |
| Moderate | 11–30 | 2.5–7.6 |
| Heavy | 31–60 | 7.6–20 |
| Very heavy | > 60 | > 20 |
| Unknown | missing or unmatched | missing or unmatched |

- "Rainy vs dry" (`compare: 'rain2'`) merges Light to Very heavy into Rainy. Unknown always stays
  separate and its count is shown.
- **Window** switch: "Whole day" (the asset's local calendar day) or "Same hour" (the hour of the
  fault). The active window is shown next to every weather result.
- Later source: CHIRPS v3 is **daily** (about 5 km grid), so it supports only "Whole day". "Same hour"
  will need GPM IMERG or MET Malaysia stations; until then it shows "Not available yet: needs
  hourly rainfall". The prototype's sample data fills both windows.
- Sample generator (`weatherSample.ts`, deterministic seed): a daily rainfall per (state, date) with
  Malaysian monsoon seasonality (wetter in Nov–Jan on the east coast, two inter-monsoon peaks on the
  west coast), an hourly split that favours afternoon storms, and about 3% Unknown. Each ticket takes
  its band from its state (exchange coordinates are not in the data).
- Sample asset-hours: in-service assets per exchange (derived from exchange size) × hours, split by
  each band's share of hours, so rates by band are possible.

### 5.5 Charts

| Group by | Auto chart | Manual options |
| --- | --- | --- |
| month, week | line | line, bars |
| weekday, hour | bars | bars, line |
| place, elementType, placement, area, animal, rain | ranked horizontal bars | bars |
| any, with compare | grouped bars (2–6 groups) | grouped, stacked |

- Reuse `ValueColumns`, `ShareBars` and `axisTicks` from `history/charts.tsx`. Add a small SVG line chart
  and the heatmap.
- The chart menu says "Auto (line)" so the engineer can see which chart auto picked, and can override it.
- Heatmap: weekday × hour, cells shaded with a stepped tint (token tints of the primary or severity
  scale, never opacity on a token) and the count in a tooltip. Clicking a row, a column or a cell selects it.
- The baseline is always labelled in the legend and the chart header ("Baseline: all Malaysia, same period").
- *Builder's call:* the **baseline** is the same query and selection with the place taken one level up
  the trail (an exchange row is compared with its state, a state with Malaysia). Every other filter
  (hours, rain, placement…) is kept, so the comparison is fair.
- *Builder's call:* the **heatmap** follows the active measure for count, restore, repeat and impact.
  For rate it shows count and says so ("Rate by hour needs hourly coverage"). With a comparison on, it
  shows the whole selection and says "All groups".

### 5.6 Linked selection, filters and control

- **Selection** (a chart click) is temporary: it narrows every other view, shows as chips on a
  "Selected" row, and is cleared by its chip, by clicking again or by Esc. The view's selected bar stays
  highlighted and the rest is dimmed (using the `muted` token, not opacity).
- **Filters** are what the engineer chose. Chips are always visible and removable; "+ Add filter" opens
  a popover with every filter.
- **Investigate** (on the finding) opens a popover listing exactly the filters and grouping it will
  apply ("Will set: exchange TPG, hours 06–09, group by element"). Nothing changes until Apply.
- **"Return to my view"** restores the query saved when the engineer last set it explicitly: by choosing
  a preset, changing a control or loading a saved view. Investigate and drill steps do **not** overwrite
  it, so it survives any further exploration. It is hidden when the current view equals "my view".
- Totals stay consistent: the chart, heatmap, table and finding all read one `ticketsFor(query,
  selection)` result.

### 5.7 Findings (one line above the charts)

A pure rules module scores candidate patterns on the current tickets and shows the strongest one:

- **Concentration**: the top N elements or exchanges hold at least X% of the tickets.
- **Peak**: one hour window or weekday stands well above the average.
- **Repeat spike**: an exchange's repeat share is well above its parent's.
- **Comparison**: the rate or count of one group against another, or against the baseline (rain bands
  included), always with "This comparison alone cannot show that rain caused the faults."
- **Slow restores**: a group's median restoration time is well above the baseline's.

Each finding has the sentence, the numbers behind it (in Evidence), the filters Investigate would apply,
and the other candidates ranked in the side panel. There are three states besides a finding:
- **Empty**: "No tickets match these filters." with Clear filters.
- **Too little evidence**: "N tickets: too few to point out a pattern." (minimum 20 tickets; the
  thresholds are in a `*_CFG` object, so the joint review can tune them).
- **Nothing stands out**: enough tickets, but no rule passes.

### 5.8 Presets

| Preset | Query |
| --- | --- |
| Overview (default) | count · month · no compare |
| Morning peak | count · place · filter hours 06–09 · heatmap selects 06–09 |
| Repeat elements | repeat · place (opens at element level when an exchange is set) |
| Rain bands | rate · rain · window whole day |
| Rainy vs dry by exchange | rate · place · compare rain2 (the brief's worked example) |
| Slow restores | restore · area |
| 2026 vs 2025 | count · month · compare year (Jan–Oct for both, labelled) |
| Biggest impact | impact · place |

Each preset card shows a one-line question in its tooltip, for example "Is the morning peak spread
across the region, or do the same few elements keep failing?". The old static findings that the ticket
data can support become presets: growth becomes 2026 vs 2025, repeat becomes Repeat elements,
concentration becomes Overview with group by place, daylight becomes Morning peak, restore and rural
become Slow restores, weather becomes Rain bands. The theft and construction comparisons (holidays,
theft hours) are other threats, so they are dropped from this variation.

### 5.9 Saved views

"Save view" stores the query and a name in `localStorage` (`falcon_history_views`). Saved views appear
under "My views" in the preset strip, where they can be renamed or deleted. A `PreviewNotice` ("Saved in
this browser") is shown beside it, and there is a copy-link action.

### 5.10 GIS (Hotspots) both ways: honest pass-through (decided)

The prototype shows the journey, not real map plumbing. Hotspots today holds only TPG's tickets and
camera events, filters by preset periods, and history tickets have no coordinates.

- **Out**: "Open in map" (table row) and "See hotspots" (page bar) link to Hotspots with the
  workspace query in the URL (`from`, `to`, `state`, `exchange`, `elements`, plus the rest untouched).
- **On Hotspots**: it applies what it can (the TPG exchange, the nearest matching period preset) and
  shows an `InlineNote`: "Carried over from History and patterns: Selangor, 06:00–09:00, Heavy rain.
  Not shown on this map yet." It never pretends to draw what it has no data for.
- **Back**: Hotspots shows **"Analyse in History"**, which opens the workspace with the carried query
  plus Hotspots' own selection (TPG, its period), so nothing has to be rebuilt.
- Not built: exchange or state geometry, and a from/to range filter on Hotspots. These are for the
  developer team, against real data.

## 6. Where the code goes (builder may adjust)

```
src/features/threats/history/workspace/
  query.ts          HistoryQuery, Selection, defaults, parse/build URL, PRESETS, equality
  aggregate.ts      ticketsFor(query, selection), measure values per group, heatmap matrix, ranked rows
  weatherSample.ts  rain bands, sample daily and hourly rainfall, sample asset-hours, coverage
  patterns.ts       finding rules + PATTERN_CFG thresholds
  savedViews.ts     localStorage store
  WorkspacePage.tsx, PresetStrip.tsx, QueryBar.tsx, FilterChips.tsx, FindingBar.tsx,
  MainChart.tsx, LineChart.tsx, WeekHourHeatmap.tsx, RankedTable.tsx, EvidenceSheet.tsx
src/test/history_workspace.test.ts   query round trip, totals consistency, rain bands, rates, pattern states
```

The `HistoryPage` route reads `layout` and renders the current page or `WorkspacePage`. Add the new
reusable pieces to AGENTS.md §7.

## 7. Left to the builder

- The exact pattern thresholds (start them in the config; the joint review tunes them).
- The sample weather curve shape, as long as it is deterministic, seasonal and about 3% Unknown.
- Heatmap colour steps, from existing tint tokens.
- Component splits and file names inside `workspace/`.
- Whether the week grain ships in the first pass.
