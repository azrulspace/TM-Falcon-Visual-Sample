# TM FALCON Sites: run report

For the Sr. Frontend developer. Front end only, no backend, no new dependencies. Branch `feature/sites`, stacked on `feature/tags_run3`, one commit per phase (phase 0 to phase 7).

## What was built

1. **Settings group**: the gear group is now "Settings" with Sites first and Tag Management directly below it. Operator and Viewer see neither. Old `/administration/*` addresses redirect.
2. **Sites list**: staging rows, System badge, coordinates with 5 decimals, thousands separators, sorting (system site first by default), count links that filter Devices, Assets and Cables, edit and delete with tooltips (disabled for the system site), record count, History, loading, error with Retry and empty states.
3. **New site and Edit site**: name with counter, map picker (click and drag), coordinates, inline messages on blur and submit, discard prompt, saving, success, error with Retry, conflict, "Site not found", read only system site.
4. **Event grouping card** with its own Save button and dirty state, **History** dialog with who, when, before and after.
5. **Delete**: confirm for empty sites, blocking dialog with counts and "View assets" for used sites.
6. **Connections**: `siteId` filter on Assets, Devices, Cable spans, Event inbox and Tag Management with the notice "This site no longer exists.", "Tagged assets" row, "Used in" in the tag popover, renames on every asset screen, header picker, Asset Maps and reports, grouping and related events in the Overview event popup.
7. **Prototype tools**: role switch (existing), reset (now both registers), site failure injection, add empty demo site, move a record, run site checks.

## Routes

| Route | Page |
| --- | --- |
| `/settings/sites` | List |
| `/settings/sites/new` | New site |
| `/settings/sites/:id/edit` | Edit site |
| `/settings/tags` | Tag Management |
| `/settings` | Redirects to the list |

## Files

Added:

```
docs/sites/SITES_PLAN.md
docs/sites/SITES_REPORT.md
src/components/common/AccessDenied.tsx
src/components/common/PrototypeNotice.tsx
src/components/common/ResponsiveDialogContent.tsx
src/components/common/SaveErrorNotice.tsx
src/components/common/TableParts.tsx
src/config/navAccess.ts
src/features/sites/DeleteSiteDialog.tsx
src/features/sites/EventGroupingCard.tsx
src/features/sites/RelatedEvents.tsx
src/features/sites/SiteFilter.tsx
src/features/sites/SiteForm.tsx
src/features/sites/SiteHistoryDialog.tsx
src/features/sites/SiteMapField.tsx
src/features/sites/SiteNotices.tsx
src/features/sites/SitesBootstrap.tsx
src/features/sites/SitesTable.tsx
src/features/sites/SitesTools.tsx
src/features/sites/TaggedAssetsRow.tsx
src/features/sites/config.ts
src/features/sites/eventData.ts
src/features/sites/hooks.ts
src/features/sites/localAdapter.ts
src/features/sites/readOnly.ts
src/features/sites/records.ts
src/features/sites/rules.ts
src/features/sites/seed.ts
src/features/sites/siteChecks.ts
src/features/sites/store.ts
src/features/sites/tagSites.ts
src/features/sites/types.ts
src/features/sites/uiIntegrations.ts
src/features/sites/useSiteIdFilter.ts
src/hooks/useSimulatedLoad.ts
src/lib/jsonStorage.ts
src/pages/SiteEdit.tsx
src/pages/SiteNew.tsx
src/pages/Sites.tsx
src/test/sites_data_layer.test.ts
```

Changed:

```
scripts/verify_tags_run1.mjs
scripts/verify_tags_run2.mjs
scripts/verify_tags_run3.mjs
src/App.tsx
src/components/AppShell.tsx
src/components/GlobalSearchCommand.tsx
src/components/assets/PoleMapCanvas.tsx
src/components/events/InboxToolbar.tsx
src/components/overview/popups/EventPopupContent.tsx
src/components/reports/ReportParameterBar.tsx
src/config/navigation.ts
src/contexts/AssetsContext.tsx
src/data/eventSelectors.ts
src/data/events.ts
src/features/tags/PreviewNotice.tsx
src/features/tags/PrototypeToolsSheet.tsx
src/features/tags/SaveErrorNotice.tsx
src/features/tags/TagChip.tsx
src/features/tags/TagDialogContent.tsx
src/features/tags/hooks.ts
src/features/tags/management/TableParts.tsx
src/features/tags/management/TagCatalogTable.tsx
src/features/tags/storage.ts
src/pages/AssetMaps.tsx
src/pages/CableSpans.tsx
src/pages/Events.tsx
src/pages/Inventory.tsx
src/pages/Poles.tsx
src/pages/ReportViewerPage.tsx
src/pages/TagManagement.tsx
src/test/tags_style.test.ts
```

