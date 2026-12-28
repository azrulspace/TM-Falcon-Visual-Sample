import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardCheck, ExternalLink, ShieldPlus, Tag, type LucideIcon } from 'lucide-react';
import { EvidenceViewer } from '@/components/evidence/EvidenceViewer';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { useOverview } from '@/contexts/OverviewContext';
import { stagingDevices } from '@/data/overviewStagingFixtures';
import { AcknowledgeDialog } from '@/features/eventRisk/AcknowledgeDialog';
import { canAcknowledge } from '@/features/eventRisk/rules';
import { RelatedEvents } from '@/features/sites/RelatedEvents';
import { EventTagsDialog } from '@/features/tags/event/EventTagsCard';
import { EventTagSummary } from '@/features/tags/event/EventTagSummary';
import { useCan, useEventTags } from '@/features/tags/hooks';
import { tagsApi } from '@/features/tags/store';
import { canThreat, preventiveStart, threatPath } from '@/features/threats/rules';
import { formatEventDate, formatOverviewRelativeMYT } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import type { ResolvedEntity } from '@/lib/selection';
import { EMPTY_VALUE, cn, formatId } from '@/lib/utils';
import { PopupField } from './PopupField';

export interface EventPopupContentProps {
  entity: ResolvedEntity;
  onClose: () => void;
}

/** A square action of the popup: icon above its label. A disabled one says why. */
function ActionTile({ label, icon: Icon, onClick, disabledReason }: { label: string; icon: LucideIcon; onClick: () => void; disabledReason?: string }) {
  const tile = (
    <Button type="button" variant="outline" disabled={Boolean(disabledReason)} onClick={onClick} className="h-14 w-full flex-col gap-1 text-xs">
      <Icon className="size-4" />
      {label}
    </Button>
  );
  if (!disabledReason) return tile;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex">{tile}</span>} />
      <TooltipContent className="text-xs">{disabledReason}</TooltipContent>
    </Tooltip>
  );
}

/** Event popup of the maps: the key facts, the evidence, related events and the three actions. */
export function EventPopupContent({ entity, onClose }: EventPopupContentProps) {
  const navigate = useNavigate();
  const { selectEntity } = useOverview();
  const { events } = useEvents();
  const { accountLabel } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const canTag = useCan('events.tag') && tagsApi.available;
  const { count: tagCount } = useEventTags(entity.id);
  const [tagging, setTagging] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  const event = events.find((item) => formatId(item.id) === entity.id);
  const captured = event?.captured ?? entity.event?.captured;
  const deviceId = event?.device ?? entity.event?.device;
  const device = stagingDevices.find((item) => item.id === deviceId);
  const online = (device?.status ?? entity.deviceStatus) === 'online';
  const threatId = event?.threatId;
  const waitingHere = deviceId ? events.filter((item) => item.device === deviceId && item.state === 'New').length : 0;

  const openPage = (path: string) => {
    sessionStorage.setItem('falcon_return_to_map', JSON.stringify({ entityId: entity.id, entityType: 'event' }));
    onClose();
    navigate(path);
  };
  const eventPath = `/events/${encodeURIComponent(entity.id)}?source=overview`;

  const reviewReason = event?.state !== 'New' ? 'This event is already reviewed' : canAcknowledge(role) ? undefined : 'Your role cannot acknowledge events';
  const canProtect = Boolean(threatId && preventiveStart(threatId) && canThreat(role, threatId, 'preventive.view'));
  const protect = () => {
    if (!threatId) return;
    const page = preventiveStart(threatId);
    if (page) openPage(`${threatPath(threatId, 'preventive', page)}?${page === 'requests' ? 'new=1&' : ''}event=${entity.id}`);
  };

  return (
    <div className="space-y-4" data-testid="event-popup-content">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <PopupField label="Captured">
          {formatEventDate(captured)}
          <span className="block font-normal text-muted-foreground">{formatOverviewRelativeMYT(captured)}</span>
        </PopupField>
        <PopupField label="Detection">{event?.detection ?? entity.event?.detection ?? EMPTY_VALUE}</PopupField>
        <PopupField label="Tags" className="col-span-2">
          <span className="flex items-center gap-2">
            {tagCount > 0 ? <EventTagSummary eventId={entity.id} max={3} /> : <span className="font-normal text-muted-foreground">No tags yet.</span>}
            {canTag && (
              <Button type="button" variant="outline" size="icon-sm" className="size-7" aria-label={`Add tags to ${entity.id}`} onClick={() => setTagging(true)}>
                <Tag className="size-3.5" />
              </Button>
            )}
          </span>
        </PopupField>
        <PopupField label="Captured by" className="col-span-2">
          {deviceId ? (
            <button
              type="button"
              onClick={() => selectEntity('device', deviceId, { fly: true })}
              className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-muted px-2 font-mono text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
            >
              {formatId(deviceId)}
              <span className={cn('size-2 rounded-full', online ? 'bg-status-online' : 'bg-status-offline')} title={online ? 'Online' : 'Offline'} />
            </button>
          ) : (
            'Manual report'
          )}
          {waitingHere > 1 && (
            <Link to={`/events?ack=pending&device=${encodeURIComponent(deviceId!)}`} onClick={onClose} className="ml-3 font-medium text-link hover:text-link-hover">
              All {waitingHere.toLocaleString('en-US')} waiting events of this camera
            </Link>
          )}
        </PopupField>
      </dl>

      <section aria-label="Evidence" className="space-y-2 border-t border-border pt-3">
        <h3 className="font-semibold text-foreground">Evidence</h3>
        <EvidenceViewer eventId={entity.id} snapshots={event?.snapshots ?? entity.event?.snapshots ?? []} capturedTimeMYT={formatEventDate(captured)} deviceIsOnline={online} compact tabStyle="thumbnails" />
      </section>

      <RelatedEvents eventId={entity.id} onOpen={onClose} summary />

      <div className="grid grid-cols-3 gap-2 border-t border-border pt-3">
        <ActionTile label="Open" icon={ExternalLink} onClick={() => openPage(eventPath)} />
        <ActionTile label="Review" icon={ClipboardCheck} onClick={() => setReviewing(true)} disabledReason={reviewReason} />
        <ActionTile label="Protect" icon={ShieldPlus} onClick={protect} disabledReason={canProtect ? undefined : 'No preventive work for this event'} />
      </div>

      <EventTagsDialog eventId={tagging ? entity.id : null} onClose={() => setTagging(false)} />
      <AcknowledgeDialog event={reviewing && event ? event : null} onClose={() => setReviewing(false)} />
    </div>
  );
}
