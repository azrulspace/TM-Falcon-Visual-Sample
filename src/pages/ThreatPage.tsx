import { useEffect, useMemo } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { TabNav } from '@/components/common/TabNav';
import { useAppContext } from '@/contexts/AppContext';
import { useAssets as useDeviceContext } from '@/contexts/AssetsContext';
import { useCases } from '@/contexts/CasesContext';
import { useEvents } from '@/contexts/EventsContext';
import { effectiveRiskKey } from '@/data/eventSelectors';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { CaseQueue } from '@/pages/Cases';
import { EventInbox } from '@/pages/Events';
import { casesOfThreat, eventsOfThreat } from '@/features/threats/analytics';
import { THREAT_MESSAGES, THREAT_TABS } from '@/features/threats/config';
import { buildThreatConfigurations, canOpenTab, canThreat, canViewThreat, configureDisabledReason, isThreatId, isThreatTab, threatById, threatOfDevice } from '@/features/threats/rules';
import { ThreatEmptyState } from '@/features/threats/ThreatEmptyState';
import { ThreatPageHeader } from '@/features/threats/ThreatPageHeader';
import { AnalyticsTab } from '@/features/threats/tabs/AnalyticsTab';
import { AssetsTab } from '@/features/threats/tabs/AssetsTab';
import { ConfigurationTab } from '@/features/threats/tabs/ConfigurationTab';
import { DevicesTab } from '@/features/threats/tabs/DevicesTab';
import { ProtectionsTab } from '@/features/threats/tabs/ProtectionsTab';
import type { ThreatFunction } from '@/features/threats/types';

/** One independent configuration per threat (rules are decided in a separate story). */
const CONFIGURATIONS = buildThreatConfigurations();

/**
 * Threat page (TFV 357): Analytics, Configuration, Assets, Devices, Protections, Events and Cases
 * for one threat. Every tab reads records by the threat kept on them (FR 4). A role without access
 * to the threat gets Access denied, also on a direct link; locked tabs show why.
 */
export default function ThreatPage() {
  const { threatId, tab } = useParams<{ threatId: string; tab?: string }>();
  const { accountLabel } = useAppContext();
  const role = getRoleFromAccountLabel(accountLabel);
  const { events } = useEvents();
  const { cases } = useCases();
  const { richDevices } = useDeviceContext();
  const valid = isThreatId(threatId);
  const threat = valid ? threatById(threatId) : null;

  useEffect(() => {
    if (threat) document.title = `${threat.name} - FALCON`;
  }, [threat]);

  const threatEvents = useMemo(() => (valid ? eventsOfThreat(events, threatId) : []), [events, threatId, valid]);
  const threatCases = useMemo(() => (valid ? casesOfThreat(cases, threatId) : []), [cases, threatId, valid]);
  const threatDevices = useMemo(
    () => (valid ? richDevices.filter((device) => (device.threatId ?? threatOfDevice(device.identifier)) === threatId) : []),
    [richDevices, threatId, valid],
  );
  const siteIds = useMemo(() => [...new Set(threatDevices.flatMap((device) => (device.siteId ? [device.siteId] : [])))], [threatDevices]);

  if (!valid || !threat) return <AccessDenied pageTitle="Threat" message="This threat does not exist." />;
  if (!canViewThreat(role, threat.id)) return <AccessDenied pageTitle={threat.name} message={THREAT_MESSAGES.noAccess} />;
  if (!isThreatTab(tab)) return <Navigate to={`/threats/${threat.id}/analytics`} replace />;

  const allowed = (fn: ThreatFunction) => canThreat(role, threat.id, fn);
  const summary = {
    notAcknowledged: threatEvents.filter((event) => event.state === 'New').length,
    highRisk: threatEvents.filter((event) => effectiveRiskKey(event) === 'high').length,
    openCases: threatCases.filter((item) => item.status !== 'Closed').length,
    devicesOnline: threatDevices.filter((device) => device.connectivityState === 'online').length,
    devicesTotal: threatDevices.length,
  };
  const counts: Partial<Record<string, number>> = {
    devices: threatDevices.length,
    events: threatEvents.length,
    cases: threatCases.length,
  };
  const open = canOpenTab(role, threat.id, tab);
  const tabLabel = THREAT_TABS.find((item) => item.id === tab)!.label;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1920px] flex-col gap-6 pb-8 animate-in fade-in duration-200">
      <ThreatPageHeader threat={threat} summary={summary} allowed={allowed} />

      <div>
        <TabNav
          label={`${threat.name} sections`}
          activeKey={tab}
          tabs={THREAT_TABS.map((item) => {
            const locked = !canOpenTab(role, threat.id, item.id);
            return {
              key: item.id,
              label: item.label,
              route: `/threats/${threat.id}/${item.id}`,
              count: locked ? undefined : counts[item.id],
              icon: locked ? <Lock className="size-3 shrink-0" strokeWidth={1.5} aria-label="Locked" /> : undefined,
            };
          })}
        />

        {!open ? (
          <ThreatEmptyState locked title="No access" message={THREAT_MESSAGES.tabLocked(tabLabel, threat.name)} />
        ) : tab === 'analytics' ? (
          <AnalyticsTab events={threatEvents} cases={threatCases} />
        ) : tab === 'configuration' ? (
          <ConfigurationTab threat={threat} config={CONFIGURATIONS[threat.id]} disabledReason={configureDisabledReason(role, threat.id, CONFIGURATIONS[threat.id].rules.length > 0)} />
        ) : tab === 'assets' ? (
          <AssetsTab threat={threat} siteIds={siteIds} />
        ) : tab === 'devices' ? (
          <DevicesTab threat={threat} devices={threatDevices} canManage={allowed('devices.manage')} />
        ) : tab === 'protections' ? (
          <ProtectionsTab threat={threat} canManage={allowed('protections.manage')} />
        ) : tab === 'events' ? (
          threatEvents.length ? <EventInbox key={threat.id} threatId={threat.id} /> : <ThreatEmptyState title="No events" message={THREAT_MESSAGES.noEvents} />
        ) : threatCases.length ? (
          <CaseQueue key={threat.id} threatId={threat.id} />
        ) : (
          <ThreatEmptyState title="No cases" message={THREAT_MESSAGES.noCases} />
        )}
      </div>
    </div>
  );
}
