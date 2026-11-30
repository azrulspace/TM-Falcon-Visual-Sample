# Falcon tags and asset risk review

> Out of date. The tags feature was rebuilt; see [docs/tags/FINAL_REPORT.md](docs/tags/FINAL_REPORT.md).

The feature is available on the local `feature/tags` branch. Run `VITE_TAGS_PREVIEW=true npm run dev` and open `/administration/tags` as Admin. An asset count opens the matching poles. Open a pole to manage its assignments, review risk, or read its history. Preview writes survive reloads in the same browser tab. Production has no tag endpoints and displays unavailable states.

## Integration and component inventory

| Area | Project components and integration |
| --- | --- |
| Navigation | The existing Administration group, sidebar, breadcrumb, command palette, account role and router supply the entry point. The group had no Sites page. A read-only Sites list uses the existing site and pole records. |
| Catalog | The page composes the existing button, list/table styling, tabs, dropdown menu, status badge, skeleton, dialog, sheet and toast. Its URL holds filters, sort and pagination. The History tab supports dates in MYT. |
| Pole detail | The existing detail page has a main column and history tab. The Tags and Risk level cards sit together in that column. The project severity badge, tooltip, date formatting, checkbox/radio controls and timeline supply the interaction patterns. |
| Pole list | The existing toolbar, page selection, bulk action bar, table and tablet rows supply filtering, selection and actions. Asset count links reuse this list. Bulk history expands to links for the poles that actually changed. |
| Extracted feature components | A single multiselect picker serves assignment, filtering and bulk actions. Assignment chips expose provenance. A compact tag summary supports list rows. Shared feature components render the preview notice, relative times and responsive dialogs. |
| Data | A typed adapter and separate development-only implementation cover definitions, assignments, reviews, bulk outcomes and audit. Definition creation and assignment share one storage transaction with rollback. |

The existing `/assets` route resolves to Poles, the asset register used by these workflows. Cable spans and device inventory have separate routes. The feature does not extend those separate registers. Other project gaps included an asset-tag adapter, an assignment-source chip, a tag multiselect, bulk audit drill-down and an Administration Sites landing page.

## Backend handoff

The project provides asset identifiers, site relationships, role labels and the pole history UI. The production contract for tag definitions, assignments, risk reviews, authoritative permissions and audit is still open. The preview uses those existing pole identifiers. The contract below describes proposed operations and payloads for a service owner. The client does not call proposed endpoints.

| Resource | Proposed operation and response |
| --- | --- |
| Definitions | Query by name, source, status and optional type. Sort by name, source, status or usage and accept page and page size. Return total and items with stable ID, normalized name, source, optional type, status, count of distinct assets, creation time and actor. |
| Definition changes | Create, rename, merge selected IDs into a survivor, activate/deactivate, delete, approve/reject. Enforce uniqueness and policy at write time. Return updated data or a validation/conflict error. A merge deduplicates each asset in the same transaction. |
| Assignments | Read by asset ID. Add or remove tag IDs. Store assignment source, time and actor independently of the definition source. The optional device and last-detected timestamp appear only when supplied. Undo restores the original assignment provenance. |
| Bulk | Preview and apply asset IDs, tag IDs and operation. Validate the total selection before applying. Return a per-asset outcome and reason. The preview action creates one audit summary ID shared by affected history entries. A service should return this ID with the results and support idempotent retries. |
| Risk review | Read by asset ID and save level plus acknowledgment. Record the authenticated reviewer and server time on save. Repeated reviews and level changes each generate an audit entry. |
| Audit | Query immutable events by definition or asset, actor, action and time range. Return ID, time, actor, target, action, historical tag ID/name, before/after when applicable, and optional bulk action ID and affected asset IDs. Display uses MYT. |
| Authorization | Map the project capabilities `canViewManagement`, `canManage` and `canEditAsset` to authenticated service permissions. Role labels in the preview drive UI visibility. Server authorization and shared persistence require the backend implementation. |

## Defaults and decisions for product review

