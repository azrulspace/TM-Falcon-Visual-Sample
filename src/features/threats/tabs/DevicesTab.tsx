import { useNavigate } from 'react-router-dom';
import { Camera, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DeviceChip } from '@/components/common/DeviceChip';
import { DeviceConnectivityBadge, DeviceLifecycleBadge } from '@/components/assets/devices/DeviceStateBadge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { EMPTY_VALUE } from '@/lib/utils';
import type { DeviceWithRelations } from '@/types/devices';
import { THREAT_MESSAGES } from '../config';
import { cameraOf } from '../rules';
import { ThreatEmptyState } from '../ThreatEmptyState';
import type { ThreatDefinition } from '../types';
import { ROW, TD, TH } from './table';

/**
 * Devices tab (TFV 357): only devices of this threat, one camera per device (AC 8). Register
 * device opens the form with this threat already chosen.
 */
export function DevicesTab({ threat, devices, canManage }: { threat: ThreatDefinition; devices: DeviceWithRelations[]; canManage: boolean }) {
  const navigate = useNavigate();
  const registerHref = `/assets/inventory/devices/new?threat=${threat.id}`;
  const register = (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex">
            <Button size="sm" disabled={!canManage} onClick={() => navigate(registerHref)} className="h-8 gap-1.5 px-3 text-xs">
              <Plus className="size-3.5" />
              Register device
            </Button>
          </span>
        }
      />
      {!canManage && <TooltipContent className="text-xs">You do not have permission to register devices for this threat.</TooltipContent>}
    </Tooltip>
  );

  if (!devices.length) return <ThreatEmptyState title="No devices" message={THREAT_MESSAGES.noDevices} action={register} />;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {devices.length} {devices.length === 1 ? 'device' : 'devices'} monitor {threat.name.toLowerCase()}. Each device belongs to this threat only.
        </p>
        {register}
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-xs">
            <thead className="border-b border-border bg-muted">
              <tr>
                <th className={TH}>Device</th>
                <th className={TH}>Camera</th>
                <th className={TH}>Site</th>
                <th className={TH}>Connectivity</th>
                <th className={TH}>Lifecycle</th>
                <th className={`${TH} text-right`}>Events, 30 days</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {devices.map((device) => {
                const camera = cameraOf(device);
                return (
                  <tr key={device.identifier} className={ROW} onClick={() => navigate(`/assets/inventory/devices/${encodeURIComponent(device.identifier)}`)}>
                    <td className={TD} onClick={(e) => e.stopPropagation()}>
                      <DeviceChip deviceId={device.identifier} status={device.connectivityState} />
                    </td>
                    <td className={TD}>
                      {camera ? (
                        <span className="inline-flex items-center gap-1.5 text-foreground">
                          <Camera className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.5} />1 camera
                          <span className="text-muted-foreground">{camera}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">No camera ({device.type})</span>
                      )}
                    </td>
                    <td className={`${TD} text-foreground`}>{device.siteName ?? EMPTY_VALUE}</td>
                    <td className={TD}>
                      <DeviceConnectivityBadge state={device.connectivityState} />
                    </td>
                    <td className={TD}>
                      <DeviceLifecycleBadge lifecycle={device.lifecycle} />
                    </td>
                    <td className={`${TD} text-right font-mono tabular-nums text-foreground`}>{device.events30dCount}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
