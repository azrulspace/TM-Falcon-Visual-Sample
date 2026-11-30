# TM FALCON Tags: final report (Runs 1 to 3)

For the Sr. Frontend developer. Front end only, no backend, no new dependencies.

## How to run

`npm run dev`, then open `http://localhost:5173`. The tags prototype is on in development. Sign in role defaults to Admin. Use the user menu, **Prototype tools**, to switch role, reset the data and run the connection checks. `npm run preview` serves the production build, where tags show "Not available yet" by design.

## Branches

`feature/tags_run1`, `feature/tags_run2` and `feature/tags_run3` are stacked, so `feature/tags_run3` contains everything. One commit per phase. Nothing was pushed or merged.

## What was built per run

| Run | Result | Detail |
| --- | --- | --- |
| 1 | Shared data layer, shared components, Prototype tools, Tag Management with Tags and History tabs | `RUN1_REPORT.md` |
| 2 | Asset Tags card and picker, risk review, asset history, Poles columns and filter, bulk tagging, Asset Maps tags | `RUN2_REPORT.md` |
| 3 | Event Tags field and history, Event inbox filter and row chips, Overview popup, case, pole Events tab, global search and command palette | this file |

## Run 3 detail

1. **Event Tags card** after the AI risk card (never inside it): chips, count, inline "Add a tag" combobox with up to 8 highlighted suggestions, Create "name", duplicate, deactivated, length and limit messages, saving state, undo, Retry, conflict with Reload, safety line, honesty chip, hidden controls for viewers.
2. **Event history**: audit projection inside the card with the tag icon (added, removed, renamed, merged).
3. **Inbox filter**: multi select with search and per tag counts, any of match, URL `tags`, removable chip, mobile filter sheet, unknown id notice, "No events have the selected tags." with clear action, note when more than 1000 events are scanned.
4. **Row chips**: up to 2 chips and "+N" under the event type in the table and gallery. Rows without tags show nothing, because the table is dense.
5. **Inbox counts** follow the existing rules: the four summary cells ignore filters, the status tabs apply every filter except status, including tags.
6. **Connections**: chips in the Overview event popup, case source event card and pole Events tab; tag entries and "Filter events by tag" in global search.

## Files

Added:

```
docs/tags/FINAL_REPORT.md
docs/tags/RUN1_PLAN.md
docs/tags/RUN1_REPORT.md
docs/tags/RUN2_PLAN.md
docs/tags/RUN2_REPORT.md
docs/tags/RUN3_PLAN.md
scripts/scan_tags_hyphens.mjs
scripts/verify_tags_run1.mjs
scripts/verify_tags_run2.mjs
src/features/tags/PoleRiskBadge.tsx
src/features/tags/PrototypeToolsSheet.tsx
src/features/tags/README.md
src/features/tags/SaveErrorNotice.tsx
src/features/tags/TagChip.tsx
src/features/tags/TagCombobox.tsx
src/features/tags/TagCommands.tsx
src/features/tags/TagFilter.tsx
src/features/tags/TagStatusBadge.tsx
src/features/tags/TagUsageLink.tsx
src/features/tags/asset/AssetHistoryCard.tsx
src/features/tags/asset/AssetRiskCard.tsx
src/features/tags/asset/AssetTagsCard.tsx
src/features/tags/asset/BulkSummary.tsx
src/features/tags/asset/BulkTagsDialog.tsx
src/features/tags/config.ts
src/features/tags/connectionChecks.ts
src/features/tags/event/EventTagSummary.tsx
src/features/tags/event/EventTagsCard.tsx
src/features/tags/event/SourceEventTags.tsx
src/features/tags/hooks.ts
src/features/tags/localAdapter.ts
src/features/tags/management/TableParts.tsx
src/features/tags/management/TagCatalogTable.tsx
src/features/tags/management/TagHistoryTable.tsx
src/features/tags/management/TagManagementDialogs.tsx
src/features/tags/readOnly.ts
src/features/tags/rules.ts
src/features/tags/seed.ts
src/features/tags/storage.ts
src/features/tags/types.ts
src/features/tags/uiIntegrations.ts
src/test/tags_assets.test.ts
src/test/tags_data_layer.test.ts
src/test/tags_events.test.ts
```

