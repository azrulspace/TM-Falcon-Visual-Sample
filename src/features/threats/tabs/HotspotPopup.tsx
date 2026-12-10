import { useNavigate } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { MapPopupShell } from '@/components/overview/popups/MapPopupShell';
import { RelativeTime } from '@/components/common/RelativeTime';
import { Button } from '@/components/ui/button';
import type { FalconEvent } from '@/data/events';
import type { PointAnchor } from '@/features/assets/LineMap';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { EMPTY_VALUE } from '@/lib/utils';
import { behaviourSummary, type Hotspot } from '../animalAnalysis';
import { threatPath } from '../rules';
import type { ThreatId } from '../types';

const WIDTH = 376;
const GAP = 10;

/** Popup of one hotspot on the Hotspots map, built on the Overview map popup frame. */
export function HotspotPopup({
  spot,
  cable,
  events,
  anchor,
  threatId,
  canRequest,
  onClose,
}: {
  spot: Hotspot;
  cable: { code: string; distanceM: number } | null;
  events: FalconEvent[];
  anchor: PointAnchor;
  threatId: ThreatId;
  canRequest: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const own = events.filter((event) => spot.eventIds.includes(event.id));
  const summary = behaviourSummary(own);
  const above = anchor.y > anchor.height / 2;
  const left = Math.min(Math.max(anchor.x - WIDTH / 2, 8), Math.max(8, anchor.width - WIDTH - 8));
  const room = above ? anchor.y - anchor.radius - GAP - 8 : anchor.height - anchor.y - anchor.radius - GAP - 8;
  const style = above ? { left, bottom: anchor.height - anchor.y + anchor.radius + GAP } : { left, top: anchor.y + anchor.radius + GAP };
  const name = `Hotspot ${spot.id.slice(1)}`;
  const counts = [
    { label: 'Events', value: spot.total },
    { label: 'High risk', value: spot.highRisk },
    { label: 'Cable contact', value: spot.touched },
  ];
  const rows = [
    { label: 'Camera', value: <span className="font-mono">{spot.device ?? EMPTY_VALUE}</span> },
    {
      label: 'Closest cable span',
      value: cable ? (
        <span>
          <span className="font-mono">{cable.code}</span>
          <span className="text-muted-foreground"> · {Math.round(cable.distanceM)} m away</span>
        </span>
      ) : (
        EMPTY_VALUE
      ),
    },
    { label: 'Largest group', value: summary.largestGroup ? `${summary.largestGroup} animals` : EMPTY_VALUE },
    {
      label: 'Last seen',
      value: (
        <span title={formatAbsoluteMYT(spot.lastSeen)}>
          <RelativeTime date={spot.lastSeen} showTooltip={false} />
        </span>
      ),
    },
    { label: 'Coordinates', value: <span className="font-mono">{spot.lat.toFixed(5)}, {spot.lng.toFixed(5)}</span> },
  ];
  const behaviours = summary.behaviours.filter((row) => row.count > 0);

  return (
    <MapPopupShell
      side={above ? 'top' : 'bottom'}
      tailOffset={anchor.x - left}
      typeChip="Hotspot"
      id={name}
      maxHeight={Math.max(180, room)}
      onClose={onClose}
      style={style}
      footerActions={
        <>
          <Button variant="outline" size="sm" onClick={() => navigate(`${threatPath(threatId, 'analysis', 'events')}${spot.device ? `?q=${encodeURIComponent(spot.device)}` : ''}`)} className="h-8 gap-1 px-3 text-xs">
            View events
            <ChevronRight className="size-3.5" />
          </Button>
          {canRequest && cable && (
            <Button size="sm" onClick={() => navigate(`${threatPath(threatId, 'preventive', 'requests')}?new=1&cable=${encodeURIComponent(cable.code)}`)} className="h-8 gap-1.5 px-3 text-xs font-semibold">
              <Plus className="size-3.5" />
              Request rollers
            </Button>
          )}
        </>
      }
    >
      <dl className="grid grid-cols-3 overflow-hidden rounded-lg border border-border">
        {counts.map((item, index) => (
          <div key={item.label} className={`flex flex-col gap-0.5 px-3 py-2 ${index ? 'border-l border-border' : ''}`}>
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="text-sm font-bold tabular-nums text-foreground">{item.value}</dd>
          </div>
        ))}
      </dl>
      <dl className="flex flex-col gap-2">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-3">
            <dt className="shrink-0 text-muted-foreground">{row.label}</dt>
            <dd className="min-w-0 text-right text-foreground">{row.value}</dd>
          </div>
        ))}
      </dl>
      {behaviours.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-border pt-3">
          <span className="font-semibold text-foreground">What the animals did</span>
          <ul className="flex flex-wrap gap-1.5">
            {behaviours.map((row) => (
              <li key={row.label} className="rounded-[6px] border border-border bg-muted px-2 py-0.5 text-muted-foreground">
                {row.label} <span className="font-mono tabular-nums text-foreground">{row.count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </MapPopupShell>
  );
}
