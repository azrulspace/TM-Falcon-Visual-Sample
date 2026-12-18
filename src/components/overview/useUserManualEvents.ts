import { useMemo } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { useOverview } from '@/contexts/OverviewContext';
import type { ManualPin } from '@/data/overviewMarkers';
import { allOverviewEvents } from '@/data/overviewStagingFixtures';
import { canThreat } from '@/features/threats/rules';
import { getRoleFromAccountLabel } from '@/lib/permissions';

const snapshotIds = new Set(allOverviewEvents.map((event) => event.id));

export type UserManualEvent = ManualPin & { captured: string };

/**
 * Manual events created in this browser that nobody acknowledged yet (TFV 358 FR 10), limited to
 * the threats the role may see. They join the Overview list and map while it shows what is active now.
 */
export function useUserManualEvents(): UserManualEvent[] {
  const { events } = useEvents();
  const { accountLabel } = useAppContext();
  const { timeMode } = useOverview();
  return useMemo(() => {
    if (timeMode !== 'Active now') return [];
    const role = getRoleFromAccountLabel(accountLabel);
    return events
      .filter((event) => event.origin === 'manual' && event.state === 'New' && event.location && !snapshotIds.has(event.id) && (!event.threatId || canThreat(role, event.threatId, 'events.view')))
      .map((event) => ({ id: event.id, routeId: event.uuid ?? event.id, title: event.type, priority: event.priority, captured: event.captured, lat: event.location!.lat, lng: event.location!.lng }));
  }, [events, accountLabel, timeMode]);
}
