# Threat pages (TFV 357): prototype handoff

Prototype routes: `/threats/animal`, `/threats/construction`, `/threats/theft`, each with the tabs
`/analytics`, `/configuration`, `/assets`, `/devices`, `/protections`, `/events`, `/cases`.

## Decisions taken in the prototype

| Topic | Decision |
| --- | --- |
| Threat items | Three: Animal and rodent, Construction, Theft and vandalism (AC 1 corrected from four). |
| Sidebar | Overview, then THREATS, then PLATFORM (Assets and cables, Live view, Risk and preventive work), then SYSTEM (Reports, Administration). |
| Standalone menus | Event inbox, Cases and Devices left the sidebar. `/events` and `/cases` stay as consolidated views, linked from Overview ("All events", "All cases"). |
| Tabs | All seven, in the FR 3 order. Analytics opens first. |
| Events and Cases tabs | The same Event inbox and case queue screens, filtered by the threat kept on each record (FR 9). A row opens the normal detail page. |
| Configuration | Read only. Rules are decided in a separate story. Edit says why it is disabled: no `threats.configure`, or rules not defined yet. The save rule, audit entry and per threat isolation exist as pure logic and are checked (AC 4 to AC 7). |
| Assets | Shared inventory. A threat lists the assets in the sites where its devices are installed, with that rule stated on the tab. |
| Protections | Rollers under Animal and rodent, keeping their link to the cable. Other threats show an empty state. |
| Overview | One card per threat the role may see, with not acknowledged, high risk and open case counts. |

## Data model

* `Device.threatId`: required, exactly one. New devices choose it at registration (the form opens
  with it filled in from a threat page). It cannot change after registration.
* `Event.threatId`: copied from the device at ingest and kept on the event record.
* `Case.threatId`: copied from the source event.
* Records created before this change have no threat; their migration is out of scope.

## Permissions (by threat and by function)

Functions: `events.view`, `events.manage`, `cases.view`, `cases.manage`, `devices.view`,
`devices.manage`, `protections.view`, `protections.manage`, `analytics.view`, `threats.configure`.

| Role | Grants in the prototype |
| --- | --- |
| Admin | Every function on every threat |
| Operator | View and manage events and cases on every threat |
| Viewer, System | View on every threat |
| Field | Animal and rodent: manage cases and protections. Theft and vandalism: view events only. No Construction. |

A threat with no grant is hidden from the sidebar and Overview. A direct link to the threat page,
an event or a case of that threat shows Access denied. A tab without its function shows a lock and
a reason. The backend must repeat the same checks on every read and save.

## Open questions

1. Detection groups per threat: Animal (Animal), Construction (Machinery, Vehicle), Theft and
   vandalism (Person, Vehicle). Foreign object and Vegetation have no threat yet.
2. Should Vehicle belong to both Construction and Theft and vandalism?
3. Do the asset rule (assets in the sites of the threat's devices) and the site scope match how
   operations think about relevant assets?
4. Rules and parameters per threat, for the Configuration story.

## Checks

Prototype tools, "Run threat checks": T1 to T12 follow AC 1 to AC 12, and T13 covers the Field
permission example. The same checks run in `src/test/threats_invariants.test.ts`.
