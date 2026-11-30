# Tags Run 2, Phase 0: exploration and plan

## Shared layer check

The shared layer from Run 1 exists in `src/features/tags` and matches section 3. It already provides every method this run needs: `listAssetTags`, `addAssetTag`, `addAssetTags`, `removeAssetTag`, `restoreAssetTag`, `bulkAssetTags`, `previewBulkAssetTags`, `getBulkAction`, `getTaggedAssetIds`, `getRiskReview`, `saveRiskReview`, `listRiskHistory`, `simulateDeviceDetection`, and the hooks `useAssetTags`, `useRiskReview`, `useTagAudit`, `useCan`. Phase 1 only adds tests for the asset acceptance criteria. No public name changes.

## Asset screens found

| Screen | Path | State before this run |
| --- | --- | --- |
| Pole detail | `src/pages/PoleDetail.tsx` | Tags and risk cards from an earlier iteration (`AssetTags.tsx`), tag history mixed into the pole timeline |
| Poles list | `src/pages/Poles.tsx`, `src/components/assets/PolesTableView.tsx`, `PolesToolbar.tsx`, `PolesBulkActionBar.tsx` | Tags and risk columns, an earlier tag filter and bulk dialog (`PoleTagControls.tsx`) |
| Asset Maps | `src/pages/AssetMaps.tsx`, `src/components/asset-maps/AssetMapInspector.tsx` | No tags |

## Plan

1. Phase 1: unit tests for the asset rules (limits, bulk preview count, bulk results, device detection, risk review).
2. Phase 2: new `TagCombobox` (keyboard combobox used by every picker), `TagPicker` in asset mode, and the Tags card on the pole detail.
3. Phase 3: Risk card, review dialog with acknowledgement and unsaved changes guard, risk history.
4. Phase 4: Tags and Risk columns, `TagFilter` (match any or all, URL `tags` and `tagMatch`, unknown id notice, empty state).
5. Phase 5: bulk Add tag and Remove tag with the count line, the 100 asset limit, the result summary and copy as text.
6. Phase 6: asset history card (All, Tags, Risk, bulk summary link), device detected visuals, Asset Maps inspector tags (C20).
7. Phase 7: verification and report.
