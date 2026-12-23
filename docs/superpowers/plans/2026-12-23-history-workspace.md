# History and patterns workspace: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the linked workspace variation of Animal and rodent › History and patterns.

**Architecture:** Four pure modules under `src/features/threats/history/workspace/` turn
`animalTickets()` plus sample weather and coverage into everything the UI draws: `query.ts` (URL state),
`weather.ts`, `aggregate.ts` and `patterns.ts`. The React components only read them. The URL holds the
query and the selection; "my view" lives in sessionStorage; saved views live in localStorage.

**Tech Stack:** React 19, TS, Tailwind v4 tokens, base-ui primitives, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-23-history-workspace-design.md`

## Global Constraints

- AGENTS.md §0 and §5: semantic tokens only, no opacity on tokens, `text-2xl/sm/xs` (or `type-*`), Lucide, no new libraries.
- Pure modules use relative `.ts` imports. No `@/` runtime imports.
- Copy in sentence case, plain English, MYT, ids in `font-mono`.
- Every sample figure is marked: the `Sample data` pill wherever weather, rate or tickets outside AAR and TPG are shown.
- Comparison findings carry: "This comparison alone cannot show that rain caused the faults." (or the general form for other comparisons).

## Review Focus

1. Totals must agree: the sum of main chart counts equals the table total and the heatmap total for the same selection (test in Task 3).
2. An empty filter (no tickets) must render the empty states, not NaN or a crash: median of nothing is 0 and rate with 0 hours is `null` (Task 3).
3. A URL with unknown values (`m=foo`, `state=atlantis`) falls back to defaults (Task 1).
4. Rate must be disabled where coverage does not exist (element, animal, element type, placement, area) and give a reason (Task 1).
5. "Return to my view" must survive drill and Investigate; only preset, control change or a saved view resets it (Task 5).

---

### Task 1: Query model and saved views

**Files:**
- Create: `src/features/threats/history/workspace/query.ts`, `savedViews.ts`
- Test: `src/test/history_workspace.test.ts`

**Interfaces (produces):**
```ts
type Measure = 'count' | 'rate' | 'restore' | 'repeat' | 'impact';
type GroupBy = 'month' | 'weekday' | 'hour' | 'place' | 'elementType' | 'placement' | 'area' | 'animal' | 'rain';
type Compare = 'none' | 'rain2' | 'rainBands' | 'year' | 'placement' | 'baseline';
type ChartKind = 'auto' | 'line' | 'bars';
type RainWindow = 'day' | 'hour';
interface HistoryFilters { from: number; to: number /* month index 0..22 */; state: string | null; exchange: string | null; hours: [number, number] | null; weekdays: number[]; rain: RainBand[]; placement: Placement[]; area: AreaKind[]; animal: AnimalNamed[] }
interface HistoryQuery { measure; groupBy; compare; chart; window; filters: HistoryFilters }
interface Selection { group: string | null; weekday: number | null; hour: number | null }
const DEFAULT_QUERY: HistoryQuery; const PRESETS: readonly Preset[] /* id, label, question, query */;
MEASURES, GROUPS, COMPARES: option lists with label, unit, definition
parseWorkspace(params): { query; selection }; workspaceParams(query, selection): URLSearchParams
sameQuery(a, b): boolean; rateUnavailable(query): string | null; resolvedChart(query): 'line' | 'bars' | 'grouped'
savedViews: listViews(), saveView(name, query), deleteView(id)  // key falcon_history_views
```
- [ ] Test: round trip `parseWorkspace(workspaceParams(q, s))` deep equals for every preset; unknown values fall back; `rateUnavailable` gives a reason for `groupBy: 'animal'` and `null` for `'month'`.
- [ ] Implement, run `node --test src/test/history_workspace.test.ts`, commit.

### Task 2: Sample weather and coverage

**Files:** Create `workspace/weather.ts`; test in the same test file.

**Interfaces:** `RAIN_BANDS` (id, label, day mm range, hour mm range, colour class), `type RainBand = 'none' | 'light' | 'moderate' | 'heavy' | 'veryHeavy' | 'unknown'`,
`dayRain(stateId, date): number | null`, `hourBand(stateId, date, hour): RainBand`, `dayBand(stateId, date): RainBand`,
`bandShare(stateId, window): Record<RainBand, number>` (sums to 1), `assetsOf(exchange): number`.
- Day bands: <1 none, 1–10 light, 11–30 moderate, 31–60 heavy, >60 very heavy (MET Malaysia). Hour bands: <0.1, 0.1–2.5, 2.5–7.6, 7.6–20, >20.
- Deterministic (`mulberry32` seeded by state and date), east coast wetter Nov–Jan, about 3% unknown.
- [ ] Test: same input gives same output; shares sum to 1 (±1e-9); unknown share is 1–6%; Kelantan December has more rainy days than Kelantan June.
- [ ] Implement, run, commit.

### Task 3: Aggregation

**Files:** Create `workspace/aggregate.ts`; tests in the same file.

**Interfaces:**
```ts
interface WsTicket extends AnimalTicket { rainDay: RainBand; rainHour: RainBand; repeat: boolean; sample: boolean }
workspaceTickets(): readonly WsTicket[]                         // enriched once
ticketsFor(query, selection, skip?: Array<keyof Selection>): WsTicket[]   // filters, then selection
measureOf(tickets, measure, hours: number | null): number | null
groupRows(query, selection): GroupRow[]   // { key, label, value, count, sample, series?: Array<{ key; label; value; count }> }
heatmap(query, selection): { cells: number[][] /*7x24*/; measure: Measure; note?: string }
placeLevel(filters): 'state' | 'exchange' | 'element'
rankedRows(query, selection): RankRow[]   // { key, label, note?, count, value, share, baseline, sample }
baselineOf(query, selection): { label: string; value: number | null }
exposureHours(query, group?): number      // sample asset-hours
```
- The main chart skips `group`, the heatmap skips `weekday` and `hour`, and the table and finding use the whole selection.
- [ ] Test: with no selection, Σ groupRows count = Σ heatmap counts = Σ rankedRows count = ticketsFor().length (for `groupBy: 'month'`, `'place'`, `'rain'`). Empty filter (`hours: [3,3]` style empty) gives 0 rows and no NaN. Repeat flag: an element with tickets 30 days apart marks the second one only.
- [ ] Implement, run, commit.

### Task 4: Findings

**Files:** Create `workspace/patterns.ts`; tests in the same file.

**Interfaces:** `PATTERN_CFG` (minTickets 20, concentration share 0.4, peak ratio 1.6, repeat ratio 1.5, comparison ratio 1.3, slow ratio 1.5),
`findPatterns(query, selection): { state: 'empty' | 'few' | 'none' | 'found'; count: number; top?: Pattern; others: Pattern[] }`,
`Pattern { id; kind: 'concentration' | 'peak' | 'repeat' | 'comparison' | 'slow'; sentence; evidence: Array<{ label; value }>; caveat?; apply: HistoryQuery; changes: string[]; score }`.
- [ ] Test: an empty filter gives `empty`; one exchange with under 20 tickets gives `few`; the national default gives `found`; every pattern's `apply` differs from the input query; comparison patterns have a caveat.
- [ ] Implement, run, commit.

### Task 5: Workspace UI and layout switch

**Files:** Create `workspace/WorkspacePage.tsx`, `PresetStrip.tsx`, `QueryBar.tsx`, `FilterBar.tsx`, `FindingBar.tsx`, `MainChart.tsx`, `WeekHourHeatmap.tsx`, `RankedTable.tsx`, `EvidenceSheet.tsx`. Modify `history/HistoryPage.tsx` (layout switch: read `layout` param; Animal default is `workspace`).
- Layout as spec §5.1. Reuse `ValueColumns`, `BentoCard`, `CardSelect`, `SegmentedRadio`, `InfoTip`, `SourceNote`, `PreviewNotice`, `Sheet`, `Popover`, `TablePagination` where they fit.
- Heatmap steps: `bg-muted`, `bg-status-info-tint`, `bg-status-info-border`, `bg-status-info`, `bg-primary`. Rain bands: category tokens.
- "My view": sessionStorage `falcon_history_myview`; set on preset, control change or saved view; not on drill, Investigate or selection.
- [ ] Run `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npm test`. Check both themes and 820/1440 widths in the browser. Commit.

### Task 6: Hotspots round trip and docs

**Files:** Modify `hotspots/HotspotsPage.tsx`; AGENTS.md §7.4c.
- With `?via=history` in the URL, show an `InlineNote` listing the carried filters that the map cannot show, plus an "Analyse in History" link back with the same params (and `exchange=TPG` when a TPG feeder or cabinet is selected).
- [ ] Checks as Task 5, commit.
