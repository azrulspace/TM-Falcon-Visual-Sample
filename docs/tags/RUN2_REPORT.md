# Tags Run 2 report: tags on assets and risk review (US 01)

For the Sr. Frontend developer. Branch `feature/tags_run2`, one commit per phase (phase 0 to phase 7).

## What was built

1. **Tags card** on the pole detail: count "n of 20", "Add tags" for editors, chips with a device marker and a details popover, add dialog (bottom sheet on tablet) with a keyboard combobox, starting list quick picks, contains match highlighting, Create "name", reuse of existing names in any case, deactivated and limit messages, one atomic save for several tags, undo for manual removals, confirmation for device detected removals, loading, empty, error with Retry and conflict with Reload states, honesty chip.
2. **Risk card and review**: "Not reviewed" or the severity badge with "Last reviewed date by name", the safety line, review dialog with level radios, note (300 characters), today and the current reviewer, required acknowledgement, "Confirm and save" disabled until both, discard confirmation for unsaved changes, risk history dialog.
3. **Asset history card**: audit projection with All, Tags and Risk filters, merged and renamed lines, System for detections, "Part of a bulk action" opening the bulk summary.
4. **Poles list**: Tags column (two chips and "+N" with a hover popover), Risk column, both hideable where the list already offers column choice (1024 to 1279 px), shared tag filter with Match any or Match all, chips, `tags` and `tagMatch` URL parameters (the page follows URL changes made by links), unknown id notice, empty state "No assets match the selected tags."
5. **Bulk tagging**: "Add tag" and "Remove tag" for editors, "Select all N matching this filter", count line before applying, 100 asset limit, result summary with copy as text.
6. **Asset Maps**: the inspector shows the same Tags card for point assets, and the Layers panel filters assets by tag (C20).
7. Device detection simulation from Prototype tools shows up on every page at once.

## Files

Added: `src/features/tags/{TagCombobox,TagPicker,TagFilter,SaveErrorNotice,PoleRiskBadge}.tsx`, `asset/{AssetTagsCard,AssetRiskCard,AssetHistoryCard,BulkTagsDialog,BulkSummary}.tsx`, `src/test/tags_assets.test.ts`, `scripts/verify_tags_run2.mjs`.

Changed: `AssetTags.tsx`, `PoleTagSummary.tsx`, `rules.ts`, `uiIntegrations.ts`, `src/pages/{Poles,PoleDetail,AssetMaps}.tsx`, `src/components/assets/{PolesTableView,PolesBulkActionBar}.tsx`, `src/components/asset-maps/{AssetMapInspector,AssetMapToolbar,AssetMapLayersPopover}.tsx`.

Removed: `AssignmentChip.tsx`, `LegacyTagPicker` and `PoleTagControls.tsx` (replaced by `TagChip`, `TagPicker`, `TagFilter`, `BulkTagsDialog`). `PoleHistoryTab.tsx` is back to its version on main, because tag history now has its own card.

## Reused components and new compositions

Reused: Button, Dialog, Sheet, Popover, Checkbox, Skeleton, toast, `SeverityBadge`, `RelativeTime`, `TagDialogContent`, the Poles bulk bar, toolbar filter slot and table.

New compositions: `TagCombobox` (input and listbox with popover surface), `TagFilter` and `TagFilterPanel`, the risk level radio group built like the existing segmented control, the history list.

## Decisions and assumptions

1. Several tags match any by default, with a Match all switch (`assetFilterMatchDefault`). Confirm with the PRD owner.
2. Device detected tags stay when no longer seen, show "Last detected", and can come back after removal (`reAddDeviceTagAfterRemoval`).
3. Detection only uses existing active tags.
4. Unreviewed assets show "Not reviewed". Levels are Low, Medium, High.
5. Bulk limit 100 assets, tag limit 20 per asset.
6. `tags.edit` and `risk.review` for Admin and Operator.
7. Asset Maps assets (for example TPG_F001) are not in the pole register. Counts in Tag Management include them, so the Poles list shows a line saying how many tagged assets are not poles, with a link to Asset Maps.
8. The Asset Maps tag filter is not kept in the URL.

## Open questions

1. Detection accuracy and confidence threshold.
2. How device labels map to tag ids, and whether detection may create tags.
3. Lifecycle of detected tags: expiry, and re adding after a person removed one.
4. The data format the ML side needs.
5. Should the asset register include cabinets and terminals shown on Asset Maps?

## Verification

`scripts/verify_tags_run2.mjs` walks sections 4.3 to 4.9 (results in `qa/tags_runs/run2_results.json`): 31 of 31 pass with 0 console errors, including keyboard open and close, a screen reader name check on the pole detail, the 820 px tablet sheet, and Viewer with no controls.

**Acceptance criteria note:** the run file names AC 1 to AC 21 but does not include their text. The browser walk and `src/test/tags_assets.test.ts` cover the behaviour described in sections 4.3 to 4.9, including the numbers cited (AC 5 viewer, AC 9 detection, AC 19 count, AC 20 limit, AC 21 shared bulk id). Please check the wording of each criterion against the PRD.

Type check, lint (no new errors), unit tests, production build, style contract and hyphen scan pass.

## Connection checks (Run 2)

18 PASS, 0 FAIL, 7 SKIPPED. New since Run 1: C20 PASS. Still skipped until Run 3: C9 (events part), C15, C16, C18, C19, C21, C25.

## Adapter swap guide: assets, bulk, risk and detection

| Method | Request | Response | Errors |
| --- | --- | --- | --- |
| `addAssetTags(assetId, namesOrIds)` | asset id, tag ids or new names | `{ added, created, alreadyPresent }` | limit, deactivated, forbidden, conflict |
| `removeAssetTag(assetId, tagId)` | ids | removed link | not_found, forbidden, conflict |
| `restoreAssetTag(link)` | link | nothing | limit, not_found |
| `previewBulkAssetTags(kind, assetIds, tag)` | add or remove | `BulkAction` without writing | limit, deactivated, validation |
| `bulkAssetTags(kind, assetIds, tag)` | add or remove | saved `BulkAction` | same as preview, conflict |
| `getTaggedAssetIds(tagIds, match)` | ids, any or all | asset ids | none |
| `saveRiskReview(assetId, level, note, acknowledged)` | review | `RiskReview` with server time and reviewer | validation, forbidden, conflict |
| `listRiskHistory(assetId)` | id | reviews, newest first | none |
| Detection feed (replaces `simulateDeviceDetection`) | asset id, tag id, device, time | link created or last detected updated | validation, limit |

The reads are synchronous today. With a server, make them async inside the hooks and keep the component contracts.
