# Overview: threats first

> Replaced on 29 December 2026: the owner asked for the earlier Overview (legend, icon toolbar, time bar) back. The live event data stays. Kept for reference.

28 Dec 2026. Status: approved and built on `feature/overview-threat-layers`.

## 1. Intent

The Overview is the command center: it shows what is happening across all three threats, what is most urgent and
where, and gets the operator there in one click. The threat pages are for working through one threat. This is a
prototype for the best UI and UX, so it may go further than the Falcon platform.

**Goals**
- Within a few seconds, without a click, an operator can say which threat has the most waiting and what is most urgent.
- Events are their own layers, one per threat, and do not depend on devices.
- The map and the list always show the same events.

**Not in this work**
- The threat pages, the event page and the field app.
- Cases on the map (Falcon has that layer, this prototype does not).
- The site picker, which does not change the Overview today.
- New colours, fonts or libraries.

**It fails if** the network still hides the events, a count differs from the list it opens, or the page needs an explanation.

## 2. What is wrong today

| Finding | Effect |
| --- | --- |
| Events are drawn as part of the Devices layer | Turning Devices off removes every event |
| Only the staging snapshot is loaded | 0 of 27 construction and 4 of 231 theft events that wait are shown |
| The map reads the snapshot, not the event store | An event acknowledged on its own page stays on the map |
| 2,539 distribution points are on from the start | Event markers are lost among them |
| Every event marker is "!" | The threat is not visible |
| One marker can stand for 483 events | It looks the same as a marker for one |
| 12 toolbar icons without names | Layers, weather and settings look alike |
| The list is newest first | Low priority events hide the two high risk ones |

## 3. Approaches

| Approach | Trade-off | Decision |
| --- | --- | --- |
| A. Follow Falcon: an Events button in the toolbar, threats inside it | Smallest change, but the threats are hidden in a menu | Rejected |
| **B. Threats first: threats at the top, urgent list open** | Bigger change, and the list takes map space, so it folds | **Chosen** (28 Dec 2026) |
| C. One threat at a time, as tabs | Cleanest map, but never shows everything, and repeats the threat pages | Rejected |

## 4. The page

```
[Animal and rodent 487] [Construction 27] [Theft and vandalism 231]   2 devices offline   [+ Create event]
+---------------------------------------------------+---------------------------+
|                                                   | Needs attention         > |
|      (paw 483)              (barrier)             | Events 745   Devices 2    |
|                 (shield 12)            [camera]   |  High    paw    ...       |
|                                                   |  High    shield ...       |
|                                                   |  Medium  barrier ...      |
| [Layers]                                          | View all events           |
+---------------------------------------------------+---------------------------+
 Active now | History                                                       Live
```

Numbers are the prototype's data on 28 Dec 2026.

### Threat buttons
- One per threat the role may see, with its icon, name and number of waiting events (not acknowledged).
- A button turns that threat's events on or off, on the map and in the list. All start on.
- The count stays visible when the threat is off, so nothing waiting is forgotten.
- All off: the list says "All threats are off" and offers "Show all".
- The choice is kept in the address, so a view can be shared and survives a reload.
- In History, the counts are the events captured in the picked dates.

### Event markers
- Icon = threat. Colour = highest priority in the marker (high, medium, low), as today. Number = events, when more than one.
- Nearby events of the same threat join into one marker when zoomed out and separate when zoomed in. Different threats never join.
- A click on a marker with a number lists exactly those events in Needs attention, with "All events" as the way back.
  The map does not move. A marker without a number opens its event.
- An unrated event is grey and sorted last.

### Devices
- Cameras get a camera icon on a neutral marker with a status dot, so an offline camera does not look like a high priority event.
- A camera beside its own events sits next to the event marker, not under it.

### Needs attention
- Open from the start on desktop, folded on tablet. It folds to one button with its count.
- Sorted by priority, then newest. Each row shows the threat icon, what happened, where and how long ago.
- Shows the first 30. The tab shows the true total instead of "30+".
- "View all events" opens the event inbox. The Devices tab stays.

### Layers
One button named **Layers** replaces the 12 icons. Its panel has named switches, and the legend is the icon beside each one:

| Group | Switches | On at the start |
| --- | --- | --- |
| Events | Animal and rodent, Construction, Theft and vandalism (the same switches as the buttons at the top) | All |
| Devices | Cameras, Signal range, Camera activity | Cameras |
| Network | RT, FDC, FDP, rollers, and the four cable types | RT, FDC, rollers |
| Map information | Weather forecast, warnings, tree cover, floods, buildings, traffic (one at a time) | None |
| Map style | Street, Satellite | Satellite, or the last choice |

### Also moves
- **Create event** becomes a named button at the top, no longer a red "+".
- Asset, cable and device totals move into the Assets & devices panel, and its "8142" badge goes.
- Field activity stays where it is.

## 5. Situations to design and check