Changed:

```
scripts/check_tags_preview_exclusion.mjs
src/components/AppShell.tsx
src/components/GlobalSearchCommand.tsx
src/components/asset-maps/AssetMapInspector.tsx
src/components/asset-maps/AssetMapLayersPopover.tsx
src/components/asset-maps/AssetMapToolbar.tsx
src/components/assets/PolesBulkActionBar.tsx
src/components/assets/PolesTableView.tsx
src/components/assets/detail/PoleEventsTab.tsx
src/components/assets/detail/PoleHistoryTab.tsx
src/components/cases/detail/CaseSourceEventCard.tsx
src/components/events/EventGalleryView.tsx
src/components/events/EventTableView.tsx
src/components/events/InboxToolbar.tsx
src/components/overview/popups/EventPopupContent.tsx
src/data/eventSelectors.ts
src/features/tags/AssetTags.tsx
src/features/tags/PoleTagSummary.tsx
src/features/tags/PreviewNotice.tsx
src/features/tags/PreviewTagBootstrap.tsx
src/features/tags/TagPicker.tsx
src/features/tags/model.ts
src/features/tags/store.ts
src/pages/AssetMaps.tsx
src/pages/EventDetail.tsx
src/pages/Events.tsx
src/pages/PoleDetail.tsx
src/pages/Poles.tsx
src/pages/TagManagement.tsx
src/test/tags_style.test.ts
```

Removed:

```
src/features/tags/AssignmentChip.tsx
src/features/tags/PoleTagControls.tsx
src/features/tags/previewStore.ts
src/test/tags_acceptance.test.ts
src/test/tags_model.test.ts
src/test/tags_preview.test.ts
```

## Reused components and new compositions

Reused: Button, Badge, Dialog, Sheet, Popover, Tooltip, DropdownMenu, Checkbox, Command, Skeleton, toast, `StatusBadge`, `SeverityBadge`, `RelativeTime`, Poles toolbar, table and bulk bar, inbox filter pills, the Asset Maps no permission card.

New compositions: `TagChip`, `TagStatusBadge`, `TagUsageLink`, `TagCombobox`, `TagPicker`, `TagFilter`, `PrototypeToolsSheet`, `SaveErrorNotice`, asset cards (tags, risk, history), `BulkTagsDialog`, `BulkSummary`, `EventTagsCard`, `EventTagSummary`, `TagCommands`, `management/TableParts` and the Tag Management tables and dialogs. `AGENTS.md` section 7.5 lists them for reuse.

## Assumptions and decisions

1. Tag Management is Admin only. Operators tag assets and events and review risk. Viewers read.
2. A tag in use cannot be deleted. Deactivate or merge instead.
3. Free text tags are active at once. Approval is off but supported.
4. Assets filter: match any by default with a match all switch. Events: any of only.
5. Limits: 40 characters, 20 tags per asset, 20 per event, 100 assets per bulk action, 8 suggestions, 1000 events scanned.
6. Detected tags stay when no longer seen, can be removed after confirmation and can come back. Detection uses existing active tags only.
7. Events can be tagged in any state. Tagging never changes state or risk. Event tag source is always Manual.
8. Risk levels Low, Medium, High. Unreviewed assets show "Not reviewed".
9. Typing an exact existing name and pressing Enter picks that tag, even when another suggestion is listed first, until the arrows are used.
10. The local adapter runs with plain `npm run dev` (turn off with `VITE_TAGS_PREVIEW=false`). Before this work it needed a flag.
11. The connection checks run on an isolated store built from the seed, so results are repeatable.

## Open questions for the PRD owner

