import { useEffect, useMemo } from 'react';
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
import { ProtectedCablesPage } from '@/features/deterrent/ProtectedCablesPage';
import { RollerInventoryPage } from '@/features/deterrent/RollerInventoryPage';
import { ActionHistoryPage } from '@/features/preventive/ActionHistoryPage';
import { RequestsPage } from '@/features/preventive/RequestsPage';
import { SchedulePage } from '@/features/preventive/SchedulePage';
import { isOpenRequest } from '@/features/preventive/rules';
import { usePreventive } from '@/features/preventive/store';
import { WorkflowPage } from '@/features/preventive/WorkflowPage';
import { eventsOfThreat, threatAnalytics } from '@/features/threats/analytics';
import { getServerNow } from '@/lib/dateTime';
import { THREAT_MESSAGES } from '@/features/threats/config';
import { DeterrentMethodsPage } from '@/features/threats/pages/DeterrentMethodsPage';
import { LiveCameraPage } from '@/features/threats/pages/LiveCameraPage';
import { canOpenPage, canThreat, canViewThreat, firstPage, isThreatId, threatById, threatOfDevice, threatPage, threatPath, threatSection, threatSections } from '@/features/threats/rules';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageBar } from '@/features/threats/ThreatPageBar';
import { ThreatPageHeader, type ThreatSummaryCell } from '@/features/threats/ThreatPageHeader';
import { AnalyticsTab } from '@/features/threats/tabs/AnalyticsTab';
import { BehaviourTab } from '@/features/threats/tabs/BehaviourTab';
import { HotspotsTab } from '@/features/threats/tabs/HotspotsTab';
import { InstallationRecordsTab } from '@/features/threats/tabs/InstallationRecordsTab';
import type { ThreatId, ThreatSection } from '@/features/threats/types';

/** The three sections of every threat page, in order (developer meeting, Dec 2026). */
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
  protections: ['deterrent', 'installations'],
};

/**
 * Threat page (structure agreed with the developers, Dec 2026): Analysis, Deterrent and
 * Preventive, each with its own pages. Every page reads records by the threat kept on them.
 * A role without access to the threat gets Access denied; locked pages say why.
 */
