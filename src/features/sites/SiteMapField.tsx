import { useEffect, useState } from 'react';
import { MapPinOff } from 'lucide-react';
import { PoleMapCanvas } from '@/components/assets/PoleMapCanvas';
import { Button } from '@/components/ui/button';
import { latLngToWorldPx } from '@/lib/geo';

const ZOOM = 15;

/** Checks that map tiles can load, so the form can fall back to the number fields alone. */
function useTileAvailability(centre: { lat: number; lng: number }) {
  const [status, setStatus] = useState<'checking' | 'ready' | 'unavailable'>('checking');
  const [attempt, setAttempt] = useState(0);
  const world = latLngToWorldPx(centre.lat, centre.lng, ZOOM);
  const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${ZOOM}/${Math.floor(world.y / 256)}/${Math.floor(world.x / 256)}`;
  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.onload = () => !cancelled && setStatus('ready');
    image.onerror = () => !cancelled && setStatus('unavailable');
    image.src = url;
    return () => {
      cancelled = true;
    };
  }, [url, attempt]);
  return {
    status,
    retry: () => {
      setStatus('checking');
      setAttempt((value) => value + 1);
    },
  };
}

/**
 * Map picker for a site centre point, reusing the pole map in picker mode.
 * Clicking places the marker and dragging moves it. The number fields stay usable without the map.
 */
export function SiteMapField({
  value,
  centre,
  onPick,
  disabled = false,
  label = 'Site map',
}: {
  value: { lat: number; lng: number } | null;
  centre: { lat: number; lng: number };
  onPick: (location: { lat: number; lng: number }) => void;
  disabled?: boolean;
  /** Name of the map for assistive technology. */
  label?: string;
}) {
  const { status, retry } = useTileAvailability(centre);
  if (status === 'unavailable') {
    return (
      <div role="status" className="flex h-80 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-muted p-4 text-center">
        <MapPinOff className="size-5 text-muted-foreground" />
        <p className="text-xs text-muted-foreground">The map is not available right now. Enter the coordinates in the fields.</p>
        <Button type="button" size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={retry}>
          Retry
        </Button>
      </div>
    );
  }
  return (
    <div className={disabled ? 'overflow-hidden rounded-xl border border-border opacity-60' : 'overflow-hidden rounded-xl border border-border'} inert={disabled} aria-disabled={disabled}>
      <PoleMapCanvas
        poles={[]}
        centerPoint={centre}
        zoomLevel={ZOOM}
        pickerMode
        pickedLocation={value}
        onPickLocation={disabled ? undefined : onPick}
        showPopup={false}
        showSiteCentre={false}
        showFitControl={false}
        pickerHint={null}
        ariaLabel={label}
        heightClassName="h-80"
      />
    </div>
  );
}
