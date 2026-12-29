import { useMemo, useState } from 'react';
import { ChevronRight, LocateFixed, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAssets } from '@/contexts/AssetsContext';
import { useEvents } from '@/contexts/EventsContext';
import { LineMap, type MapLine, type MapPoint } from '@/features/assets/LineMap';
import { readImageryToken } from '@/features/assets/palette';
import { cn } from '@/lib/utils';
import { fieldCan } from '../access';
import { AREA_LEVEL_LABEL } from '../config';
import { useAiInsights, useFieldSiteId, useMyPosition, useSent, useSiteRollers } from '../hooks';
import { DirectionsLink, TASK_ACTION } from '../parts';
import { FIELD_PATHS } from '../paths';
import { forecastStreet, placeName, streetPlace } from '../place';
import { dueText, groupPlaces, type MapItem, type MapLayer } from '../rules';
import { useTaskLists } from '../useTaskLists';

const NO_LINES: MapLine[] = [];
/** Keeps the pins clear of the location button and the map credit. */
const ROOM = { top: 80, right: 60, bottom: 60, left: 60 };
/** The most important layer first: it names a place that holds several things. */
const LAYERS: ReadonlyArray<{ id: MapLayer; label: string; letter: string; token: string; dot: string }> = [
  { id: 'tasks', label: 'Tasks', letter: 'T', token: '--primary', dot: 'bg-primary' },
  { id: 'areas', label: 'Risk areas', letter: '!', token: '--severity-high', dot: 'bg-severity-high' },
  { id: 'reports', label: 'My reports', letter: 'E', token: '--status-info', dot: 'bg-status-info' },
  { id: 'rollers', label: 'Rollers', letter: 'R', token: '--status-online', dot: 'bg-status-online' },
  { id: 'devices', label: 'Devices', letter: 'D', token: '--status-stale', dot: 'bg-status-stale' },
];
const LAYER = Object.fromEntries(LAYERS.map((layer) => [layer.id, layer])) as Record<MapLayer, (typeof LAYERS)[number]>;
const CONNECTIVITY: Record<string, string> = { online: 'Online', offline: 'Offline', stale: 'Stale' };

/** Everything the work map can show: the work of the team, what this person sent, and what stands on site. */
function useMapItems(): MapItem[] {
  const { lists, today, stateOf } = useTaskLists();
  const areas = useAiInsights();
  const sent = useSent();
  const rollers = useSiteRollers();
  const siteId = useFieldSiteId();
  const { events } = useEvents();
  const { richDevices } = useAssets();
  return useMemo(() => {
    const placeOf = new Map(events.filter((event) => event.location).map((event) => [event.id, event.location!]));
    return [
      ...[...lists.today, ...lists.upcoming].flatMap((task) => (task.place ? [{ id: task.id, layer: 'tasks' as const, ...task.place, title: TASK_ACTION[task.type], detail: `${task.code} · ${stateOf(task.id) ? 'With Operator' : dueText(task, today).text}`, to: FIELD_PATHS.task(task.id) }] : [])),
      ...areas.flatMap((area) => {
        const forecast = forecastStreet(area.street);
        const place = forecast && streetPlace(forecast.street);
        return place ? [{ id: `area:${area.street}`, layer: 'areas' as const, lat: place.lat, lng: place.lng, title: area.street, detail: AREA_LEVEL_LABEL[area.kind], to: FIELD_PATHS.area(area.street) }] : [];
      }),
      ...sent.flatMap((item) => {
        const place = item.kind === 'event' ? placeOf.get(item.id) : undefined;
        return place ? [{ id: item.id, layer: 'reports' as const, lat: place.lat, lng: place.lng, title: item.title, detail: `${item.id} · ${item.status}`, to: FIELD_PATHS.event(item.id) }] : [];
      }),
      ...rollers.map((roller) => ({ id: `roller:${roller.key}`, layer: 'rollers' as const, lat: roller.lat, lng: roller.lng, title: `Roller ${roller.code}`, detail: placeName(roller) ?? roller.cableCode, to: roller.cableId ? FIELD_PATHS.span(roller.cableId) : null })),
      ...(fieldCan('devices.view')
        ? richDevices
            .filter((device) => device.siteId === siteId && device.location)
            .map((device) => ({ id: `device:${device.identifier}`, layer: 'devices' as const, lat: device.location!.lat, lng: device.location!.lng, title: device.identifier, detail: fieldCan('devices.health') ? (CONNECTIVITY[device.connectivityState] ?? 'No status yet') : 'Device', to: null }))
        : []),
    ];
  }, [lists, stateOf, areas, sent, rollers, siteId, events, richDevices, today]);
}

