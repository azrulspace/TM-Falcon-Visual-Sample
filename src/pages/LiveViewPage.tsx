import React, { useMemo, useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import { useAssets } from '@/contexts/AssetsContext';
import { useEvents } from '@/contexts/EventsContext';
import { useLiveStream } from '@/contexts/LiveStreamContext';
import {
  filterCamerasOnly,
  filterAuthorizedCameras,
  getDefaultCameraId,
  getCameraCapabilities,
  getRecentEventsForCamera,
  getPoleForCamera,
  computeUnifiedDeviceState,
} from '@/lib/liveCameras';
import {
  getLastLiveMode,
  setLastLiveMode,
  getActiveGroupId,
  setActiveGroupId,
} from '@/lib/liveGroups';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatRelativeTime } from '@/lib/dateTime';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  MoreVertical,
  MapPin,
  Radio,
  Copy,
  AlertCircle,
  Clock,
  Video,
  LayoutGrid,
  Bookmark,
  ChevronRight,
  HardDrive,
  Sparkles,
  ShieldAlert,
  VideoOff,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { CameraSwitcherCombobox } from '@/components/live/CameraSwitcherCombobox';
import { CameraStrip } from '@/components/live/CameraStrip';
import { LivePlayer } from '@/components/live/LivePlayer';
import { LiveControlBar } from '@/components/live/LiveControlBar';
import { LiveSideColumn } from '@/components/live/LiveSideColumn';
import { MonitorWall } from '@/components/live/MonitorWall';
import { AddToGroupDialog } from '@/components/live/AddToGroupDialog';
import { GroupManageDialog } from '@/components/live/GroupManageDialog';
import { StillWatchingDialog } from '@/components/live/StillWatchingDialog';
import type { PoleRecord } from '@/types/assets';
import { isLivePreviewEnabled } from '@/preview/live/previewConfig';
import { getPreviewCameras } from '@/preview/live/previewFixtures';
import { PreviewLabSheet } from '@/preview/live/PreviewLabSheet';

export const LiveViewRedirect: React.FC = () => {
  const { richDevices, poles } = useAssets();
  const { permissions } = useLiveStream();
  const navigate = useNavigate();

  useEffect(() => {
    const rawCameras = isLivePreviewEnabled()
      ? getPreviewCameras(richDevices, poles)
      : filterCamerasOnly(richDevices);
    const cameras = filterAuthorizedCameras(rawCameras, permissions);
    const lastMode = getLastLiveMode();

    if (cameras.length > 0) {
      if (lastMode === 'monitor') {
        const activeGroupId = getActiveGroupId();
        navigate(`/live/monitor/${encodeURIComponent(activeGroupId)}`, { replace: true });
      } else {
        const storedId = localStorage.getItem('falcon_last_live_camera');
        const defaultId = getDefaultCameraId(cameras, storedId);
        navigate(`/live/single/${encodeURIComponent(defaultId)}`, { replace: true });
      }
    } else if (!permissions.canWatchLive) {
      const activeGroupId = getActiveGroupId();
      navigate(`/live/monitor/${encodeURIComponent(activeGroupId)}`, { replace: true });
    }
  }, [richDevices, poles, permissions, navigate]);

  return (
    <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">
      <div className="flex items-center gap-2">
        <Video className="size-5 animate-pulse text-primary" />
        <span className="text-sm">Resolving live stream mode...</span>
      </div>
    </div>
  );
};

interface LiveViewPageProps {
  mode?: 'single' | 'monitor';
}

