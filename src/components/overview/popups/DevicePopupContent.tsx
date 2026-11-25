import React from 'react';
import {
  Camera,
  Battery,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { formatId } from '@/lib/utils';
import { useOverview } from '@/contexts/OverviewContext';
import type { ResolvedEntity } from '@/lib/selection';
import {
  stagingDevices,
  stagingAttentionEvents,
  HEARTBEAT_THRESHOLD_MINUTES,
} from '@/data/overviewStagingFixtures';

export interface DevicePopupContentProps {
  entity: ResolvedEntity;
  onClose: () => void;
}

export const DevicePopupContent: React.FC<DevicePopupContentProps> = ({ entity, onClose }) => {
  const navigate = useNavigate();
  const { selectEntity } = useOverview();

  // Find staging device record
  const stagingDev = stagingDevices.find(
    (d) => formatId(d.id) === entity.id || d.rawId === entity.rawId || d.name === entity.name
  );

  const displayId = stagingDev?.id || entity.id;
  const displayName = stagingDev?.name || entity.name || displayId;
  const alias = stagingDev?.alias;
  const deviceType = stagingDev?.type || 'Camera';
  const serialNumber = stagingDev?.serial || 'SN_DEV_001';
  const model = stagingDev?.model;
  const manufacturer = stagingDev?.manufacturer;

  // Heartbeat threshold check (CONFIRM WITH DEVELOPER)
  const lastContactMinutes = stagingDev?.lastContactMinutesAgo ?? 13;
  const isHeartbeatDegraded = lastContactMinutes > HEARTBEAT_THRESHOLD_MINUTES;
  const connectivityStatus = isHeartbeatDegraded ? 'Offline' : (stagingDev?.connectivity || 'Online');

  const registryStatus = stagingDev?.registryStatus || 'Registered'; // Neutral tag, CONFIRM WITH DEVELOPER
  const batteryDisplay = stagingDev?.batteryPercent !== null && stagingDev?.batteryPercent !== undefined
    ? `${stagingDev.batteryPercent}%`
    : '—';

  const totalEventCount = stagingDev?.eventCount ?? 149;
  const latestEvents = stagingAttentionEvents.slice(0, 4);
  const olderCount = Math.max(0, totalEventCount - 4);

  return (
    <div className="space-y-3" data-testid="device-popup-content">
      {/* 1. Device Identification & Model */}
      <div className="space-y-0.5">
        <div className="flex items-center gap-2">
          <Camera className="size-4 text-primary shrink-0" />
          <h3 className="text-sm font-bold text-foreground leading-snug">
            {displayName} {alias && <span className="font-normal text-muted-foreground">({alias})</span>}
          </h3>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {manufacturer && model ? `${manufacturer} • ${model}` : 'Serial ' + serialNumber}
        </p>
      </div>

      {/* 2. Device Specifications & Registry Status */}
      <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-muted/40 border border-border text-xs">
        <div>
          <span className="text-[10px] text-muted-foreground block">Type</span>
          <span className="font-medium text-foreground text-[11px]">
            {deviceType || '—'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-muted-foreground block">Registry status</span>
          {/* Neutral tag per rule 10 */}
          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-medium bg-muted text-muted-foreground border border-border">
            {registryStatus}
          </span>
        </div>
      </div>

      {/* 3. Current Health (Single Connectivity status, Last contact, Battery) */}
      <div className="space-y-1.5 p-2.5 rounded-lg bg-muted/30 border border-border/60 text-xs">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
          Current health
        </span>
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          <div>
            <span className="text-[10px] text-muted-foreground block">Connectivity</span>
            <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-medium uppercase font-sans bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              {connectivityStatus}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground block flex items-center gap-1">
              <Clock className="size-3 text-muted-foreground/70" />
              Last contact
            </span>
            <span className="font-mono text-foreground text-[11px]">
              {lastContactMinutes} min ago
            </span>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground block flex items-center gap-1">
              <Battery className="size-3 text-muted-foreground/70" />
              Battery
            </span>
            <span className="font-mono text-foreground text-[11px]">
              {batteryDisplay}
            </span>
          </div>
        </div>
      </div>

      {/* 4. Events Captured (4 latest + "and 145 older") */}
      <div className="space-y-1.5 p-2.5 rounded-lg bg-muted/30 border border-border/60 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Events captured ({totalEventCount})
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate(`/events?device=${displayId}`);
            }}
            className="text-[10px] font-medium text-primary hover:underline cursor-pointer"
          >
            View all
          </button>
        </div>

        {totalEventCount === 0 ? (
          <div className="text-[11px] text-muted-foreground pt-1">
            No events captured yet.
          </div>
        ) : (
          <div className="space-y-1 font-mono text-[11px] pt-1">
            {latestEvents.map((evt) => (
              <div
                key={evt.id}
                role="button"
                tabIndex={0}
                onClick={() => selectEntity('event', evt.id, { fly: true })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') selectEntity('event', evt.id, { fly: true });
                }}
                className="flex items-center justify-between text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <span className="font-semibold text-primary">{evt.id}</span>
                <span className="font-sans text-[10.5px] truncate max-w-[170px] text-foreground/90">
                  {evt.title}
                </span>
              </div>
            ))}
            {olderCount > 0 && (
              <div className="text-[10.5px] text-muted-foreground italic pt-0.5">
                and {olderCount} older
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const DevicePopupFooter: React.FC<DevicePopupContentProps> = ({ entity, onClose }) => {
  const navigate = useNavigate();
  const stagingDev = stagingDevices.find(
    (d) => formatId(d.id) === entity.id || d.rawId === entity.rawId || d.name === entity.name
  );
  const displayId = stagingDev?.id || entity.id;

  return (
    <div className="w-full flex items-center justify-between gap-2" data-testid="device-popup-footer">
      <Button
        size="sm"
        onClick={() => {
          onClose();
          navigate(`/assets/inventory/devices/${encodeURIComponent(displayId)}`);
        }}
        className="h-8 px-3 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer flex items-center gap-1.5"
      >
        <span>View device</span>
        <ExternalLink className="size-3" />
      </Button>
    </div>
  );
};
