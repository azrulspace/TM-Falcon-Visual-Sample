# Tags Run 3, Phase 0: exploration and plan

## Shared layer and event data

The shared layer from Runs 1 and 2 already stores event links (`EventTagLink`) and offers `listEventTags`, `addEventTag`, `removeEventTag`, `restoreEventTag`, `getTaggedEventIds`, `useEventTags` and `useTagAudit({ eventId })`. Events come from `src/data/events.ts` (258 events, ids `EVT-0001` to `EVT-0258`). No public name changes are needed.

## Event screens found

| Screen | Path | Plan |
| --- | --- | --- |
| Event detail | `src/pages/EventDetail.tsx` | Tags card after the AI risk card |
| Event inbox | `src/pages/Events.tsx`, `InboxToolbar`, `EventTableView`, `EventGalleryView` | Tags filter, URL `tags`, empty state, row chips |
| Event activity timeline | none rendered on the event page (`FalconEvent.timeline` is not displayed) | Tag history inside the Tags card, C25 reported as page section not found |
| Overview map popup | `components/overview/popups/EventPopupContent.tsx` | Chips (C18) |
| Case detail | `components/cases/detail/CaseSourceEventCard.tsx` | Source event chips (C19) |
| Pole Events tab | `components/assets/detail/PoleEventsTab.tsx` | Chips (C21) |
| Global search and command palette | `components/GlobalSearchCommand.tsx` | Tags (C15) and commands (C16) |

## Inbox count behaviour today

The four summary cells count all events and ignore filters (except a pole or device context scope). The status tab counts apply every filter except status. The Tags filter follows the same rules: tab counts include it, summary cells do not.