export const LiveViewPage: React.FC<LiveViewPageProps> = ({ mode: explicitMode }) => {
  const { deviceId, groupId } = useParams<{ deviceId?: string; groupId?: string }>();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { richDevices, poles } = useAssets();
  const { events } = useEvents();

  const [addToGroupOpen, setAddToGroupOpen] = useState(false);
  const [groupManageOpen, setGroupManageOpen] = useState(false);

  const {
    activeStreamingDeviceId,
    streamState,
    permissions,
    startStream,
    isStillWatchingPromptOpen,
    inactivityRemainingSeconds,
    confirmStillWatching,
  } = useLiveStream();

  // Infer effective mode from prop or URL
  const effectiveMode: 'single' | 'monitor' = useMemo(() => {
    if (explicitMode) return explicitMode;
    if (location.pathname.startsWith('/live/monitor')) return 'monitor';
    return 'single';
  }, [explicitMode, location.pathname]);

  const [previewTick, setPreviewTick] = useState(0);

  useEffect(() => {
    const handlePreviewChange = () => setPreviewTick((t) => t + 1);
    window.addEventListener('falcon-preview-state-changed', handlePreviewChange);
    return () => window.removeEventListener('falcon-preview-state-changed', handlePreviewChange);
  }, []);

  // All valid cameras filtered strictly to what this user is authorised to view (FR-7)
  const cameras = useMemo(() => {
    const rawCameras = isLivePreviewEnabled()
      ? getPreviewCameras(richDevices, poles)
      : filterCamerasOnly(richDevices);
    return filterAuthorizedCameras(rawCameras, permissions);
  }, [richDevices, poles, permissions, previewTick]);

  // Handle legacy route redirect: /live/:deviceId -> /live/single/:deviceId or /live/monitor
  useEffect(() => {
    if (location.pathname.startsWith('/live/') && !location.pathname.startsWith('/live/single') && !location.pathname.startsWith('/live/monitor')) {
      const segment = location.pathname.replace('/live/', '').trim();
      if (segment.toLowerCase() === 'monitor') {
        navigate(`/live/monitor/${encodeURIComponent(getActiveGroupId())}`, { replace: true });
      } else if (segment) {
        navigate(`/live/single/${encodeURIComponent(segment)}`, { replace: true });
      }
    }
  }, [location.pathname, navigate]);

  // Current selected camera record for Single mode
  const currentCamera = useMemo(() => {
    if (effectiveMode !== 'single') return null;
    if (!deviceId) return null;
    const decoded = decodeURIComponent(deviceId).toLowerCase().trim();
    return (
      cameras.find(
        (c) =>
          c.identifier.toLowerCase().trim() === decoded ||
          c.name.toLowerCase().trim() === decoded ||
          (c.vendorDeviceId && c.vendorDeviceId.toLowerCase().trim() === decoded)
      ) || null
    );
  }, [effectiveMode, deviceId, cameras]);

  // Capabilities
  const capabilities = useMemo(() => getCameraCapabilities(currentCamera), [currentCamera]);

  // Related pole and recent events
  const installedPole = useMemo(() => {
    const found = getPoleForCamera(poles, currentCamera?.installedPoleId);
    if (found) return found;
    if (currentCamera?.installedPoleId) {
      return {
        identifier: currentCamera.installedPoleId,
        name: `Pole ${currentCamera.installedPoleId}`,
        siteName: currentCamera.siteName || 'Teluk Panglima Garang',
        location: currentCamera.location || { lat: 2.90958, lng: 101.47013 },
        lifecycle: 'Active',
      } as unknown as PoleRecord;
    }
    return null;
  }, [poles, currentCamera]);

  const recentEvents = useMemo(() => {
    if (!currentCamera) return [];
    const fromEvents = getRecentEventsForCamera(events, currentCamera.identifier, 5);
    if (fromEvents.length > 0) return fromEvents;
    return currentCamera.deviceEvents || [];
  }, [events, currentCamera]);

  const lastEventTimeByCameraId = useMemo(() => {
    const map = new Map<string, string>();
    events.forEach((e) => {
      if (e.device) {
        const id = e.device.toLowerCase().trim();
        if (!map.has(id)) {
          map.set(id, formatRelativeTime(e.captured));
        }
      }
    });
    return map;
  }, [events]);

  const unifiedState = useMemo(() => {
    return computeUnifiedDeviceState(currentCamera?.lastContactAt, currentCamera?.connectivityState);
  }, [currentCamera?.lastContactAt, currentCamera?.connectivityState]);

  // In Single mode: If deviceId in URL is invalid or missing, redirect to default camera
  useEffect(() => {
    if (effectiveMode !== 'single' || cameras.length === 0) return;
    if (!currentCamera && deviceId) {
      const storedId = localStorage.getItem('falcon_last_live_camera');
      const fallbackId = getDefaultCameraId(cameras, storedId);
      navigate(`/live/single/${encodeURIComponent(fallbackId)}`, { replace: true });
    } else if (currentCamera) {
      localStorage.setItem('falcon_last_live_camera', currentCamera.identifier);
      setLastLiveMode('single');
    }
  }, [effectiveMode, cameras, currentCamera, deviceId, navigate]);

  // In Monitor mode: remember last mode
  useEffect(() => {
    if (effectiveMode === 'monitor') {
      setLastLiveMode('monitor');
      if (groupId) {
        setActiveGroupId(groupId);
      }
    }
  }, [effectiveMode, groupId]);

  // Handle deep link autostart intent: ?autostart=1
  useEffect(() => {
    const autostart = searchParams.get('autostart');
    if (autostart === '1' && currentCamera) {
      if (activeStreamingDeviceId !== currentCamera.identifier || streamState === 'idle') {
        startStream(currentCamera.identifier, currentCamera.name, true);
      }
    }
  }, [searchParams, currentCamera, activeStreamingDeviceId, streamState, startStream]);

  // Mode switcher handler preserving single active live stream across views
  const handleSwitchMode = (targetMode: 'single' | 'monitor') => {
    if (targetMode === effectiveMode) return;

    setLastLiveMode(targetMode);
    if (targetMode === 'monitor') {
      const activeGid = getActiveGroupId();
      navigate(`/live/monitor/${encodeURIComponent(activeGid)}`);
    } else {
      const targetCamId =
        activeStreamingDeviceId ||
        localStorage.getItem('falcon_last_live_camera') ||
        currentCamera?.identifier ||
        cameras[0]?.identifier ||
        'DEV-001';
      navigate(`/live/single/${encodeURIComponent(targetCamId)}`);
    }
  };

  // Copy link action
  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    addToast('info', `Copied direct link for ${currentCamera?.identifier || 'camera'} to clipboard.`, 'Link Copied');
  };

  if (cameras.length === 0) {
    return (
      <div className="flex flex-col gap-5 w-full max-w-[1720px] mx-auto pb-10">
        <div className="rounded-xl border border-border bg-card p-10 flex flex-col items-center justify-center text-center min-h-[360px]">
          <div className="size-12 rounded-full bg-muted border border-border flex items-center justify-center mb-3 text-muted-foreground">
            {permissions.canWatchLive ? (
              <VideoOff className="size-6 stroke-[1.5]" />
            ) : (
              <ShieldAlert className="size-6 text-destructive stroke-[1.5]" />
            )}
          </div>
          <h1 className="text-sm font-semibold text-foreground">
            {permissions.canWatchLive ? 'No cameras available to view' : 'Access restricted'}
          </h1>
          <p className="text-xs text-muted-foreground max-w-md mt-1">
            {permissions.canWatchLive
              ? 'There are no cameras assigned that your account is permitted to view.'
              : permissions.watchDisabledReason || 'You do not have permission to view live cameras.'}
          </p>
        </div>

        {isLivePreviewEnabled() && <PreviewLabSheet />}
      </div>
    );
  }

  if (effectiveMode === 'single' && !currentCamera) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <Video className="size-5 animate-pulse text-primary" />
          <span className="text-sm">Loading camera telemetry...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 w-full max-w-[1720px] mx-auto pb-10">
      {/* 4.2 Frame Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        {/* Left: Device identity heading, status badge, preview indicator, and secondary metadata */}
        <div className="flex flex-col gap-1.5 min-w-0">
          {effectiveMode === 'single' && currentCamera ? (
            <>
              <div className="flex items-center flex-wrap gap-2.5">
                <h1 className="font-mono text-2xl font-bold tracking-tight text-foreground">
                  {currentCamera.identifier}
                </h1>

                {/* StatusBadge inline */}
                {unifiedState.state === 'online' ? (
                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 text-xs px-2.5 py-0.5 gap-1.5 font-medium" title={unifiedState.reason}>
                    <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Online
                  </Badge>
                ) : unifiedState.state === 'stale' ? (
                  <Badge variant="outline" className="bg-amber-500/10 text-amber-500 border-amber-500/20 text-xs px-2.5 py-0.5 gap-1.5 font-medium" title={unifiedState.reason}>
                    <Clock className="size-3 stroke-[1.5]" />
                    Stale
                  </Badge>
                ) : (
                  <Badge variant="outline" className="bg-rose-500/10 text-rose-500 border-rose-500/20 text-xs px-2.5 py-0.5 gap-1.5 font-medium" title={unifiedState.reason}>
                    <AlertCircle className="size-3 stroke-[1.5]" />
                    Offline
                  </Badge>
                )}

                {/* Demo mode / preview indicator */}
                {isLivePreviewEnabled() ? (
                  <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs px-2 py-0.5 gap-1 font-medium select-none">
                    <Sparkles className="size-3 stroke-[1.5]" />
                    <span>Demo mode</span>
                  </Badge>
                ) : (
                  <Badge variant="outline" className="bg-muted/50 text-muted-foreground border-border text-xs px-2 py-0.5 font-normal">
                    Preview data
                  </Badge>
                )}
              </div>

              {/* Secondary line: model • site • pole link with ChevronRight */}
              <div className="text-xs text-muted-foreground flex items-center gap-2 pl-0.5 truncate">
                <span className="font-medium text-foreground">{currentCamera.model || 'Field Camera'}</span>
                <span className="text-border">•</span>
                <span>{currentCamera.siteName || 'Teluk Panglima Garang'}</span>
                {installedPole && (
                  <>
                    <span className="text-border">•</span>
                    <Link
                      to={`/assets/poles/${encodeURIComponent(installedPole.identifier)}`}
                      className="hover:text-primary transition-colors hover:underline inline-flex items-center gap-1 font-medium"
                    >
                      <MapPin className="size-3 stroke-[1.5]" />
                      <span>Pole {installedPole.identifier}</span>
                      <ChevronRight className="size-3 stroke-[1.5] opacity-70" />
                    </Link>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  Monitor Wall
                </h1>
                {isLivePreviewEnabled() ? (
                  <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs px-2 py-0.5 gap-1 font-medium select-none">
                    <Sparkles className="size-3 stroke-[1.5]" />
                    <span>Demo mode</span>
                  </Badge>
                ) : (
                  <Badge variant="outline" className="bg-muted/50 text-muted-foreground border-border text-xs px-2 py-0.5 font-normal">
                    Preview data
                  </Badge>
                )}
              </div>
              <div className="text-xs text-muted-foreground">
                Browse camera previews and watch one live stream at a time
              </div>
            </>
          )}
        </div>

        {/* Right: Consolidated Control Toolbar (Camera Switcher + Mode Switcher + Overflow Menu) */}
        <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
          {/* Camera switcher combobox (36px outlined) */}
          {effectiveMode === 'single' && currentCamera && (
            <CameraSwitcherCombobox
              currentCamera={currentCamera}
              cameras={cameras}
              onSelectCamera={(cam) => navigate(`/live/single/${encodeURIComponent(cam.identifier)}`)}
            />
          )}

          {/* Segmented Control for Mode: Single | Monitor */}
          <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg border border-border h-9">
            <button
              type="button"
              onClick={() => handleSwitchMode('single')}
              className={`h-7 flex items-center gap-1.5 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                effectiveMode === 'single'
                  ? 'bg-segment-active text-foreground shadow-xs border border-border'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Video className="size-3.5 stroke-[1.5]" />
              <span>Single</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('monitor')}
              className={`h-7 flex items-center gap-1.5 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                effectiveMode === 'monitor'
                  ? 'bg-segment-active text-foreground shadow-xs border border-border'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LayoutGrid className="size-3.5 stroke-[1.5]" />
              <span>Monitor</span>
            </button>
          </div>

          {/* Overflow Menu (Single Mode) */}
          {effectiveMode === 'single' && currentCamera && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" size="sm" className="size-9 p-0 cursor-pointer border-border bg-card hover:bg-muted text-foreground rounded-lg shadow-xs" aria-label="Camera actions overflow menu">
                    <MoreVertical className="size-4 stroke-[1.5]" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="w-52 text-xs">
                <DropdownMenuItem onClick={() => navigate(`/assets/inventory/devices/${encodeURIComponent(currentCamera.identifier)}`)}>
                  <HardDrive className="size-3.5 mr-2 text-muted-foreground" />
                  Open device record
                </DropdownMenuItem>
                {installedPole && (
                  <DropdownMenuItem onClick={() => navigate(`/overview?pole=${encodeURIComponent(installedPole.identifier)}`)}>
                    <MapPin className="size-3.5 mr-2 text-muted-foreground" />
                    Open pole on map
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => navigate(`/events?device=${encodeURIComponent(currentCamera.identifier)}`)}>
                  <Radio className="size-3.5 mr-2 text-muted-foreground" />
                  Open events
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setAddToGroupOpen(true)}>
                  <Bookmark className="size-3.5 mr-2 text-primary" />
                  <span>Add to group</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleCopyLink}>
                  <Copy className="size-3.5 mr-2 text-muted-foreground" />
                  Copy link
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* Main Content: Single Mode vs Monitor Mode */}
      {effectiveMode === 'single' && currentCamera && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Main Column (~8 cols) */}
          <div className="xl:col-span-8 flex flex-col gap-4 min-w-0">
            {/* Unified Player Card (Video Frame + 1px Divider + 56px Control Bar) */}
            <div className="rounded-xl border border-border bg-card shadow-none overflow-hidden flex flex-col">
              <LivePlayer
                camera={currentCamera}
                capabilities={capabilities}
                installedPole={installedPole}
              />
              <div className="border-t border-border">
                <LiveControlBar
                  camera={currentCamera}
                  capabilities={capabilities}
                />
              </div>
            </div>

            {/* Horizontal Camera Strip */}
            <CameraStrip
              cameras={cameras}
              selectedCameraId={currentCamera.identifier}
              onSelectCamera={(cam) => navigate(`/live/single/${encodeURIComponent(cam.identifier)}`)}
              lastEventTimeByCameraId={lastEventTimeByCameraId}
              activeStreamingDeviceId={activeStreamingDeviceId}
            />
          </div>

          {/* Side Column (~4 cols) */}
          <div className="xl:col-span-4 flex flex-col gap-5 min-w-0 xl:sticky xl:top-6 self-start">
            <LiveSideColumn
              camera={currentCamera}
              installedPole={installedPole}
              recentEvents={recentEvents}
              totalEventsCount={events.filter((e) => (e.device || '').toLowerCase() === currentCamera.identifier.toLowerCase()).length}
            />
          </div>
        </div>
      )}

      {effectiveMode === 'monitor' && (
        <MonitorWall
          currentGroupId={groupId || getActiveGroupId()}
          allCameras={cameras}
          onSelectGroup={(gid) => navigate(`/live/monitor/${encodeURIComponent(gid)}`)}
        />
      )}

      {/* Add to Group Dialog (Single Mode) */}
      {currentCamera && (
        <AddToGroupDialog
          open={addToGroupOpen}
          onOpenChange={setAddToGroupOpen}
          camera={currentCamera}
          onOpenNewGroup={() => setGroupManageOpen(true)}
        />
      )}

      {/* Group Create/Edit Dialog */}
      <GroupManageDialog
        open={groupManageOpen}
        onOpenChange={setGroupManageOpen}
        allCameras={cameras}
        onSaved={(group) => {
          navigate(`/live/monitor/${encodeURIComponent(group.id)}`);
        }}
      />

      {/* Inactivity Safety Prompt */}
      <StillWatchingDialog
        open={isStillWatchingPromptOpen}
        remainingSeconds={inactivityRemainingSeconds}
        onConfirm={confirmStillWatching}
      />

      {/* Reviewer Preview Lab Sheet */}
      {isLivePreviewEnabled() && <PreviewLabSheet />}
    </div>
  );
};
export default LiveViewPage;

