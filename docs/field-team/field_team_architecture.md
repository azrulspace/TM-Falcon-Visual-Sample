# Field Team: needs, architecture and flow

21 Dec 2026, structure and screens revised 28 Dec 2026. Based on the Field Team role in sysadmin (12 of 34 permissions), the admin dashboard and the
field app in this repository. The list of permissions lives in code: `src/features/field/access.ts`.

## 1. What TM Falcon needs (client view)

The admin dashboard answers "what is happening on the network". A field person asks something else:
"where do I go, what do I do there, and did my report arrive". They stand at a pole, in the sun, with one
hand on a phone, often with a weak signal.

| # | Need | Today in the admin dashboard | What the field person must be able to do |
| --- | --- | --- | --- |
| C1 | Work is carried out on time | Schedule, Requests | See only the work given to their team, the late work first, with the way there |
| C2 | Every visit is proven | Record installation, inspections | Record the result on site, with photos |
| C3 | What people see on site reaches the control room | Event inbox | Report an event with a photo or a video, always with evidence |
| C4 | Protection is asked for where animals are active | Protection requests | Ask for a roller near an event |
| C5 | Rollers stay in good condition | Rollers and cables | Ask for an inspection, set its date, record the result |
| C6 | We learn whether a roller works | Effectiveness | Record whether animals still cross |
| C7 | The forecast is used, not only shown | Predictive | Know which streets to check first |
| C8 | Nobody calls to ask "what happened to my request" | Requests | Follow everything they sent |
| C9 | Decisions stay with Operator and Admin | Approve, acknowledge, dismiss | Not see those buttons at all |

## 2. Role access from sysadmin, and what it becomes

| Group | Permission | Field | In the field app |
| --- | --- | --- | --- |
| Event inbox (2 of 5) | View events and supporting evidence | Yes | Event page, read only |
| | Acknowledge an event after reviewing it | No | "An Operator reviews it" instead of a button |
| | Dismiss an acknowledged event | No | Not shown |
| | Add and remove tags on an event | No | Not shown. The threat type is chosen once, on create |
| | Create an event for an incident that people reported | Yes | New, Report a problem |
| Risk (0 of 1) | View risk assessments | No | No AI score and no chance. A risk area shows its name, its level and a plain reason |
| Assets (1 of 5) | View assets and their sites | Yes | Cabinets, poles and cables on the map and in the location field |
| | Edit, deleted, history, import | No | Not shown |
| Passive protection (6 of 7) | Request passive protection near an event | Yes | New, A roller. It always starts from an event |
| | Approve, return or reject protection requests | No | "With Operator" |
| | Record the installation of an approved request | Yes | Install rollers, two photos and two numbers |
| | Request an inspection | Yes | New, An inspection |
| | Schedule, return or reject inspection requests | Yes | Jobs, Set date |
| | Record the result of a scheduled inspection | Yes | Inspect roller |
| | Add observations | Yes | New, Did a roller work? |
| Devices (2 of 7) | View devices, view health and connectivity | Yes | Devices layer on the map, online or offline |
| | History, edit, place, deleted, live video | No | Not shown |
| Asset and Device Maps (1 of 1) | View the asset and device map | Yes | Jobs as a map, and Rollers and more |
| Sites (0 of 3), Administration (0 of 5) | All | No | Not shown |

Rule: a control the role cannot use is left out, not greyed out. On a phone a disabled button only costs space.

## 3. Does Field Team need the Overview page?

**Not the Overview. Yes to a map.** The Overview is a control room: all events, all sites, risk and live video.
Most of it needs permissions this role does not have. The role does have "View the asset and device map",
and the first question on site is "where", so the field app has its own **work map**:

* the tasks of the team, the risk areas to check, the events this person reported, rollers and devices;
* the position of the phone, and Directions to any point;
* no other team's tasks, no risk score, no live video.

The first page is Jobs, because the team needs to know what there is to do. It is a list or a map of the same jobs.
The full work map (rollers, devices, reports, risk areas) is one tap further, "Rollers and more".

## 4. Structure and routes

The team decides where to go first: a place that is close, or a job that is late. The app never gives an order. Three
places, always under the thumb.

