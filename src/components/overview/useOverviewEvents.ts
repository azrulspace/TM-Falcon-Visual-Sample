import { useMemo } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { useOverview } from '@/contexts/OverviewContext';
import { events as seedEvents, type FalconEvent } from '@/data/events';
import { countByThreat, eventsInWindow } from '@/data/overviewEvents';
import { THREATS } from '@/features/threats/config';
import { canThreat } from '@/features/threats/rules';
import type { ThreatDefinition, ThreatId } from '@/features/threats/types';
import { getRoleFromAccountLabel } from '@/lib/permissions';

const seedIds = new Set(seedEvents.map((event) => event.id));

/** An event created in this browser. The map popup reads the seed only, so this one opens its own page. */
export const opensOwnPage = (event: FalconEvent) => !seedIds.has(event.id);

export interface OverviewEvents {
  /** The threats the role may see, each with its number of events and whether it is shown. */
  threats: { threat: ThreatDefinition; count: number; on: boolean }[];
  /** The events of the threats that are on, the most urgent first. The map and the list both read this. */
  shown: FalconEvent[];
  /** History without dates: there is nothing to count yet. */
  needsDates: boolean;
}

/** The events of the Overview from the live event store, so an acknowledgement shows at once. */
export function useOverviewEvents(): OverviewEvents {
  const { events } = useEvents();
  const { accountLabel } = useAppContext();
  const { timeMode, historyRange, threatsOff } = useOverview();
  const role = getRoleFromAccountLabel(accountLabel);
  const visible = useMemo(() => THREATS.filter((threat) => canThreat(role, threat.id, 'events.view')), [role]);
  const inWindow = useMemo(() => eventsInWindow(events, { mode: timeMode, range: historyRange }, visible.map((threat) => threat.id)), [events, timeMode, historyRange, visible]);
  return useMemo(() => {
    const counts = countByThreat(inWindow ?? []);
    const isOn = (id: ThreatId) => !threatsOff.includes(id);
    return {
      threats: visible.map((threat) => ({ threat, count: counts[threat.id], on: isOn(threat.id) })),
      shown: (inWindow ?? []).filter((event) => isOn(event.threatId!)),
      needsDates: inWindow === null,
    };
  }, [visible, inWindow, threatsOff]);
}