| Decision | Current implementation and question |
| --- | --- |
| Permissions | `TAG_ROLE_CAPABILITIES` grants management to Admin. Admin and Operator edit asset tags and reviews. Viewer, Field and System have read-only asset access. Confirm the conflicting Operator management requirement. |
| Used definitions | `allowDeleteInUse = false`. The dialog gives the usage count and offers merge or deactivation. Confirm whether deleting used tags should ever remove their assignments. |
| Approval | `requireApproval = false`. When enabled, a requested tag stays pending on the requesting asset(s), other pickers omit it, approval releases it and rejection removes its assignments with audit. Confirm the approval policy. |
| Filtering | `defaultMatch = 'any'`. Both Any and All are available and persist in the URL. Confirm the default. |
| Detection | `allowRemoveDetected = true`. Removal requires confirmation. A missing observation leaves the tag in place. Confirm whether later detection restores it, when detections expire, how names map to IDs and whether the device may create definitions. |
| Risk | `riskLevels = ['Low', 'Medium', 'High']`. An asset begins as Not reviewed. Save requires a level and acknowledgment. Confirm the allowed levels and whether a future risk filter is needed. |
| Naming | `maxNameLength = 80`. Names are trimmed, repeated whitespace collapses and uniqueness is case insensitive. Confirm the service length rule. |
| Limits | `maxTagsPerAsset` and `maxBulkAssets` default to null. Configured values enable limits and explanatory UI. Confirm both maximums. |
| Types and starting list | Type appears only when supplied. The three preview starting names are monkey, theft and construction. Confirm the service fields and authoritative list. |
| Tablet and scope | Both tablet orientations expose tags and risk on the pole register. Confirm the desired tablet columns and whether other asset registers should participate. |
| ML | The preview simulates device assignments on existing poles. Detection thresholds, mapping and ML consumption need a contract with the detection owner. |

## Acceptance evidence

The asset suite has an individually named check for every acceptance criterion. AC-8 through AC-10 exercise the supplied preview lifecycle. The browser separately checks the controls, counts, routes, error recovery and history links. [Asset acceptance suite](src/test/tags_acceptance.test.ts) · [Browser workflow](scripts/verify_tags_browser.mjs) · [Selection and navigation checks](scripts/verify_tags_selection.mjs)

| Asset criterion | Result | Behavior checked |
| --- | --- | --- |
| AC-1 | Pass | Starting tag becomes a manual assignment. |
| AC-2 | Pass | Free text is normalized, saved and shown. |
| AC-3 | Pass | Several tags survive one add. |
| AC-4 | Pass | Remove and undo preserve the original assignment. |
| AC-5 | Pass | View-only roles can read without edit controls. |
| AC-6 | Pass | One tag restricts results. |
| AC-7 | Pass | Match any and Match all differ on partial matches. |
| AC-8 | Pass in preview | A simulated observation carries Device detected and System. |
| AC-9 | Pass in preview | Repeated seeding produces no duplicate. |
| AC-10 | Pass in preview | An absent observation leaves the assignment in place. |
| AC-11 | Pass | Acknowledged review saves level, time and reviewer. |
| AC-12 | Pass | Assignment changes preserve the complete risk review. |
| AC-13 | Pass | Changes retain time, actor and historical values. |
| AC-14 | Pass | An untouched pole shows Not reviewed. |
| AC-15 | Pass | Bulk additions are manual on each changed pole. |
| AC-16 | Pass | Bulk removal affects only matching assignments. |
| AC-17 | Pass | An existing assignment is reported once as already tagged. |
| AC-18 | Pass | Full assets are skipped with reasons, other changes succeed. |
| AC-19 | Pass | Select all matching carries the full count into confirmation. |
| AC-20 | Pass | Exceeding the configured selection limit blocks apply. |
| AC-21 | Pass | One bulk action links the individual affected asset histories. |

