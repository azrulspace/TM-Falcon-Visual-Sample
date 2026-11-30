# Assets rework, final report (files A1 to A3)

Front end prototype. Data is stored in the browser under `falcon.assets.v1` (changes only). Branches `feature/assets_a1`, `feature/assets_a2` and `feature/assets_a3` are stacked and not pushed.

## Built per tab

| Area | Status | Note |
| --- | --- | --- |
| Asset | Done | Staging totals, filters, tags, risk, selection and bulk, add and edit, soft delete, timeline |
| Cable | Done | Metadata edit only, line map |
| Passive Protection | Done | Span picker map, code opens the rollers layer |
| Categories | Done | Names, colours and icons everywhere. Map markers keep their shape |
| Feature states | Done | Counts link to lists, delete rules |
| Import | Done | Simulated wizard, no shapefile parsing |
| Connections | Done | Sites counts, Tag Management, Asset Maps, events, devices, search, Prototype tools |
| Moved | Done | Tag and risk screens left the pole pages. Pole ids became the ids of the first Teluk Panglima Garang assets |

## Run asset checks

| Group | PASS | FAIL | SKIPPED |
| --- | --- | --- | --- |
| Asset checks A1 to A9 | 9 | 0 | 0 |
| Tag connection checks | 24 | 0 | 1 (C25: no event activity timeline) |
| Site checks | 14 | 0 | 0 |

Also passing: type check, lint, 300 tests, build with no preview data in the bundle, PRD walk 62 of 62, asset walks (`scripts/assets_qa/run.mjs`), site walk and tag walks for runs 1 and 3.

## Assumptions

Everyone views. Admin and Operator edit assets, cables, protection, tags and risk. Admin only for Categories, Feature states and Import. Only Asset kind records take tags. The base data is generated in memory with fixed seeds. Import counts come from the file name. Deletes are soft, and a restored asset keeps its tags and risk. A parent with active children cannot be deleted or moved.

## Open questions for the product owner

1. Should Operators edit Categories or Feature states, or run imports?
2. Do cables and passive protection need tags or a risk review?
3. Are Low, Medium and High the final risk levels?
4. Should rejected import rows be downloadable, or retried after a fix?
5. Should deleting an asset keep its tags, as it does now?
6. May the old Poles and Cable spans pages be retired?
7. Should the Parent field become a search box? It can list thousands of assets.

## Adapter swap guide (AssetsApi)

Every write returns the saved record and fails with `validation`, `duplicate`, `in_use`, `conflict`, `forbidden`, `not_found` or `failure`.

| Method | Request | Response and main errors |
| --- | --- | --- |
| `getSnapshot`, `subscribe` | none | All records, counts derived by the client. Replace with paged list endpoints |
| `createAsset`, `updateAsset` | `AssetInput` (and id) | Asset. validation, duplicate, in_use (parent moved), conflict, forbidden |
| `deleteAsset`, `restoreAsset` | id | Empty or Asset. in_use, not_found |
| `updateCable` | id, `CableInput` | Cable. validation, conflict, forbidden |
| `deleteCable`, `restoreCable` | id | Empty or Cable. not_found |
| `createProtection`, `updateProtection` | `ProtectionInput` (and id) | Protection with server code. validation, conflict |
| `deleteProtection`, `restoreProtection` | id | Empty or Protection. not_found |
| `saveCategory` | code, name, colour, icon | Category. validation, duplicate, forbidden |
| `saveFeatureState` | state, existing code | Feature state. validation, duplicate, forbidden |
| `deleteFeatureState` | code | Empty. in_use, forbidden |
| `runImport` | file names, site per code | Import job. failure writes a Failed job and nothing else |
| `cancelImport` | file names | Cancelled import job |
| `simulateRead`, `setRole`, `resetToSeed`, `injectFailure` | prototype only | Drop when the service exists |
