import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Plus } from 'lucide-react';
import { RelativeTime } from '@/components/common/RelativeTime';
import { Button } from '@/components/ui/button';
import type { FalconEvent } from '@/data/events';
import { PROTECTION_CABLE_CODE } from '@/features/assets/config';
import { cableLine } from '@/features/assets/geometry';
import { LineMap } from '@/features/assets/LineMap';
import { useAssetsSnapshot } from '@/features/assets/store';
import { useSites } from '@/features/sites/hooks';
import { useUiMode } from '@/hooks/useUiMode';
import type { UserRole } from '@/lib/permissions';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import { hotspots, nearestCable } from '../animalAnalysis';
import { THREAT_MESSAGES } from '../config';
import { canThreat, threatPath } from '../rules';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import type { ThreatDefinition } from '../types';
import { ObservedChip } from './ObservedChip';
import { HotspotPopup } from './HotspotPopup';
import { Section } from './Section';
import { ROW, TD, TH } from './table';

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * Hotspots page: events within 250 m of each other on a map and ranked in a table, each with the
 * closest cable span. A field team can ask for rollers on that span from the row.
 */
export function HotspotsTab({ threat, events, role, description }: { threat: ThreatDefinition; events: FalconEvent[]; role: UserRole; description: string }) {
  const navigate = useNavigate();
  const { isTablet } = useUiMode();
  const { cables } = useAssetsSnapshot();
  const { sites } = useSites();
  const [selected, setSelected] = useState<string | null>(null);
  // The map view moves to a hotspot when it is chosen, and stays there when its popup closes.
  const [view, setView] = useState('all');
  const spots = useMemo(() => hotspots(events), [events]);
  const spans = useMemo(
    () =>
      cables
        .filter((cable) => !cable.deleted && cable.categoryCode === PROTECTION_CABLE_CODE)
        .flatMap((cable) => {
          const site = sites.find((item) => item.id === cable.homeSiteId);
          return site ? [{ code: cable.code, points: cableLine(cable, site) }] : [];
        }),
    [cables, sites],
  );
  const rows = useMemo(() => spots.map((spot) => ({ ...spot, cable: nearestCable(spot, spans) })), [spots, spans]);
  const canRequest = canThreat(role, threat.id, 'preventive.request');
  const focus = rows.find((row) => row.id === selected) ?? null;
  const viewed = rows.find((row) => row.id === view) ?? null;
  const select = (id: string | null) => {
    setSelected(id);
    if (id) setView(id);
  };
  const lines = useMemo(() => {
    const codes = new Set(rows.map((row) => row.cable?.code));
    const colour = token('--status-info');
    return spans.filter((span) => codes.has(span.code)).map((span) => ({ id: span.code, points: span.points, colour, width: 4 }));
  }, [rows, spans]);
  const points = useMemo(() => {
    const colour = token('--severity-high');
    const max = Math.max(1, ...spots.map((spot) => spot.total));
    return spots.map((spot) => ({ id: spot.id, lat: spot.lat, lng: spot.lng, colour, radius: 8 + Math.round((spot.total / max) * 16), label: String(spot.total), name: `Hotspot ${spot.id.slice(1)}, ${spot.total} events` }));
  }, [spots]);

  if (!rows.length) return <ThreatEmptyState title="No hotspots" message={THREAT_MESSAGES.noHotspots} />;

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta={`${rows.length} ${rows.length === 1 ? 'place' : 'places'}, events within 250 m grouped together. Select a circle or a row for its details.`} actions={<ObservedChip />} />
      <LineMap
        lines={lines}
        points={points}
        fitKey={`hotspots:${view}:${points.length}`}
        focus={viewed ? { lat: viewed.lat, lng: viewed.lng, zoom: 16, offsetY: 175 } : null}
        label="Map of animal event hotspots"
        className="h-[500px]"
        selectedPointId={selected}
        onSelectPoint={select}
        renderPointPopup={(anchor) =>
          focus && <HotspotPopup spot={focus} cable={focus.cable} events={events} anchor={anchor} threatId={threat.id} canRequest={canRequest} onClose={() => select(null)} />
        }
      />
      <Section title="Ranked hotspots" icon={MapPin} meta={view !== 'all' && <button type="button" onClick={() => { setSelected(null); setView('all'); }} className="text-xs font-medium text-link hover:underline">Show all on the map</button>}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>Place</th>
                <th className={TH}>Camera</th>
                <th className={`${TH} text-right`}>Events</th>
                <th className={`${TH} text-right`}>High risk</th>
                <th className={`${TH} text-right`}>Cable contact</th>
                <th className={TH}>Closest cable span</th>
                <th className={TH}>Last seen</th>
                <th className={TH}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id} className={cn(ROW, selected === row.id && 'bg-muted')} onClick={() => select(row.id)}>
                  <td className={TD}>
                    <button type="button" aria-pressed={selected === row.id} className="flex flex-col items-start text-left">
                      <span className="font-semibold text-foreground">Hotspot {row.id.slice(1)}</span>
                      <span className="font-mono text-muted-foreground">
                        {row.lat.toFixed(5)}, {row.lng.toFixed(5)}
                      </span>
                    </button>
                  </td>
                  <td className={`${TD} font-mono text-foreground`}>{row.device ?? EMPTY_VALUE}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{row.total}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{row.highRisk}</td>
                  <td className={`${TD} text-right tabular-nums text-foreground`}>{row.touched}</td>
                  <td className={TD}>
                    {row.cable ? (
                      <span className="flex flex-col">
                        <span className="font-mono text-foreground">{row.cable.code}</span>
                        <span className="text-muted-foreground">{Math.round(row.cable.distanceM)} m away</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{EMPTY_VALUE}</span>
                    )}
                  </td>
                  <td className={`${TD} text-muted-foreground`}>
                    <RelativeTime date={row.lastSeen} showTooltip={false} />
                  </td>
                  <td className={`${TD} text-right`}>
                    {canRequest && row.cable && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(event) => {
                          event.stopPropagation();
                          navigate(`${threatPath(threat.id, 'preventive', 'requests')}?new=1&cable=${encodeURIComponent(row.cable!.code)}`);
                        }}
                        className={cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}
                      >
                        <Plus className={isTablet ? 'size-4' : 'size-3.5'} />
                        Request rollers
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
