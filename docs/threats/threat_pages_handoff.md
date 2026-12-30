# Threat pages and manual events: prototype handoff

Covers TFV 357 (threat pages, with the structure agreed with the developers in Dec 2026) and
TFV 358 (operator creates a manual event). The prototype is the visual reference; the data
contracts below are what the backend needs to provide.

## 1. Structure

| Threat | Analysis | Deterrent | Preventive |
| --- | --- | --- | --- |
| Animal and rodent | Live camera, Events, History and patterns, Behaviour, Hotspots | Roller inventory, Installation records, Protected cables, Effectiveness, Design references | Installation requests, Schedule, Inspections and maintenance, Action history |
| Theft and vandalism | Events | Deterrent methods (no installation records) | Event to workflow |
| Construction | Events | Not defined yet | Not defined yet |

Routes: `/threats/:threat/:section/:page`, for example `/threats/animal/preventive/requests`.
The old tab routes (`/analytics`, `/devices`, `/protections`, `/cases`...) redirect to the new pages.
The structure is data (`THREAT_STRUCTURE` in `src/features/threats/config.ts`), so Construction
can get its sections later without a new page. Every threat shows the same three section tabs; a
section that is not defined yet stays visible but disabled, with the hint "Not defined for this
threat yet." Threats without Preventive show "Events, last 7 days" as the fourth header cell.

Removed from the threat pages after the review: Assets (hard to separate by asset), Devices
(replaced by Live camera), Cases (replaced by Preventive workflow) and Configuration (rules not
defined). Device registration still asks for the threat, and the case module stays reachable
because TFV 358 still lets an operator create a case from a manual event.

### Animal and rodent: where each item of the agreed list lives

| Agreed item | Page | Source of the data |
| --- | --- | --- |
| Live camera monitoring | Analysis, Live camera | devices of the threat |
| Camera events and manual events | Analysis, Events | events of the threat |
| Historical incident analysis | Analysis, History and patterns | events in 7, 30 or 90 days |
| Activity patterns and peak hours | Analysis, History and patterns | captured time in MYT |
| Predictive analysis | Analysis, History and patterns | Not available yet |
| Animal behaviour analysis | Analysis, Behaviour | read from the activity text |
| Population and group size observations | Analysis, Behaviour | camera object count (`detector.counts`) |
| Cable interaction analysis | Analysis, Behaviour | read from the activity text |
| Geographical hotspots | Analysis, Hotspots | events within 250 m, with the closest cable span |
| Roller design and 3D design references | Deterrent, Design references | Not available yet (no files, no 3D viewer) |
| Roller inventory | Deterrent, Roller inventory | asset register plus recorded requests |
| Roller condition monitoring | Deterrent, Roller inventory | inspections (new records) |
| Installation records | Deterrent, Installation records | asset register plus recorded requests |
| Protected cable associations | Deterrent, Protected cables | rollers grouped by cable span |
| Roller effectiveness analysis | Deterrent, Effectiveness | crossing observations |
| Successful and unsuccessful crossing observations | Deterrent, Effectiveness | crossing observations (new records) |
| Installation requests and approval workflow | Preventive, Installation requests | requests |
| Installation scheduling | Preventive, Schedule | approved and scheduled requests |
| Site inspection requests | Preventive, Inspections and maintenance | work item of kind `inspection` |
| Roller maintenance and replacement | Preventive, Inspections and maintenance | work item of kind `maintenance` or `replacement` |
| Preventive action history | Preventive, Action history | history of requests and work items |

Links between sections: a hotspot circle opens a popup (the Overview map popup frame) with its
counts, camera, closest cable span and behaviour, and Request rollers opens a new installation
request with the span filled in. Inspect on a roller sets its status (Good or Needs maintenance)
with a required remark; a roller that needs maintenance can go on to a new installation request
for the same span (install again), with the remark as its reason. A new roller has no inspection.
Protected cables lists only the register rollers, the same ones the Passive protection layer of
Asset Maps draws, and each row opens the span on Asset Maps.

New records the backend needs:

```ts
RollerInspection { id, rollerKey, condition: 'Good'|'Needs maintenance',
  inspectedAt, note /* remark, required */, by, at }
CrossingObservation { id, rollerKey, observedAt, minutes /* how long somebody watched */,
  turnedBack, animals /* got across */, damage /* new bite marks or cuts */, sourceEventId?,
  note, photo?, by, at }
WorkflowItem adds { kind?: 'inspection'|'maintenance'|'replacement'|'other', rollerKey? }
```

The result of a roller is not stored. It is the average of its observations since the installation:
from 70% turned back is Working, from 30% Partly working, below that or with new damage at the latest
visit Not working (`IMPACT_CFG`, TM has to confirm the limits). No count from before the installation
is needed.

A fault ticket needs its full time (`2026-10-05T09:03:00+08:00`). The staging file only gives the hour,
so History shows "09:00 to 09:59" until the import has the minute.

