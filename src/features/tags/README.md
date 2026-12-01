# Tags feature

Tags for events (TFV 333 Tag events, TFV 334 Tags Management). There are no tags on assets, cables or devices. Front end only: every page reads through hooks and writes through one `TagsApi`. Replace the local adapter with an HTTP adapter later and no screen changes.

## Run it

`npm run dev` turns the local adapter on. Data is saved in this browser under `falcon.tags.v1` (localStorage) and a second tab updates on its own. Start with `VITE_TAGS_PREVIEW=false npm run dev` to see the production behaviour (read only, "Not available yet"). `npm run build` never bundles the local adapter or the seed and checks this. `npm run build:demo` (mode `demo`, set in `.env.demo`) includes the prototype data of tags, sites and assets and checks that it is there. Vercel runs the demo build (`vercel.json`), so the public site works like `npm run dev`, with each visitor's changes saved in their own browser.

Open the user menu, then **Prototype tools**, to switch role (Admin, Operator, Viewer), reset to the seed, inject a failure, conflict or slow network, export or import the JSON, read the storage status and run the connection checks.

## Files

| File | Role |
| --- | --- |
| `config.ts` | `TAG_CFG` (every rule value, including `deleteInUseBehavior`), `TAG_MESSAGES` (exact copy), storage key and schema version |
| `types.ts` | `Tag`, `EventTagLink`, `AuditEntry`, `TagsDocument`, `TagsApi` |
| `rules.ts` | Pure rules and selectors: names, permissions (`can`), counts, URL tag ids, history projection |
| `seed.ts` | Seed tags and links on existing event ids |
| `storage.ts` | Browser and memory storage, migration to version 3 with a quiet notice |
| `localAdapter.ts` | `createLocalTagsAdapter`: atomic writes, latency, failure and conflict injection, role checks |
| `readOnly.ts` | Adapter used when no service exists |
| `connectionChecks.ts`, `uiIntegrations.ts` | Connection checks run from Prototype tools |
| `store.ts` | `tagsApi` (the single instance), `tagsPreview`, `useTagState` |
| `tagEvents.ts`, `tagEventsRequest.ts` | Pure list and search of the events of a tag, and which tag the events dialog shows |
| `hooks.ts` | `useTags`, `useTagUsage`, `useEventTags`, `useTagAudit`, `useCan`, `useTagSession`, `useTagsLoad` |

## Components for other screens

| Component | Use |
| --- | --- |
| `TagChip` | The only tag chip. Current name by id, popover with status, source, the events count and, for Admin and Operator, a link to Tag Management, optional remove button and saving state |
| `TagStatusBadge` | Active neutral, Inactive muted, tombstones struck through |
| `TagUsageButton` | An events count that opens the events dialog of the tag. Zero shows a plain 0 |
| `TagEventsDialog` | The events of one tag with search, "Show 10 more", "View" and "View all N in Event inbox". Mounted once by `AppShell`, opened with `openTagEvents(tagId, returnFocus)` |
| `TagCell` (`EventTagCell`) | The Tags column of the Event inbox: fixed width, two chips and "+N", all tags in a popover |
| `TagPicker`, `TagCombobox` | Event tag picking with suggestions and "Create" |
| `TagFilter`, `TagFilterPanel`, `UnknownTagsNotice` | Event inbox Tags filter, any of match |
| `PreviewNotice` (also `PrototypeChip`) | Honesty chip "Prototype: saved in this browser" |
| `TagDialogContent` | Dialog on desktop, bottom sheet on tablet |
| `TagRelativeTime` | Relative time that ticks every minute |
| `PrototypeToolsSheet` | Prototype tools panel, mounted once by `AppShell` |
| `management/*` | Tag Management tables, dialogs and table parts |

## URL contract

| Page | Parameters |
| --- | --- |
| Event inbox | `tags` (comma separated tag ids, any of match), or `tags=any` for events with at least one tag (Sites, Tagged events) |
| Tag Management | `tab`, `q`, `source`, `status`, `siteId`, `sort`, `dir`, `page`, `size`; history: `action`, `user`, `from`, `to`, `tag` |

Unknown and deleted ids are ignored with the notice "Some tags in this link no longer exist." A merged id resolves to its survivor (`resolveUrlTagIds`).

## Data version 3

Schema version 3 keeps tags, event links and history only. Data stored by older versions is migrated on load: asset links, risk reviews, bulk actions and tag scopes are dropped, Device detected tags become User created and Pending tags become Active. Prototype tools then shows "Data migrated to version 3".

## Permissions

`useCan(permission)` decides what a component shows. Permissions: `events.view` (every role), `events.tag` (`TAG_CFG.tagEventRoles`, Admin and Operator), `tagmanagement.view` and `tagmanagement.edit` (`TAG_CFG.tagManagementRoles`, Admin and Operator).
