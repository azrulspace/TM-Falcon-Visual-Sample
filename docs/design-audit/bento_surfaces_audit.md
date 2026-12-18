# Bento surfaces audit: threat pages and Predictive

Date: 18 Dec 2026. Scope: every page redesigned in `2da1d17` (Animal and rodent: History and patterns, Hotspots,
Predictive tab, Live camera, Deterrent pages, Preventive pages, roller and request records; the full Predictive page;
the "At a glance" strip on every threat page). Both themes at 1440 px.

Status: **all fixes below are applied** in the commit that adds this file. Nothing here needs a token change, so the
dark palette and `tokens.json` are untouched. Use this file to review the change, and as the rule for new cards.

Screens before and after: `qa/threats/bento_surfaces/` (`before_*` and `after_*`, light and dark).

## Summary

The cards merged into the page. The bento tray used `bg-background`, which is the page colour in both themes, so the
tray had no body: what showed was its 1 px border and a 4 px gap around the white panel, which reads as a double
outline instead of a container. On top of that, every card header carried a solid blue tile, which competed with the
blue data marks (bars, waffle squares, the 30% hero) and with the one primary button.

The fix gives the tray its own fill (`bg-muted`), widens the inset from 4 px to 6 px, makes the header tiles quiet,
and moves the tray classes into one shared place so the five copies cannot drift apart again.

## Surface layers (the rule)

| Layer | Token | Light | Dark |
| --- | --- | --- | --- |
| 0 Page | `bg-background` | cool-50 `#F6F8FC` | void `#08090A` |
| 1 Tray (bento frame, header, source line) | `bg-muted` + `border-border` | cool-100 `#EEF2F8` | obsidian `#1C1D20` |
| 2 Panel (the content) | `bg-card` + `border-border` + `shadow-xs` | white | carbon `#141517` |
| 3 Tile inside the panel | `bg-muted` (no border) | cool-100 | obsidian |
| Plain card on the page (toolbar, single KPI card, page steps) | `bg-card` + `border-border` | white | carbon |

Rules:

1. A tray never takes the page colour. `bg-background` on a frame is the bug this audit fixes.
2. Content (text, tables, charts) sits on the panel, never straight on the tray. The tray only holds the header,
   the action and the source line.
3. Tiles inside the panel use `bg-muted`, the same fill as the tray, so there are only two fills per card.
4. Status trays (the "Read with care" note) swap only the fill and border: `bg-status-warning-tint border-status-warning-border`.
5. In dark the panel (carbon) is darker than the tray (obsidian), so it reads as a recessed well. This is how the
   current tokens behave (`muted` is the inset fill in both themes) and it is intended. A panel lighter than its tray
   in dark would need a new token pair, which needs the owner's written approval (AGENTS.md §0).

Measured contrast (WCAG ratio):

| Pair | Before | After |
| --- | --- | --- |
| Tray against page, light | 1.00 | 1.06, plus the cool-200 border (1.21) |
| Tray against page, dark | 1.00 | 1.18 |
| Panel against tray, light / dark | n/a | 1.12 / 1.08 |
| Secondary text on tray, light / dark | n/a | 5.06 / 5.96 (AA) |

## Findings and fixes

