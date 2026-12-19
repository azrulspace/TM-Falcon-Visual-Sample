/**
 * Field Team mode hooks. The session role comes from the app context, which reads `sessionStore`;
 * tasks and AI assist are derived from the stores that already exist.
 */
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { useRollers, useDeterrent } from '@/features/deterrent/store';
import { PREDICTIONS } from '@/features/predictive/data';
import { todayMyt } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import { DEFAULT_SITE_ID } from '@/features/sites/config';
import { useSites } from '@/features/sites/hooks';
import { getServerNow } from '@/lib/dateTime';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { eventsOfThreat } from '@/features/threats/analytics';
import { zoneTables } from '@/features/threats/hotspots/zones';
import { fieldInspectionStore } from './inspectionStore';
import { aiInsights, deriveTasks, eventsByArea, openRequestsByStreet, teamOf } from './rules';
import { fieldSettingsStore } from './settingsStore';
import { sessionStore } from './store';
import type { SessionRole } from './types';

/** The session role: the actual user, the role viewed as, and the switch. */
export function useSession() {
  const { actualUser, viewAsRole, impersonating, accountLabel } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const { viewAsTeam } = useSyncExternalStore(sessionStore.subscribe, sessionStore.getSnapshot, sessionStore.getSnapshot);
  const setViewAsRole = useCallback((next: SessionRole, team?: string | null) => sessionStore.setViewAsRole(next, actualUser, team), [actualUser]);
  const resetRole = useCallback(() => sessionStore.resetRole(), []);
  return { actualUser, viewAsRole, role, impersonating, team: teamOf(actualUser, role, viewAsTeam ?? null), setViewAsRole, resetRole };
}

/** Field Team settings: the inspection checklist and the AI assist sources. */
export function useFieldSettings() {
  return useSyncExternalStore(fieldSettingsStore.subscribe, fieldSettingsStore.getSnapshot, fieldSettingsStore.getSnapshot);
}

/**
 * The AI assist cards of Animal and rodent (the only forecast with streets), with the facts of the
 * sources an Admin turned on.
 */
export function useAiInsights() {
  const { aiSources } = useFieldSettings();
  const { events } = useEvents();
  const { requests } = usePreventive();
  const areaCounts = useMemo(() => (aiSources.eventDensity ? eventsByArea(zoneTables(eventsOfThreat(events, 'animal')).areas.rows) : undefined), [aiSources.eventDensity, events]);
  const requestCounts = useMemo(() => (aiSources.openRequests ? openRequestsByStreet(requests) : undefined), [aiSources.openRequests, requests]);
  return useMemo(() => aiInsights(PREDICTIONS.animal?.streets ?? [], undefined, { eventsByArea: areaCounts, openRequestsByStreet: requestCounts }), [areaCounts, requestCounts]);
}

export function useFieldInspections() {
  return useSyncExternalStore(fieldInspectionStore.subscribe, fieldInspectionStore.getSnapshot, fieldInspectionStore.getSnapshot);
}

/** Tasks of a team (all teams when null), derived from requests, inspections and Field reports. */
export function useTasks(team: string | null) {
  const { requests } = usePreventive();
  const { inspections } = useDeterrent();
  const rollers = useRollers();
  const { events } = useEvents();
  const fieldInspections = useFieldInspections();
  const today = todayMyt(getServerNow());
  return useMemo(
    () =>
      deriveTasks(
        {
          requests,
          inspections,
          fieldInspections: fieldInspections.records,
          events,
          rollerCable: new Map(rollers.map((row) => [row.key, { cableId: row.cableId, code: row.code }])),
          today,
        },
        team,
      ),
    [requests, inspections, fieldInspections, events, rollers, today, team],
  );
}

/** The site of the field app: the site picked in the header, by name, or the default site. */
export function useFieldSiteId() {
  const { selectedSite } = useAppContext();
  const { sites } = useSites();
  return sites.find((site) => site.name === selectedSite && !site.isSystem)?.id ?? DEFAULT_SITE_ID;
}
