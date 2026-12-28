import { useMemo } from 'react';
import type { FalconEvent } from '@/data/events';
import { useDeterrent, useImpact, useRollers } from '@/features/deterrent/store';
import { todayMyt } from '@/features/preventive/rules';
import type { InstallationRequest } from '@/features/preventive/types';
import { getServerNow } from '@/lib/dateTime';
import type { UserRole } from '@/lib/permissions';
import { comingUp, todayRows, type TodayInput } from './today';

/** The waiting work of Animal and rodent, for its Needs action tab and page. */
export function useTodayRows(role: UserRole, events: FalconEvent[], cameras: TodayInput['cameras'], requests: InstallationRequest[]) {
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const impact = useImpact();
  const today = todayMyt(getServerNow());
  return useMemo(() => todayRows({ role, today, events, cameras, requests, rollers, inspections, impact }), [role, today, events, cameras, requests, rollers, inspections, impact]);
}

/** The planned work of the next days, for the Coming up card. */
export function useComingUp(role: UserRole, requests: InstallationRequest[]) {
  const rollers = useRollers();
  const { inspections } = useDeterrent();
  const impact = useImpact();
  const today = todayMyt(getServerNow());
  return useMemo(() => comingUp({ role, today, requests, rollers, inspections, impact }), [role, today, requests, rollers, inspections, impact]);
}
