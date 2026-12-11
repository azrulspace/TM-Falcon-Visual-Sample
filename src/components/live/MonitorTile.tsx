import React, { useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DeviceWithRelations } from '@/types/devices';
import type { LiveStreamState } from '@/types/live';
import type { CameraStreamFailure } from '@/contexts/LiveStreamContext';
import {
  computeUnifiedDeviceState,
  getCameraCapabilities,
  getCameraPlayability,
} from '@/lib/liveCameras';
import { isLivePreviewEnabled } from '@/preview/live/previewConfig';
import { createPreviewCanvasStream, type PreviewStreamController } from '@/preview/live/previewStreamGenerator';
import { useEvents } from '@/contexts/EventsContext';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Play,
  Pause,
  Square,
  Volume2,
  VolumeX,
  Camera as CameraIcon,
  Maximize2,
  ChevronRight,
  Loader2,
  AlertCircle,
  WifiOff,
  RotateCw,
  VideoOff,
  MapPin,
} from 'lucide-react';

export type TilePlaybackState = 'idle' | 'connecting' | 'buffering' | 'playing' | 'paused' | 'error';

export interface MonitorTileProps {
  camera: DeviceWithRelations;
  isCurrentStreaming: boolean;
  streamState: LiveStreamState;
  elapsedSeconds: number;
  isPaused: boolean;
  isMuted: boolean;
  tileFailure: CameraStreamFailure | null;
  onStartLive: (camera: DeviceWithRelations) => void;
  onStopLive: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onClearFailure: (cameraId: string) => void;
}

