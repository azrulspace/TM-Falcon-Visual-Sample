import { EventTagSummary } from '@/features/tags/event/EventTagSummary';
import { tagsPreview } from '@/features/tags/store';
import React from 'react';
import { Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { formatId } from '@/lib/utils';
import { useOverview } from '@/contexts/OverviewContext';
import { useEvents } from '@/contexts/EventsContext';
import type { ResolvedEntity } from '@/lib/selection';
import { EvidenceViewer } from '@/components/evidence/EvidenceViewer';
import { allOverviewEvents } from '@/data/overviewStagingFixtures';
import { formatOverviewPopupMYT, formatOverviewRelativeMYT } from '@/lib/dateTime';

export interface EventPopupContentProps {
  entity: ResolvedEntity;
  onClose: () => void;
  onOpenLiveStream?: (deviceId: string) => void;
}

export const EventPopupContent: React.FC<EventPopupContentProps> = ({
  entity,
  onClose,
}) => {
  const navigate = useNavigate();
  const { selectEntity } = useOverview();

  // Find staging event record
  const stagingEvt = allOverviewEvents.find(
    (e) => formatId(e.id) === entity.id || e.rawId === entity.rawId
  );

  const title = stagingEvt?.title || entity.title || 'Person on the ground';
  const rawDeviceId = stagingEvt?.deviceId || entity.event?.device || 'DEV-001';
  const deviceId = formatId(rawDeviceId);
  const detection = stagingEvt?.detection || entity.event?.detection || 'KT-001-Motion Detection';
  const capturedAt = stagingEvt?.capturedAt || entity.event?.captured || '2026-11-25T14:49:00+08:00';
  const snapshotList = stagingEvt?.snapshotUrl
    ? [stagingEvt.snapshotUrl]
    : entity.event?.snapshots && entity.event.snapshots.length > 0
    ? entity.event.snapshots
    : ['/monkey-fiber.jpg'];

  const absoluteTimeMYT = formatOverviewPopupMYT(capturedAt);
  const relativeTime = formatOverviewRelativeMYT(capturedAt);

  const handleOpenEventDetail = () => {
    sessionStorage.setItem(
      'falcon_return_to_map',
      JSON.stringify({ entityId: entity.id, entityType: 'event' })
    );
    onClose();
    navigate(`/events/${encodeURIComponent(entity.id)}?source=overview`);
  };

  return (
    <div className="space-y-3" data-testid="event-popup-content">
      {/* 1. Title & Captured Timestamp */}
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-foreground leading-snug">{title}</h3>
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Clock className="size-3 text-muted-foreground shrink-0" />
          <span>Captured</span>
          <span className="font-medium text-foreground">
            {absoluteTimeMYT} ({relativeTime})
          </span>
        </div>
      </div>

      {tagsPreview && <EventTagSummary eventId={formatId(entity.id)} max={4} />}

      {/* 2. Detection & Captured By (Two columns) */}
      <div className="grid grid-cols-2 gap-3 p-2.5 rounded-lg bg-muted/40 border border-border text-xs">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] text-muted-foreground">Detection</span>
          <span className="font-medium text-foreground truncate" title={detection}>
            {detection}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] text-muted-foreground">Captured by</span>
          <button
            type="button"
            onClick={() => selectEntity('device', deviceId, { fly: true })}
            className="flex items-center gap-1.5 text-primary hover:underline font-semibold cursor-pointer text-left truncate"
            title={`Select device ${deviceId}`}
          >
            <span className="size-2 rounded-full shrink-0 bg-emerald-400" />
            <span className="truncate">{deviceId}</span>
          </button>
        </div>
      </div>

      {/* 3. Shared EvidenceViewer (connected via useEventEvidence store; Clip NOT auto-requested) */}
      <EvidenceViewer
        eventId={entity.id}
        snapshots={snapshotList}
        capturedTimeMYT={absoluteTimeMYT}
        initialClipStatus="not_requested"
        deviceIsOnline={true}
        compact
        onOpenDetail={handleOpenEventDetail}
      />

      {/* 4. Related Events Section (0 related events) */}
      <div className="p-2.5 rounded-lg bg-muted/30 border border-border/60 text-xs space-y-1">
        <div className="flex items-center justify-between text-muted-foreground">
          <span className="font-semibold text-foreground text-[11px]">Related events (0)</span>
        </div>
        <p className="text-[10.5px] text-muted-foreground">
          No related events within 100 m and 15 min.
        </p>
      </div>
    </div>
  );
};

export interface EventPopupFooterProps {
  entity: ResolvedEntity;
  onClose: () => void;
  onOpenLiveStream?: (deviceId: string) => void;
}

export const EventPopupFooter: React.FC<EventPopupFooterProps> = ({
  entity,
  onClose,
}) => {
  const navigate = useNavigate();
  const { setActiveEventId, acknowledgeEvent } = useEvents();

  const handleOpenEvent = () => {
    sessionStorage.setItem(
      'falcon_return_to_map',
      JSON.stringify({ entityId: entity.id, entityType: 'event' })
    );
    onClose();
    navigate(`/events/${encodeURIComponent(entity.id)}?source=overview`);
  };

  // Uses existing Events review/acknowledge workflow rather than inventing a new action (Section 3.4)
  const handleReviewEvent = () => {
    sessionStorage.setItem(
      'falcon_return_to_map',
      JSON.stringify({ entityId: entity.id, entityType: 'event' })
    );
    setActiveEventId(entity.id);
    acknowledgeEvent(entity.id);
    onClose();
    navigate(`/events/${encodeURIComponent(entity.id)}?source=overview`);
  };

  return (
    <div className="w-full flex items-center justify-between gap-2" data-testid="event-popup-footer">
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          onClick={handleOpenEvent}
          className="h-8 px-3 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer"
        >
          Open event
        </Button>

        <Button
          size="sm"
          variant="outline"
          onClick={handleReviewEvent}
          className="h-8 px-3 text-xs font-medium bg-card dark:bg-popover border border-border hover:border-border-strong text-secondary-foreground hover:text-foreground cursor-pointer"
        >
          Review
        </Button>
      </div>
    </div>
  );
};
