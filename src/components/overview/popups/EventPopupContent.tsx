import { useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Tag } from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EvidenceViewer } from '@/components/evidence/EvidenceViewer';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { useOverview } from '@/contexts/OverviewContext';
import { ackStateOf } from '@/data/eventSelectors';
import { stagingDevices } from '@/data/overviewStagingFixtures';
import { AcknowledgeDialog } from '@/features/eventRisk/AcknowledgeDialog';
import { canAcknowledge } from '@/features/eventRisk/rules';
import { RelatedEvents } from '@/features/sites/RelatedEvents';
import { EventTagsDialog } from '@/features/tags/event/EventTagsCard';
import { EventTagSummary } from '@/features/tags/event/EventTagSummary';
import { useCan, useEventTags } from '@/features/tags/hooks';
import { tagsApi } from '@/features/tags/store';
import { canThreat, preventiveStart, threatPath } from '@/features/threats/rules';
import { useUiMode } from '@/hooks/useUiMode';
import { formatEventDate, formatOverviewRelativeMYT } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import type { ResolvedEntity } from '@/lib/selection';
import { EMPTY_VALUE, cn, formatId } from '@/lib/utils';
import { PopupField } from './PopupField';

export interface EventPopupContentProps {
  entity: ResolvedEntity;
  onClose: () => void;
}

/** An action of the popup footer. A disabled one says why. */
function FooterAction({ children, disabledReason, ...props }: { children: ReactNode; disabledReason?: string; variant?: 'outline' | 'ghost'; onClick: () => void }) {
  const { isTablet } = useUiMode();
  const button = (
    <Button type="button" size="sm" disabled={Boolean(disabledReason)} className={cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')} {...props}>
      {children}
    </Button>
  );
  if (!disabledReason) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex">{button}</span>} />
      <TooltipContent className="text-xs">{disabledReason}</TooltipContent>
    </Tooltip>
  );
}

/** Event popup of the Overview map: the evidence, the key facts and related events. The actions are in EventPopupFooter. */
export function EventPopupContent({ entity, onClose }: EventPopupContentProps) {
  const { selectEntity } = useOverview();
  const { events } = useEvents();
  const canTag = useCan('events.tag') && tagsApi.available;
  const { count: tagCount } = useEventTags(entity.id);
  const [tagging, setTagging] = useState(false);

  const event = events.find((item) => formatId(item.id) === entity.id);
  const captured = event?.captured ?? entity.event?.captured;
  const deviceId = event?.device ?? entity.event?.device;
  const device = stagingDevices.find((item) => item.id === deviceId);
  const online = (device?.status ?? entity.deviceStatus) === 'online';
  const waitingHere = deviceId ? events.filter((item) => item.device === deviceId && item.state === 'New').length : 0;

  // Past a day it is a date, which stands above it already.
  const capturedAgo = formatOverviewRelativeMYT(captured);
  const snapshots = event?.snapshots ?? entity.event?.snapshots ?? [];

  return (
    <div className="space-y-4" data-testid="event-popup-content">
      {snapshots.length > 0 || deviceId ? (
        <section aria-label="Evidence">
          <EvidenceViewer eventId={entity.id} snapshots={snapshots} capturedTimeMYT={formatEventDate(captured)} deviceIsOnline={online} compact tabStyle="thumbnails" />
        </section>
      ) : (
        <p className="text-muted-foreground">No photo or video with this report.</p>
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <PopupField label="Captured">
          {formatEventDate(captured)}
          {capturedAgo.endsWith('ago') && <span className="block font-normal text-muted-foreground">{capturedAgo}</span>}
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
        {deviceId && (
          <PopupField label="Captured by" className="col-span-2">
              <button
                type="button"
                onClick={() => selectEntity('device', deviceId, { fly: true })}
                className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-muted px-2 font-mono text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
              >
                {formatId(deviceId)}
                <span className={cn('size-2 rounded-full', online ? 'bg-status-online' : 'bg-status-offline')} title={online ? 'Online' : 'Offline'} />
              </button>
            {waitingHere > 1 && (
              <Link to={`/events?ack=pending&device=${encodeURIComponent(deviceId)}`} onClick={onClose} className="ml-3 font-medium text-link hover:text-link-hover">
                All {waitingHere.toLocaleString('en-US')} waiting events of this camera
              </Link>
            )}
          </PopupField>
        )}
      </dl>

      <RelatedEvents eventId={entity.id} onOpen={onClose} summary />

      <EventTagsDialog eventId={tagging ? entity.id : null} onClose={() => setTagging(false)} />
    </div>
  );
}

/** Actions of the event popup, always in view. A waiting event has Acknowledge as its one main action, a handled one shows its status there. */
export function EventPopupFooter({ entity, onClose }: EventPopupContentProps) {
  const navigate = useNavigate();
  const { events } = useEvents();
  const { accountLabel } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const [acknowledging, setAcknowledging] = useState(false);
  const actionsRef = useRef<HTMLSpanElement>(null);
  // After a save the button is gone, so the keyboard goes back to the popup itself.
  const focusAfter = () => {
    const popup = actionsRef.current?.closest<HTMLElement>('[role="dialog"]');
    return popup?.querySelector<HTMLElement>('[data-acknowledge] button') ?? popup ?? true;
  };
  const event = events.find((item) => formatId(item.id) === entity.id);
  const threatId = event?.threatId;

  const openPage = (path: string) => {
    sessionStorage.setItem('falcon_return_to_map', JSON.stringify({ entityId: entity.id, entityType: 'event' }));
    onClose();
    navigate(path);
  };
  const preventivePage = threatId && canThreat(role, threatId, 'preventive.view') ? preventiveStart(threatId) : null;

  return (
    <>
      <span ref={actionsRef} className="flex items-center gap-2">
        <FooterAction variant="outline" onClick={() => openPage(`/events/${encodeURIComponent(entity.id)}?source=overview`)}>
          Open event
        </FooterAction>
        <FooterAction
          variant="ghost"
          disabledReason={preventivePage ? undefined : 'No preventive work for this event'}
          onClick={() => threatId && preventivePage && openPage(`${threatPath(threatId, 'preventive', preventivePage)}?${preventivePage === 'requests' ? 'new=1&' : ''}event=${entity.id}`)}
        >
          Protect
        </FooterAction>
      </span>
      {event && event.state !== 'New' ? (
        <StatusBadge status={ackStateOf(event)} />
      ) : (
        <span data-acknowledge className="inline-flex">
          <FooterAction onClick={() => setAcknowledging(true)} disabledReason={canAcknowledge(role) ? undefined : 'Your role cannot acknowledge events'}>
            <Check className="size-3.5" />
            Acknowledge
          </FooterAction>
        </span>
      )}
      <AcknowledgeDialog event={acknowledging && event ? event : null} onClose={() => setAcknowledging(false)} finalFocus={focusAfter} />
    </>
  );
}
