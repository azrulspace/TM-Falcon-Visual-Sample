# Sites run, Phase 0: exploration and plan

## Order note

The three tags runs were already built (branches `feature/tags_run1` to `feature/tags_run3`). This run starts from `feature/tags_run3`, so the tag layer exists and rows S1 to S6 can be finished here.

## Reusable pieces found

| Need | Existing piece |
| --- | --- |
| Sidebar group | The gear group in `config/navigation.ts`, named "Administration" in code. Renamed to "Settings" to follow staging |
| Breadcrumb | `AppShell` breadcrumb |
| Sites page | `pages/AdministrationSites.tsx`, a short read only list. Replaced |
| Map with click and draggable marker | `components/assets/PoleMapCanvas.tsx` in picker mode (used by Register and Relocate pole). It uses Esri and OpenStreetMap tiles and needs no Mapbox token |
| Dialog on desktop, sheet on tablet | `features/tags/TagDialogContent.tsx`, moved to `components/common` |
| Sort header, loading, error and empty table states | `features/tags/management/TableParts.tsx`, moved to `components/common` |
| Inline save error | `features/tags/SaveErrorNotice.tsx`, moved to `components/common` |
| Storage, cross tab sync | `features/tags/storage.ts`, generic part moved to `lib/jsonStorage.ts` |
| Prototype tools panel | `features/tags/PrototypeToolsSheet.tsx`, gains a Sites section |
| Honesty chip | `features/tags/PreviewNotice.tsx` |
| Distance math | `lib/geo.ts` |

## Places that group events or pick related events

| Place | Finding |
| --- | --- |
| Overview map event popup | "Related events (0). No related events within 100 m and 15 min." is hard coded. This is wired to the site settings |
| Event detail related events | Not found. "Alert history" counts older events on one span and has no distance or time window |
| Case detail related events | Not found |
| Event inbox groups | Not found |
| Overview map event clusters | Not found |
| Asset Maps clustering | MapLibre clusters assets by screen pixels (48 px), not metres. Left unchanged |

`getEventGroups` is added and shown in the Overview popup, the one place where related events appear.

## Mock data against the staging seed

| Fact | Effect |
| --- | --- |
| The device registry holds 15 devices on Teluk Panglima Garang, the seed says 2 | The register shows the staging number. The Devices page filtered by that site lists 15. Question for the product owner |
| 60 poles, 57 spans and 1 device belong to "Kuching Central", which is not in the seed | They keep their site. The legacy site names stay in the header picker and are not part of the Sites register |
| 1 registry device has no site | It belongs to Unassigned, which matches the seed count of 1 |
| Events have no site | All 258 events get the site id of Teluk Panglima Garang, where their coordinates are |
| Bukit Raja has no poles, spans or events in the mock data | Its filtered lists are empty. The register count still shows 7,052 assets |

## Phases

0. This plan. 1. Data layer and tests. 2. Settings group, routes, access denied, list. 3. New site. 4. Edit site, grouping card, history. 5. Delete and Prototype tools. 6. Connections S1 to S14 and grouping wiring. 7. Verification and report.
