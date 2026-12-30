import { useMemo } from 'react';
import type { FalconEvent } from '@/data/events';
import { useDeterrent, useImpact, useRollers } from '@/features/deterrent/store';
import { todayMyt } from '@/features/preventive/rules';
import type { InstallationRequest } from '@/features/preventive/types';
import { getServerNow } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { countWork, plannedWork, workItems, type TodayInput } from './today';

/** The work of Animal and rodent: every waiting record, the counts per kind, and the planned visits. */
export function useTodayWork(role: UserRole, events: FalconEvent[], cameras: TodayInput['cameras'], requests: InstallationRequest[]) {
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const impact = useImpact();
  const today = todayMyt(getServerNow());
  return useMemo(() => {
    const input = { role, now: getServerNow(), today, events, cameras, requests, rollers, inspections, impact };
    const items = workItems(input);
    return { items, rows: countWork(items, today), planned: plannedWork(input) };
  }, [role, today, events, cameras, requests, rollers, inspections, impact]);
}
