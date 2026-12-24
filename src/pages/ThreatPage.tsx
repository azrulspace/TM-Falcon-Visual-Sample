import { useEffect, useMemo, useRef } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, CalendarDays, ListChecks, Lock, Plus, ShieldAlert, Video } from 'lucide-react';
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
import { isOpenRequest } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import { WorkflowPage } from '@/features/preventive/WorkflowPage';
import { DEFAULT_SITE_ID } from '@/features/sites/config';
import { useSelectedSite } from '@/features/sites/hooks';
import { ofSite } from '@/features/sites/rules';
import { eventsOfThreat, threatAnalytics } from '@/features/threats/analytics';
import { getServerNow } from '@/lib/dateTime';
import { ThreatPredictivePage } from '@/features/predictive/ThreatPredictivePage';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { movedThreatPath } from '@/features/threats/moved';
import { DeterrentMethodsPage } from '@/features/threats/pages/DeterrentMethodsPage';
import { LiveCameraPage } from '@/features/threats/pages/LiveCameraPage';
import { canOpenPage, canThreat, canViewThreat, eventListPath, firstPage, groupCount, isThreatId, threatById, threatOfDevice, threatPage, threatPagePath, threatPath, threatSection, threatSections, usesWorkbench } from '@/features/threats/rules';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { SummaryPage } from '@/features/threats/pages/SummaryPage';
import { ThreatPageBar, ThreatPageTitle } from '@/features/threats/ThreatPageBar';
import { ThreatPageSteps, type ThreatStep } from '@/features/threats/ThreatPageSteps';
import { ThreatCompactHeader } from '@/features/threats/ThreatCompactHeader';
import { ThreatPageHeader, type ThreatSummaryCell } from '@/features/threats/ThreatPageHeader';
import { HistoryPage } from '@/features/threats/history/HistoryPage';
import { HotspotsPage } from '@/features/threats/hotspots/HotspotsPage';
import type { ThreatId, ThreatSection } from '@/features/threats/types';

/** The three sections of Construction and Theft and vandalism, in order (developer meeting, Dec 2026). */
const ALL_SECTIONS: ReadonlyArray<{ id: ThreatSection; label: string }> = [
  { id: 'analysis', label: 'Analysis' },
  { id: 'deterrent', label: 'Deterrent' },
  { id: 'preventive', label: 'Preventive' },
];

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

/**
 * Threat page. Animal and rodent is grouped into Patterns, Events and Protection under a short
 * header; the other threats have Analysis, Deterrent and Preventive (developers, Dec 2026). Every page reads records by the threat kept on them.
 * A role without access to the threat gets Access denied; locked pages say why.
 */
