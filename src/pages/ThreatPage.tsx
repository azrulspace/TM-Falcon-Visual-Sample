import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, CalendarDays, ClipboardList, ListChecks, Lock, Plus, ShieldAlert, Video } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { TabNav } from '@/components/common/TabNav';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { useAssets as useDeviceContext } from '@/contexts/AssetsContext';
import { useEvents } from '@/contexts/EventsContext';
import { effectiveRiskKey } from '@/data/eventSelectors';
import { useUiMode } from '@/hooks/useUiMode';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { EventInbox } from '@/pages/Events';
import { canCreateManualEvent } from '@/features/manualEvents/rules';
import { manualEventsStore } from '@/features/manualEvents/store';
import { DesignReferencesPage } from '@/features/deterrent/DesignReferencesPage';
import { EffectivenessPage } from '@/features/deterrent/EffectivenessPage';
import { RollerInventoryPage } from '@/features/deterrent/RollerInventoryPage';
import { RequestsPage } from '@/features/preventive/RequestsPage';
import { SchedulePage } from '@/features/preventive/SchedulePage';
import { ANIMAL_HOME } from '@/features/preventive/paths';
import { isOpenRequest } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import { WorkflowPage } from '@/features/preventive/WorkflowPage';
import { eventsOfThreat, threatAnalytics } from '@/features/threats/analytics';
import { getServerNow } from '@/lib/dateTime';
import { ThreatPredictivePage } from '@/features/predictive/ThreatPredictivePage';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { useSiteLabel } from '@/features/assets/hooks';
import { DeterrentMethodsPage } from '@/features/threats/pages/DeterrentMethodsPage';
import { LiveCameraPage } from '@/features/threats/pages/LiveCameraPage';
import { TodayPage } from '@/features/threats/pages/TodayPage';
import { waitingCount } from '@/features/threats/today';
import { useTodayRows } from '@/features/threats/useTodayRows';
import { canOpenPage, canThreat, canViewThreat, firstPage, isThreatId, threatById, threatOfDevice, threatPage, threatPath, threatSection, threatSections } from '@/features/threats/rules';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar, ThreatPageTitle } from '@/features/threats/ThreatPageBar';
import { ThreatPageSteps, type ThreatStep } from '@/features/threats/ThreatPageSteps';
import { ThreatPageHeader, type ThreatSummaryCell } from '@/features/threats/ThreatPageHeader';
import { HistoryPage } from '@/features/threats/history/HistoryPage';
import { HotspotsPage } from '@/features/threats/hotspots/HotspotsPage';
import type { ThreatId, ThreatSection } from '@/features/threats/types';

/** The three sections of every threat page, in order (developer meeting, Dec 2026). */
const ALL_SECTIONS: ReadonlyArray<{ id: ThreatSection; label: string }> = [
  { id: 'analysis', label: 'Analysis' },
  { id: 'deterrent', label: 'Deterrent' },
  { id: 'preventive', label: 'Preventive' },
];

/** The tabs of Animal and rodent stay in view while the page scrolls, over the full width of <main>. The negative offsets undo its padding. */
const STICKY_TABS = 'print-hidden sticky -top-4 z-30 -mx-4 mb-4 flex flex-col gap-2 border-b border-border bg-background px-4 pb-2 lg:-top-6 lg:-mx-6 lg:px-6';
/** Their height, for anything else that sticks or scrolls into view under them (`--sticky-tabs`). */
const stickyTabsHeight = (isTablet: boolean) => ({ '--sticky-tabs': isTablet ? '7.25rem' : '5.75rem' }) as CSSProperties;

/** Old tab routes (TFV 357 first structure) and where they live now. */
const LEGACY: Record<string, [string, string]> = {
  analytics: ['analysis', 'history'],
  events: ['analysis', 'events'],
  cases: ['analysis', 'events'],
  devices: ['analysis', 'live'],
  configuration: ['analysis', 'history'],
  assets: ['analysis', 'history'],
  protections: ['deterrent', 'inventory'],
};

/** Pages that were joined into Rollers and cables (Dec 2026). Their old addresses still open. */
const JOINED: Record<string, string> = { installations: '', cables: '?view=cables' };

