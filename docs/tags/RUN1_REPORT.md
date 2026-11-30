# Tags Run 1 report: Tag Management (US 02, TFV 334)

For the Sr. Frontend developer. Branch `feature/tags_run1`, one commit per phase (phase 0 to phase 6).

## What was built

1. **Shared data layer (section 3)** in `src/features/tags`: typed `TagsApi`, one local adapter on top of a single JSON document (`falcon.tags.v1`, `schemaVersion` 2, localStorage), seed data on real pole and event ids, hooks, permission helper, cross tab sync through the storage event, atomic writes, simulated latency, failure, conflict and slow network injection, tombstones for merged and deleted tags, and the connection matrix self check. The layer already covers asset tags, bulk, risk review, device detection and event tags, so Runs 2 and 3 only build screens.
2. **Shared components**: `TagChip` (popover with status, source, counts, Admin link), `TagStatusBadge`, `TagUsageLink`, honesty chip, and the **Prototype tools** sheet in the user menu next to the existing demo controls.
3. **Tag Management page** at `/administration/tags` (menu item under Administration, below Sites, Admin only): header with "Create tag", Tags and History tabs, search, Source and Status filters, record count ("22 tags", "12 of 22 tags"), sortable table (Name, Source, Assets, Events, Status, Last changed), row menu, "Merge selected" bulk action, pagination, loading, error with Retry, empty and no match states, and access denied for other roles.
4. **Dialogs**: create, rename, merge, deactivate, delete with the exact messages, live counter, saving state, error with Retry, conflict with Reload, toasts (including "Merged 2 tags into monkey." with View history).
5. **History tab**: When, User, Action, Tag, Before, After, filters by action, user and date range, expandable merge entries with the affected asset and event counts and the mergeId, tombstones struck through.
6. **Count links**: the assets count opens the Poles list with `site=ALL&tags=<id>`. The number of rows equals the count (verified in the browser). The events count opens the Event inbox with `tags=<id>`; the inbox filter arrives in Run 3.
7. `npm run dev` now runs the tags prototype without any flag.

## Files

Added: `src/features/tags/{config,types,rules,seed,storage,localAdapter,readOnly,connectionChecks,uiIntegrations,hooks}.ts`, `TagChip.tsx`, `TagStatusBadge.tsx`, `TagUsageLink.tsx`, `PrototypeToolsSheet.tsx`, `management/{TableParts,TagCatalogTable,TagHistoryTable,TagManagementDialogs}.tsx`, `README.md`, `src/test/tags_data_layer.test.ts`, `scripts/scan_tags_hyphens.mjs`, `scripts/verify_tags_run1.mjs`, `docs/tags/*`.

Changed: `src/pages/TagManagement.tsx` (rewritten), `src/features/tags/{store,model,PreviewNotice,PreviewTagBootstrap,PoleTagSummary,AssetTags,AssignmentChip,PoleTagControls}`, `src/components/AppShell.tsx` (Prototype tools entry), `src/pages/{Poles,PoleDetail}.tsx`, `src/components/assets/PolesTableView.tsx`, `src/test/tags_style.test.ts` (now recursive), `scripts/check_tags_preview_exclusion.mjs`.

Removed: `previewStore.ts` and three tests written for the replaced adapter (`tags_acceptance`, `tags_model`, `tags_preview`). Their rules are covered again by `tags_data_layer.test.ts`.

## Components reused and new compositions

Reused: Button, Badge, Dialog, Sheet, Popover, Tooltip, DropdownMenu, Checkbox, Skeleton, toast, `TagDialogContent`, `RelativeTime`, the Poles table, sort header and pagination markup, the Poles status tabs markup, the Asset Maps no permission card.

New compositions: `TagChip` (Badge style chip with Popover), `TagStatusBadge` (Badge with status tokens), `TagUsageLink`, `PrototypeToolsSheet` (Sheet with sections), `management/TableParts` (sort header, pagination, loading, error and empty states shared by both tables).

## Decisions and assumptions