| Management scenario | Result and evidence |
| --- | --- |
| Menu below Sites, active state, palette and direct URL | Pass. Browser checked the Admin link order and current page, palette navigation and Operator restrictions. |
| Catalog, counts, filters and pagination | Pass. Verified distinct usage, source filtering, debounced search, URL page, counts, empty catalog and no matches. |
| Create, duplicate and rename | Pass. Browser rejected a case-only duplicate, saved the normalized tag, recovered from a write failure and displayed a historic assignment after rename. |
| Merge | Pass. Merge dialog shows affected, overlap and resulting counts. The adapter test merges onto a pole carrying both tags and checks that only one assignment survives. |
| Deactivate and reactivate | Pass. Existing assignments persist, inactive definitions leave the add picker, and state transitions are audited. |
| Delete | Pass. A used definition explains the block and offers alternatives. Deleting an unused definition records the name and actor. |
| History and approval | Pass. Tests verify actor, timestamp and applicable before/after values, approval, rejection with cleanup and transactional rollback. |

## Verification and evidence limits

The final repository suite passed 271 checks. The TypeScript and Vite production build passed with the preview flag explicitly set. Its postbuild guard scanned the emitted JavaScript for the preview store key, fixtures and mutation implementation markers. The feature Style Contract guard passed. Lint completed with repository warnings. [Production exclusion guard](scripts/check_tags_preview_exclusion.mjs) · [Style guard](src/test/tags_style.test.ts)

Chrome exercised the preview in an isolated browser profile. The screenshot matrix covers 31 states in light and dark at 1440 × 900, 1180 × 820 and 820 × 1180. The two smaller sizes use the project's touch-tablet mode. All 186 captures used the project Inter family. Sampled feature text measured 12, 14 or 24 px. Chrome reported zero uncaught exceptions, console errors or document-width overflows during the workflow. Measurements include borders and backgrounds. See the index below for individual images. [Browser measurements](qa/tags/browser-results.json) · [Additional browser checks](qa/tags/selection-checks.json)

The production smoke test opened the built catalog, bulk action bar and pole detail, checked five disabled writes and their “Not available yet” explanations, and confirmed that the browser created no preview storage. [Production browser checks](qa/tags/production-checks.json)

Accessibility checks cover the catalog, create dialog, tags and risk cards, assignment picker and risk dialog in both themes. The ten axe scans reported zero confirmed WCAG A/AA violations. The Create tag keyboard check cycles Tab within the open dialog and confirms Escape returns focus to its opener. Axe could not infer the background of an asset-card button. Direct inspection found both header buttons visible at their center and measured text contrast of 17.85:1 in light and 12.29:1 in dark against their opaque rendered backgrounds. [Accessibility results](qa/tags/accessibility.json)

To repeat browser verification, run the development server on port 4187 with preview enabled. The scripts use Chrome and Playwright Core. Set `PLAYWRIGHT_MODULE` to an installed ES module path when the package is outside the project. For the accessibility run, set `AXE_SCRIPT` to the installed axe-core browser script. Serve the built output on port 4188 for the production check. [Workflow and screenshots](scripts/verify_tags_browser.mjs) · [Selection](scripts/verify_tags_selection.mjs) · [Accessibility](scripts/verify_tags_accessibility.mjs) · [Production](scripts/verify_tags_production.mjs)

Evidence was captured against the integrated feature. Earlier phases have no retrospective screenshots or individual verification runs. Commits group the existing implementation, adapter, interface and final verification. The automated checks and Chrome captures do not constitute a screen-reader certification, an exhaustive WCAG AA audit or an integration test against a live tag service.

## Screenshot index

