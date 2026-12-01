# Tags feature

Shared tag layer for TM FALCON (shared contract version 2). Front end only: every page reads through hooks and writes through one `TagsApi`. Replace the local adapter with an HTTP adapter later and no screen changes.

## Run it

`npm run dev` turns the local adapter on. Data is saved in this browser under `falcon.tags.v1` (localStorage) and a second tab updates on its own. Start with `VITE_TAGS_PREVIEW=false npm run dev` to see the production behaviour (read only, "Not available yet"). `npm run build` never bundles the local adapter or the seed and checks this. `npm run build:demo` (mode `demo`, set in `.env.demo`) includes the prototype data of tags, sites and assets and checks that it is there. Vercel runs the demo build (`vercel.json`), so the public site works like `npm run dev`, with each visitor's changes saved in their own browser.

Open the user menu, then **Prototype tools**, to switch role (Admin, Operator, Viewer), reset to the seed, inject a failure, conflict or slow network, simulate a device detection, export or import the JSON, read the storage status and run the connection checks.

## Files

| File | Role |
| --- | --- |
| `config.ts` | `TAG_CFG` (every rule value), `TAG_MESSAGES` (exact copy), storage key and schema version |
| `types.ts` | `Tag`, `AssetTagLink`, `EventTagLink`, `RiskReview`, `AuditEntry`, `BulkAction`, `TagsDocument`, `TagsApi` |
| `rules.ts` | Pure rules and selectors: names, permissions (`can`), counts, URL tag ids, history projection |
| `seed.ts` | Seed tags and links on asset ids (the older pole identifiers, which the asset register keeps) and event ids |
| `storage.ts` | Browser and memory storage, schema check with quiet fallback |
| `localAdapter.ts` | `createLocalTagsAdapter`: atomic writes, latency, failure and conflict injection, role checks |
| `readOnly.ts` | Adapter used when no service exists |
| `connectionChecks.ts`, `uiIntegrations.ts` | Connection matrix (section 3.12) |
| `store.ts` | `tagsApi` (the single instance), `tagsPreview`, `useTagState` |
| `hooks.ts` | `useTags`, `useTagUsage`, `useAssetTags`, `useEventTags`, `useTagAudit`, `useRiskReview`, `useCan`, `useTagSession`, `useTagsLoad` |

## Components for other screens

| Component | Use |
| --- | --- |
| `TagChip` | The only tag chip. Current name by id, device marker, popover with counts and an Admin link to Tag Management, optional remove button and saving state |
| `TagStatusBadge` | Active neutral, Inactive muted, Pending warning, tombstones struck through |
| `TagUsageLink` | A count that opens the Asset tab (`tags`) or the Event inbox (`tags`) already filtered. Reads "Not used on events" for a place outside the tag scope |
| `TagCell` (`AssetTagCell`, `EventTagCell`) | The Tags column of both tables: fixed width, two chips and "+N", all tags in a popover |
| `TagScopeChips`, `TagScopeFields` | Where a tag is used, and the "Use on" checkbox group |
| `PreviewNotice` (also `PrototypeChip`) | Honesty chip "Prototype: saved in this browser" |
| `TagDialogContent` | Dialog on desktop, bottom sheet on tablet |
| `TagRelativeTime` | Relative time that ticks every minute |
| `PrototypeToolsSheet` | Prototype tools panel, mounted once by `AppShell` |
| `management/*` | Tag Management tables, dialogs and table parts |

## URL contract

| Page | Parameters |
| --- | --- |
| Asset tab (`/assets`) | `tags` (comma separated tag ids), `tagMatch` (`any` or `all`), `risk` (`Low`, `Medium`, `High`, `none`), `tagged=any` |
| Event inbox | `tags` (comma separated tag ids), any of match only |
| Tag Management | `tab`, `q`, `source`, `status`, `scope` (`Asset`, `Event`), `sort`, `dir`, `page`, `size`; history: `action`, `user`, `from`, `to`, `tag` |

Unknown and deleted ids are ignored with the notice "Some tags in this link no longer exist." A merged id resolves to its survivor (`resolveUrlTagIds`).

## Scopes

Every tag has `scopes`, a set built from `TAG_CFG.tagScopes` (`Asset`, `Event`). Add a place there, with its words in `TAG_SCOPE_WORDS` and its icon in `TagScopeParts`; checkboxes, chips and the filter follow. Counting links for a new place needs one more entry in `blockedScopeRemovals`.

Pickers and filters offer only tags of their place. A name typed in a picker creates a tag for that place alone. An existing tag of another place is added with `{ widen: id }`, which records `tag.scope.changed`. A place in use cannot be removed (`setTagScopes`), and a merge gives the survivor every place. Names stay unique across places.

Schema version 3. Version 2 data is migrated on read: every tag keeps every place.

## Permissions

`useCan(permission)` decides what a component shows. Permissions: `events.view`, `events.tag`, `tags.view`, `tags.edit`, `risk.review`, `tagmanagement.view`, `tagmanagement.edit`. Admin can do everything. Operator tags assets and events and reviews risk. Every other role views only. Tag Management roles come from `TAG_CFG.tagManagementRoles`.