export default function ThreatPage() {
  const { threatId, section, page, reference } = useParams<{ threatId: string; section?: string; page?: string; reference?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { accountLabel, selectedSite: siteName } = useAppContext();
  const siteId = useSelectedSite()?.id;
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

  // A tab can be pressed anywhere on a long page, so the next page has to open at its top.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.closest('main')?.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Animal and rodent keeps to the site picked in the page header. History (all of Malaysia) and Design references do not.
  const bySite = valid && usesWorkbench(threatId);
  const allThreatEvents = useMemo(() => (valid ? eventsOfThreat(events, threatId) : []), [events, threatId, valid]);
  const threatEvents = useMemo(() => (bySite ? ofSite(allThreatEvents, siteId) : allThreatEvents), [allThreatEvents, bySite, siteId]);
  const devices = useMemo(() => {
    const own = valid ? richDevices.filter((device) => (device.threatId ?? threatOfDevice(device.identifier)) === threatId) : [];
    return bySite ? ofSite(own, siteId) : own;
  }, [richDevices, threatId, valid, bySite, siteId]);
  const requests = useMemo(() => ofSite(preventive.requests, siteId).filter((item) => item.threatId === threatId), [preventive.requests, threatId, siteId]);
  // "Request rollers here" on an event names that event, also when it belongs to another site.
  const askedEvent = new URLSearchParams(location.search).get('event');
  const requestEvents = useMemo(() => allThreatEvents.filter((event) => (siteId && event.siteId === siteId) || event.id === askedEvent), [allThreatEvents, siteId, askedEvent]);
  const workflow = useMemo(() => preventive.workflow.filter((item) => item.threatId === threatId), [preventive.workflow, threatId]);

  if (!valid || !threat) return <AccessDenied pageTitle="Threat" message="This threat does not exist." />;
  if (!canViewThreat(role, threat.id)) return <AccessDenied pageTitle={threat.name} message={THREAT_MESSAGES.noAccess} />;
  const id: ThreatId = threat.id;
  const moved = movedThreatPath(location.pathname, location.search);
  if (moved) return <Navigate to={moved} state={location.state} replace />;
  const sections = threatSections(id);
  if (section && LEGACY[section] && !threatSection(id, section)) {
    const [toSection, toPage] = LEGACY[section];
    const target = threatPage(id, toSection, toPage) ? threatPath(id, toSection as 'analysis', toPage) : threatPath(id, 'analysis');
    return <Navigate to={target} replace />;
  }
  const current = threatSection(id, section);
  if (!current) return <Navigate to={threatPath(id, sections[0].id, firstPage(role, id, sections[0]).id)} replace />;
  const currentPage = threatPage(id, current.id, page);
  if (!currentPage) return <Navigate to={threatPath(id, current.id, firstPage(role, id, current).id)} replace />;

  const allowed = canOpenPage(role, id, currentPage);
  const has = (pageId: string) => sections.some((item) => item.pages.some((entry) => entry.id === pageId));
  const cameras = devices.filter((device) => device.type === 'Camera');
  const cells: ThreatSummaryCell[] = [];
  if (canThreat(role, id, 'events.view')) {
    cells.push({ key: 'pending', label: 'Not acknowledged', value: String(threatEvents.filter((event) => event.state === 'New').length), to: `${eventListPath(id)}?ack=pending`, icon: AlertCircle, tone: 'warning', hint: 'Waiting for an operator' });
    cells.push({ key: 'high', label: 'High risk', value: String(threatEvents.filter((event) => effectiveRiskKey(event) === 'high').length), to: `${eventListPath(id)}?risk=high`, icon: ShieldAlert, tone: 'critical', hint: 'AI or acknowledged level' });
    cells.push({ key: 'cameras', label: 'Cameras online', value: `${cameras.filter((device) => device.connectivityState === 'online').length} of ${cameras.length}`, to: has('live') ? threatPagePath(id, 'live') : eventListPath(id), icon: Video, tone: 'online', hint: 'Watching for this threat' });
  }
  if (canThreat(role, id, 'preventive.view') && has('workflow'))
    cells.push({ key: 'workflow', label: 'Open preventive work', value: String(workflow.filter((item) => item.stage !== 'Done').length), to: threatPagePath(id, 'workflow'), icon: ListChecks, tone: 'info', hint: 'To do or in progress' });
  else if (canThreat(role, id, 'events.view'))
    // No preventive section yet: the fourth cell keeps the strip at four, with a count that is computed, not invented.
    cells.push({ key: 'week', label: 'Events, last 7 days', value: String(threatAnalytics(threatEvents, [], getServerNow()).last7d), to: `${eventListPath(id)}?time=7d`, icon: CalendarDays, tone: 'info', hint: 'Camera and manual events' });

  // Open work per page, shown on the page tab so it matches the header cell it explains.
  const pageCount = (pageId: string) => {
    const open = pageId === 'workflow' ? workflow.filter((item) => item.stage !== 'Done').length : 0;
    return open || undefined;
  };
  const workbench = usesWorkbench(id);
  const openWork = {
    pending: canThreat(role, id, 'events.view') ? threatEvents.filter((event) => event.state === 'New').length : 0,
    openRequests: canThreat(role, id, 'preventive.view') ? requests.filter(isOpenRequest).length : 0,
  };
  // Create event and the new event lead back to this page, not to the last list of another threat.
  const openCreateEvent = () => {
    sessionStorage.setItem('last_inbox_url', location.pathname + location.search);
    navigate(`/events/new?threat=${id}${workbench && siteId ? `&site=${siteId}` : ''}`);
  };
  const createEvent = canCreateManualEvent(role) && manualEventsStore.available && (
    <Button size="sm" onClick={openCreateEvent} className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
      <Plus className={isTablet ? 'size-4' : 'size-3.5'} />
      Create event
    </Button>
  );

  // Every page the role can open, in reading order, for the trail and the previous and next links.
  const steps: Array<ThreatStep & { key: string }> = sections.flatMap((item) =>
    item.pages.filter((entry) => canOpenPage(role, id, entry)).map((entry) => ({ key: `${item.id}/${entry.id}`, label: entry.label, section: item.label, to: threatPath(id, item.id, entry.id) })),
  );
  const at = steps.findIndex((step) => step.key === `${current.id}/${currentPage.id}`);
  const crumbs = [
    { label: threat.name, to: threatPath(id, sections[0].id, firstPage(role, id, sections[0]).id) },
    { label: current.label, to: threatPath(id, current.id, firstPage(role, id, current).id) },
    { label: currentPage.label },
  ];

  return (
    <div ref={root} className={cn('mx-auto flex w-full min-w-0 max-w-[1920px] shrink-0 grow flex-col gap-6 pb-8 animate-in fade-in duration-200', workbench && (isTablet ? '[--sticky-top:6.5rem]' : '[--sticky-top:5.5rem]'))}>
      {/* Protection pages have their own main action, so Create event shows with Patterns and Events only. */}
      {workbench ? <ThreatCompactHeader name={threat.name} action={current.id !== 'protection' && createEvent} /> : <ThreatPageHeader threat={threat} crumbs={crumbs} cells={cells} />}

      <div className="flex flex-col">
        {/* Both tab rows of the workbench stay in view while the page scrolls. The negative offsets cover the padding of <main>. */}
        <div data-sticky-tabs={workbench || undefined} className={cn(workbench && 'sticky -top-4 z-30 -mx-4 mb-2 bg-background px-4 lg:-top-6 lg:-mx-6 lg:px-6')}>
        {/* The other threats show the same three sections; one that is not defined yet stays visible but disabled. */}
        <TabNav
          label={`${threat.name} sections`}
          activeKey={current.id}
          tabs={(workbench ? sections : ALL_SECTIONS).map(({ id: sectionId, label }) => {
            const defined = sections.find((item) => item.id === sectionId);
            return defined
              ? { key: sectionId, label, route: threatPath(id, sectionId, firstPage(role, id, defined).id), badge: workbench ? groupCount(sectionId, openWork) : undefined }
              : { key: sectionId, label, route: '', disabled: true, hint: THREAT_MESSAGES.notDefined };
          })}
        />

        {current.pages.length > 1 && (
          <div role="tablist" aria-label={`${current.label} pages`} className={cn(workbench ? 'mb-2' : 'mb-4', 'flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-0.5 no-scrollbar')}>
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

        {/* The selected page tab already shows the name, so here it is for screen readers only. */}
        {workbench && <h2 className="sr-only">{currentPage.label}</h2>}
        <ThreatPageTitle.Provider value={workbench ? null : currentPage.label}>
        {!allowed ? (
          <ThreatEmptyState locked title="No access" message={THREAT_MESSAGES.pageLocked(currentPage.label, threat.name)} />
        ) : currentPage.id === 'summary' ? (
          <SummaryPage events={threatEvents} requests={requests} devices={devices} role={role} siteId={siteId} siteName={siteName} description={currentPage.description} />
        ) : currentPage.id === 'live' ? (
          <LiveCameraPage threat={threat} devices={devices} events={threatEvents} siteName={workbench ? siteName : undefined} description={currentPage.description} />
        ) : currentPage.id === 'events' || currentPage.id === 'list' ? (
          <div className="flex flex-col gap-4">
            <ThreatPageBar
              description={currentPage.description}
              meta={`${threatEvents.length} ${threatEvents.length === 1 ? 'event' : 'events'}.`}
              actions={!workbench && createEvent}
            />
            {threatEvents.length ? <EventInbox key={`${id} ${workbench ? siteId : ''}`} threatId={id} siteId={workbench ? siteId : undefined} /> : <ThreatEmptyState title="No events" message={workbench ? THREAT_MESSAGES.noneAtSite('events for this threat', siteName) : THREAT_MESSAGES.noEvents} />}
          </div>
        ) : currentPage.id === 'history' ? (
          <HistoryPage />
        ) : workbench && siteId !== DEFAULT_SITE_ID && (currentPage.id === 'hotspots' || currentPage.id === 'predictive') ? (
          // Street and cabinet areas, tickets by cabinet and the forecast exist for one site only.
          <div className="flex flex-col gap-4">
            <ThreatPageBar description={currentPage.description} />
            <ThreatEmptyState title={currentPage.id === 'hotspots' ? 'No hotspots' : 'No prediction'} message={THREAT_MESSAGES.noneAtSite(currentPage.id === 'hotspots' ? 'hotspot data' : 'prediction data', siteName)} />
          </div>
        ) : currentPage.id === 'hotspots' ? (
          <HotspotsPage events={threatEvents} />
        ) : currentPage.id === 'predictive' ? (
          <ThreatPredictivePage threat={threat} description={currentPage.description} />
        ) : currentPage.id === 'inventory' ? (
          <RollerInventoryPage role={role} siteId={siteId} siteName={siteName} description={currentPage.description} />
        ) : currentPage.id === 'effectiveness' ? (
          <EffectivenessPage role={role} siteId={siteId} siteName={siteName} description={currentPage.description} />
        ) : currentPage.id === 'design' ? (
          <DesignReferencesPage reference={reference} description={currentPage.description} />
        ) : currentPage.id === 'methods' ? (
          <DeterrentMethodsPage threat={threat} description={currentPage.description} />
        ) : currentPage.id === 'requests' ? (
          <RequestsPage threat={threat} requests={requests} events={requestEvents} role={role} siteId={siteId ?? ''} siteName={siteName} description={currentPage.description} />
        ) : (
          <WorkflowPage key={id} threat={threat} items={workflow} events={threatEvents} role={role} description={currentPage.description} />
        )}
        </ThreatPageTitle.Provider>
      </div>

      {/* The pages of the workbench are tools, not steps: the tabs and the links in the content lead on. */}
      {at >= 0 && !workbench && <ThreatPageSteps previous={steps[at - 1] ?? null} next={steps[at + 1] ?? null} />}
    </div>
  );
}