/**
 * Threat page (structure agreed with the developers, Dec 2026): Analysis, Deterrent and
 * Preventive, each with its own pages. Every page reads records by the threat kept on them.
 * Animal and rodent opens on Needs action, the waiting work, and has no summary strip on its other pages.
 * A role without access to the threat gets Access denied; locked pages say why.
 */
export default function ThreatPage() {
  const { threatId, section, page, reference } = useParams<{ threatId: string; section?: string; page?: string; reference?: string }>();
  const navigate = useNavigate();
  const { accountLabel } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const { isTablet } = useUiMode();
  const { events } = useEvents();
  const { richDevices } = useDeviceContext();
  const preventive = usePreventive();
  const valid = isThreatId(threatId);
  const threat = valid ? threatById(threatId) : null;

  useEffect(() => {
    if (threat) document.title = `${threat.name} - FALCON`;
  }, [threat]);

  // The tabs can be used far down a page, so the page they open starts at its top.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (threatId === 'animal') root.current?.closest('main')?.scrollTo({ top: 0 });
  }, [threatId, section, page]);

  const threatEvents = useMemo(() => (valid ? eventsOfThreat(events, threatId) : []), [events, threatId, valid]);
  const devices = useMemo(() => (valid ? richDevices.filter((device) => (device.threatId ?? threatOfDevice(device.identifier)) === threatId) : []), [richDevices, threatId, valid]);
  const siteId = devices.find((device) => device.siteId)?.siteId ?? 'site-tpg';
  const requests = useMemo(() => preventive.requests.filter((item) => item.threatId === threatId), [preventive.requests, threatId]);
  const workflow = useMemo(() => preventive.workflow.filter((item) => item.threatId === threatId), [preventive.workflow, threatId]);

  const cameras = useMemo(() => devices.filter((device) => device.type === 'Camera'), [devices]);
  const siteLabel = useSiteLabel();
  const waiting = useTodayRows(role, threatEvents, cameras, requests);

  if (!valid || !threat) return <AccessDenied pageTitle="Threat" message="This threat does not exist." />;
  if (!canViewThreat(role, threat.id)) return <AccessDenied pageTitle={threat.name} message={THREAT_MESSAGES.noAccess} />;
  const id: ThreatId = threat.id;
  const sections = threatSections(id);
  if (section && LEGACY[section] && !threatSection(id, section)) {
    const [toSection, toPage] = LEGACY[section];
    const target = threatPage(id, toSection, toPage) ? threatPath(id, toSection as 'analysis', toPage) : threatPath(id, 'analysis');
    return <Navigate to={target} replace />;
  }
  const isAnimal = id === 'animal';
  const canCreate = canCreateManualEvent(role) && manualEventsStore.available;
  const createEvent = canCreate && (
    <Button size="sm" onClick={() => navigate(`/events/new?threat=${id}`)} className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
      <Plus className={isTablet ? 'size-4' : 'size-3.5'} />
      Create event
    </Button>
  );
  // Every threat shows the same three sections; one that is not defined yet stays visible but disabled.
  const sectionTabs = (activeKey: string) => (
    <TabNav
      label={`${threat.name} sections`}
      activeKey={activeKey}
      className={isAnimal ? 'mb-0' : undefined}
      tabs={[
        ...(isAnimal ? [{ key: 'today', label: 'Needs action', route: ANIMAL_HOME, count: waitingCount(waiting) > 99 ? '99+' : waitingCount(waiting) || undefined }] : []),
        ...ALL_SECTIONS.map(({ id: sectionId, label }) => {
          const defined = sections.find((item) => item.id === sectionId);
          return defined
            ? { key: sectionId, label, route: threatPath(id, sectionId, firstPage(role, id, defined).id) }
            : { key: sectionId, label, route: '', disabled: true, hint: THREAT_MESSAGES.notDefined };
        }),
      ]}
    />
  );
  if (isAnimal && !section)
    return (
      <div ref={root} style={isAnimal ? stickyTabsHeight(isTablet) : undefined} className="mx-auto flex w-full min-w-0 max-w-[1920px] flex-col gap-6 pb-8 animate-in fade-in duration-200">
        <ThreatPageHeader threat={threat} crumbs={[{ label: threat.name }]} cells={[]} />
        <div className="flex flex-col">
          <div className={cn(STICKY_TABS, 'border-b-0 pb-0')}>{sectionTabs('today')}</div>
          <ThreatPageTitle.Provider value="Needs action">
            <TodayPage role={role} rows={waiting} events={threatEvents} requests={requests} site={siteLabel(siteId)} actions={createEvent} />
          </ThreatPageTitle.Provider>
        </div>
      </div>
    );
  const current = threatSection(id, section);
  if (!current) return <Navigate to={threatPath(id, sections[0].id, firstPage(role, id, sections[0]).id)} replace />;
  const currentPage = threatPage(id, current.id, page);
  if (!currentPage && page && page in JOINED && threatPage(id, 'deterrent', 'inventory')) return <Navigate to={`${threatPath(id, 'deterrent', 'inventory')}${JOINED[page]}`} replace />;
  if (!currentPage) return <Navigate to={threatPath(id, current.id, firstPage(role, id, current).id)} replace />;

  const allowed = canOpenPage(role, id, currentPage);
  const has = (pageId: string) => sections.some((item) => item.pages.some((entry) => entry.id === pageId));
  const cells: ThreatSummaryCell[] = [];
  if (canThreat(role, id, 'events.view')) {
    cells.push({ key: 'pending', label: 'Not acknowledged', value: String(threatEvents.filter((event) => event.state === 'New').length), to: `${threatPath(id, 'analysis', 'events')}?ack=pending`, icon: AlertCircle, tone: 'warning', hint: 'Waiting for an operator' });
    cells.push({ key: 'high', label: 'High risk', value: String(threatEvents.filter((event) => effectiveRiskKey(event) === 'high').length), to: `${threatPath(id, 'analysis', 'events')}?risk=high`, icon: ShieldAlert, tone: 'critical', hint: 'AI or acknowledged level' });
    cells.push({ key: 'cameras', label: 'Cameras online', value: `${cameras.filter((device) => device.connectivityState === 'online').length} of ${cameras.length}`, to: has('live') ? threatPath(id, 'analysis', 'live') : threatPath(id, 'analysis', 'events'), icon: Video, tone: 'online', hint: 'Watching for this threat' });
  }
  if (canThreat(role, id, 'preventive.view') && has('requests'))
    cells.push({ key: 'requests', label: 'Open installation requests', value: String(requests.filter(isOpenRequest).length), to: threatPath(id, 'preventive', 'requests'), icon: ClipboardList, tone: 'info', hint: 'Requested or approved' });
  else if (canThreat(role, id, 'preventive.view') && has('workflow'))
    cells.push({ key: 'workflow', label: 'Open preventive work', value: String(workflow.filter((item) => item.stage !== 'Done').length), to: threatPath(id, 'preventive', 'workflow'), icon: ListChecks, tone: 'info', hint: 'To do or in progress' });
  else if (canThreat(role, id, 'events.view'))
    // No preventive section yet: the fourth cell keeps the strip at four, with a count that is computed, not invented.
    cells.push({ key: 'week', label: 'Events, last 7 days', value: String(threatAnalytics(threatEvents, [], getServerNow()).last7d), to: `${threatPath(id, 'analysis', 'events')}?time=7d`, icon: CalendarDays, tone: 'info', hint: 'Camera and manual events' });

  // Open work per page, shown on the page tab so it matches the header cell it explains.
  const pageCount = (pageId: string) => {
    const open = pageId === 'requests' ? requests.filter(isOpenRequest).length : pageId === 'workflow' ? workflow.filter((item) => item.stage !== 'Done').length : 0;
    return open || undefined;
  };

  // Every page the role can open, in reading order, for the trail and the previous and next links.
  const steps: Array<ThreatStep & { key: string }> = sections.flatMap((item) =>
    item.pages.filter((entry) => canOpenPage(role, id, entry)).map((entry) => ({ key: `${item.id}/${entry.id}`, label: entry.label, section: item.label, to: threatPath(id, item.id, entry.id) })),
  );
  const at = steps.findIndex((step) => step.key === `${current.id}/${currentPage.id}`);
  const crumbs = [
    { label: threat.name, to: isAnimal ? ANIMAL_HOME : threatPath(id, sections[0].id, firstPage(role, id, sections[0]).id) },
    { label: current.label, to: threatPath(id, current.id, firstPage(role, id, current).id) },
    { label: currentPage.label },
  ];

  return (
    <div ref={root} style={isAnimal ? stickyTabsHeight(isTablet) : undefined} className="mx-auto flex w-full min-w-0 max-w-[1920px] flex-col gap-6 pb-8 animate-in fade-in duration-200">
      <ThreatPageHeader threat={threat} crumbs={crumbs} cells={isAnimal ? [] : cells} />

      <div className="flex flex-col">
        <div className={isAnimal ? STICKY_TABS : undefined}>
        {sectionTabs(current.id)}

        {current.pages.length > 1 && (
          <div role="tablist" aria-label={`${current.label} pages`} className={cn('flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-0.5 no-scrollbar', !isAnimal && 'mb-4')}>
            {current.pages.map((item) => {
              const active = item.id === currentPage.id;
              const locked = !canOpenPage(role, id, item);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={item.description}
                  onClick={() => navigate(threatPath(id, current.id, item.id))}
                  className={cn(
                    'flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                    isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs',
                    active ? 'bg-segment-active font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {locked && <Lock className="size-3 shrink-0" aria-label="Locked" />}
                  {item.label}
                  {pageCount(item.id) !== undefined && (
                    <span className="rounded-md bg-background px-1.5 font-mono text-xs tabular-nums text-muted-foreground">{pageCount(item.id)}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        </div>

        <ThreatPageTitle.Provider value={currentPage.label}>
        {!allowed ? (
          <ThreatEmptyState locked title="No access" message={THREAT_MESSAGES.pageLocked(currentPage.label, threat.name)} />
        ) : currentPage.id === 'live' ? (
          <LiveCameraPage threat={threat} devices={devices} events={threatEvents} description={currentPage.description} />
        ) : currentPage.id === 'events' ? (
          <div className="flex flex-col gap-4">
            <ThreatPageBar
              description={currentPage.description}
              meta={`${threatEvents.length} ${threatEvents.length === 1 ? 'event' : 'events'}.`}
              actions={createEvent}
            />
            {threatEvents.length ? <EventInbox key={id} threatId={id} /> : <ThreatEmptyState title="No events" message={THREAT_MESSAGES.noEvents} />}
          </div>
        ) : currentPage.id === 'history' ? (
          <HistoryPage />
        ) : currentPage.id === 'hotspots' ? (
          <HotspotsPage events={threatEvents} />
        ) : currentPage.id === 'predictive' ? (
          <ThreatPredictivePage threat={threat} description={currentPage.description} />
        ) : currentPage.id === 'inventory' ? (
          <RollerInventoryPage role={role} description={currentPage.description} />
        ) : currentPage.id === 'effectiveness' ? (
          <EffectivenessPage role={role} description={currentPage.description} />
        ) : currentPage.id === 'design' ? (
          <DesignReferencesPage reference={reference} description={currentPage.description} />
        ) : currentPage.id === 'schedule' ? (
          <SchedulePage requests={requests} role={role} description={currentPage.description} />
        ) : currentPage.id === 'methods' ? (
          <DeterrentMethodsPage threat={threat} description={currentPage.description} />
        ) : currentPage.id === 'requests' ? (
          <RequestsPage threat={threat} requests={requests} events={threatEvents} role={role} siteId={siteId} description={currentPage.description} />
        ) : (
          <WorkflowPage key={id} threat={threat} items={workflow} events={threatEvents} role={role} description={currentPage.description} />
        )}
        </ThreatPageTitle.Provider>
      </div>

      {/* Animal and rodent has its tabs in view all the time instead. */}
      {!isAnimal && at >= 0 && <ThreatPageSteps previous={steps[at - 1] ?? null} next={steps[at + 1] ?? null} />}
    </div>
  );
}
