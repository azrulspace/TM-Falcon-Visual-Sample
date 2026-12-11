import React, { useState, useEffect, useMemo, useRef } from 'react';
import type { DeviceWithRelations } from '@/types/devices';
import type { LiveCameraGroup } from '@/lib/liveGroups';
import {
  getLiveGroups,
  deleteLiveGroup,
  restoreLiveGroup,
  setActiveGroupId,
} from '@/lib/liveGroups';
import { MonitorTile } from './MonitorTile';
import { GroupManageDialog } from './GroupManageDialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Square,
  Maximize2,
  ChevronDown,
  Plus,
  Edit2,
  Trash2,
  Check,
  Video,
  Grid2X2,
  Grid3X3,
  Columns2,
  Square as SingleSquare,
  Info,
  Radio,
  WifiOff,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { useLiveStream } from '@/contexts/LiveStreamContext';
import { computeUnifiedDeviceState } from '@/lib/liveCameras';

interface MonitorWallProps {
  currentGroupId: string;
  allCameras: DeviceWithRelations[];
  onSelectGroup: (groupId: string) => void;
}

export const MonitorWall: React.FC<MonitorWallProps> = ({
  currentGroupId,
  allCameras,
  onSelectGroup,
}) => {
  const { addToast } = useToast();
  const wallContainerRef = useRef<HTMLDivElement>(null);

  const {
    activeStreamingDeviceId,
    streamState,
    streamStats,
    isPaused,
    isMuted,
    perCameraFailures,
    clearCameraFailure,
    startStream,
    stopStream,
    togglePlayPause,
    toggleMute,
  } = useLiveStream();

  const [groups, setGroups] = useState<LiveCameraGroup[]>([]);
  const [layout, setLayout] = useState<'1' | '2' | '4' | '6'>('4');
  const [cameraFilter, setCameraFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [groupManageOpen, setGroupManageOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<LiveCameraGroup | null>(null);
  const [groupDropdownOpen, setGroupDropdownOpen] = useState(false);

  // Load groups and layout on mount (groups filtered dynamically to authorised cameras below)
  useEffect(() => {
    const loaded = getLiveGroups(allCameras);
    setGroups(loaded);

    const storedLayout = localStorage.getItem('falcon_live_wall_layout') as
      | '1'
      | '2'
      | '4'
      | '6'
      | null;
    if (storedLayout && ['1', '2', '4', '6'].includes(storedLayout)) {
      setLayout(storedLayout);
    }
  }, [allCameras]);

  // Current active group
  const activeGroup = useMemo(() => {
    return groups.find((g) => g.id.toLowerCase() === currentGroupId.toLowerCase()) || groups[0] || null;
  }, [groups, currentGroupId]);

  // Sync active group to localStorage
  useEffect(() => {
    if (activeGroup) {
      setActiveGroupId(activeGroup.id);
    }
  }, [activeGroup]);

  // Only cameras present in `allCameras` (already authorised for user) resolve into tiles (FR-7)
  const groupCameras = useMemo(() => {
    if (!activeGroup) return [];
    return activeGroup.cameraIds
      .map((id) => allCameras.find((c) => c.identifier.toLowerCase() === id.toLowerCase()))
      .filter((c): c is DeviceWithRelations => Boolean(c));
  }, [activeGroup, allCameras]);

  // Online / offline breakdown for current group
  const onlineCameras = useMemo(() => {
    return groupCameras.filter((c) => {
      const state = computeUnifiedDeviceState(c.lastContactAt, c.connectivityState).state;
      return state === 'online';
    });
  }, [groupCameras]);

  const offlineCameras = useMemo(() => {
    return groupCameras.filter((c) => {
      const state = computeUnifiedDeviceState(c.lastContactAt, c.connectivityState).state;
      return state !== 'online';
    });
  }, [groupCameras]);

  // Filtered cameras based on operator selection
  const filteredCameras = useMemo(() => {
    if (cameraFilter === 'online') return onlineCameras;
    if (cameraFilter === 'offline') return offlineCameras;
    return groupCameras;
  }, [cameraFilter, onlineCameras, offlineCameras, groupCameras]);

  // Max visible preview tiles according to layout
  const layoutLimit = parseInt(layout, 10);
  const visibleCameras = useMemo(() => {
    return filteredCameras.slice(0, layoutLimit);
  }, [filteredCameras, layoutLimit]);

  const hasMobileDataCamera = useMemo(() => {
    return visibleCameras.some((c) => {
      const model = (c.model || '').toLowerCase();
      const name = (c.name || '').toLowerCase();
      return model.includes('4g') || model.includes('lte') || name.includes('4g') || name.includes('lte');
    });
  }, [visibleCameras]);

  const hasActiveSingleStream = Boolean(
    activeStreamingDeviceId &&
      (streamState === 'live' || streamState === 'connecting' || streamState === 'reconnecting')
  );

  const handleLayoutChange = (newLayout: '1' | '2' | '4' | '6') => {
    setLayout(newLayout);
    localStorage.setItem('falcon_live_wall_layout', newLayout);
  };

  const handleStartLive = (camera: DeviceWithRelations) => {
    // LiveStreamContext.startStream automatically stops any previous stream (FR-3)
    startStream(camera.identifier, camera.name);
  };

  const handleFullscreenWall = () => {
    if (!wallContainerRef.current) return;
    if (!document.fullscreenElement) {
      wallContainerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleDeleteGroup = (groupId: string) => {
    const res = deleteLiveGroup(groupId);
    if (res.success && res.deletedGroup) {
      const deleted = res.deletedGroup;
      setGroups(getLiveGroups(allCameras));
      onSelectGroup('grp-all');

      addToast(
        'info',
        `Group "${deleted.name}" deleted.`,
        'Group Deleted',
        {
          action: {
            label: 'Undo',
            onClick: () => {
              restoreLiveGroup(deleted);
              setGroups(getLiveGroups(allCameras));
              onSelectGroup(deleted.id);
            },
          },
        }
      );
    } else {
      addToast('error', res.error || 'Cannot delete group', 'Delete Failed');
    }
  };

  return (
    <div ref={wallContainerRef} className="flex flex-col gap-4 w-full">
      {/* 1. Wall Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-card border border-border">
        {/* Left: Group Selector & Management */}
        <div className="flex items-center gap-2">
          <Popover open={groupDropdownOpen} onOpenChange={setGroupDropdownOpen}>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-3 gap-2 text-xs font-semibold border-border bg-card hover:bg-muted text-foreground cursor-pointer rounded-lg"
                  aria-label="Select camera group"
                >
                  <Video className="size-4 text-primary" />
                  <span>{activeGroup?.name || 'All cameras'}</span>
                  <Badge variant="outline" className="text-xs px-1.5 py-0 font-mono">
                    {groupCameras.length}
                  </Badge>
                  <ChevronDown className="size-3.5 text-muted-foreground ml-1" />
                </Button>
              }
            />
            <PopoverContent align="start" className="w-72 p-2 bg-popover text-popover-foreground border-border shadow-2xl rounded-xl">
              <div className="text-xs font-semibold text-muted-foreground px-2 py-1 uppercase tracking-wider">
                Camera Groups
              </div>
              <div className="space-y-1 pt-1 max-h-60 overflow-y-auto">
                {groups.map((g) => {
                  const isSelected = g.id === activeGroup?.id;
                  const authorizedCount = g.cameraIds.filter((id) =>
                    allCameras.some((c) => c.identifier.toLowerCase() === id.toLowerCase())
                  ).length;

                  return (
                    <div
                      key={g.id}
                      onClick={() => {
                        onSelectGroup(g.id);
                        setGroupDropdownOpen(false);
                      }}
                      className={`flex items-center justify-between p-2 rounded-lg text-xs cursor-pointer transition-colors ${
                        isSelected ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted text-foreground'
                      }`}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="truncate">{g.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {authorizedCount} cameras {g.isSystem ? '• System' : ''}
                        </span>
                      </div>
                      {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 mt-2 border-t border-border flex flex-col gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditingGroup(null);
                    setGroupManageOpen(true);
                    setGroupDropdownOpen(false);
                  }}
                  className="w-full h-8 text-xs justify-start gap-2"
                >
                  <Plus className="size-3.5 text-primary" />
                  <span>New group</span>
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          {activeGroup && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setEditingGroup(activeGroup);
                setGroupManageOpen(true);
              }}
              className="h-9 px-2.5 text-xs gap-1.5 cursor-pointer"
              title="Edit camera group"
            >
              <Edit2 className="size-3.5" />
              <span className="hidden sm:inline">Edit group</span>
            </Button>
          )}

          {activeGroup && !activeGroup.isSystem && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleDeleteGroup(activeGroup.id)}
              className="size-9 p-0 text-muted-foreground hover:text-destructive cursor-pointer"
              title="Delete group"
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>

        {/* Center: Camera Filter & Preview Grid Size */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-lg border border-border">
            <Button
              variant={cameraFilter === 'all' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setCameraFilter('all')}
              className={`h-7 px-2 text-xs gap-1 cursor-pointer ${
                cameraFilter === 'all'
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Show all authorised cameras in group"
            >
              <span>All</span>
              <Badge variant="outline" className={`text-xs px-1 py-0 font-mono font-normal ${cameraFilter === 'all' ? 'text-primary-foreground' : ''}`}>
                {groupCameras.length}
              </Badge>
            </Button>
            <Button
              variant={cameraFilter === 'online' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setCameraFilter('online')}
              className={`h-7 px-2 text-xs gap-1 cursor-pointer ${
                cameraFilter === 'online'
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Show online cameras only"
            >
              <span className="size-1.5 rounded-full bg-status-success shrink-0" />
              <span>Online</span>
              <Badge variant="outline" className={`text-xs px-1 py-0 font-mono font-normal ${cameraFilter === 'online' ? 'text-primary-foreground' : ''}`}>
                {onlineCameras.length}
              </Badge>
            </Button>
            <Button
              variant={cameraFilter === 'offline' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setCameraFilter('offline')}
              className={`h-7 px-2 text-xs gap-1 cursor-pointer ${
                cameraFilter === 'offline'
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              title="Show offline cameras only"
            >
              <span className="size-1.5 rounded-full bg-destructive shrink-0" />
              <span>Offline</span>
              <Badge variant="outline" className={`text-xs px-1 py-0 font-mono font-normal ${cameraFilter === 'offline' ? 'text-primary-foreground' : ''}`}>
                {offlineCameras.length}
              </Badge>
            </Button>
          </div>

          <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-lg border border-border">
            <span className="text-xs font-semibold text-muted-foreground px-1.5 hidden 2xl:inline">
              Previews:
            </span>
            <Button
              variant={layout === '1' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => handleLayoutChange('1')}
              className={`h-7 px-2 text-xs gap-1 cursor-pointer ${
                layout === '1' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
              }`}
              title="1 tile view"
            >
              <SingleSquare className="size-3.5" />
              <span>1</span>
            </Button>
            <Button
              variant={layout === '2' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => handleLayoutChange('2')}
              className={`h-7 px-2 text-xs gap-1 cursor-pointer ${
                layout === '2' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
              }`}
              title="2 preview tiles"
            >
              <Columns2 className="size-3.5" />
              <span>2</span>
            </Button>
            <Button
              variant={layout === '4' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => handleLayoutChange('4')}
              className={`h-7 px-2 text-xs gap-1 cursor-pointer ${
                layout === '4' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
              }`}
              title="4 preview tiles"
            >
              <Grid2X2 className="size-3.5" />
              <span>4</span>
            </Button>
            <Button
              variant={layout === '6' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => handleLayoutChange('6')}
              className={`h-7 px-2 text-xs gap-1 cursor-pointer ${
                layout === '6' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'
              }`}
              title="6 preview tiles"
            >
              <Grid3X3 className="size-3.5" />
              <span>6</span>
            </Button>
          </div>
        </div>

        {/* Right: Single Active Stream Guard & Fullscreen */}
        <div className="flex items-center gap-2">
          {hasActiveSingleStream ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => stopStream('user_stopped')}
              className="h-9 px-3 text-xs gap-1.5 font-semibold cursor-pointer"
            >
              <Square className="size-3.5 fill-current" />
              <span>Stop {activeStreamingDeviceId}</span>
            </Button>
          ) : (
            <Badge
              variant="outline"
              className="h-9 px-3 text-xs font-medium border-border bg-muted/40 text-muted-foreground"
            >
              1 live stream max
            </Badge>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleFullscreenWall}
            className="size-9 p-0 cursor-pointer"
            title="Fullscreen grid view"
            aria-label="Fullscreen grid view"
          >
            <Maximize2 className="size-4" />
          </Button>
        </div>
      </div>

      {/* 2. Operational Summary Line */}
      <div className="flex flex-wrap items-center justify-between text-xs text-muted-foreground px-1 gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-foreground">
            {activeGroup?.name || 'All cameras'}
          </span>
          <span className="text-border">•</span>
          <span>
            <strong className="font-medium text-foreground">{groupCameras.length}</strong> in group ({onlineCameras.length} online, {offlineCameras.length} offline)
          </span>
          <span className="text-border">•</span>
          <span>
            Showing <strong className="font-medium text-foreground">{visibleCameras.length}</strong> of {filteredCameras.length} previews
          </span>
          <span className="text-border">•</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <Video className="size-3 text-primary" />
            {hasActiveSingleStream ? (
              <span>Live: {activeStreamingDeviceId} (1 active)</span>
            ) : (
              <span>All tiles in preview (0 live)</span>
            )}
          </span>
          {hasMobileDataCamera && (
            <>
              <span className="text-border">•</span>
              <span className="inline-flex items-center gap-1 text-status-warning font-medium">
                <Radio className="size-3" />
                Mobile data included
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Info className="size-3 text-primary" />
          <span>Groups saved locally</span>
        </div>
      </div>

      {/* 3. Preview Grid */}
      {visibleCameras.length === 0 ? (
        <div className="p-12 text-center rounded-xl border border-border bg-card space-y-3">
          {groupCameras.length === 0 ? (
            <>
              <Video className="size-8 text-muted-foreground/40 mx-auto" />
              <div className="font-semibold text-foreground text-sm">No viewable cameras in this group</div>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Click "Edit group" to select authorised cameras for this view, or choose another group.
              </p>
              <Button
                size="sm"
                onClick={() => {
                  setEditingGroup(activeGroup);
                  setGroupManageOpen(true);
                }}
                className="h-8 text-xs font-semibold mt-2"
              >
                <Edit2 className="size-3.5 mr-1" />
                Edit group cameras
              </Button>
            </>
          ) : cameraFilter === 'online' ? (
            <>
              <WifiOff className="size-8 text-muted-foreground/40 mx-auto" />
              <div className="font-semibold text-foreground text-sm">No online cameras in this group</div>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                All {groupCameras.length} cameras in this group are currently offline. Switch filter to view offline cameras.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCameraFilter('all')}
                className="h-8 text-xs font-semibold mt-2"
              >
                Show all cameras ({groupCameras.length})
              </Button>
            </>
          ) : (
            <>
              <Video className="size-8 text-muted-foreground/40 mx-auto" />
              <div className="font-semibold text-foreground text-sm">No cameras match current filter</div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCameraFilter('all')}
                className="h-8 text-xs font-semibold mt-2"
              >
                Show all cameras ({groupCameras.length})
              </Button>
            </>
          )}
        </div>
      ) : (
        <div
          className={`grid gap-4 ${
            layout === '1'
              ? 'grid-cols-1'
              : layout === '2'
              ? 'grid-cols-1 md:grid-cols-2'
              : layout === '4'
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {visibleCameras.map((camera) => (
            <MonitorTile
              key={camera.identifier}
              camera={camera}
              isCurrentStreaming={activeStreamingDeviceId === camera.identifier}
              streamState={streamState}
              elapsedSeconds={streamStats.elapsedSeconds}
              isPaused={isPaused}
              isMuted={isMuted}
              tileFailure={perCameraFailures[camera.identifier] || null}
              onStartLive={handleStartLive}
              onStopLive={() => stopStream('user_stopped')}
              onTogglePause={togglePlayPause}
              onToggleMute={toggleMute}
              onClearFailure={clearCameraFailure}
            />
          ))}
        </div>
      )}

      {/* Group Create/Edit Dialog */}
      <GroupManageDialog
        open={groupManageOpen}
        onOpenChange={setGroupManageOpen}
        groupToEdit={editingGroup}
        allCameras={allCameras}
        onSaved={(saved) => {
          setGroups(getLiveGroups(allCameras));
          onSelectGroup(saved.id);
        }}
      />
    </div>
  );
};
