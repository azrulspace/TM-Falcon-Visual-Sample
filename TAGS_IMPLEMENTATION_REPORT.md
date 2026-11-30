# Tags and asset risk implementation status

## Current integration

The application has no tag, asset-tag, risk-review or audit endpoints. The implementation uses a session-storage preview guarded by `import.meta.env.DEV && VITE_TAGS_PREVIEW === 'true'`. Start with `VITE_TAGS_PREVIEW=true npm run dev`; preview writes are local to the browser tab. The production build checks that preview fixtures and their storage key do not enter the output. No production data or endpoint is fabricated.

Reused: navigation configuration, role resolution, pole list and selection, pole history, dialogs, buttons, popovers, severity badges, toast, and MYT date formatter. New: tag model and adapter contract, preview store, tag management page, tag and risk cards, and pole tag filters and bulk dialogs. Pole detail has no Overview tab, so the cards appear in its main column.

## Contract proposed for backend discussion

- Tag definitions: list, filtering, sort, page, usage count; create, rename, merge, activate/deactivate, delete, approve/reject. Include ID, name, source, optional type, status, actor and timestamp.
- Asset assignments: list, add and remove with tag ID, assignment source, actor, timestamp, and optional detecting device/last detection timestamp.
- Risk review: retrieve and save level, reviewer, server timestamp and explicit acknowledgment. Tags must not update the review.
- Bulk: preview and apply over asset IDs and tag IDs; return an action ID and per-asset outcomes (changed, already present/absent, skipped, failed) with reasons.
- Audit: immutable definition and asset history with actor, time, action, before/after, tag ID and historical name, and optional bulk action ID and affected assets.
- Capabilities: view/manage definitions and view/edit asset tags and risk reviews. Enforce all permissions server-side; current account-label role resolution is a prototype, not authentication.

## Defaults and questions

`TAG_CONFIG` uses 80 characters for a normalized name, Low/Medium/High risk, match any, no known asset or bulk size limit, approval off, device-tag removal allowed, and deletion of used tags disallowed. Admin manages definitions; Admin and Operator edit assignments and reviews. The preview has the three supplied starting names. Device detection logic is out of scope and is simulated on two existing poles only.

Confirm the Operator management permission conflict, deletion and approval policies, match-any default, whether removed detected tags return and the lifecycle of stale detections, risk levels and risk filtering, length and limits, tag types, detection-to-tag mapping and whether detection can create tags, ML consumption format, and tablet column behavior.

## Verification and outstanding gaps

Build, lint and automated tests have been run; see the final response for the latest results. The production build checks preview exclusion. Automated tests cover normalization, permissions, tag matching, merge impact, merge deduplication, risk independence, bulk audit IDs and configured limits.

The implementation is not yet a complete acceptance of the supplied prompt. Remaining work includes a real backend adapter and server-side enforcement, comprehensive acceptance tests per AC, browser scenario validation and the requested screenshots and computed-style audit, full tablet sheet behavior, the specified searchable multiselect accessibility behavior, complete loading/error/saving states, and a dedicated bulk-history drill-down. The management page still needs some requested refinements, including row menus and debounced search; bulk result classification is per asset and reports successful preview operations only. These are not claimed as passed.
