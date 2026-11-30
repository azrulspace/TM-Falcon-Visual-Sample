# Tags Run 1, Phase 0: exploration and plan

## What already exists

| Area | Existing piece | Path |
| --- | --- | --- |
| Style guide and tokens | Tailwind semantic tokens, style contract tests | `src/index.css`, `tailwind.config.ts`, `src/test/tags_style.test.ts`, `AGENTS.md` |
| Router and shell | `ProtectedRoute`, `AppShell`, route `/administration/tags` | `src/App.tsx`, `src/components/AppShell.tsx` |
| Sidebar | Administration group with Sites and Tag Management (permission `tag-management`) | `src/config/navigation.ts` |
| Roles | `getRoleFromAccountLabel` (Admin, System, Operator, Field, Viewer); account label in `AppContext` | `src/lib/permissions.ts`, `src/contexts/AppContext.tsx` |
| Demo controls | User menu groups "Preview Data Mode" and clip previews | `src/components/AppShell.tsx` |
| Toast, dialog, sheet, popover, tooltip, dropdown, checkbox, skeleton, badge | Primitives | `src/components/ui/*`, `src/contexts/ToastContext.tsx` |
| Responsive dialog | `TagDialogContent` (dialog on desktop, bottom sheet on tablet) | `src/features/tags/TagDialogContent.tsx` |
| List page pattern | Poles list with KPI strip, toolbar slot `tagFilter`, table, bulk bar | `src/pages/Poles.tsx`, `src/components/assets/*` |
| Detail page pattern | Pole detail 8 and 4 grid, cards, tabs | `src/pages/PoleDetail.tsx` |
| Event inbox | Filters in URL, toolbar popovers, status tab counts, table and gallery | `src/pages/Events.tsx`, `src/components/events/InboxToolbar.tsx` |
| Event detail | Evidence, AI risk card, key facts, location, alert history | `src/pages/EventDetail.tsx` |
| Mock data | 134 poles (`TGP_P001`, `AST-001` and more), 258 events (`EVT-0001` to `EVT-0258`) | `src/data/poles.ts`, `src/data/events.ts` |
| Relative and absolute time | `RelativeTime`, `formatAbsoluteMYT` | `src/components/common/RelativeTime.tsx`, `src/lib/dateTime.ts` |
| Severity and status badges | `SeverityBadge`, `StatusBadge` | `src/components/common/StatusBadge.tsx` |
| Existing tags feature | Preview store in sessionStorage, Tag Management page, asset tags and risk card, bulk dialog, pole tag filter, tag picker | `src/features/tags/*`, `src/pages/TagManagement.tsx` |

## Gaps against Section 3 (shared contract, version 2)

1. No event tags at all (EventTagLink, event picker, inbox filter).
2. Storage is sessionStorage under another key, so reload in a new tab loses data and there is no cross tab sync. The contract asks for `falcon.tags.v1` in localStorage with `schemaVersion`.
3. Writes are synchronous with no latency, no failure or conflict injection, no Prototype tools.
4. Config values differ (name length 80, no limits). Contract: 1 to 40, 20 per asset, 20 per event, 100 per bulk.
5. Deleted and merged tags are removed instead of kept as tombstones, so old history cannot resolve names.
6. No hooks layer (`useTags`, `useTagUsage`, `useAssetTags`, `useEventTags`, `useTagAudit`, `useRiskReview`, `useCan`).
7. No shared `TagChip` with popover, `TagStatusBadge`, `TagUsageLink`, `TagFilter`.
8. Tags preview only runs with `VITE_TAGS_PREVIEW=true`. Plain `npm run dev` shows nothing.
9. An unfinished refactor was found in the working tree. It did not compile (232 type errors). It is kept in `git stash` ("WIP tags data layer refactor") and not used, because its names do not match contract version 2.

## Decisions

1. Build Section 3 once in Run 1, inside `src/features/tags`, following the feature layout already used there: `types.ts`, `config.ts`, `rules.ts`, `seed.ts`, `storage.ts`, `localAdapter.ts`, `connectionChecks.ts`, `store.ts`, `hooks.ts` plus components.
2. Keep public names that pages already import (`tagsPreview`, `useTagState`, `TAG_CONFIG`, `tagPermissions`, `normalizeTagName`, `findDuplicate`, `validateTagName`, `matchesTags`, `AssetTags`, `PoleTagFilter`, `BulkTagsDialog`, `PoleTagSummary`, `TagPicker`, `AssignmentChip`, `TagDialogContent`, `TagRelativeTime`, `PreviewNotice`, `PreviewTagBootstrap`). The old adapter method names (`create`, `rename`, `merge`) are replaced by the contract names (`createTag`, `renameTag`, `mergeTags`). Every caller is updated in the same phase.
3. The local adapter is on in development by default (`npm run dev`) and can be switched off with `VITE_TAGS_PREVIEW=false`. Production builds keep the read only adapter and the existing build check proves the preview code is not bundled.
4. The role comes from the existing account label. Prototype tools switch roles through the same account label, and the adapter receives the role so it can refuse writes like a server would.
5. Prototype tools live in the existing user menu, next to the other demo controls, and open a sheet.
6. Tag Management stays Admin only (`tagManagementRoles`), as the story and acceptance criteria say.

## Reusable components for this run

Button, Badge, Dialog, Sheet, Popover, Tooltip, DropdownMenu, Checkbox, Skeleton, Tabs, `TagDialogContent`, `RelativeTime`, `StatusBadge`, `SeverityBadge`, toast, the Poles table and pagination markup, the inbox filter pill markup.

## Phases

0. Explore and plan (this file).
1. Data layer with unit tests for the rules.
2. Shared components and Prototype tools.
3. Navigation, access denied, page shell, filters, table, sorting, pagination, states.
4. Dialogs with validation and all states.
5. History tab, count links, chip popover, keyboard and screen reader pass.
6. Verification and report.