| Situation | What the operator sees |
| --- | --- |
| Nothing waiting | "Nothing is waiting", counts at 0, map with cameras and cabinets |
| One threat floods (500 or more) | One joined marker and a large count; high priority events of other threats stay on top of the list |
| All threats busy | About 260 separate places join into a readable number of markers |
| Several threats at one place | One marker per threat, side by side |
| A link to an event whose threat is off | That threat turns on, with a short notice |
| Role with one threat | One button |
| Event without a place | In the list with "No location", not on the map |
| Map cannot load | The buttons and the list still work |
| History without dates | "Pick dates to see the events of that time" |

## 6. How it is built

- Events come from `EventsContext`, so the Overview follows every acknowledgement and includes all three threats. The
  snapshot stays the source of the devices.
- A new pure module holds the rules: events by threat and time, counts, list order, and joining markers for a zoom level.
- `overviewMarkers.ts` gives an event marker its threat and count, and events get their own layer.
- `MapLayersToolbar` becomes the Layers panel, `NetworkSummaryRow` the threat buttons, `NeedsAttentionPanel` reads the shared list.
- `ThreatIcon`, `PriorityBadge`, `Checkbox`, `Popover` and `Sheet` are reused. No new primitive.
- `OverviewGisMap` is shared with Hotspots, which must look the same afterwards.

**For the platform team:** Falcon has one Events layer, and its map data has no threat. It needs a threat on each map
event, and a waiting count per threat.

## 7. Checks

- Tests for the rules: counts match the list, order, joining never mixes threats or loses an event, roles, History, switches.
- `overview_staging_parity.test.ts` holds today's behaviour ("30+", newest first, events with the cameras). Those
  expectations change on purpose, each one named in the commit. The device and network totals must still pass unchanged.
- Every situation in section 5 in the browser, at 390, 820 and 1440, dark and light, and Hotspots before and after.
- `npm test`, lint, type check and production build.

## 8. Decisions made while writing, open to correction

1. Camera activity and Signal range start off, because the event markers now show where activity is.
2. All cable types start off with the distribution points. Without the points, the lines have nothing to connect.
3. A threat button is a simple on and off switch. There is no "only this threat" shortcut, since there are only three.

## 9. Decided while building

1. The map opens on all waiting events and leaves room for the open list.
2. A camera popup lists its waiting events from the live store, the most urgent first, and links to them. Events and
   cameras are separate switches, but each camera event keeps its camera.
3. A camera event stands at the camera that raised it, only a manual report has a place of its own (approved 28 Dec
   2026). The sample events were spread over the site and now stand at their camera (`CAMERA_PLACES`).
   Hotspots does not change: only Animal and rodent has that page, and its events already stood at their camera.
4. A click on a number first zoomed in or opened one event, so "3" could show one. It now lists all of them.
5. Cameras DEV-003 and DEV-005, which raise the construction events, are on the map with the three of staging.
6. After the design critique (28 Dec 2026):
   - The bar under the map is gone. "Waiting | History" stands beside Layers. "Live" and the clock said nothing an
     operator acts on; a notice shows only when there is no connection or live data is paused.
   - Cameras stand at their true place, always. Events stack above them, rollers under them. Before, marks moved
     sideways, up to 116 px from their pole.
   - Priority colours are the severity tokens everywhere: High orange, Medium amber, Low blue, Not rated slate. Red is
     left for offline. The number is dark on the bright colours (7.1:1 or better, white was 1.9 to 2.8:1). High and
     Medium are the closest pair, so a High marker is also larger. On satellite imagery the bright set is used in both
     themes, because the ink colours of the light theme are too alike for a colour blind operator.
   - The same alert of one camera is one row with a number, and the list sorts by most urgent or newest.
   - Acknowledge is the one main action of the popup. The popup stays on the event and shows its new status, so the
     operator sees that it was saved (opening the next event by itself was tried and dropped). Escape closes only the
     dialog, and what was typed is kept.
   - History has no inbox link: the inbox cannot filter by dates, so the list holds every event itself.
7. After a review of the layout (28 Dec 2026), which replaces "Waiting | History" of point 6:
   - Top row: what the page shows. a toggle button per threat, and Past events. A hidden threat gets a crossed-out eye,
     grey text and a dashed border, and a tooltip says what a click does. (Checkboxes were tried first; three blue
     boxes were the brightest thing in the row and competed with Create event.) PagerDuty opens on unresolved incidents and keeps status and time filters together; Grafana has
     its time picker at the top of the page.
   - Past dates add a strip with "Back to now", so old events are never read as the current situation.
   - Threats left the Layers panel, which repeated them. Layers holds only the map: devices, network, keys,
     information and style.
   - Create event is the main button, blue as on the other pages. While past dates are on it is outlined, because
     "Back to now" is the main step then.
   - Devices and Network close in the Layers panel and then say how many layers are on.
   - The bar says "Cameras: 2 offline, 1 stale", the two states of the map, not "3 cameras not online".