Writing both new records needs the function `deterrent.observe` (Admin, Operator, Field).
Behaviour and cable interaction are read from the activity text in the prototype. A real service
should send them as event attributes.

## 2. Roller installation flow (Animal and rodent)

| Step | Who | Function | Data written |
| --- | --- | --- | --- |
| 1 Requested | Field team | `preventive.request` | site, cable span code, reason, optional event |
| 2 Approved (or Rejected with a reason) | Operator | `preventive.approve` | approver, time |
| 3 Scheduled | Operator | `preventive.approve` | installation date (today or later) |
| 4 Recorded | Admin | `preventive.record` | length, installed date (not in the future), note; creates the roller in the asset register |
| 5 Completed | Operator or Admin | `preventive.approve` or `preventive.record` | completer, time |

A step can only be taken from the step before it, by its role; the server must enforce both.
Every step writes a history entry (who, when, what, note).

## 3. Preventive workflow (Event to workflow)

A workflow item has a title, the source event, a team, a due date, a note and a stage (To do,
In progress, Done). It is started from the Workflow page, from an event page, or from the menu of an event row on the
threat Events page (Start workflow), and moved one stage at a time by `preventive.manage`. Overdue
items are flagged. Theft and vandalism follows the structure "Event to workflow": its page has
`eventRequired`, so an item without a source event is rejected (`workflowNeedsEvent`). When the
chosen event already has open work, the dialog says so before a second item is started. Threat
pages have no cases, so Create case is removed from their row menus, cards and bulk bar.

## 4. Manual events (TFV 358)

* One normal event row: `origin = manual`, source label Manual, no device, its own `site_id` and
  point, no AI assessment, the operator's level stored as the risk level.
* Required: site, point, at least one tag, happened at, reported at, risk level. Reported cannot be
  before happened; neither in the future. Photo JPG or PNG up to 10 MB, video MP4 up to 100 MB.
* Tags: the three fixed tags now carry the threat names (Animal and rodent, Construction, Theft and
  vandalism; ids unchanged). The first tag sets the threat page the event appears on.
* Acknowledge on create writes the acknowledgement by the creator in the same save. The history
  line reads "Set at create: High, kept at High by ..." instead of "AI: High".
* Duplicate check: events within the site grouping distance and related events window.
* Shown in the Event inbox (Source filter Camera or Manual), on the Overview map (pins) and in Needs
  attention. Create event: Event inbox header, Overview row, and the threat Events page (prefilled tag).

## 5. Data contracts the backend needs

```ts
InstallationRequest { id, threatId, siteId, cableCode, lat?, lng?, reason, sourceEventId?,
  stage: 'Requested'|'Approved'|'Scheduled'|'Recorded'|'Completed'|'Rejected',
  requestedBy, requestedAt, approvedBy?, approvedAt?, rejectReason?, scheduledFor?, scheduledBy?,
  record?: { rollerCode, protectionId?, lengthM, installedAt, note, recordedBy, recordedAt },
  completedBy?, completedAt?, history: { at, by, action, note? }[] }

WorkflowItem { id, threatId, title, sourceEventId?, stage: 'To do'|'In progress'|'Done',
  assignee, dueDate, note, createdBy, createdAt, history }

DetectionEvent (manual) { origin: 'manual', device_id: null, site_id, observed_location,
  captured_at = happened, received_at = reported, observed_note = description,
  risk_level = operator choice, created_by, created_at }
```

## 6. Permissions by threat and function

| Role | Grants |
| --- | --- |
| Admin | everything, including `preventive.record` and `deterrent.manage` |
| Operator | view, `events.manage`, `deterrent.observe`, `preventive.approve`, `preventive.manage`, cases |
| Viewer, System | view only |
| Field | Animal and rodent: view, `deterrent.observe`, `preventive.request`, `preventive.manage`, cases. Theft and vandalism: events only |

## 7. Open questions

1. Cases: removed from the threat pages, but TFV 358 AC 12 still creates a case from a manual
   event. Keep the case module for that, or replace "Create case" with "Start workflow"?
2. Should Theft and vandalism "Event to workflow" and Animal "Workflow" share one workflow model,
   as in the prototype?
3. Deterrent methods for Theft and vandalism: which records (sirens, lights, guards)?
4. Construction: which sections and pages?
5. Prediction: which model and which outputs? The slot shows "Not available yet" until then.
6. Who completes an installation (step 5): the operator, the admin, or both as now?
7. A manual event with two threat tags appears on the first tag's threat only. Should it appear on
   both?

## 8. Checks

Prototype tools: "Run threat checks" (T1 to T15), "Run manual event checks" (M1 to M16), plus the
earlier event checks. The same checks run in `src/test/threats_invariants.test.ts` and
`src/test/manual_events.test.ts`. Reference screenshots: `qa/threats/` and `qa/manual_event/`.