Removed or moved:

```
src/pages/AdministrationSites.tsx

```

## Reused components and new compositions

Reused: `PoleMapCanvas` picker mode (extended with three optional props), Button, Badge, Dialog, Popover, Tooltip, toast, breadcrumb in `AppShell`, the Poles table styling, Prototype tools panel.

Moved to `components/common` so tags and sites share them (old paths still export them): `ResponsiveDialogContent` (was `TagDialogContent`), `SaveErrorNotice`, `TableParts`. New shared pieces: `AccessDenied`, `PrototypeNotice`, `hooks/useSimulatedLoad`, `lib/jsonStorage`.

New compositions in `features/sites`: `SitesTable`, `SiteForm`, `SiteMapField`, `EventGroupingCard`, `SiteHistoryDialog`, `DeleteSiteDialog`, `TaggedAssetsRow`, `RelatedEvents`, `SiteFilter`, `SiteNotices`, `SitesTools`, `useSiteIdFilter`.

## Grouping and related events

| Place | Status |
| --- | --- |
| Overview map event popup | Wired. Replaces the fixed "Related events (0)" text, shows related events, the group count, both settings with the site name, and an Edit site link for Admin |
| Event detail related events | Not found. Alert history counts older events on one span, with no distance or time rule |
| Case detail related events | Not found |
| Event inbox groups | Not found |
| Overview map event clusters | Not found |
| Asset Maps clustering | Not changed. It clusters assets by screen pixels, not by metres |

## Assumptions and decisions

1. The system site "Unassigned" cannot be renamed, moved, regrouped or deleted.
2. Only Admin may open and change Sites (`SITE_CFG.siteRoles`).
3. Limits: name 1 to 80, latitude negative 90 to 90, longitude negative 180 to 180, distance 1 to 10000 m (default 100), window 1 to 1440 min (default 15).
4. Counts shown in the register are the stored baseline (the staging numbers). Registering a pole in the app does not change them. Moving a record in Prototype tools changes both sites by one.
5. All 258 mock events belong to Teluk Panglima Garang.
6. Poles, spans and devices of "Kuching Central" and other older mock sites are not part of the register. The header picker still lists those older names.
7. A deleted site keeps its history; the register History button lists it.
8. The Tagged assets link uses `tagged=any` on the Assets list, shown there as the removable filter "Has any tag".
9. The map picker uses Esri and OpenStreetMap tiles like the pole picker, so no Mapbox token is needed. When tiles cannot load, a message replaces the map and the number fields keep working.
10. Gear group renamed from "Administration" to "Settings" to follow staging.

## Open questions for the product owner

1. The staging seed shows 2 devices for Teluk Panglima Garang, but the device registry mock holds 15. Which is right? The list shows 2 and the filtered Devices page lists 15.
2. Should older mock sites (Kuching Central and others) be added to the register or removed from the mock data?
3. Who may edit Sites? Admin only today.
4. May the system site be edited?
5. Is "all three counts zero" the right delete rule, and should events or tagged assets also block it?
6. Are the limits right?
7. Where else should grouping distance and the related window apply (event inbox groups, event detail, case detail)?
8. Should the event page show the site name? It shows none today.

## Verification

| Check | Result |
| --- | --- |
| Browser walk `scripts/verify_sites.mjs` | 47 of 47 pass, 0 console errors |
| Tag browser walks, repeated as regression | 14, 31 and 41 of the same pass |
| Unit tests, type check, lint, production build, style contract, hyphen scan | pass |

The walk covers section 8: create by map click, edit, grouping, delete when empty, every validation message, duplicate in another case, delete block on Bukit Raja, grouping effect, site checks, keyboard open, close and focus return, accessible names on the list and edit pages, map fallback, Operator and Viewer access.