| Place | Route | Answers |
| --- | --- | --- |
| Jobs | `/field` (`?show=done` is Done) | What is there to do, where, and how far is it? |
| New | `/field/create` | I saw something, or I need something |
| Sent | `/field/activity` | Did it arrive, and who has it now? |

| Screen | Route |
| --- | --- |
| Do the job: installation, inspection | `/field/tasks/:taskId/install`, `/field/tasks/:taskId/inspect` |
| Job details: exact spot, who asked, what was seen | `/field/tasks/:taskId` |
| Set the date of an inspection | `/field/inspections/:id` |
| Report a problem | `/field/create/event` |
| Ask for a roller | `/field/create/roller?event=EVT-…` |
| Ask for an inspection | `/field/create/inspection?roller=…` |
| Did a roller work? | `/field/create/observation?roller=…` |
| Risk area | `/field/areas/:street` |
| Work map | `/field/map` |
| Event, request | `/field/events/:id`, `/field/requests/:id` |

Old addresses (`/field/tasks`, `/field/create/work`, `/field/schedule`, `/field/requests`, `/field/requests/new`, `/field/inspect/:id`)
still open the right page.

```mermaid
flowchart TD
  Jobs[Jobs, list or map] -->|a job| Install[Install rollers, one page]
  Jobs -->|a job| Inspect[Inspect roller, one page]
  Jobs -->|Set date| Date[Inspection request]
  Jobs --> Area[Risk area]
  Date --> Jobs
  Install --> Done[Job done, nearest job from here]
  Inspect --> Done
  Install -->|Can't do this job?| Blocked[Reason, photo]
  Inspect -->|Can't do this job?| Blocked
  Blocked -->|Operator sets a new date| Jobs
  Inspect -->|an item is an Issue| Event
  Done --> Jobs
  New --> Report[Report a problem]
  New --> Roller[Ask for a roller]
  New --> ReqInsp[Ask for an inspection]
  New --> Obs[Did a roller work?]
  Area --> Report
  Report -->|Send| Event
  Event --> Roller
  Roller -->|Operator approves, sets date and team| Jobs
  ReqInsp --> Date
```

## 5. Decisions

**Jobs are grouped by place.** A place is a street and its nearest cabinet. Everything to do there is on one card, whatever its type,
so nobody drives to the same street twice. The nearest place comes first when the phone gives its position, else the most late one.
The person can change it. The position is only used to sort, and the app asks for it when the person presses the sort button.

**Installation and inspection keep their own icon, name and page.** They are different work. The filter shows one type only.

**A job is one page, in any order.** Photos, numbers and checks are all visible. The bottom says what is still missing. A photo comes from
the camera or the gallery, because people take the photo first and fill in the form later.

**A check says what good looks like**: "Cable: no bites, cuts or bare wire", then OK or Issue. An issue asks for its photo right there. The
Admin writes a check as "name: what good looks like" (`checkParts`). A check in one piece still works.

**A job that cannot be done has a way out.** The person picks why. The job stays open and shows "With Operator". The Operator sees the reason in Field
activity on the Overview and sets a new date there, which goes back to the team (`blocked.ts`).

**Nothing is lost.** Every photo, number and answer is kept the moment it is given (`drafts.ts`), one draft per job and one for a
report. Going back, a phone call or a reload brings the person back to the same step. When the device has no room left, the screen says so.

**A job that waits to be sent counts as done.** It moves to Done as "Waiting to send" and cannot be recorded twice.

**Sent has one status per item**, grouped by who has it: this device, you, the Operator, or answered. What Falcon refused has Try again and Delete.

**The field app starts in the light theme**, because it is read in the sun. A theme the person picks is kept. The console still starts dark.

**AI assist is now "AI risk areas", with one goal: go and check.** It was one card with two different buttons.
Both cards said the same thing (a street with a higher chance of damage), and the role can only request a roller
*near an event*. So the order is fixed: check the street, report what you find, and then request a roller from that
event. The street stays on the request, so the Operator still sees where it came from.

**Site summary is removed.** It could not be opened, and its numbers (not acknowledged, high risk) belong to people
who may acknowledge.