1. Tag Management is Admin only (`TAG_CFG.tagManagementRoles = ['Admin']`). One value opens it to Operator.
2. Delete of a tag in use is blocked with the counts, offering Deactivate instead and Merge instead (`allowDeleteTagInUse` false).
3. Approval of free text tags is off. Pending, Approve and Reject exist and appear only when the config turns approval on or a pending tag exists.
4. There is no type concept, so the "Type (if used)" column is not built.
5. Reads are synchronous and writes return promises. A real API would make reads async too; the hooks are the only callers, so the swap stays local.
6. `Tag.updatedBy` was added so the Last changed tooltip can name the user. `AuditEntry.tagName` keeps the name at the time. `BulkAction.notTaggedAssetIds` reports remove results.
7. The connection checks run on an isolated store built from the seed, so the result does not depend on the current demo data.
8. The role comes from the existing account label. Prototype tools switch it, and the adapter refuses writes the role is not allowed to make.
9. The previous working tree held an unfinished refactor that did not compile. It is kept in `git stash` ("WIP tags data layer refactor") and not used.

## Open questions for the PRD owner

1. The permissions table gives Operator view and edit on Tag Management, while the story, FR 03 and the acceptance criteria say Admin only. The prototype follows Admin only.
2. Should deleting a used tag ever remove its assignments?
3. Should free text tags need approval?
4. Is a type column needed?

## Verification

Browser walk of US 02 (`scripts/verify_tags_run1.mjs`, results in `qa/tags_runs/run1_results.json`): 14 of 14 checks pass, 0 console errors. Covered: list with counts, search with empty state, create, duplicate in any letter case, 41 characters rejected, rename reaches the pole page, merge with no duplicates (TGP_P004 had both tags and shows monkey once), deactivate keeps existing assets, delete in use blocked with counts, history records who, when, before and after, keyboard open and close with focus return, Prototype tools checks, Operator access denied.

Type check, lint (no new warnings), 256 unit tests, production build with the leak check, style contract test and the hyphen scan all pass.

## Connection checks (Run 1)

```
C1 DATA PASS: Created tag appears in the asset picker, event picker, bulk dialog and both filters.
C2 DATA PASS: Free text tag typed on an asset appears in Tag Management and event suggestions.
C3 DATA PASS: Free text tag typed on an event appears in Tag Management and asset suggestions.
C4 DATA PASS: Rename reaches asset chips, event chips, filters, history and Tag Management.
C5 DATA PASS: Merge moves links with no duplicates, counts add up, one history entry per item.
C6 DATA PASS: Deactivated tag leaves suggestions, stays on items and in filters.
C7 DATA PASS: Reactivated tag returns to suggestions and pickers.
C8 DATA PASS: Delete is blocked for a used tag with the counts, allowed when unused.
C9 UI SKIPPED: Assets link verified with the same row count. Event inbox filter arrives with Run 3.
C10 DATA PASS: Event tag changes touch nothing else.
C11 DATA PASS: Asset tag changes change no risk or event data, bulk shares one bulkId.
C12 DATA PASS: Saving a risk review changes only review data and writes one history entry.
C13 DATA PASS: Viewer cannot write, Operator tags but cannot manage, Admin can do everything.
C14 DATA PASS: Reload keeps data and a second tab updates after a change.
C15 to C16 UI SKIPPED: arrive with Run 3.
C17 UI PASS: Tag chip popover shows counts and, for Admin, a link to Tag Management.
C18, C19, C21, C25 UI SKIPPED: arrive with Run 3.
C20 UI SKIPPED: arrives with Run 2.
C22 UI PASS: Prototype tools actions update every open page immediately.
C23 UI PASS: Failure, conflict and slow network show error and loading states with retry.
C24 DATA PASS: URL filters with unknown, merged or deleted ids fall back safely.
```

## Known gaps after Run 1

1. Asset screens (tags card, risk card, bulk dialog) still use the earlier UI. Run 2 rebuilds them on the shared components.
2. The Event inbox ignores `tags` until Run 3.

## Replacing the local adapter

`store.ts` creates the single `tagsApi`. Write an HTTP class that implements `TagsApi` (see `types.ts`) and assign it there. The catalog methods used by this run: `listTags(query, filters, sort, page)` returns `{ items: TagRow[], total, totalAll }`; `createTag(name)`, `renameTag(id, name)`, `setTagStatus(id, status)` return the `Tag`; `mergeTags(sourceIds, survivorId)` returns `{ mergeId, assets, events }`; `deleteTag(id)` returns nothing; `listAudit(filter)` returns `AuditEntry[]`. Errors carry `code`: `validation`, `duplicate`, `in_use`, `conflict`, `forbidden`, `not_found`, `failure`. The full guide for every method is in the final report.