One older console warning is excluded from the walk: the report switcher (`ReportSwitcherCombobox`) renders a non button as a popover trigger. This run did not change it.

## Site checks (Run site checks)

```
S1 DATA PASS: Assets list takes siteId and combines it with the tag filter. Site plus tag returns 5 poles, and a moved pole appears under Bukit Raja with monkey.
S2 DATA PASS: Event inbox takes siteId and combines it with tags, risk level, status and search. 2 events match site, tag, High, New and search together.
S3 DATA PASS: Tagged assets of a site come from the tag links, zero without a tag layer. 9 tagged assets derived from links, zero without the tag layer.
S4 UI PASS: Edit page shows Tagged assets and links to the filtered list. The edit page shows Tagged assets and links to the Assets list filtered by site and any tag.
S5 UI PASS: Tag popover shows the sites a tag is used in. The tag popover shows Used in with each site and its count.
S6 UI PASS: Tag Management filters by site. Tag Management has a Site filter for tags used on that site.
S7 UI PASS: Settings shows Sites first and Tag Management below it, for allowed roles only. The Settings group lists Sites first and Tag Management below it. Operator and Viewer see neither.
S8 DATA PASS: Renaming a site changes its name everywhere at once. Pole records and every subscriber read the new name by site id.
S9 DATA PASS: Deleting an empty site removes it, and its URL id reports that it no longer exists. Removed from every list, and the old URL id resolves as missing.
S10 DATA PASS: Moving the centre point changes no counts, tags or events. Counts, tagged assets and events are unchanged after moving the point.
S11 DATA PASS: A second tab updates after a change, and reset updates every subscriber. The other tab refreshed through the storage event, and reset notified subscribers.
S12 UI PASS: Failure, conflict and slow network states use the existing patterns. Loading, error with Retry and conflict states are shown on the list, forms and delete dialog.
S13 DATA PASS: Changing the grouping distance or window changes groups and related events. Groups 11 to 2, related events 5 to 1.
S14 DATA PASS: Only the allowed role can open, create, edit or delete. Operator and Viewer are refused, Admin is allowed.
```

Rows marked UI report the status recorded in `uiIntegrations.ts`; the browser walk exercised those screens.

## Known gaps

1. The discard prompt appears on Cancel only. Leaving by the sidebar or breadcrumb drops unsaved changes.
2. Overview map popups and other fixed sample text still use the original site names after a rename.
3. "Used in" and the tagged asset count use the mock records; a pole registered during a session is not counted.
4. Asset Maps filters by site name; it follows renames but has no `siteId` link.
5. In light theme the active sidebar icon is hard to see. This is the same on older pages.
6. Keyboard and accessible names were checked by script. No test with a real screen reader.
7. The map picker is mouse and touch only; keyboard users type the coordinates.
8. The slow network state was not walked in the browser; failure and conflict were.

## Replacing the local adapter

Write a class that implements `SitesApi` (`features/sites/types.ts`) and assign it in `store.ts`. Errors are `SitesError` with `code`: `validation`, `duplicate`, `in_use`, `conflict`, `forbidden`, `not_found`, `failure`.

| Method | Request | Response | Error codes |
| --- | --- | --- | --- |
| `listSites()` | none | `Site[]`, system site first | forbidden |
| `getSite(id)` | id | `Site` or nothing | not_found |
| `createSite(input)` | name, lat, lng | `Site` | validation, duplicate, conflict, forbidden |
| `updateSite(id, input)` | id, name, lat, lng | `Site` | validation, duplicate, conflict, forbidden, not_found |
| `updateGrouping(id, distance, window)` | whole numbers | `Site` | validation, conflict, forbidden |
| `deleteSite(id)` | id | empty | in_use (message names the counts), forbidden, conflict |
| `getSiteUsage(id)` | id | devices, assets, cables, events, taggedAssets | not_found |
| `listSiteAudit(id)` | id | `SiteAudit[]`, newest first | forbidden |
| `subscribe(listener)`, `getSnapshot()` | listener | unsubscribe, document | none |

Prototype only: `simulateRead`, `setRole`, `resetToSeed`, `injectFailure`, `addEmptyDemoSite`, `moveRecord`, `runSiteChecks`. Reads are synchronous today; a server version should keep a cached snapshot and notify subscribers.