**New shows all four things a person can send.** Report a problem is first and large, and opens the camera. The other three were hidden behind a
link before, and people did not find them.

**Evidence is required: a photo, a video, or both.** Checked on the form and again when it is saved. MP4 and MOV
are accepted, because iPhones record MOV.

**Cable span is removed from Report an event.** The numbers in that list were distances from the phone to a cable, and
nobody could use them; the real cable length is not known. The place is now a pin on a small map, or a pole. Forms that
do need a cable (roller request, installation) select the nearest one, shown by code and never with a length.

**A GPS point outside the site is not used.** The form says so and asks for a pin or a pole, instead of saving a place
1,213 km away.

**Tasks are strictly those of the own team.** Work without a team stays with the Operator until it is given. An approval
and an inspection date therefore always name a team.

## 6. UX and visual rules for the field

* Phone first (360 to 430), then tablet upright (one wide column). From 1024 px (tablet on its side, laptop) the job list stays in a
  panel on the left, with the map or the work beside it. A laptop chooses or drops a file where a phone opens the camera.
* Text is 14 px or larger, headlines 24 to 32. Targets are at least 44 px, main buttons 56 px, OK and Issue 48 px.
* One main button per screen, fixed at the bottom where the thumb is. Forms and jobs hide the bottom bar, so nothing is pressed by accident.
* A form shows what is still missing next to its button.
* Short words: "Install rollers", "12 days late", "With Operator". Codes are secondary.
* Every place has Directions, which opens the maps app of the phone.
* Without a signal every write is queued and sent later, and the header says how many wait. A video is kept only while the app stays open, and the form says so.

## 7. What the backend needs

| Need | Why |
| --- | --- |
| `assignedTeam` on installation requests and inspections, required on approve and schedule | Tasks per team |
| `plannedFor` on inspections | Schedule an inspection |
| Event create that refuses a field report without a photo or a video, and accepts MP4 and MOV | Evidence rule |
| "Mine" filter on events, requests, inspections and observations | Activity |
| Risk areas for the field role: street, level and place only | Without the risk permission the chance must not be sent at all |
| Client id per write | Offline queue without duplicates |
| "Could not be done" on a task: reason, note, photo, and a new date from an Operator | A job that cannot be done |

### Left for the developer team

The prototype shows how these moments look. It does not solve them:

* Photos of drafts and of the queue are in `localStorage`, about 5 MB. Move them to IndexedDB. A full device loses a queued write when the app closes.
* The queue stops at the first write Falcon refuses, so later ones wait behind it.
* A weak signal (online, but the request fails) shows an error instead of queueing.
* The app opens without a signal only from the second visit, and map pictures are not kept.

## 8. To confirm with TM

1. The field role has no "View risk assessments". The app hides the AI chance because of that, and shows only High or Medium. If the field should see the chance, tick that permission; the app follows `access.ts`.
2. The role may schedule inspections. The app lets a field person give one to their own team only.
3. The wording of the three severity levels on Report is a proposal.
4. "What to look for" on a risk area and the ready reasons on a roller request are proposals (`AREA_CHECKS`, `REASON_IDEAS` in `config.ts`).
5. "Metres they cover" on the installation job is what the person measures at the rollers. It is not the length of the cable. If TM does not want this number either, remove the field and its rule in `validateInstallation`.
6. Construction is not offered in Report, because the role has no Construction events in this prototype. Sysadmin does not limit threats, so please confirm.
7. The whole structure is our proposal: TM has not given requirements for the field app. Jobs, New and Sent is the first thing to check with a real team.
8. The team chooses the order of the places. If an Operator plans the route, the list needs that order.
9. The five reasons of "Can't do this job?" (`BLOCKED_REASONS`) and the wording of the four checks (`FIELD_CFG.checklist`) are proposals.

## 9. Sample jobs

Staging has two open installations, both on Jalan Manggis. Development and the demo build add sample jobs (`sampleJobs.ts`): four installations on
other places and three inspections, for both teams, with dates counted from the day the data is first loaded. The inspections are all on Jalan Manggis, because every roller
of the register stands there. Production has none of them.