1. Should Operator open Tag Management? The permissions table says yes, the story, FR 03 and acceptance criteria say Admin only.
2. Should deleting a used tag ever remove its assignments?
3. Should free text tags need approval?
4. Filter logic for assets: is match any the right default?
5. Are 20, 20 and 100 the right limits?
6. Lifecycle of device detected tags: expiry and re adding after removal.
7. Detection accuracy and threshold, label to tag id mapping, and whether detection may create tags.
8. Can tags feed the ML side, and in what format?
9. Should summary count cells react to filters? Today none of them do.
10. Should cabinets and terminals on Asset Maps appear in the asset register?
11. Is a tag type column needed?

## Verification

| Check | Result |
| --- | --- |
| Browser walk Run 1 | 14 of 14 pass |
| Browser walk Run 2 | 31 of 31 pass |
| Browser walk Run 3 | 41 of 41 pass |
| Unit tests | all pass |
| Type check, lint, production build, leak check, style contract | pass (lint warnings that remain are in older files) |
| Console errors in browser walks | 0 |

All three walks were repeated on the final code as a regression pass, including a late fix to the Poles URL sync.

### Acceptance criteria, Run 3

The run files cite acceptance criteria by number without their full text. These rows map each number to the behaviour described in the Run 3 file; please confirm against the PRD wording. AC 12 is not described in the file, so it has no row.

| Criterion | Result | Note |
| --- | --- | --- |
| AC 1 suggestions contain the text, any case, up to 8 | PASS | 3 options, match highlighted. |
| AC 2 picking an existing tag adds it at once | PASS | Added with the keyboard. |
| AC 3 new tag is created and added | PASS | Create "zipline" saved with Enter. |
| AC 4 existing name in any case adds the existing tag | PASS | theft added, nothing created. |
| AC 5 duplicate adds nothing | PASS | monkey is already on this event. |
| AC 10 deactivated tag | PASS | This tag is deactivated |
| AC 6 remove saves at once with undo | PASS | Removed zipline, Undo restored it. |
| AC 11 event history | PASS | Added and removed entries with user and time. |
| AC 7 risk untouched by tag writes | PASS | Risk card text compared before and after tag writes. |
| AC 9 limit keeps the text | PASS | An event can have up to 20 tags. |
| AC 13 any of, each event once | PASS | 5 rows, 5 unique events. |
| AC 14 combined with other filters | PASS | 3 rows match tags, High and New. |
| AC 15 deactivated tag filter | PASS | EVT-0254 keeps the deactivated tag. |
| AC 16 empty state | PASS | Exact empty text. |
| AC 8 viewer sees chips without controls | PASS | No combobox and no remove control. |

## Connection checks (Run connection checks tool)