export default function ThreatPage() {
  const { threatId, section, page } = useParams<{ threatId: string; section?: string; page?: string }>();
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

  const threatEvents = useMemo(() => (valid ? eventsOfThreat(events, threatId) : []), [events, threatId, valid]);
  const devices = useMemo(() => (valid ? richDevices.filter((device) => (device.threatId ?? threatOfDevice(device.identifier)) === threatId) : []), [richDevices, threatId, valid]);
  const siteIds = useMemo(() => [...new Set(devices.flatMap((device) => (device.siteId ? [device.siteId] : [])))], [devices]);
  const requests = useMemo(() => preventive.requests.filter((item) => item.threatId === threatId), [preventive.requests, threatId]);
  const workflow = useMemo(() => preventive.workflow.filter((item) => item.threatId === threatId), [preventive.workflow, threatId]);

  if (!valid || !threat) return <AccessDenied pageTitle="Threat" message="This threat does not exist." />;
  if (!canViewThreat(role, threat.id)) return <AccessDenied pageTitle={threat.name} message={THREAT_MESSAGES.noAccess} />;
  const id: ThreatId = threat.id;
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
    cells.push({ key: 'pending', label: 'Not acknowledged', value: String(threatEvents.filter((event) => event.state === 'New').length), to: `${threatPath(id, 'analysis', 'events')}?ack=pending`, icon: AlertCircle, iconClass: 'text-status-warning' });
    cells.push({ key: 'high', label: 'High risk', value: String(threatEvents.filter((event) => effectiveRiskKey(event) === 'high').length), to: `${threatPath(id, 'analysis', 'events')}?risk=high`, icon: ShieldAlert, iconClass: 'text-severity-critical' });
    cells.push({ key: 'cameras', label: 'Cameras online', value: `${cameras.filter((device) => device.connectivityState === 'online').length} of ${cameras.length}`, to: has('live') ? threatPath(id, 'analysis', 'live') : threatPath(id, 'analysis', 'events'), icon: Video, iconClass: 'text-status-online' });
  }
  if (canThreat(role, id, 'preventive.view') && has('requests'))
    cells.push({ key: 'requests', label: 'Open installation requests', value: String(requests.filter(isOpenRequest).length), to: threatPath(id, 'preventive', 'requests'), icon: ClipboardList, iconClass: 'text-status-info' });
  else if (canThreat(role, id, 'preventive.view') && has('workflow'))
    cells.push({ key: 'workflow', label: 'Open preventive work', value: String(workflow.filter((item) => item.stage !== 'Done').length), to: threatPath(id, 'preventive', 'workflow'), icon: ListChecks, iconClass: 'text-status-info' });
  else if (canThreat(role, id, 'events.view'))
    // No preventive section yet: the fourth cell keeps the strip at four, with a count that is computed, not invented.
    cells.push({ key: 'week', label: 'Events, last 7 days', value: String(threatAnalytics(threatEvents, [], getServerNow()).last7d), to: `${threatPath(id, 'analysis', 'events')}?time=7d`, icon: CalendarDays, iconClass: 'text-status-info' });

  // Open work per page, shown on the page tab so it matches the header cell it explains.
  const pageCount = (pageId: string) => {
    const open = pageId === 'requests' ? requests.filter(isOpenRequest).length : pageId === 'workflow' ? workflow.filter((item) => item.stage !== 'Done').length : 0;
    return open || undefined;
  };
  const canCreate = canCreateManualEvent(role) && manualEventsStore.available;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1920px] flex-col gap-6 pb-8 animate-in fade-in duration-200">
      <ThreatPageHeader threat={threat} cells={cells} sectionLabel={current.label} description={current.description} />

      <div className="flex flex-col">
        {/* Every threat shows the same three sections; one that is not defined yet stays visible but disabled. */}
        <TabNav
          label={`${threat.name} sections`}
          activeKey={current.id}
          tabs={ALL_SECTIONS.map(({ id: sectionId, label }) => {
            const defined = sections.find((item) => item.id === sectionId);
            return defined
              ? { key: sectionId, label, route: threatPath(id, sectionId, firstPage(role, id, defined).id) }
              : { key: sectionId, label, route: '', disabled: true, hint: THREAT_MESSAGES.notDefined };
          })}
        />

        {current.pages.length > 1 && (
          <div role="tablist" aria-label={`${current.label} pages`} className="mb-4 flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-0.5 no-scrollbar">
            {current.pages.map((item) => {
              const active = item.id === currentPage.id;
              const locked = !canOpenPage(role, id, item);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => navigate(threatPath(id, current.id, item.id))}
                  className={cn(
                    'flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                    isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs',
                    active ? 'bg-card font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {locked && <Lock className="size-3 shrink-0" aria-label="Locked" />}
                  {item.label}
                  {pageCount(item.id) !== undefined && (
                    <span className={cn('rounded-full px-1.5 font-mono text-xs tabular-nums', active ? 'bg-muted text-foreground' : 'bg-card text-muted-foreground')}>{pageCount(item.id)}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {!allowed ? (
          <ThreatEmptyState locked title="No access" message={THREAT_MESSAGES.pageLocked(currentPage.label, threat.name)} />
        ) : currentPage.id === 'live' ? (
          <LiveCameraPage threat={threat} devices={devices} events={threatEvents} description={currentPage.description} />
        ) : currentPage.id === 'events' ? (
          <div className="flex flex-col gap-4">
            <ThreatPageBar
              description={currentPage.description}
              meta={`${threatEvents.length} ${threatEvents.length === 1 ? 'event' : 'events'}, ${threatEvents.filter((event) => event.origin === 'manual').length} manual.`}
              actions={
                canCreate && (
                  <Button size="sm" onClick={() => navigate(`/events/new?threat=${id}`)} className={cn('gap-1.5 font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
                    <Plus className={isTablet ? 'size-4' : 'size-3.5'} />
                    Create event
                  </Button>
                )
              }
            />
            {threatEvents.length ? <EventInbox key={id} threatId={id} /> : <ThreatEmptyState title="No events" message={THREAT_MESSAGES.noEvents} />}
          </div>
        ) : currentPage.id === 'history' ? (
          <AnalyticsTab events={threatEvents} description={currentPage.description} />
        ) : currentPage.id === 'behaviour' ? (
          <BehaviourTab events={threatEvents} description={currentPage.description} />
        ) : currentPage.id === 'hotspots' ? (
          <HotspotsTab threat={threat} events={threatEvents} role={role} description={currentPage.description} />
        ) : currentPage.id === 'inventory' ? (
          <RollerInventoryPage threat={threat} role={role} description={currentPage.description} />
        ) : currentPage.id === 'cables' ? (
          <ProtectedCablesPage threat={threat} requests={requests} description={currentPage.description} />
        ) : currentPage.id === 'effectiveness' ? (
          <EffectivenessPage threat={threat} events={threatEvents} role={role} description={currentPage.description} />
        ) : currentPage.id === 'design' ? (
          <DesignReferencesPage description={currentPage.description} />
        ) : currentPage.id === 'schedule' ? (
          <SchedulePage threat={threat} requests={requests} events={threatEvents} role={role} description={currentPage.description} />
        ) : currentPage.id === 'actions' ? (
          <ActionHistoryPage threat={threat} requests={requests} workflow={workflow} description={currentPage.description} />
        ) : currentPage.id === 'installations' ? (
          <InstallationRecordsTab threat={threat} requests={requests} description={currentPage.description} />
        ) : currentPage.id === 'methods' ? (
          <DeterrentMethodsPage threat={threat} description={currentPage.description} />
        ) : currentPage.id === 'requests' ? (
          <RequestsPage threat={threat} requests={requests} events={threatEvents} role={role} siteIds={siteIds.length ? siteIds : ['site-tpg']} description={currentPage.description} />
        ) : (
          <WorkflowPage key={id} threat={threat} items={workflow} events={threatEvents} role={role} description={currentPage.description} byKind={has('inventory')} />
        )}
      </div>
    </div>
  );
}
