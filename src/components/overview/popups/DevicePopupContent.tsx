import { useNavigate } from 'react-router-dom';
import { Battery, Camera, Clock, ExternalLink } from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { useEvents } from '@/contexts/EventsContext';
import { useOverview } from '@/contexts/OverviewContext';
import { urgentFirst } from '@/data/overviewEvents';
import { stagingDevices } from '@/data/overviewStagingFixtures';
import type { ResolvedEntity } from '@/lib/selection';
import { EMPTY_VALUE, formatId } from '@/lib/utils';
import { PopupField } from './PopupField';

/** How many waiting events the popup lists before "and N more". */
const SHOWN_EVENTS = 4;

export interface DevicePopupContentProps {
  entity: ResolvedEntity;
  onClose: () => void;
}

const findDevice = (entity: ResolvedEntity) => stagingDevices.find((device) => formatId(device.id) === entity.id || device.rawId === entity.rawId);

/** "4 min ago", "3 h ago" or "8 days ago". */
function lastContactText(minutes: number): string {
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  const days = Math.floor(minutes / 1440);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

/** Device popup of the maps: what it is, its current health and the most urgent events it raised that still wait. */
export function DevicePopupContent({ entity, onClose }: DevicePopupContentProps) {
  const navigate = useNavigate();
  const { selectEntity } = useOverview();
  const device = findDevice(entity);
  const id = device?.id ?? entity.id;
  const status = device?.status ?? entity.deviceStatus ?? 'offline';
  const statusLabel = status.charAt(0).toUpperCase() + status.slice(1);
  const { events } = useEvents();
  const waiting = urgentFirst(events.filter((event) => event.device === id && event.state === 'New'));
  const box = 'rounded-lg border border-border p-3';
  const boxTitle = 'font-semibold uppercase tracking-wider text-muted-foreground';

  return (
    <div className="space-y-3" data-testid="device-popup-content">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Camera className="size-4 shrink-0" />
          <span className="font-mono">{id}</span>
          {device?.alias && <span className="truncate font-normal text-muted-foreground">({device.alias})</span>}
        </h3>
        <p className="mt-1 text-muted-foreground">{device?.manufacturer && device.model ? `${device.manufacturer} · ${device.model}` : `Serial ${device?.serial ?? entity.deviceSerial ?? EMPTY_VALUE}`}</p>
      </div>

      <dl className={`grid grid-cols-2 gap-3 ${box}`}>
        <PopupField label="Type">{device?.type ?? 'Camera'}</PopupField>
        <PopupField label="Registry status">
          <StatusBadge status={status} label={device?.registryStatus ?? statusLabel} showIcon={false} tone="neutral" />
        </PopupField>
      </dl>

      <section aria-label="Current health" className={`space-y-2.5 ${box}`}>
        <h4 className={boxTitle}>Current health</h4>
        <dl className="grid grid-cols-3 gap-2">
          <PopupField label="Connectivity">
            <StatusBadge status={status} label={statusLabel} />
          </PopupField>
          <PopupField
            label={
              <>
                <Clock className="size-3" />
                Last contact
              </>
            }
          >
            <span className="font-mono">{device ? lastContactText(device.lastContactMinutesAgo) : EMPTY_VALUE}</span>
          </PopupField>
          <PopupField
            label={
              <>
                <Battery className="size-3.5" />
                Battery
              </>
            }
          >
            {device?.batteryPercent == null ? 'None' : `${device.batteryPercent}%`}
          </PopupField>
        </dl>
      </section>

      <section aria-label="Waiting events" className={`space-y-2 ${box}`}>
        <div className="flex items-center justify-between gap-2">
          <h4 className={boxTitle}>Waiting events ({waiting.length.toLocaleString('en-US')})</h4>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate(`/events?ack=pending&device=${encodeURIComponent(id)}`);
            }}
            className="cursor-pointer font-semibold text-foreground hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
          >
            View all
          </button>
        </div>
        {waiting.length === 0 ? (
          <p className="text-muted-foreground">Nothing from this camera is waiting.</p>
        ) : (
          <ul className="space-y-1">
            {waiting.slice(0, SHOWN_EVENTS).map((event) => (
              <li key={event.id}>
                <button type="button" onClick={() => selectEntity('event', event.id, { fly: true })} className="flex w-full cursor-pointer items-center gap-3 rounded py-0.5 text-left hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
                  <span className="shrink-0 font-mono font-semibold text-foreground">{event.id}</span>
                  <span className="truncate text-muted-foreground">{event.type}</span>
                </button>
              </li>
            ))}
            {waiting.length > SHOWN_EVENTS && <li className="text-muted-foreground">and {(waiting.length - SHOWN_EVENTS).toLocaleString('en-US')} more</li>}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Opens the device page. */
export function DevicePopupFooter({ entity, onClose }: DevicePopupContentProps) {
  const navigate = useNavigate();
  return (
    <Button
      variant="outline"
      className="h-8 gap-1.5 px-3 text-xs"
      onClick={() => {
        onClose();
        navigate(`/assets/inventory/devices/${encodeURIComponent(findDevice(entity)?.id ?? entity.id)}`);
      }}
    >
      View device
      <ExternalLink className="size-3.5" />
    </Button>
  );
}