```
C1 DATA PASS: Created tag appears in the asset picker, event picker, bulk dialog and both filters. Visible in all three pickers and in the filter list straight after creation.
C2 DATA PASS: Free text tag typed on an asset appears in Tag Management and event suggestions. Listed as User created and suggested on events.
C3 DATA PASS: Free text tag typed on an event appears in Tag Management and asset suggestions. Listed as User created and suggested on assets.
C4 DATA PASS: Rename reaches asset chips, event chips, filters, history and Tag Management. Every view resolves the tag by id and shows macaque.
C5 DATA PASS: Merge moves links with no duplicates, counts add up, one history entry per item. 6 assets and 4 events carry monkey once, history linked by one mergeId.
C6 DATA PASS: Deactivated tag leaves suggestions, stays on items and in filters. Hidden from pickers, kept on items and in filters, typing it adds nothing.
C7 DATA PASS: Reactivated tag returns to suggestions and pickers. CCTV present is suggested again on assets and events.
C8 DATA PASS: Delete is blocked for a used tag with the counts, allowed when unused. Blocked with "monkey is used by 5 assets and 3 events and cannot be deleted." Unused tag deleted as a tombstone.
C9 UI PASS: Tag Management counts link to filtered lists with the same number of rows. Every count equals the size of the filter result used by the linked list. Tag Management count links open the Poles list and the Event inbox with tags=<id>, with the same number of rows.
C10 DATA PASS: Event tag changes touch nothing else. Asset tags and risk reviews are unchanged. The tags store has no write path to event risk or inbox counts.
C11 DATA PASS: Asset tag changes change no risk or event data, bulk shares one bulkId. 3 asset entries share bulkId bulk_mx368hiu_1ke6w. Risk and event data unchanged.
C12 DATA PASS: Saving a risk review changes only review data and writes one history entry. One risk.reviewed entry, nothing else changed.
C13 DATA PASS: Viewer cannot write, Operator tags but cannot manage, Admin can do everything. Viewer refused, Operator tags assets and events only, Admin creates tags.
C14 DATA PASS: Reload keeps data and a second tab updates after a change. A new adapter on the same storage keeps the tag, and the other tab refreshed through the storage event.
C15 UI PASS: Global search finds tags and the items using them. The tag resolves to its assets and events. Global search lists tags and opens the assets or events that use them.
C16 UI PASS: Command palette lists Tag Management and Filter events by tag. The command palette lists Tag Management (Admin) and Filter events by tag.
C17 UI PASS: Tag chip popover shows counts and, for Admin, a link to Tag Management. Popover counts come from getTagUsage. TagChip opens a popover with status, source, counts and, for Admin, Open in Tag Management.
C18 UI PASS: Overview map event popup shows event tags. An overview event id reads its tags from the shared layer. The Overview event popup shows the event tags with the shared chip.
C19 UI PASS: Case detail shows the source event tags. The source event of the seeded case has tags. Case detail source event card shows the source event tags.
C20 UI PASS: Asset Maps inspector shows asset tags and the Layers panel filters by tag. The Asset Maps inspector shows the shared Tags card for point assets, and the Layers panel filters assets with the shared TagFilter.
C21 UI PASS: Pole Events tab shows event tag chips. Event chips resolve the current tag name. The pole Events tab shows event tag chips.
C22 UI PASS: Prototype tools actions update every open page immediately. Detection and reset notify every subscriber. Role switching updates through the account label. Prototype tools write through the adapter, and every page subscribes through hooks.
C23 UI PASS: Failure, conflict and slow network show error and loading states with retry. Failure rejects once then retry succeeds, conflict rejects with the reload message, slow network is applied. Saving, error with Retry and conflict with Reload states are shown in every tag dialog.
C24 DATA PASS: URL filters with unknown, merged or deleted ids show a notice and fall back. Merged id resolves to its survivor, unknown and deleted ids are ignored and reported.
C25 UI SKIPPED: Event activity shows tag added and tag removed entries. Page section not found: the event page renders no activity timeline. Tag history is shown in the event Tags card.
```

Rows marked UI also depend on the screen, which the browser walks looked at. For C16 and C25 the tool reports the screen status recorded in `uiIntegrations.ts`.

## Known gaps

1. C25 skipped: the event page renders no activity timeline, so tag history sits in the event Tags card.
2. Reads are synchronous. A server needs loading states inside the hooks (the screens already have them).
3. The Asset Maps tag filter is not stored in the URL.
4. The older scripts `verify_tags_browser`, `verify_tags_selection`, `verify_tags_accessibility` and `verify_tags_production`, the images in `qa/tags` and `TAGS_IMPLEMENTATION_REPORT.md` describe the previous version and are out of date.
5. Keyboard and screen reader checks were automated (focus, Enter, Escape, accessible names). No test with a real screen reader was done.
6. Tablet layouts were checked at 820 px; 1024 to 1279 px column toggles were not walked.
7. Hyphen rule: `scripts/scan_tags_hyphens.mjs` passes on added lines. It ignores code tokens, data ids and locale codes, and was not applied to the browser walk scripts because of CSS selectors. Commit trailers keep the standard `Co` `Authored` `By` form that git requires.
8. An unfinished earlier refactor that did not compile is preserved in `git stash` and was not used.

