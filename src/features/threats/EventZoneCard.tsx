import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { zoneOfPlace } from './eventZone';

/** Zone of an event on its detail page: cabinet area, street, the cables near it and why. */
export function EventZoneCard({ place }: { place: { lat: number; lng: number } | null | undefined }) {
  const zone = zoneOfPlace(place);
  const { isTablet } = useUiMode();
  const [cabinet, setCabinet] = useState(zone?.cabinets[0].code ?? '');
  if (!zone) return null;
  const control = isTablet ? 'h-11 text-sm' : 'h-9 text-xs';
  const facts = [
    { label: 'Cabinet area', value: zone.cabinets[0].code },
    { label: 'Nearest distribution point', value: `${zone.nearestPoint.code} · ${zone.nearestPoint.metres} m` },
    { label: 'Street zone', value: `${zone.street.name} · ${zone.street.metres} m` },
  ];
  return (
    <section aria-label="Zone" className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-xs shadow-xs">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">Zone</h3>
          <span className="rounded-md border border-status-info-border bg-status-info-tint px-1.5 py-0.5 font-medium text-status-info">{zone.match}</span>
        </div>
        <p className="text-muted-foreground">{zone.reason}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {facts.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 break-words text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-2">
        <p className="font-medium text-foreground">Likely on: {zone.likelyOn}</p>
        <dl className="flex flex-col gap-2 pl-2">
          {zone.fibres.map(({ label, value, likely }) => (
            <div key={label} className={cn('flex justify-between gap-4', likely ? 'font-medium text-foreground' : 'text-muted-foreground')}>
              <dt>{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {zone.notes.map((note) => <p key={note} className="text-muted-foreground">{note}</p>)}
      <div className="flex flex-wrap items-center gap-2">
        <Select items={zone.cabinets.map(({ code, metres }) => ({ value: code, label: `${code} · ${metres} m` }))} value={cabinet} onValueChange={(next) => next !== null && setCabinet(next)}>
          <SelectTrigger aria-label="Cabinet" className={cn('min-w-40 flex-1', control)}><SelectValue /></SelectTrigger>
          <SelectContent>
            {zone.cabinets.map(({ code, metres }) => <SelectItem key={code} value={code} className="text-xs">{code} · {metres} m</SelectItem>)}
          </SelectContent>
        </Select>
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex"><Button type="button" variant="outline" size="sm" disabled className={cn('px-3', control)}>Correct cabinet</Button></span>} />
          <TooltipContent className="text-xs">{cabinet === zone.cabinets[0].code ? 'Choose another cabinet first.' : 'Not available yet. Corrections need the zone service.'}</TooltipContent>
        </Tooltip>
      </div>
    </section>
  );
}
