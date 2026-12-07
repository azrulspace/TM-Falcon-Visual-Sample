import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ChevronRight, Video } from 'lucide-react';
import { RelativeTime } from '@/components/common/RelativeTime';
import { DeviceConnectivityBadge } from '@/components/assets/devices/DeviceStateBadge';
import { buttonVariants } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getCapturedInstant } from '@/lib/dateTime';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import type { FalconEvent } from '@/data/events';
import type { DeviceWithRelations } from '@/types/devices';
import { THREAT_MESSAGES } from '../config';
import { threatPath } from '../rules';
import { ThreatEmptyState } from '../ThreatEmptyState';
import type { ThreatDefinition } from '../types';

/**
 * Live camera page (Analysis): one card per camera of this threat, with its latest snapshot, its
 * connectivity and links to live video and to its events. One camera per device (TFV 357 AC 8).
 */
export function LiveCameraPage({ threat, devices, events }: { threat: ThreatDefinition; devices: DeviceWithRelations[]; events: FalconEvent[] }) {
  const cameras = useMemo(() => devices.filter((device) => device.type === 'Camera' && device.lifecycle !== 'Retired'), [devices]);
  const latest = useMemo(() => {
    const map = new Map<string, FalconEvent>();
    for (const event of events) {
      if (!event.device) continue;
      const current = map.get(event.device);
      const time = (value: FalconEvent) => getCapturedInstant(value.captured)?.date.getTime() ?? 0;
      if (!current || time(event) > time(current)) map.set(event.device, event);
    }
    return map;
  }, [events]);

  if (!cameras.length) return <ThreatEmptyState title="No cameras" message={THREAT_MESSAGES.noCameras} />;
  const online = cameras.filter((camera) => camera.connectivityState === 'online').length;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        {cameras.length} {cameras.length === 1 ? 'camera watches' : 'cameras watch'} for {threat.name.toLowerCase()}. {online} online.
      </p>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {cameras.map((camera) => {
          const event = latest.get(camera.identifier);
          const isOnline = camera.connectivityState === 'online';
          return (
            <li key={camera.identifier} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
              <div className="relative aspect-video overflow-hidden bg-muted">
                {event?.snapshots[0] ? (
                  <img src={event.snapshots[0]} alt={`Latest snapshot of ${camera.identifier}`} className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                    <Camera className="size-6" strokeWidth={1.5} />
                  </div>
                )}
                <span className="absolute left-2 top-2 rounded-md bg-card p-0.5">
                  <DeviceConnectivityBadge state={camera.connectivityState} size="sm" />
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold text-foreground">{camera.identifier}</p>
                    <p className="truncate text-xs text-muted-foreground">{camera.model} · {camera.siteName ?? EMPTY_VALUE}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{camera.events30dCount} events, 30 days</span>
                </div>
                <div className="rounded-lg border border-border bg-muted px-3 py-2 text-xs">
                  {event ? (
                    <Link to={`/events/${event.uuid ?? event.id}`} className="flex items-center justify-between gap-2 hover:text-primary">
                      <span className="min-w-0">
                        <span className="block font-mono font-semibold text-foreground">{event.id}</span>
                        <span className="block truncate text-muted-foreground">{event.type}</span>
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        <RelativeTime date={event.captured} />
                      </span>
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">No events from this camera yet.</span>
                  )}
                </div>
                <div className="mt-auto flex items-center gap-2">
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <span className="inline-flex flex-1">
                          {isOnline ? (
                            <Link to={`/live/single/${encodeURIComponent(camera.identifier)}`} className={cn(buttonVariants({ size: 'sm' }), 'h-8 w-full gap-1.5 text-xs')}>
                              <Video className="size-3.5" />
                              Watch live
                            </Link>
                          ) : (
                            <span aria-disabled="true" className={cn(buttonVariants({ size: 'sm', variant: 'outline' }), 'h-8 w-full cursor-not-allowed gap-1.5 text-xs opacity-50')}>
                              <Video className="size-3.5" />
                              Watch live
                            </span>
                          )}
                        </span>
                      }
                    />
                    {!isOnline && <TooltipContent className="text-xs">This camera is {camera.connectivityState}. Live video needs an online camera.</TooltipContent>}
                  </Tooltip>
                  <Link to={`${threatPath(threat.id, 'analysis', 'events')}?device=${encodeURIComponent(camera.identifier)}`} className={cn(buttonVariants({ size: 'sm', variant: 'outline' }), 'h-8 gap-1 text-xs')}>
                    Events
                    <ChevronRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