/** The card of a chosen place: everything that stands there, and the way to it. */
function PlaceSheet({ items, onClose }: { items: MapItem[]; onClose: () => void }) {
  const place = items[0];
  return (
    <section aria-label="Chosen place" className="absolute inset-x-3 bottom-3 z-10 overflow-hidden rounded-xl border border-border bg-card shadow-xs md:left-4 md:right-auto md:w-96">
      <div className="flex items-center gap-2 border-b border-border pl-4 pr-1">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{placeName(place) ?? 'Place on the map'}</p>
        <button type="button" onClick={onClose} aria-label="Close" className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
          <X className="size-4" />
        </button>
      </div>
      <ul className="max-h-48 divide-y divide-border overflow-y-auto">
        {items.map((item) => {
          const body = (
            <>
              <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', LAYER[item.layer].dot)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>
              </span>
              {item.to && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
            </>
          );
          const row = 'flex min-h-14 items-center gap-3 px-4 py-2';
          return <li key={item.id}>{item.to ? <Link to={item.to} className={cn(row, 'hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary')}>{body}</Link> : <div className={row}>{body}</div>}</li>;
        })}
      </ul>
      <div className="border-t border-border p-3">
        <DirectionsLink place={place} className="w-full" />
      </div>
    </section>
  );
}

/**
 * The work map: where the team has to be, which areas to check, what this person reported, and the
 * rollers and devices on site. It is not the Overview: no other team's work, no risk score, no video.
 */
export default function FieldMap() {
  const all = useMapItems();
  const [hidden, setHidden] = useState<ReadonlySet<MapLayer>>(() => new Set<MapLayer>(['devices']));
  const [chosenId, setChosenId] = useState<string | null>(null);
  const { state, position, locate, site } = useMyPosition(false);
  const places = useMemo(() => groupPlaces(all.filter((item) => !hidden.has(item.layer))), [all, hidden]);
  const chosen = places.find((place) => place.items.some((item) => item.id === chosenId)) ?? null;

  const points = useMemo<MapPoint[]>(
    () =>
      places.map((place) => {
        const layer = LAYER[place.items[0].layer];
        return { id: place.id, lat: place.lat, lng: place.lng, colour: readImageryToken(layer.token), radius: 15, label: place.items.length > 1 ? String(place.items.length) : layer.letter, name: place.items.map((item) => `${item.title}, ${item.detail}`).join('. ') };
      }),
    [places],
  );
  const mine = readImageryToken('--status-info');
  const marker = useMemo(() => (position ? { ...position, colour: mine } : null), [position, mine]);
  const toggle = (id: MapLayer) =>
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const focus = position ? { ...position, zoom: 16 } : !points.length && site?.lat != null && site.lng != null ? { lat: site.lat, lng: site.lng, zoom: 14 } : null;
  const trouble = state === 'outside' ? 'Your phone is not at this site.' : state === 'denied' ? 'Location is turned off for this app.' : state === 'unavailable' ? 'Your location could not be found.' : null;

  return (
    <>
      <div role="group" aria-label="Show on the map" className="flex shrink-0 gap-2 overflow-x-auto border-b border-border bg-card px-3 py-2 [scrollbar-width:none]">
        {LAYERS.map((layer) => {
          const count = all.filter((item) => item.layer === layer.id).length;
          const on = !hidden.has(layer.id);
          return (
            <button
              key={layer.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(layer.id)}
              className={cn(
                'inline-flex h-11 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                on ? 'border-ring bg-segment-active text-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              <span aria-hidden="true" className={cn('size-2.5 rounded-full', on ? layer.dot : 'border border-border-strong')} />
              {layer.label}
              <span className="font-mono text-xs tabular-nums text-muted-foreground">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="relative min-h-0 flex-1">
        <LineMap
          label="Work map"
          lines={NO_LINES}
          fitKey={`${LAYERS.filter((layer) => !hidden.has(layer.id)).map((layer) => layer.id).join()}:${position ? `${position.lat}:${position.lng}` : ''}`}
          focus={focus}
          marker={marker}
          points={points}
          fitPadding={ROOM}
          selectedPointId={chosen?.id ?? null}
          onSelectPoint={setChosenId}
          className="h-full rounded-none border-0"
        />
        <Button type="button" variant="outline" onClick={locate} disabled={state === 'locating'} aria-label="Show my location" className="absolute left-3 top-3 z-10 h-11 gap-1.5 bg-card px-3 text-sm">
          <LocateFixed className="size-4" strokeWidth={1.5} />
          {state === 'locating' ? 'Finding...' : 'My location'}
        </Button>
        {trouble && (
          <p role="status" className="absolute left-3 top-16 z-10 rounded-lg border border-status-warning-border bg-card px-3 py-2 text-xs text-status-warning">
            {trouble}
          </p>
        )}
        {chosen && <PlaceSheet items={chosen.items} onClose={() => setChosenId(null)} />}
      </div>
    </>
  );
}
