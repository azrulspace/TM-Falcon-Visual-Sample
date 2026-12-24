import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Camera, ChevronRight, Video } from "lucide-react";
import { BENTO_HEAD, BENTO_PANEL, BENTO_SHELL, IconTile } from "@/components/common/Bento";
import { RelativeTime } from "@/components/common/RelativeTime";
import { DeviceConnectivityBadge } from "@/components/assets/devices/DeviceStateBadge";
import { buttonVariants } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useUiMode } from "@/hooks/useUiMode";
import { getCapturedInstant, getServerNow } from "@/lib/dateTime";
import { cn, EMPTY_VALUE } from "@/lib/utils";
import type { FalconEvent } from "@/data/events";
import type { DeviceWithRelations } from "@/types/devices";
import { THREAT_MESSAGES } from "../config";
import { eventListPath } from "../rules";
import { ThreatPageBar } from "../ThreatPageBar";
import { ThreatEmptyState } from "../ThreatEmptyState";
import type { ThreatDefinition } from "../types";

/**
 * Live camera page (Analysis): one card per camera of this threat, with its latest snapshot, its
 * connectivity and links to live video and to its events. One camera per device (TFV 357 AC 8).
 */
export function LiveCameraPage({
  threat,
  devices,
  events,
  siteName,
  description,
}: {
  threat: ThreatDefinition;
  devices: DeviceWithRelations[];
  events: FalconEvent[];
  /** The site the cameras belong to, when the page keeps to one. */
  siteName?: string;
  description: string;
}) {
  const cameras = useMemo(
    () =>
      devices.filter(
        (device) => device.type === "Camera" && device.lifecycle !== "Retired",
      ),
    [devices],
  );
  const latest = useMemo(() => {
    const map = new Map<string, FalconEvent>();
    for (const event of events) {
      if (!event.device) continue;
      const current = map.get(event.device);
      const time = (value: FalconEvent) =>
        getCapturedInstant(value.captured)?.date.getTime() ?? 0;
      if (!current || time(event) > time(current)) map.set(event.device, event);
    }
    return map;
  }, [events]);

  // Counted from the events of the threat, so the card agrees with the Events tab.
  const recent = useMemo(() => {
    const since = getServerNow().getTime() - 30 * 86_400_000;
    const counts = new Map<string, number>();
    for (const event of events)
      if (
        event.device &&
        (getCapturedInstant(event.captured)?.date.getTime() ?? 0) >= since
      )
        counts.set(event.device, (counts.get(event.device) ?? 0) + 1);
    return counts;
  }, [events]);

  const { isTablet } = useUiMode();
  if (!cameras.length)
    return (
      <ThreatEmptyState
        title="No cameras"
        message={siteName ? THREAT_MESSAGES.noneAtSite("cameras for this threat", siteName) : THREAT_MESSAGES.noCameras}
      />
    );
  const online = cameras.filter(
    (camera) => camera.connectivityState === "online",
  ).length;
  const control = isTablet ? "h-11 px-4 text-sm" : "h-8 px-3 text-xs";
  const iconSize = isTablet ? "size-4" : "size-3.5";

  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar
        description={description}
        meta={`${cameras.length} ${cameras.length === 1 ? "camera" : "cameras"}, ${online} online.`}
      />
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {cameras.map((camera) => {
          const event = latest.get(camera.identifier);
          const isOnline = camera.connectivityState === "online";
          return (
            <li
              key={camera.identifier}
              className={BENTO_SHELL}
            >
              <div className={BENTO_HEAD}>
                <div className="flex min-w-0 items-center gap-3">
                  <IconTile
                    icon={Camera}
                    tone={isOnline ? "online" : "neutral"}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-semibold text-foreground">
                      {camera.identifier}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {camera.model} · {camera.siteName ?? EMPTY_VALUE}
                    </p>
                  </div>
                </div>
                <DeviceConnectivityBadge
                  state={camera.connectivityState}
                  size="sm"
                />
              </div>
              <div className={cn(BENTO_PANEL, "overflow-hidden")}>
                <div className="relative aspect-video overflow-hidden bg-muted">
                  {event?.snapshots[0] ? (
                    <img
                      src={event.snapshots[0]}
                      alt={`Latest snapshot of ${camera.identifier}`}
                      className="absolute inset-0 h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                      <Camera className="size-6" strokeWidth={1.5} />
                    </div>
                  )}
                  <span className="absolute bottom-2 right-2 rounded-md border border-border bg-card px-1.5 py-0.5 text-xs font-medium tabular-nums text-foreground">
                    {recent.get(camera.identifier) ?? 0} events in 30 days
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex flex-col gap-1 text-xs">
                    <span className="text-muted-foreground">Latest event</span>
                    {event ? (
                      <Link
                        to={`/events/${event.uuid ?? event.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 transition-colors hover:bg-segment-active focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
                      >
                        <span className="min-w-0">
                          <span className="block font-mono font-semibold text-link">
                            {event.id}
                          </span>
                          <span className="block truncate text-muted-foreground">
                            {event.type}
                          </span>
                        </span>
                        <span className="shrink-0 text-muted-foreground">
                          <RelativeTime date={event.captured} />
                        </span>
                      </Link>
                    ) : (
                      <span className="rounded-lg bg-muted px-3 py-2 text-muted-foreground">
                        No events from this camera yet.
                      </span>
                    )}
                  </div>
                  <div className="mt-auto flex items-center gap-2">
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <span className="inline-flex flex-1">
                            {isOnline ? (
                              <Link
                                to={`/live/single/${encodeURIComponent(camera.identifier)}`}
                                className={cn(
                                  buttonVariants({
                                    size: "sm",
                                    variant: "outline",
                                  }),
                                  control,
                                  "w-full gap-1.5 font-medium",
                                )}
                              >
                                <Video className={iconSize} />
                                Watch live
                              </Link>
                            ) : (
                              <span
                                aria-disabled="true"
                                className={cn(
                                  buttonVariants({
                                    size: "sm",
                                    variant: "outline",
                                  }),
                                  control,
                                  "w-full cursor-not-allowed gap-1.5 font-medium opacity-50",
                                )}
                              >
                                <Video className={iconSize} />
                                Watch live
                              </span>
                            )}
                          </span>
                        }
                      />
                      {!isOnline && (
                        <TooltipContent className="text-xs">
                          This camera is {camera.connectivityState}. Live video
                          needs an online camera.
                        </TooltipContent>
                      )}
                    </Tooltip>
                    <Link
                      to={`${eventListPath(threat.id)}?device=${encodeURIComponent(camera.identifier)}`}
                      className={cn(
                        buttonVariants({ size: "sm", variant: "ghost" }),
                        control,
                        "gap-1 font-medium",
                      )}
                    >
                      Events
                      <ChevronRight className={iconSize} />
                    </Link>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
