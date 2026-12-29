import { useMemo } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { useOverview } from '@/contexts/OverviewContext';
import { events as seedEvents, type FalconEvent } from '@/data/events';
import { eventsInWindow } from '@/data/overviewEvents';
import { THREAT_IDS } from '@/features/threats/config';
import { canThreat } from '@/features/threats/rules';
import { getRoleFromAccountLabel } from '@/lib/permissions';

const seedIds = new Set(seedEvents.map((event) => event.id));

/** An event created in this browser. The map popup reads the seed only, so this one opens its own page. */
export const opensOwnPage = (event: FalconEvent) => !seedIds.has(event.id);

/**
 * The events of the Overview from the live event store, newest first: the ones nobody acknowledged yet, or
 * those of the picked History dates. The stats bar, the map and Needs attention all read this list, so an
 * acknowledgement or a report from the field shows everywhere at once. Only threats the role may see.
 */
export function useOverviewEvents(): FalconEvent[] {
  const { events } = useEvents();
  const { accountLabel } = useAppContext();
  const { timeMode, historyRange } = useOverview();
  const role = getRoleFromAccountLabel(accountLabel);
  const threats = useMemo(() => THREAT_IDS.filter((id) => canThreat(role, id, 'events.view')), [role]);
  return useMemo(() => eventsInWindow(events, { mode: timeMode, range: historyRange }, threats), [events, timeMode, historyRange, threats]);
}