export const MonitorTile: React.FC<MonitorTileProps> = ({
  camera,
  isCurrentStreaming,
  streamState,
  elapsedSeconds,
  isPaused,
  isMuted,
  tileFailure,
  onStartLive,
  onStopLive,
  onTogglePause,
  onToggleMute,
  onClearFailure,
}) => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { events } = useEvents();

  const videoRef = useRef<HTMLVideoElement>(null);
  const previewCtrlRef = useRef<PreviewStreamController | null>(null);

  const capabilities = useMemo(() => getCameraCapabilities(camera), [camera]);
  const unifiedState = useMemo(
    () => computeUnifiedDeviceState(camera.lastContactAt, camera.connectivityState),
    [camera.lastContactAt, camera.connectivityState]
  );
  const playability = useMemo(
    () => getCameraPlayability(camera, capabilities),
    [camera, capabilities]
  );

  const isConnecting = isCurrentStreaming && streamState === 'connecting';
  const isReconnecting = isCurrentStreaming && streamState === 'reconnecting';
  const isPlaying = isCurrentStreaming && streamState === 'live';
  const isLive = isConnecting || isPlaying || isReconnecting;
  const isOffline = unifiedState.state === 'offline';
  const hasRuntimeError = Boolean(tileFailure) || (isCurrentStreaming && streamState === 'failed');
  const isDemoCamera = camera.identifier === 'DEV-001' && isLivePreviewEnabled();

  // Recent event for optional preview snapshot / event chip
  const recentEvent = useMemo(() => {
    return (
      events.find(
        (e) => (e.device || '').toLowerCase().trim() === camera.identifier.toLowerCase().trim()
      ) || null
    );
  }, [events, camera.identifier]);

  const previewSnapshotUrl = useMemo(() => {
    const fromRecent = recentEvent?.snapshots?.find(Boolean);
    if (fromRecent) return fromRecent;
    const fromDevice = camera.deviceEvents?.find((e) => e.snapshots?.some(Boolean))?.snapshots?.[0];
    if (fromDevice) return fromDevice;
    return camera.identifier === 'DEV-001' ? '/monkey-fiber.jpg' : null;
  }, [recentEvent, camera.deviceEvents, camera.identifier]);

  // Attach and clean up media ONLY when this single camera tile is actively live
  useEffect(() => {
    const videoEl = videoRef.current;

    if (!isPlaying) {
      if (previewCtrlRef.current) {
        previewCtrlRef.current.destroy();
        previewCtrlRef.current = null;
      }
      if (videoEl) {
        videoEl.pause();
        videoEl.srcObject = null;
        videoEl.removeAttribute('src');
      }
      return;
    }

    const shouldUsePreview =
      isLivePreviewEnabled() ||
      (camera.identifier === 'DEV-001' &&
        (typeof import.meta !== 'undefined' && import.meta.env ? !import.meta.env.PROD : true));

    if (shouldUsePreview) {
      if (!previewCtrlRef.current) {
        const ctrl = createPreviewCanvasStream({
          identifier: camera.identifier,
          name: camera.name,
          installedPoleId: camera.installedPoleId,
          siteName: camera.siteName,
          isMobileData: capabilities.isMobileData,
        });
        previewCtrlRef.current = ctrl;
        if (videoEl) {
          videoEl.srcObject = ctrl.stream;
          videoEl.play().catch(() => {});
        }
      }
    } else if (videoEl) {
      videoEl.src =
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
      videoEl.play().catch(() => {});
    }

    return () => {
      if (previewCtrlRef.current) {
        previewCtrlRef.current.destroy();
        previewCtrlRef.current = null;
      }
      if (videoEl) {
        videoEl.pause();
        videoEl.srcObject = null;
        videoEl.removeAttribute('src');
      }
    };
  }, [
    isPlaying,
    camera.identifier,
    camera.name,
    camera.installedPoleId,
    camera.siteName,
    capabilities.isMobileData,
  ]);

  // Sync mute state
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Sync pause / resume state
  useEffect(() => {
    if (previewCtrlRef.current) {
      previewCtrlRef.current.setPaused(isPaused);
    }
    if (videoRef.current && isPlaying) {
      if (isPaused) {
        videoRef.current.pause();
      } else {
        videoRef.current.play().catch(() => {});
      }
    }
  }, [isPaused, isPlaying]);

  const handleTakeSnapshot = () => {
    if (!isPlaying) return;
    try {
      if (previewCtrlRef.current) {
        const dataUrl = previewCtrlRef.current.captureSnapshot();
        const link = document.createElement('a');
        link.download = `snapshot-${camera.identifier}-${Date.now()}.png`;
        link.href = dataUrl;
        link.click();
      }
      addToast(
        'success',
        `Captured high-resolution snapshot for ${camera.identifier}.`,
        'Snapshot Captured'
      );
    } catch {
      addToast('error', 'Could not extract snapshot from stream.', 'Snapshot Failed');
    }
  };

  const handleExpand = () => {
    navigate(`/live/single/${encodeURIComponent(camera.identifier)}?from=monitor`);
  };

  const handleOpenDevice = () => {
    navigate(`/assets/inventory/devices/${encodeURIComponent(camera.identifier)}`);
  };

  const formatElapsed = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const activeErrorMessage = tileFailure?.message || (!playability.playable ? playability.reason : null);
  const canRetryRuntimeFailure =
    tileFailure?.variant !== 'camera_offline' &&
    tileFailure?.variant !== 'stream_unsupported' &&
    tileFailure?.variant !== 'no_permission' &&
    playability.playable;

  return (
    <div
      data-testid={`camera-tile-${camera.identifier}`}
      data-tile-mode={isLive ? 'live' : 'preview'}
      className={`group/tile rounded-xl bg-card border overflow-hidden select-none transition-all flex flex-col ${
        isLive
          ? 'ring-2 ring-primary border-primary'
          : 'border-border hover:border-border/80'
      }`}
    >
      {/* 1. 16:9 Media Stage (Live Video OR Static Preview / Unplayable Reason) */}
      <div className="media_surface relative aspect-video w-full bg-black overflow-hidden flex items-center justify-center">
        {/* Video element only active when this single tile is streaming */}
        <video
          ref={videoRef}
          autoPlay
          muted={isMuted}
          loop
          playsInline
          className={isPlaying ? 'absolute inset-0 w-full h-full object-cover' : 'hidden'}
        />

        {/* Top-left Mode Marker: LIVE vs Preview */}
        <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5">
          {isPlaying && !isPaused ? (
            <Badge
              variant="outline"
              className="bg-destructive text-destructive-foreground border-destructive text-xs px-2 py-0.5 gap-1.5 font-bold"
            >
              <span className="size-1.5 rounded-full bg-white animate-pulse" />
              <span>LIVE</span>
            </Badge>
          ) : isPlaying && isPaused ? (
            <Badge
              variant="outline"
              className="bg-status-warning-tint text-status-warning border-status-warning-border text-xs px-2 py-0.5 font-bold"
            >
              PAUSED
            </Badge>
          ) : isConnecting || isReconnecting ? (
            <Badge
              variant="outline"
              className="bg-primary text-primary-foreground border-primary text-xs px-2 py-0.5 gap-1.5 font-semibold"
            >
              <Loader2 className="size-3 animate-spin" />
              <span>{isReconnecting ? 'Reconnecting' : 'Connecting'}</span>
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="bg-card/95 text-muted-foreground border-border text-xs px-2 py-0.5 font-medium"
            >
              Preview
            </Badge>
          )}

          {isLive && (
            <span className="font-mono text-xs text-white bg-black/75 px-2 py-0.5 rounded border border-white/15">
              {formatElapsed(elapsedSeconds)}
            </span>
          )}
        </div>

        {/* Top-right Connectivity / Demo indicator */}
        <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
          {isDemoCamera && (
            <Badge
              variant="outline"
              className="bg-card/95 text-primary border-primary/30 text-xs px-2 py-0.5 font-medium"
            >
              Demo
            </Badge>
          )}
          <div
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-card/95 border border-border text-xs text-foreground"
            title={unifiedState.reason}
          >
            <span
              className={`size-2 rounded-full ${
                unifiedState.state === 'online'
                  ? 'bg-status-success'
                  : unifiedState.state === 'stale'
                  ? 'bg-status-warning'
                  : 'bg-destructive'
              }`}
            />
            <span className="capitalize">{unifiedState.state}</span>
          </div>
        </div>

        {/* Connecting / Reconnecting overlay */}
        {(isConnecting || isReconnecting) && (
          <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-2 z-10 text-center p-4">
            <Loader2 className="size-7 text-primary animate-spin" />
            <span className="text-xs text-white font-medium">
              {isReconnecting ? 'Edge reconnecting to camera...' : 'Connecting to camera feed...'}
            </span>
          </div>
        )}

        {/* Per-Tile Error / Unplayable Reason Surface (FR-6: isolated to this tile) */}
        {!isLive && (hasRuntimeError || !playability.playable) && (
          <div
            data-testid={`tile-reason-${camera.identifier}`}
            className="absolute inset-0 p-4 text-center z-10 flex flex-col items-center justify-center bg-muted/95"
          >
            <div className="size-10 rounded-full bg-card border border-border flex items-center justify-center mb-2">
              {isOffline || tileFailure?.variant === 'camera_offline' ? (
                <WifiOff className="size-5 text-destructive stroke-[1.5]" />
              ) : !capabilities.supportsVideo || tileFailure?.variant === 'stream_unsupported' ? (
                <VideoOff className="size-5 text-muted-foreground stroke-[1.5]" />
              ) : (
                <AlertCircle className="size-5 text-destructive stroke-[1.5]" />
              )}
            </div>
            <div className="text-xs font-semibold text-foreground">
              {isOffline || tileFailure?.variant === 'camera_offline'
                ? 'Camera offline'
                : !capabilities.supportsVideo || tileFailure?.variant === 'stream_unsupported'
                ? 'Live video unsupported'
                : 'Cannot play camera'}
            </div>
            <div className="text-xs text-muted-foreground max-w-[260px] mt-1 leading-relaxed">
              {activeErrorMessage || 'Could not initialize live video feed.'}
            </div>
            <div className="flex items-center gap-2 mt-2.5">
              {hasRuntimeError && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onClearFailure(camera.identifier)}
                  className="h-7 px-2.5 text-xs border-border bg-card text-foreground hover:bg-muted cursor-pointer"
                >
                  Dismiss
                </Button>
              )}
              {hasRuntimeError && canRetryRuntimeFailure ? (
                <Button
                  size="sm"
                  onClick={() => onStartLive(camera)}
                  className="h-7 px-2.5 text-xs gap-1 cursor-pointer"
                >
                  <RotateCw className="size-3 stroke-[1.5]" />
                  <span>Retry</span>
                </Button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenDevice}
                  className="text-xs text-primary hover:underline font-medium cursor-pointer inline-flex items-center gap-1"
                >
                  <span>View device record</span>
                  <ChevronRight className="size-3 stroke-[1.5]" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Idle Playable Preview Surface */}
        {!isLive && !hasRuntimeError && playability.playable && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-muted/40">
            {previewSnapshotUrl ? (
              <img
                src={previewSnapshotUrl}
                alt={`Preview snapshot for ${camera.name || camera.identifier}`}
                className="w-full h-full object-cover brightness-90 group-hover/tile:brightness-100 transition-all"
              />
            ) : (
              <div className="w-full h-full bg-muted/40 flex flex-col items-center justify-center text-muted-foreground">
                <CameraIcon className="size-8 text-muted-foreground/50 stroke-[1.5]" />
                <span className="text-xs text-muted-foreground mt-1">Preview ready</span>
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none" />

            <Button
              size="sm"
              onClick={() => onStartLive(camera)}
              className="size-11 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground flex items-center justify-center z-10 transition-transform hover:scale-105 active:scale-95 cursor-pointer border-0 shadow-none"
              aria-label={`Start live stream for ${camera.identifier}`}
            >
              <Play className="size-5 ml-0.5 fill-current" />
            </Button>
          </div>
        )}
      </div>

      {/* 2. Camera Identity Metadata (FR-2: camera name, device ID, and site) */}
      <div className="px-3 py-2.5 bg-card border-t border-border flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <button
            type="button"
            onClick={handleExpand}
            className="text-sm font-semibold text-foreground hover:text-primary transition-colors truncate text-left cursor-pointer"
            title={camera.name || camera.identifier}
          >
            {camera.name || camera.identifier}
          </button>
          <span className="font-mono text-xs font-medium text-muted-foreground shrink-0">
            {camera.identifier}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground min-w-0">
          <span className="inline-flex items-center gap-1 truncate" title={camera.siteName || 'Unassigned site'}>
            <MapPin className="size-3 shrink-0 stroke-[1.5]" />
            <span className="truncate">{camera.siteName || 'Unassigned site'}</span>
          </span>
          {camera.installedPoleId && (
            <span className="font-mono text-xs text-muted-foreground shrink-0">
              Pole {camera.installedPoleId}
            </span>
          )}
        </div>
      </div>

      {/* 3. Tile Controls Bar (FR-5: Start, Stop, and Expand) */}
      <div className="h-11 bg-muted/20 border-t border-border px-2.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          {isLive ? (
            <>
              <Button
                variant="destructive"
                size="sm"
                onClick={onStopLive}
                className="h-7 px-2.5 text-xs gap-1 cursor-pointer"
                aria-label={`Stop live stream for ${camera.identifier}`}
              >
                <Square className="size-3 fill-current" />
                <span>Stop</span>
              </Button>

              {isPlaying && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onTogglePause}
                    className="h-7 px-2 text-xs gap-1 border-border bg-card hover:bg-muted text-foreground cursor-pointer"
                    title={isPaused ? 'Resume live video' : 'Pause live video'}
                    aria-label={isPaused ? 'Resume live video' : 'Pause live video'}
                  >
                    {isPaused ? (
                      <Play className="size-3 fill-current" />
                    ) : (
                      <Pause className="size-3 fill-current" />
                    )}
                  </Button>

                  {capabilities.supportsAudio && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={onToggleMute}
                      className={`size-7 p-0 cursor-pointer ${
                        !isMuted ? 'text-primary font-semibold' : 'text-muted-foreground'
                      }`}
                      title={isMuted ? 'Unmute audio' : 'Mute audio'}
                      aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                    >
                      {isMuted ? (
                        <VolumeX className="size-3.5 stroke-[1.5]" />
                      ) : (
                        <Volume2 className="size-3.5 stroke-[1.5]" />
                      )}
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleTakeSnapshot}
                    className="size-7 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                    title="Capture snapshot"
                    aria-label="Capture snapshot"
                  >
                    <CameraIcon className="size-3.5 stroke-[1.5]" />
                  </Button>
                </>
              )}
            </>
          ) : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <span className={!playability.playable ? 'inline-flex cursor-not-allowed' : 'inline-flex'}>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!playability.playable}
                        onClick={() => onStartLive(camera)}
                        className="h-7 px-2.5 text-xs gap-1 border-border bg-card text-foreground hover:bg-muted cursor-pointer disabled:pointer-events-none disabled:opacity-50"
                        aria-label={`Start live stream for ${camera.identifier}`}
                      >
                        <Play className="size-3 fill-current" />
                        <span>Start</span>
                      </Button>
                    </span>
                  }
                />
                {!playability.playable && playability.reason && (
                  <TooltipContent side="top" className="text-xs">
                    {playability.reason}
                  </TooltipContent>
                )}
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleExpand}
          className="h-7 px-2.5 text-xs gap-1 border-border bg-card text-foreground hover:bg-muted cursor-pointer"
          title={`Expand ${camera.name || camera.identifier}`}
          aria-label={`Expand ${camera.identifier}`}
        >
          <Maximize2 className="size-3 stroke-[1.5]" />
          <span>Expand</span>
        </Button>
      </div>
    </div>
  );
};

// Aliased export to preserve module contract
export const MonitorCameraTile = MonitorTile;
