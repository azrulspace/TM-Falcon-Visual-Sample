# History ranked table down to DP — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The History workspace ranked table ranks State, Exchange, Cable, Cabinet or DP, with Where (trail) separate from Rank.

**Architecture:** Workspace tickets gain `cabinet` and `dp` (sample fill in `aggregate.ts`). Filters gain `cable` and `cabinet`; the query gains `rank`. Shared helpers in `query.ts` (`drillFilters`, `upOne`, `rankChoices`) feed the page, the table and the findings.

**Tech Stack:** React 19, TypeScript, node:test.

**Spec:** `docs/superpowers/specs/2026-12-23-history-drilldown-table-design.md`

## Global Constraints

- AGENTS.md §0 and §5: semantic tokens only, `text-xs`/`text-sm`, sentence case, Lucide.
- User-facing "element" becomes "Cable" across History and patterns.
- Relative `.ts` imports in `aggregate.ts`, `query.ts`, `patterns.ts` (reached by tests).

## Review Focus

- An old link with `exchange=X` and no `rk` still opens the cable ranking.
- A `cable`/`cab` in the address that does not belong to the exchange is dropped.
- `rk` above or equal to Where falls back to the default.
- Fault rate inside a cable says why it is not available instead of showing 0.
- Junction cables and tickets without a cable never get a cabinet or DP.

---

### Task 1: Data and query model

**Files:** Modify `src/features/threats/history/workspace/aggregate.ts`, `query.ts`, `patterns.ts`. Test: `src/test/history_workspace.test.ts`.

**Produces:**
- `type PlaceLevel = 'state' | 'exchange' | 'cable' | 'cabinet' | 'dp'`, `PLACE_LEVELS`, `PLACE_NOUN`, `placeNoun(level, plural?)` (lower case, DP stays "DP").
- `HistoryFilters.cable: string | null`, `HistoryFilters.cabinet: string | null`; `HistoryQuery.rank: PlaceLevel | null` (null = default).
- `placeLevel(filters)` = level below Where; `rankLevel(query)`; `rankChoices(filters)`; `drillFilters(filters, level, key)`; `upOne(filters)`; `placeKeyOf(ticket, level)`.
- `WsTicket.cabinet: string | null`, `WsTicket.dp: string | null`; `RankRow.last: string` (latest date).

- [ ] Tests: every feeder ticket has a cabinet and a `${cabinet}_DP####` DP; junction tickets have neither; parse/build round-trips `cable`, `cab`, `rk`; `rk` not below Where is dropped; ranked rows at every level add up to the view total; rate inside a cable is unavailable.
- [ ] Implement, run `npm test`, commit `feat(threats): rank the history table down to DP`.

### Task 2: Table and page UI

**Files:** Modify `RankedTable.tsx`, `WorkspacePage.tsx`, `Controls.tsx`, `FromHistoryNote.tsx`, `Finding.tsx`, `../HistoryPage.tsx`, `../summary.ts` (labels only).

- [ ] Rank segmented control beside the trail; trail adds cable and cabinet; Last ticket column; DP column in records; second-line note (cable) for cabinet and DP rows; junction and DP rows do not open.
- [ ] Rename user-facing "element" to "cable".
- [ ] `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npm test`; check in the browser at 1440 dark and light; commit.
