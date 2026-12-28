# Field Team mode: design alignment handoff and API gaps

Source: FALCON Design Alignment meeting, 18 Dec 2026 (whiteboard and staging walkthrough). This page
maps each requirement of that meeting to the prototype, and lists what the developer team needs from
the staging API before the prototype can move off the browser stores. Everything below runs on
browser stores in development and the demo build; production uses read only adapters whose writes
answer "Not available yet".

The structure of the field app (role access, routes, flow and decisions) is in `field_team_architecture.md`.

## Requirements and where they are built

| Id | Requirement (meeting) | Prototype |
| --- | --- | --- |
| R1 | Field Team uses a mobile PWA | `/field` inside `FieldShell`, `public/manifest.webmanifest`, `public/sw.js` |
| R2 | Field command centre: create event, request roller, inspection | Report: `/field/create/event`. Under "Something else to send?": `/field/create/roller`, `/field/create/inspection`. Inspection result: `/field/tasks/:taskId/inspect` |
| R3 | AI shows high risk zones that become an event | Jobs, "Look here when you pass" and a line on the card of a place (all areas are on the work map), page `/field/areas/:street`, button "Report what you found" fills in the place |
| R4 | AI shows priority sites with a direct roller request | The same areas. The role may request a roller near an event only, so the request starts from the event just reported and keeps the street |
| R5 | Admin stays on the web with the Command Centre overview first | Admin lands on `/overview`, Field activity panel on the map |
| R6 | Request passive protection, approved and scheduled by Operator or Admin | Requests page with Source and Requested by, Approve with date and field team, Reject with reason |
| R7 | Schedule with Record installation | Schedule list (with field team) and calendar view on web, the job list by place on the field app, installation recorded on both |
| R8 | Effectiveness: record whether animals still cross | Observation on web and field, success rate in total and per cable span |
| R9 | Forecast and Top 10 streets as the base of priority sites | AI risk areas read the Animal and rodent forecast streets |
| Extra | Switch user to Field Team (only Admin mode existed) | Account menu "View the system as", banner and "Back to Admin", Field Profile screen |

Module table of the analysis document, also done in this round:

* Field Profile screen with the way back to Admin, the offline queue and the theme.
* Sent on the field app: everything this person sent and how far it got (this device, Falcon, Operator). It replaced the site summary, which could not be opened.
* Admin inspection checklist template (Roller inventory, "Inspection checklist"), used by every field inspection.
* Admin view of field inspection results: column "Field checklist" on the roller record.
* Admin sources of the AI risk areas (Overview, Field activity, "Sources"): forecast always on, event density and open requests optional.

## API gaps for the developer team

| Need | Used by | Staging today |
| --- | --- | --- |
| Session user with role, team, site and a "can switch role" flag | Role switcher, banner, Field shell | Not available |
| Teams of a site (Field Team Alpha, Beta in the prototype) | Approve dialog, tasks, schedule | Not available |
| `source`, `street`, `cableId`, `assignedTeam` and `history[]` on installation requests | Requests page, tracker, tasks | Requests have none of these fields |
| Field report events (source "Field report") with a photo, a video or both (required), GPS, pin or chosen pole, threat tag | Create event, inbox label | Manual events only |
| Inspection checklist template (read and write, Admin only) | Checklist dialog, Field inspection | Not available, items are a proposal |
| Field inspection record: items with OK or Issue and photo, created event ids | Field inspection, roller record | Not available |
| Date and field team on an inspection request | Web inspection dialog, field Tasks | Not available |
| Observation from the field with optional event | Record an observation, Effectiveness | Observation needs an event |
| Risk area endpoint: street, level, reason facts and place. The chance only for roles with "View risk assessments" | Jobs, risk area page, work map, Field activity | Forecast Top 10 streets only |
| Event count per cabinet area and open requests per street | Sources of the AI risk areas | Computed in the browser from loaded events |
| Roller stock per team and per warehouse | Field Profile "Team roller stock", Roller inventory | Not available, the screen says so |
| Upload for photos (before, after, inspection) | Record installation, inspection | Photos are kept as data URLs in the browser |
| Idempotent writes for the offline queue (client id per write) | Offline queue | Not available |

## Open questions from the meeting

* Who may switch to Field Team: all Admins or an impersonate permission. The prototype allows Admin only.
* Whether Operator gets its own shell. The prototype keeps the Admin shell without Administration.
* The inspection checklist items, to confirm with the TM field team.
* The weights of the sources of the AI risk areas. Until agreed, the optional sources add facts to the reason and do not change the order.
* The target date mentioned at the end of the meeting (around Christmas), to confirm with Firdaus.
* EVT 1156 and EVT 1159 from the staging walkthrough are not in the repository snapshot (it stops at EVT 1147).
