/**
 * Field Team mode hooks. The session role comes from the app context, which reads `sessionStore`;
 * tasks, AI risk areas and what a person sent are derived from the stores that already exist.
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { useRollers, useDeterrent } from '@/features/deterrent/store';
import { PREDICTIONS } from '@/features/predictive/data';
import { todayMyt } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import { DEFAULT_SITE_ID } from '@/features/sites/config';
import { useSites } from '@/features/sites/hooks';
import { getServerNow } from '@/lib/dateTime';
import { haversineDistanceMeters } from '@/lib/geo';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { eventsOfThreat } from '@/features/threats/analytics';
import { zoneTables } from '@/features/threats/hotspots/zones';
import { FIELD_CFG } from './config';
import { blockedStore } from './blockedStore';
import { fieldInspectionStore } from './inspectionStore';
import type { Point } from './place';
import { aiInsights, deriveTasks, eventsByArea, openRequestsByStreet, sentBy, teamOf } from './rules';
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

/** Field Team settings: the inspection checklist and the AI risk area sources. */
export function useFieldSettings() {
  return useSyncExternalStore(fieldSettingsStore.subscribe, fieldSettingsStore.getSnapshot, fieldSettingsStore.getSnapshot);
}

/**
 * The AI risk areas of Animal and rodent (the only forecast with streets), with the facts of the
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

/** The jobs that could not be done, with their reasons. */
export function useBlockedJobs() {
  return useSyncExternalStore(blockedStore.subscribe, blockedStore.getSnapshot, blockedStore.getSnapshot).records;
}

/** Tasks of a team (all teams when null), derived from requests and inspections. */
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
          rollerCable: new Map(rollers.map((row) => [row.key, { cableId: row.cableId, code: row.code, lat: row.lat, lng: row.lng }])),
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

/** The rollers of the site the field app is on. */
export function useSiteRollers() {
  const siteId = useFieldSiteId();
  const rollers = useRollers();
  return useMemo(() => rollers.filter((row) => row.siteId === siteId), [rollers, siteId]);
}

/** Everything the person in use sent from this site, newest first, with where each one stands. */
export function useSent() {
  const { actualUser } = useSession();
  const siteId = useFieldSiteId();
  const { events } = useEvents();
  const { requests } = usePreventive();
  const { inspections, observations } = useDeterrent();
  const rollers = useRollers();
  const blocked = useBlockedJobs();
  const me = actualUser?.name ?? '';
  return useMemo(
    () => sentBy({ events, requests, inspections, observations, blocked, rollers: new Map(rollers.map((row) => [row.key, { code: row.code, cableId: row.cableId, siteId: row.siteId }])) }, { me, siteId }),
    [events, requests, inspections, observations, blocked, rollers, me, siteId],
  );
}

/** Inspection requests of the site that still need a date. The Field role may schedule them. */
export function useInspectionsToSchedule() {
  const { inspections } = useDeterrent();
  const rollers = useSiteRollers();
  return useMemo(
    () => inspections.filter((item) => item.status === 'Requested').flatMap((inspection) => {
      const roller = rollers.find((row) => row.key === inspection.rollerKey);
      return roller ? [{ inspection, roller }] : [];
    }),
    [inspections, rollers],
  );
}

export type PositionState = 'off' | 'locating' | 'found' | 'outside' | 'denied' | 'unavailable';

/**
 * The position of the phone. A position far from the site is reported as outside and not given, so
 * a record never gets a place in another town; `anywhere` gives it all the same, to sort by distance.
 * `auto` asks once when the screen opens.
 */
export function useMyPosition(auto: boolean, anywhere = false) {
  const siteId = useFieldSiteId();
  const site = useSites().getSite(siteId);
  const [state, setState] = useState<PositionState>('off');
  const [position, setPosition] = useState<Point | null>(null);
  const centreLat = site?.lat ?? null;
  const centreLng = site?.lng ?? null;
  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState('unavailable');
      return;
    }
    setState('locating');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = { lat: coords.latitude, lng: coords.longitude };
        const inside = anywhere || centreLat === null || centreLng === null || haversineDistanceMeters(point, { lat: centreLat, lng: centreLng }) <= FIELD_CFG.siteReachM;
        setPosition(inside ? point : null);
        setState(inside ? 'found' : 'outside');
      },
      (failure) => setState(failure.code === failure.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }, [centreLat, centreLng, anywhere]);
  useEffect(() => {
    if (auto) locate();
    // Asks for the place once when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { state, position, locate, site: site ?? null };
}