| State | Desktop 1440 | Landscape 1180 | Portrait 820 |
| --- | --- | --- | --- |
| Access denied | [Light](qa/tags/access-denied-1440-light.jpg) · [Dark](qa/tags/access-denied-1440-dark.jpg) | [Light](qa/tags/access-denied-1180-light.jpg) · [Dark](qa/tags/access-denied-1180-dark.jpg) | [Light](qa/tags/access-denied-820-light.jpg) · [Dark](qa/tags/access-denied-820-dark.jpg) |
| Bulk add | [Light](qa/tags/bulk-add-1440-light.jpg) · [Dark](qa/tags/bulk-add-1440-dark.jpg) | [Light](qa/tags/bulk-add-1180-light.jpg) · [Dark](qa/tags/bulk-add-1180-dark.jpg) | [Light](qa/tags/bulk-add-820-light.jpg) · [Dark](qa/tags/bulk-add-820-dark.jpg) |
| Bulk history | [Light](qa/tags/bulk-history-1440-light.jpg) · [Dark](qa/tags/bulk-history-1440-dark.jpg) | [Light](qa/tags/bulk-history-1180-light.jpg) · [Dark](qa/tags/bulk-history-1180-dark.jpg) | [Light](qa/tags/bulk-history-820-light.jpg) · [Dark](qa/tags/bulk-history-820-dark.jpg) |
| Bulk remove | [Light](qa/tags/bulk-remove-1440-light.jpg) · [Dark](qa/tags/bulk-remove-1440-dark.jpg) | [Light](qa/tags/bulk-remove-1180-light.jpg) · [Dark](qa/tags/bulk-remove-1180-dark.jpg) | [Light](qa/tags/bulk-remove-820-light.jpg) · [Dark](qa/tags/bulk-remove-820-dark.jpg) |
| Bulk results | [Light](qa/tags/bulk-results-1440-light.jpg) · [Dark](qa/tags/bulk-results-1440-dark.jpg) | [Light](qa/tags/bulk-results-1180-light.jpg) · [Dark](qa/tags/bulk-results-1180-dark.jpg) | [Light](qa/tags/bulk-results-820-light.jpg) · [Dark](qa/tags/bulk-results-820-dark.jpg) |
| Catalog | [Light](qa/tags/catalog-1440-light.jpg) · [Dark](qa/tags/catalog-1440-dark.jpg) | [Light](qa/tags/catalog-1180-light.jpg) · [Dark](qa/tags/catalog-1180-dark.jpg) | [Light](qa/tags/catalog-820-light.jpg) · [Dark](qa/tags/catalog-820-dark.jpg) |
| Create | [Light](qa/tags/create-1440-light.jpg) · [Dark](qa/tags/create-1440-dark.jpg) | [Light](qa/tags/create-1180-light.jpg) · [Dark](qa/tags/create-1180-dark.jpg) | [Light](qa/tags/create-820-light.jpg) · [Dark](qa/tags/create-820-dark.jpg) |
| Deactivate | [Light](qa/tags/deactivate-1440-light.jpg) · [Dark](qa/tags/deactivate-1440-dark.jpg) | [Light](qa/tags/deactivate-1180-light.jpg) · [Dark](qa/tags/deactivate-1180-dark.jpg) | [Light](qa/tags/deactivate-820-light.jpg) · [Dark](qa/tags/deactivate-820-dark.jpg) |
| Delete in use | [Light](qa/tags/delete-in-use-1440-light.jpg) · [Dark](qa/tags/delete-in-use-1440-dark.jpg) | [Light](qa/tags/delete-in-use-1180-light.jpg) · [Dark](qa/tags/delete-in-use-1180-dark.jpg) | [Light](qa/tags/delete-in-use-820-light.jpg) · [Dark](qa/tags/delete-in-use-820-dark.jpg) |
| Detected and unreviewed | [Light](qa/tags/detected-and-unreviewed-1440-light.jpg) · [Dark](qa/tags/detected-and-unreviewed-1440-dark.jpg) | [Light](qa/tags/detected-and-unreviewed-1180-light.jpg) · [Dark](qa/tags/detected-and-unreviewed-1180-dark.jpg) | [Light](qa/tags/detected-and-unreviewed-820-light.jpg) · [Dark](qa/tags/detected-and-unreviewed-820-dark.jpg) |
| Detected removal | [Light](qa/tags/detected-removal-1440-light.jpg) · [Dark](qa/tags/detected-removal-1440-dark.jpg) | [Light](qa/tags/detected-removal-1180-light.jpg) · [Dark](qa/tags/detected-removal-1180-dark.jpg) | [Light](qa/tags/detected-removal-820-light.jpg) · [Dark](qa/tags/detected-removal-820-dark.jpg) |
| Duplicate | [Light](qa/tags/duplicate-1440-light.jpg) · [Dark](qa/tags/duplicate-1440-dark.jpg) | [Light](qa/tags/duplicate-1180-light.jpg) · [Dark](qa/tags/duplicate-1180-dark.jpg) | [Light](qa/tags/duplicate-820-light.jpg) · [Dark](qa/tags/duplicate-820-dark.jpg) |
| Empty asset | [Light](qa/tags/empty-asset-1440-light.jpg) · [Dark](qa/tags/empty-asset-1440-dark.jpg) | [Light](qa/tags/empty-asset-1180-light.jpg) · [Dark](qa/tags/empty-asset-1180-dark.jpg) | [Light](qa/tags/empty-asset-820-light.jpg) · [Dark](qa/tags/empty-asset-820-dark.jpg) |
| Empty catalog | [Light](qa/tags/empty-catalog-1440-light.jpg) · [Dark](qa/tags/empty-catalog-1440-dark.jpg) | [Light](qa/tags/empty-catalog-1180-light.jpg) · [Dark](qa/tags/empty-catalog-1180-dark.jpg) | [Light](qa/tags/empty-catalog-820-light.jpg) · [Dark](qa/tags/empty-catalog-820-dark.jpg) |
| Filtered | [Light](qa/tags/filtered-1440-light.jpg) · [Dark](qa/tags/filtered-1440-dark.jpg) | [Light](qa/tags/filtered-1180-light.jpg) · [Dark](qa/tags/filtered-1180-dark.jpg) | [Light](qa/tags/filtered-820-light.jpg) · [Dark](qa/tags/filtered-820-dark.jpg) |
| Free text | [Light](qa/tags/free-text-1440-light.jpg) · [Dark](qa/tags/free-text-1440-dark.jpg) | [Light](qa/tags/free-text-1180-light.jpg) · [Dark](qa/tags/free-text-1180-dark.jpg) | [Light](qa/tags/free-text-820-light.jpg) · [Dark](qa/tags/free-text-820-dark.jpg) |
| History | [Light](qa/tags/history-1440-light.jpg) · [Dark](qa/tags/history-1440-dark.jpg) | [Light](qa/tags/history-1180-light.jpg) · [Dark](qa/tags/history-1180-dark.jpg) | [Light](qa/tags/history-820-light.jpg) · [Dark](qa/tags/history-820-dark.jpg) |
| Inactive | [Light](qa/tags/inactive-1440-light.jpg) · [Dark](qa/tags/inactive-1440-dark.jpg) | [Light](qa/tags/inactive-1180-light.jpg) · [Dark](qa/tags/inactive-1180-dark.jpg) | [Light](qa/tags/inactive-820-light.jpg) · [Dark](qa/tags/inactive-820-dark.jpg) |
| Limit | [Light](qa/tags/limit-1440-light.jpg) · [Dark](qa/tags/limit-1440-dark.jpg) | [Light](qa/tags/limit-1180-light.jpg) · [Dark](qa/tags/limit-1180-dark.jpg) | [Light](qa/tags/limit-820-light.jpg) · [Dark](qa/tags/limit-820-dark.jpg) |
| Manual only | [Light](qa/tags/manual-only-1440-light.jpg) · [Dark](qa/tags/manual-only-1440-dark.jpg) | [Light](qa/tags/manual-only-1180-light.jpg) · [Dark](qa/tags/manual-only-1180-dark.jpg) | [Light](qa/tags/manual-only-820-light.jpg) · [Dark](qa/tags/manual-only-820-dark.jpg) |
| Merge | [Light](qa/tags/merge-1440-light.jpg) · [Dark](qa/tags/merge-1440-dark.jpg) | [Light](qa/tags/merge-1180-light.jpg) · [Dark](qa/tags/merge-1180-dark.jpg) | [Light](qa/tags/merge-820-light.jpg) · [Dark](qa/tags/merge-820-dark.jpg) |
| No results | [Light](qa/tags/no-results-1440-light.jpg) · [Dark](qa/tags/no-results-1440-dark.jpg) | [Light](qa/tags/no-results-1180-light.jpg) · [Dark](qa/tags/no-results-1180-dark.jpg) | [Light](qa/tags/no-results-820-light.jpg) · [Dark](qa/tags/no-results-820-dark.jpg) |
| Picker | [Light](qa/tags/picker-1440-light.jpg) · [Dark](qa/tags/picker-1440-dark.jpg) | [Light](qa/tags/picker-1180-light.jpg) · [Dark](qa/tags/picker-1180-dark.jpg) | [Light](qa/tags/picker-820-light.jpg) · [Dark](qa/tags/picker-820-dark.jpg) |
| Picker existing | [Light](qa/tags/picker-existing-1440-light.jpg) · [Dark](qa/tags/picker-existing-1440-dark.jpg) | [Light](qa/tags/picker-existing-1180-light.jpg) · [Dark](qa/tags/picker-existing-1180-dark.jpg) | [Light](qa/tags/picker-existing-820-light.jpg) · [Dark](qa/tags/picker-existing-820-dark.jpg) |
| Rename | [Light](qa/tags/rename-1440-light.jpg) · [Dark](qa/tags/rename-1440-dark.jpg) | [Light](qa/tags/rename-1180-light.jpg) · [Dark](qa/tags/rename-1180-dark.jpg) | [Light](qa/tags/rename-820-light.jpg) · [Dark](qa/tags/rename-820-dark.jpg) |
| Renamed history | [Light](qa/tags/renamed-history-1440-light.jpg) · [Dark](qa/tags/renamed-history-1440-dark.jpg) | [Light](qa/tags/renamed-history-1180-light.jpg) · [Dark](qa/tags/renamed-history-1180-dark.jpg) | [Light](qa/tags/renamed-history-820-light.jpg) · [Dark](qa/tags/renamed-history-820-dark.jpg) |
| Review dialog | [Light](qa/tags/review-dialog-1440-light.jpg) · [Dark](qa/tags/review-dialog-1440-dark.jpg) | [Light](qa/tags/review-dialog-1180-light.jpg) · [Dark](qa/tags/review-dialog-1180-dark.jpg) | [Light](qa/tags/review-dialog-820-light.jpg) · [Dark](qa/tags/review-dialog-820-dark.jpg) |
| Reviewed | [Light](qa/tags/reviewed-1440-light.jpg) · [Dark](qa/tags/reviewed-1440-dark.jpg) | [Light](qa/tags/reviewed-1180-light.jpg) · [Dark](qa/tags/reviewed-1180-dark.jpg) | [Light](qa/tags/reviewed-820-light.jpg) · [Dark](qa/tags/reviewed-820-dark.jpg) |
| Selection | [Light](qa/tags/selection-1440-light.jpg) · [Dark](qa/tags/selection-1440-dark.jpg) | [Light](qa/tags/selection-1180-light.jpg) · [Dark](qa/tags/selection-1180-dark.jpg) | [Light](qa/tags/selection-820-light.jpg) · [Dark](qa/tags/selection-820-dark.jpg) |
| Tag filter | [Light](qa/tags/tag-filter-1440-light.jpg) · [Dark](qa/tags/tag-filter-1440-dark.jpg) | [Light](qa/tags/tag-filter-1180-light.jpg) · [Dark](qa/tags/tag-filter-1180-dark.jpg) | [Light](qa/tags/tag-filter-820-light.jpg) · [Dark](qa/tags/tag-filter-820-dark.jpg) |
| View only | [Light](qa/tags/view-only-1440-light.jpg) · [Dark](qa/tags/view-only-1440-dark.jpg) | [Light](qa/tags/view-only-1180-light.jpg) · [Dark](qa/tags/view-only-1180-dark.jpg) | [Light](qa/tags/view-only-820-light.jpg) · [Dark](qa/tags/view-only-820-dark.jpg) |
