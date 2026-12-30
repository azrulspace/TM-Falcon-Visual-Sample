import { Link } from 'react-router-dom';
import { Camera, ChevronRight, Video } from 'lucide-react';
import type { ReactNode } from 'react';
import { DeviceConnectivityBadge } from '@/components/assets/devices/DeviceStateBadge';
import { BENTO_HEAD, BENTO_PANEL, BENTO_SHELL, IconTile } from '@/components/common/Bento';
import { RelativeTime } from '@/components/common/RelativeTime';
import { buttonVariants } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { FalconEvent } from '@/data/events';
import { useUiMode } from '@/hooks/useUiMode';
import { cn, EMPTY_VALUE } from '@/lib/utils';
import type { DeviceWithRelations } from '@/types/devices';
import { threatPath } from './rules';
import type { ThreatId } from './types';

/** One camera: its latest snapshot, its connection, its latest event, and the way to live video and its events. */
export function CameraCard({ camera, latest, threatId, countText, subtitle, children, className }: { camera: DeviceWithRelations; latest: FalconEvent | undefined; threatId: ThreatId; /** On the snapshot, for example "12 events in 30 days". */ countText: string; /** Replaces the model and site. */ subtitle?: ReactNode; /** Shown under the latest event. */ children?: ReactNode; className?: string }) {
  const { isTablet } = useUiMode();
  const online = camera.connectivityState === 'online';
  const control = isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs';
  const icon = isTablet ? 'size-4' : 'size-3.5';
  const live = cn(buttonVariants({ size: 'sm', variant: 'outline' }), control, 'w-full gap-1.5 font-medium');
  return (
    <div className={cn(BENTO_SHELL, className)}>
      <div className={BENTO_HEAD}>
        <div className="flex min-w-0 items-center gap-3">
          <IconTile icon={Camera} tone={online ? 'online' : 'neutral'} />
          <div className="min-w-0">
            <p className="truncate font-mono text-sm font-semibold text-foreground">{camera.identifier}</p>
            <p className="truncate text-xs text-muted-foreground">{subtitle ?? `${camera.model} · ${camera.siteName ?? EMPTY_VALUE}`}</p>
          </div>
        </div>
        <DeviceConnectivityBadge state={camera.connectivityState} size="sm" />
      </div>
      <div className={cn(BENTO_PANEL, 'overflow-hidden')}>
        <div className="relative aspect-video overflow-hidden bg-muted">
          {latest?.snapshots[0] ? (
            <img src={latest.snapshots[0]} alt={`Latest snapshot of ${camera.identifier}`} className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
              <Camera className="size-6" strokeWidth={1.5} />
            </div>
          )}
          <span className="absolute bottom-2 right-2 rounded-md border border-border bg-card px-1.5 py-0.5 text-xs font-medium tabular-nums text-foreground">{countText}</span>
        </div>
        <div className="flex flex-1 flex-col gap-3 p-4">
          <div className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Latest event</span>
            {latest ? (
              <Link to={`/events/${latest.uuid ?? latest.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 transition-colors hover:bg-segment-active focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
                <span className="min-w-0">
                  <span className="block font-mono font-semibold text-link">{latest.id}</span>
                  <span className="block truncate text-muted-foreground">{latest.type}</span>
                </span>
                <span className="shrink-0 text-muted-foreground">
                  <RelativeTime date={latest.captured} />
                </span>
              </Link>
            ) : (
              <span className="rounded-lg bg-muted px-3 py-2 text-muted-foreground">No events from this camera yet.</span>
            )}
          </div>
          {children}
          <div className="mt-auto flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger
                render={
                  <span className="inline-flex flex-1">
                    {online ? (
                      <Link to={`/live/single/${encodeURIComponent(camera.identifier)}`} className={live}>
                        <Video className={icon} />
                        Watch live
                      </Link>
                    ) : (
                      <span aria-disabled="true" className={cn(live, 'cursor-not-allowed opacity-50')}>
                        <Video className={icon} />
                        Watch live
                      </span>
                    )}
                  </span>
                }
              />
              {!online && <TooltipContent className="text-xs">This camera is {camera.connectivityState}. Live video needs an online camera.</TooltipContent>}
            </Tooltip>
            <Link to={`${threatPath(threatId, 'analysis', 'events')}?device=${encodeURIComponent(camera.identifier)}`} className={cn(buttonVariants({ size: 'sm', variant: 'ghost' }), control, 'gap-1 font-medium')}>
              Events
              <ChevronRight className={icon} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