## Replacing the local adapter

Write an HTTP class that implements `TagsApi` (`src/features/tags/types.ts`) and assign it to `tagsApi` in `store.ts`. Reads are synchronous today: back them with a cached snapshot refreshed from the server, and call subscribers on change. Errors must be `TagsError` with a `code`: `validation`, `duplicate`, `deactivated`, `limit`, `conflict`, `forbidden`, `not_found`, `in_use`, `already_present`, `failure`. The server must enforce permissions, limits and atomic writes, and record the actor and time itself.

| Method | Request | Response | Error codes | Called by |
| --- | --- | --- | --- | --- |
| `listTags(query, filters, sort, page)` | search, source, status, sort, page | `items` (tag plus asset and event counts), `total`, `totalAll` | forbidden | Tag Management |
| `getTag(id)` | id | `Tag` | not_found | chips, Tag commands |
| `createTag(name, source)` | name | `Tag` | validation, duplicate, forbidden | Tag Management |
| `renameTag(id, name)` | id, name | `Tag` | validation, duplicate, conflict | Tag Management |
| `mergeTags(sourceIds, survivorId)` | ids | `mergeId`, affected counts | validation, conflict | Tag Management |
| `setTagStatus(id, status)` | Active or Inactive | `Tag` | validation, conflict | Tag Management |
| `deleteTag(id)` | id | empty | in_use (with counts), conflict | Tag Management |
| `approveTag(id)`, `rejectTag(id)` | id | `Tag` or empty | validation | Tag Management |
| `getTagUsage(id)` | id | `assets`, `events` | not_found | chip popover, dialogs |
| `suggestTags(text, scope, limit)` | text, asset, event or bulk | active tags | none | all pickers |
| `listAssetTags(assetId)` | id | links | none | asset card, Poles |
| `addAssetTag`, `addAssetTags` | asset id, ids or names | added, created, already present | validation, deactivated, limit, conflict, forbidden | asset card, Asset Maps |
| `removeAssetTag`, `restoreAssetTag` | ids or link | link or empty | not_found, limit, forbidden | asset card, Asset Maps |
| `previewBulkAssetTags`, `bulkAssetTags` | kind, asset ids, tag | `BulkAction` | validation, deactivated, limit, conflict, forbidden | Poles bulk dialog |
| `getBulkAction(id)` | id | `BulkAction` | not_found | asset history |
| `getTaggedAssetIds(tagIds, match)` | ids, any or all | asset ids | none | Poles, Asset Maps |
| `listEventTags(eventId)` | id | links | none | event card, rows, popup, case |
| `addEventTag(eventId, nameOrId)` | id, tag id or name | added, created | validation, deactivated, limit, already_present, conflict, forbidden | event card |
| `removeEventTag`, `restoreEventTag` | ids or link | link or empty | not_found, limit, forbidden | event card |
| `getTaggedEventIds(tagIds)` | ids | event ids | none | Event inbox |
| `getRiskReview(assetId)`, `listRiskHistory(assetId)` | id | review or list | none | risk card, Poles |
| `saveRiskReview(assetId, level, note, acknowledged)` | review | `RiskReview` | validation, conflict, forbidden | risk dialog |
| `listAudit(filter)` | tag, asset, event, action, user, dates | entries, newest first | forbidden | both histories, Tag Management |
| `subscribe(listener)`, `getSnapshot()` | listener | unsubscribe, document | none | hooks |

Prototype only, to be dropped with the local adapter: `simulateRead`, `resetToSeed`, `setRole`, `injectFailure`, `simulateDeviceDetection`, `runConnectionChecks`, `exportJson`, `importJson`, `getStorageStatus`. Event tag reads for the inbox should become a server filter so the 1000 event scan cap can go.
