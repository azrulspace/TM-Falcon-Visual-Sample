import { useMemo } from 'react';
import type { FalconEvent } from '@/data/events';
import { getServerNow } from '@/lib/dateTime';
import type { DeviceWithRelations } from '@/types/devices';
import { CameraCard } from '../CameraCard';
import { cameraEventsSince, latestByCamera } from '../cameras';
import { THREAT_MESSAGES } from '../config';
import { ThreatEmptyState } from '../ThreatEmptyState';
import { ThreatPageBar } from '../ThreatPageBar';
import type { ThreatDefinition } from '../types';

/**
 * Live camera page (Analysis): one card per camera of this threat, with its latest snapshot, its
 * connectivity and links to live video and to its events. One camera per device (TFV 357 AC 8).
 */
export function LiveCameraPage({ threat, devices, events, description }: { threat: ThreatDefinition; devices: DeviceWithRelations[]; events: FalconEvent[]; description: string }) {
  const cameras = useMemo(() => devices.filter((device) => device.type === 'Camera' && device.lifecycle !== 'Retired'), [devices]);
  const latest = useMemo(() => latestByCamera(events), [events]);
  if (!cameras.length) return <ThreatEmptyState title="No cameras" message={THREAT_MESSAGES.noCameras} />;
  const online = cameras.filter((camera) => camera.connectivityState === 'online').length;
  // Counted from the events of the threat, so the card agrees with the Events tab.
  const since = getServerNow().getTime() - 30 * 86_400_000;
  return (
    <div className="flex flex-col gap-4">
      <ThreatPageBar description={description} meta={`${cameras.length} ${cameras.length === 1 ? 'camera' : 'cameras'}, ${online} online.`} />
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {cameras.map((camera) => (
          <li key={camera.identifier} className="flex flex-col *:flex-1">
            <CameraCard camera={camera} latest={latest.get(camera.identifier)} threatId={threat.id} countText={`${cameraEventsSince(events, camera.identifier, since).length} events in 30 days`} />
          </li>
        ))}
      </ul>
    </div>
  );
}