| # | Severity | Finding | Fix (applied) | Where |
| --- | --- | --- | --- | --- |
| 1 | High | Tray fill equals the page in both themes; the card has no body and the 4 px rim reads as a double border. | Tray `bg-background` → `bg-muted`. | `BENTO_SHELL` in `src/components/common/Bento.tsx` |
| 2 | High | The tray classes were copied by hand in four places (BentoCard, Live camera card, Design references card, Read with care). Any later fix would miss some. | New shared classes `BENTO_SHELL`, `BENTO_HEAD`, `BENTO_PANEL`, `BENTO_FOOT`; every copy now uses them. | `Bento.tsx`, `LiveCameraPage.tsx`, `DesignReferencesPage.tsx`, `HistoryPage.tsx` |
| 3 | Medium | Solid `bg-primary` header tiles (and solid green, sky and red ones) are the loudest thing in each card and fight the blue data marks and the primary button. | Header tiles are bordered card tiles: `brand` = `bg-card text-foreground`, `neutral` = `bg-card text-muted-foreground`; status tones follow the pill formula `bg-status-X-tint text-status-X border-status-X-border`. Blue is kept for data and the one primary action. | `TILE_TONES`, `IconTile` |
| 4 | Medium | Inset between tray and panel is 4 px. Once the tray has a fill, 4 px reads as a thick border, not a frame. | Inset 4 px → 6 px (`p-1` → `p-1.5`, +2 px). | `BENTO_SHELL` |
| 5 | Medium | With a 6 px inset the 8 px panel radius no longer nests in the 12 px tray (corners pinch). | Panel radius 8 → 6 px (`rounded-lg` → `rounded-md`): 6 + 6 = 12. Tray stays `rounded-xl` like every other card. | `BENTO_PANEL` |
| 6 | Low | Header and source text started 17 px from the tray edge, panel content 22 px: two left edges in one card. | Header and footer `px-3` → `px-4`: now 23 px against 24 px. | `BENTO_HEAD`, `BENTO_FOOT` |
| 7 | Low | Source line sat 8 px under the panel and 11 px above the tray edge. | Footer `pt-2 pb-1.5` → `pt-2.5 pb-1` (10 px and 11 px). Header `pt-2.5` → `pt-2` keeps the title 15 px from the top. | `BENTO_HEAD`, `BENTO_FOOT` |
| 8 | Low | "Place trail" row used `px-5`, the table below `px-4`. | `px-4`. | `HistoryPage.tsx` |

## Spacing verdict (the "What stands out here" close-up)

Yes, the gap was slightly too small, and only by 2 px. The real cause was the missing tray fill: with the page colour
inside the frame, 4 px looked like a stray second border. With the fill, 6 px is enough to read as a tray rim.
More than 6 px was not used: the header and source line already give the tray its height, and a wider rim costs
content width in the three column grids (Live camera, Design references).

The gaps inside the panel (`p-4` panel padding, `gap-4` between blocks, `p-3` to `p-3.5` in tiles) were checked and
left as they are: they already follow the 4 px scale and match the table and KPI cell padding (`px-4`).

## Checked and left as they are

- Plain cards on the page (toolbars, the History KPI cards, Previous and Next steps, `Details` on the page): they are
  controls or single figures, not grouped content, so they stay `bg-card` and do not get a tray.
- A segmented filter in a tray header (Roller inventory "Condition") has a `bg-muted` track on a `bg-muted` tray. Its
  border and the `bg-segment-active` thumb carry it in both themes.
- Table heads (`bg-muted`) inside a flush panel, `Details` inside a panel, and map overlays.
- The History KPI cards keep their drawing right under the number. Anchoring it to the card bottom was tried and
  dropped: it filled the empty band but split each figure from its drawing.
- The known gap `text-primary` (AGENTS.md §0) was not touched.

## For the UI designer (Figma, page `UI Style Guide`)

1. Bento tray: fill `muted`, stroke `border`, radius `radius/xl` (12), padding 6.
2. Panel: fill `card`, stroke `border`, radius `radius/md` (6), effect `shadow xs`.
3. Header: left and right padding 16, top 8, bottom 12. Source line: left and right 16, top 10, bottom 4.
4. Header icon tile: 32 × 32, radius 8, fill `card`, stroke `border`, icon 16 in `foreground`. Status tiles use the
   status `tint`, `border` and text variables.
5. Tiles inside the panel: fill `muted`, no stroke.

## For the frontend developer

- Build a card with `BentoCard`. If a card cannot use it (a link card, a list item), compose it from
  `BENTO_SHELL`, `BENTO_HEAD`, `BENTO_PANEL` and `BENTO_FOOT` with `cn()`, and only add layout classes.
- Never write `bg-background` on a frame, and never hand-write tray classes again.
- Checks run for this change: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npm test`, `npm run build`
  and `npm run build:demo`.
