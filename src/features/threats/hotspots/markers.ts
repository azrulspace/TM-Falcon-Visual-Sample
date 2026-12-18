/** The event markers of the Hotspots map: one per camera, with its latest event, and one per manual event. Pure. */
import type { FalconEvent } from '../../../data/events.ts';
import type { MarkerTone, OverviewMarker } from '../../../data/overviewMarkers.ts';

export function hotspotMarkers(events: readonly FalconEvent[]): OverviewMarker[] {
  const groups = new Map<string, FalconEvent[]>();
  for (const event of events) {
    if (!event.location) continue;
    const key = event.origin === 'manual' ? event.id : (event.device ?? event.id);
    if (groups.has(key)) groups.get(key)!.push(event);
    else groups.set(key, [event]);
  }
  const weight = { high: 2, medium: 1 } as Partial<Record<MarkerTone, number>>;
  const markers = [...groups].map(([key, own]): OverviewMarker => {
    const latest = own.reduce((a, b) => (b.captured > a.captured ? b : a));
    return {
      id: key,
      tone: latest.priority.toLowerCase() as MarkerTone,
      glyph: '!',
      layer: 'devices',
      lat: latest.location!.lat,
      lng: latest.location!.lng,
      title: latest.id,
      subtitle: latest.origin === 'manual' ? latest.type : `${key} · ${own.length} ${own.length === 1 ? 'event' : 'events'}`,
      target: { route: latest.id },
      memberIds: own.map((event) => event.id),
    };
  });
  // The last marker draws on top, so a serious event is never hidden under a lesser one.
  return markers.sort((a, b) => (weight[a.tone] ?? 0) - (weight[b.tone] ?? 0));
}
