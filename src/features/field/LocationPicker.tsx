import { useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { initialPoles } from '@/data/poles';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { LineMap, type MapLine } from '@/features/assets/LineMap';
import { readImageryToken } from '@/features/assets/palette';
import { cn } from '@/lib/utils';
import { useMyPosition, type PositionState } from './hooks';
import { ChoiceRow, FieldSearch } from './parts';
import { placeName } from './place';

const NO_LINES: MapLine[] = [];
const POLE_ROWS = 5;

export interface PickedPlace {
  lat: number;
  lng: number;
  from: 'phone' | 'pin' | 'pole' | 'area';
  label?: string;
}

const PHONE_TEXT: Record<PositionState, string> = {
  off: 'Tap the map to set the place.',
  locating: 'Finding your location...',
  found: 'Tap the map to set the place.',
  outside: 'Your phone is not at this site. Tap the map, or choose a pole.',
  denied: 'Location is turned off for this app. Tap the map, or choose a pole.',
  unavailable: 'Your location could not be found. Tap the map, or choose a pole.',
};

/** Poles and distribution points of the site, for a place without GPS. */
function usePoles(siteId: string) {
  const { assets } = useAssetsSnapshot();
  return useMemo(() => {
    const poles = initialPoles.filter((pole) => pole.siteId === siteId && pole.location && !pole.deletedAt).map((pole) => ({ id: pole.identifier, kind: 'Pole', lat: pole.location!.lat, lng: pole.location!.lng }));
    const points = assets
      .filter((asset) => !asset.deleted && asset.siteId === siteId && (asset.categoryCode === 'FDP' || asset.categoryCode === 'FDC'))
      .map((asset) => ({ id: asset.code, kind: asset.categoryCode === 'FDC' ? 'Cabinet' : 'Distribution point', lat: asset.lat, lng: asset.lng }));
    return [...poles, ...points];
  }, [assets, siteId]);
}

/**
 * Where something happened: the phone finds it, and a tap on the map, a drag of the pin or a pole
 * corrects it. A position that is not at the site is not used, so no record gets a wrong place.
 */
export function LocationPicker({ siteId, value, onChange, fresh = false }: { siteId: string; value: PickedPlace | null; onChange: (place: PickedPlace) => void; /** Asks the phone again, for a place it gave in an earlier draft. */ fresh?: boolean }) {
  const { state, position, locate, site } = useMyPosition(!value || fresh);
  const poles = usePoles(siteId);
  const [choosing, setChoosing] = useState(false);
  // Whether the person asked for the phone last, so a failed try is always answered.
  const [asked, setAsked] = useState(false);
  const [search, setSearch] = useState('');
  // The view moves for the phone and a pole, never under the finger that just tapped the map.
  const [view, setView] = useState(0);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });
  useEffect(() => {
    if (!position) return;
    change.current({ ...position, from: 'phone' });
    setView((count) => count + 1);
  }, [position]);

  const matches = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (words ? poles.filter((item) => item.id.toLowerCase().includes(words)) : poles).slice(0, POLE_ROWS);
  }, [poles, search]);
  const pin = readImageryToken('--primary');
  const marker = useMemo(() => (value ? { lat: value.lat, lng: value.lng, colour: pin } : null), [value, pin]);
  const centre = value ?? site;
  const focus = centre?.lat != null && centre.lng != null ? { lat: centre.lat, lng: centre.lng, zoom: value ? 17 : 14 } : null;
  const drop = (point: { lat: number; lng: number }) => {
    setAsked(false);
    onChange({ ...point, from: 'pin' });
  };
  const name = value ? (value.label ?? placeName(value) ?? 'Pin on the map') : null;
  const noPhone = (state === 'outside' || state === 'denied' || state === 'unavailable') && (!value || asked);
  const how = noPhone ? PHONE_TEXT[state] : value?.from === 'phone' ? 'From your phone. Drag the pin to correct it.' : value ? 'Drag the pin or tap the map to correct it.' : PHONE_TEXT[state];

  return (
    <div className="space-y-2">
      <LineMap label="Location map" lines={NO_LINES} fitKey={`${view}:${Boolean(focus)}`} focus={focus} marker={marker} onPickPoint={drop} onMoveMarker={drop} className="h-52 rounded-lg" />
      <div role="status" className="flex items-start gap-2 text-sm">
        <MapPin className={cn('mt-0.5 size-4 shrink-0', value ? 'text-status-online' : 'text-muted-foreground')} strokeWidth={1.5} />
        <div className="min-w-0">
          {name && <p className="font-medium text-foreground">{name}</p>}
          <p className={cn('text-xs', noPhone ? 'text-status-warning' : 'text-muted-foreground')}>{how}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={() => { setAsked(true); locate(); }} disabled={state === 'locating'} className="h-11 gap-1.5 text-sm">
          <LocateFixed className="size-4" strokeWidth={1.5} />
          {state === 'locating' ? 'Finding...' : 'My location'}
        </Button>
        <Button type="button" variant="outline" aria-expanded={choosing} onClick={() => setChoosing((open) => !open)} className="h-11 text-sm">
          Choose a pole
        </Button>
      </div>
      {choosing && (
        <div className="space-y-2">
          <FieldSearch label="Search pole, cabinet or distribution point" placeholder="Search by code" value={search} onChange={setSearch} />
          <div role="radiogroup" aria-label="Pole" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            {matches.map((item) => (
              <ChoiceRow
                key={`${item.kind}:${item.id}`}
                active={value?.from === 'pole' && value.label === item.id}
                onChoose={() => {
                  setAsked(false);
                  onChange({ lat: item.lat, lng: item.lng, from: 'pole', label: item.id });
                  setView((count) => count + 1);
                }}
                title={<span className="font-mono">{item.id}</span>}
                detail={item.kind}
              />
            ))}
            {!matches.length && <p className="px-3 py-4 text-center text-xs text-muted-foreground">No code matches.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
