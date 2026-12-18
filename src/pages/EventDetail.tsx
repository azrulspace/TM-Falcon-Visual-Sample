import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { EventDetailHeader } from '@/components/events/detail/EventDetailHeader';
import { EvidenceViewer } from '@/components/evidence/EvidenceViewer';
import { RiskAssessmentCard } from '@/components/common/RiskAssessmentCard';
import { LocationCard } from '@/components/events/detail/LocationCard';
import { KeyFactsCard } from '@/components/events/detail/KeyFactsCard';
import { DetectionSpecificationCard } from '@/components/events/detail/DetectionSpecificationCard';
import { RiskHistorySheet } from '@/components/events/detail/RiskHistorySheet';
import { VendorDataCard } from '@/components/events/detail/VendorDataCard';
import { AlertHistoryCard } from '@/components/events/detail/AlertHistoryCard';
import { EventTagHistoryCard } from '@/features/tags/event/EventTagHistoryCard';
import { EventTagsCard } from '@/features/tags/event/EventTagsCard';
import { tagsPreview } from '@/features/tags/store';
import { LightboxModal } from '@/components/events/dialogs/LightboxModal';
import { CreateCaseDialog } from '@/components/events/dialogs/CreateCaseDialog';
import { DismissEventDialog } from '@/components/events/dialogs/DismissEventDialog';
import { AssignEventDialog } from '@/components/events/dialogs/AssignEventDialog';
import { ResolveEventDialog } from '@/components/events/dialogs/ResolveEventDialog';
import { VendorDataDialog } from '@/components/events/dialogs/VendorDataDialog';
import { KeyboardShortcutsDialog } from '@/components/events/dialogs/KeyboardShortcutsDialog';
import { findEventByRouteId } from '@/data/events';
import { AccessDenied } from '@/components/common/AccessDenied';
import { ManualEvidenceCard } from '@/features/manualEvents/ManualEvidenceCard';
import { EventPreventiveCard } from '@/features/preventive/EventPreventiveCard';
import { EventZoneCard } from '@/features/threats/EventZoneCard';
import { canThreat } from '@/features/threats/rules';
import { useEvents } from '@/contexts/EventsContext';
import { useAppContext } from '@/contexts/AppContext';
import { useEventDetail } from '@/hooks/useEventDetail';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import type { FalconEvent } from '@/data/events';
import { AcknowledgeDialog } from '@/features/eventRisk/AcknowledgeDialog';
import { canAcknowledge, historyLine } from '@/features/eventRisk/rules';
import { Button } from '@/components/ui/button';
import { Briefcase, ArrowLeft, Video, AlertTriangle } from 'lucide-react';
import { formatEventDate } from '@/lib/dateTime';
import { formatId } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import type { EventDetailViewModel, RiskHistoryEntry } from '@/types/eventDetail';

export default function EventDetail() {
  const { id: routeId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { events } = useEvents();
  // The route takes the uuid or the code (E1). Everything below works with the code.
  const id = findEventByRouteId(events, routeId)?.id ?? routeId;
  const { accountLabel } = useAppContext();
  const { isTablet, orientation, viewportWidth } = useUiMode();
  // The right rail starts at the xl breakpoint. The Tags card is mounted in one place only.
  const hasRail = viewportWidth >= 1280;
  const isPortrait = isTablet && orientation === 'portrait';

  const canAck = canAcknowledge(getRoleFromAccountLabel(accountLabel));

  // Load canonical ViewModel & neighbors via useEventDetail
  const {
    viewModel,
    neighbors,
  } = useEventDetail({
    eventId: id,
    listContextIds: (location.state as { eventIds?: string[] } | null)?.eventIds,
  });

  // Fallback to active store event if viewModel is not ready
  const rawEvent = useMemo(() => {
    if (!id) return null;
    return events.find((e) => e.id.toLowerCase() === id.toLowerCase()) || null;
  }, [events, id]);

  const event = viewModel || rawEvent;
  // A manual event (TFV 358): no device, no AI assessment, uploaded evidence, a creator.
  const isManual = rawEvent?.origin === 'manual';
  const manualFacts = isManual && rawEvent ? { createdBy: rawEvent.createdBy ?? '', createdAt: rawEvent.createdAt ?? '' } : null;

  // Dialog states
  const [createCaseOpen, setCreateCaseOpen] = useState(false);
  const [dismissOpen, setDismissOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [vendorDataOpen, setVendorDataOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxFrame, setLightboxFrame] = useState(0);
  const [ackOpen, setAckOpen] = useState(false);

  // Risk assessment (TFV 342): the AI level never changes; the level set at acknowledge is read only.
  const riskHistoryTriggerRef = useRef<HTMLButtonElement>(null);
  const [historySheetOpen, setHistorySheetOpen] = useState(() => new URLSearchParams(window.location.search).get('openHistory') === '1');
  // The history panel opens on every change from the risk card, and on Tags from the Tags card.
  const [historyFilter, setHistoryFilter] = useState<'all' | 'tags'>('all');
  const historyReturnRef = useRef<HTMLButtonElement | null>(null);
  const aiRisk = viewModel?.aiRisk ?? null;
  const riskAck = rawEvent?.riskAck ?? null;
  const riskHistory = useMemo<RiskHistoryEntry[]>(() => {
    const entries: RiskHistoryEntry[] = [];
    if (riskAck)
      entries.push({
        id: 'risk-ack',
        kind: 'acknowledged',
        riskLevel: riskAck.level,
        previousLevel: riskAck.aiLevel === 'Critical' ? null : riskAck.aiLevel,
        summaryOrNote: historyLine({ eventId: rawEvent?.id ?? '', ...riskAck }),
        reason: riskAck.reason ?? null,
        actor: riskAck.by,
        timestamp: riskAck.at,
      });
    if (aiRisk && aiRisk.status === 'done' && aiRisk.riskLevel)
      entries.push({
        id: 'risk-ai',
        kind: 'ai_generated',
        riskLevel: aiRisk.riskLevel,
        summaryOrNote: aiRisk.summary ?? '',
        actor: 'AI',
        timestamp: aiRisk.analyzedAt ?? new Date(viewModel?.capturedAt ?? 0).toISOString(),
        confidence: aiRisk.confidence,
        probabilities: aiRisk.probabilities,
        model: aiRisk.model,
      });
    return entries;
  }, [riskAck, aiRisk, rawEvent?.id, viewModel?.capturedAt]);

  // Live update and conflict handling
  const [updatedNotice, setUpdatedNotice] = useState<{ time: string; changes: string[] } | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const prevEventRef = useRef<{
    id: string;
    priority: string;
    caseId: string | null;
    status: string;
  } | null>(null);

  useEffect(() => {
    if (!event) return;
    const currStatus = (event as EventDetailViewModel).status || 'New';
    if (prevEventRef.current && prevEventRef.current.id === event.id) {
      const changes: string[] = [];
      const prev = prevEventRef.current;
      if (prev.priority !== event.priority) changes.push(`Priority changed to ${event.priority}`);
      if (prev.caseId !== event.caseId) {
        changes.push(event.caseId ? `Case ${event.caseId} attached` : 'Case detached');
      }
      if (prev.status !== currStatus) {
        changes.push('Status updated');
      }
      if (changes.length > 0) {
        const nowStr = new Date().toLocaleTimeString('en-MY', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setUpdatedNotice({ time: nowStr, changes });
        const timer = setTimeout(() => {
          setUpdatedNotice(null);
        }, 10000);
        return () => clearTimeout(timer);
      }
    }
    prevEventRef.current = {
      id: event.id,
      priority: event.priority,
      caseId: event.caseId,
      status: currStatus,
    };
  }, [event]);

  // Position control navigation (guarded if unsaved risk edits exist)
  const handlePrev = useCallback(() => {
    if (neighbors.hasPrev && neighbors.prevId) {
      const target = neighbors.prevId;
      navigate(`/events/${target}`, { state: location.state });
    }
  }, [neighbors.hasPrev, neighbors.prevId, navigate, location.state]);

  const handleNext = useCallback(() => {
    if (neighbors.hasNext && neighbors.nextId) {
      const target = neighbors.nextId;
      navigate(`/events/${target}`, { state: location.state });
    }
  }, [neighbors.hasNext, neighbors.nextId, navigate, location.state]);

  // Keyboard navigation: J/K, E, C, ?
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput =
        activeEl?.tagName === 'INPUT' ||
        activeEl?.tagName === 'TEXTAREA' ||
        activeEl?.tagName === 'SELECT' ||
        (activeEl as HTMLElement)?.isContentEditable;

      const isDialogOpen = Boolean(
        createCaseOpen ||
          dismissOpen ||
          assignOpen ||
          shortcutsOpen ||
          lightboxOpen ||
          document.querySelector('[role="dialog"]') ||
          activeEl?.closest('[role="dialog"]')
      );

      if (e.key === '?' && !isInput && !isDialogOpen) {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
        return;
      }

      if (isInput || isDialogOpen) return;

      if (e.key === 'j' || e.key === 'ArrowRight') {
        if (neighbors.hasNext) {
          e.preventDefault();
          handleNext();
        }
        return;
      }

      if (e.key === 'k' || e.key === 'ArrowLeft') {
        if (neighbors.hasPrev) {
          e.preventDefault();
          handlePrev();
        }
        return;
      }

      if (e.key === 'e' || e.key === 'E') {
        const currentStatus = (event as EventDetailViewModel | null)?.status;
        if (currentStatus === 'New' && canAck) {
          e.preventDefault();
          setAckOpen(true);
        }
        return;
      }

      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        setCreateCaseOpen(true);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    event,
    neighbors.hasNext,
    neighbors.hasPrev,
    createCaseOpen,
    dismissOpen,
    assignOpen,
    shortcutsOpen,
    lightboxOpen,
    handleNext,
    handlePrev,
    canAck,
  ]);

  // Direct record access follows the threat permission too (TFV 357 review, roles and permissions).
  if (rawEvent?.threatId && !canThreat(getRoleFromAccountLabel(accountLabel), rawEvent.threatId, 'events.view')) {
    return <AccessDenied pageTitle={rawEvent.id} message="You do not have access to events of this threat." />;
  }

  if (!event) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 p-6 text-center select-none">
        <div className="size-16 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
          <AlertTriangle className="size-8 text-amber-500 stroke-[1.5]" />
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            This event is no longer available
          </h2>
          <p className="text-xs text-muted-foreground max-w-sm">
            The event may have been deleted, archived, or is no longer accessible with your current permissions.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate('/events')}
          className="border-border text-xs gap-1.5 cursor-pointer h-9 px-4"
        >
          <ArrowLeft className="size-4 stroke-[1.5]" />
          <span>Back to Event inbox</span>
        </Button>
      </div>
    );
  }

  // Truthful derived properties from ViewModel (zero hardcoded fallbacks)
  const vm = viewModel;
  const rawDeviceId = vm?.sourceDevice?.id || rawEvent?.device || null;
  const isDeviceOnline = vm?.sourceDevice
    ? vm.sourceDevice.status === 'online'
    : rawEvent?.deviceStatus === 'online';
  const capturedMYT = vm?.capturedAt
    ? `${formatEventDate(vm.capturedAt)} MYT`
    : rawEvent?.captured
    ? `${formatEventDate(rawEvent.captured)} MYT`
    : '—';
  const channelLabel = vm?.evidence.cameraChannel || rawDeviceId || '—';
  const ruleLabel = vm?.detectionRule || rawEvent?.detection || '—';
  const frames =
    vm?.evidence.snapshots && vm.evidence.snapshots.length > 0
      ? vm.evidence.snapshots
      : rawEvent?.snapshots || [];

  const handleWatchLive = () => {
    if (!rawDeviceId || !isDeviceOnline) return;
    navigate(`/live/${encodeURIComponent(formatId(rawDeviceId))}?autostart=1`);
  };

  const handleOpenCreateCase = () => {
    if (event.caseId) {
      setConflictNotice('This event was updated. An operational case is already attached.');
      return;
    }
    setCreateCaseOpen(true);
  };

  const tagsCard = tagsPreview && (
    <EventTagsCard
      key={event.id}
      eventId={event.id}
      onOpenHistory={(trigger) => {
        setHistoryFilter('tags');
        historyReturnRef.current = trigger;
        setHistorySheetOpen(true);
      }}
    />
  );

  return (
    <div
      className={`flex flex-col min-h-screen bg-background text-foreground antialiased ${
        isPortrait ? 'pb-24' : 'pb-20 sm:pb-8'
      }`}
    >
      <main className="flex-1 flex flex-col px-6 2xl:px-8 py-6 gap-6 max-w-[1920px] w-full mx-auto">
        {/* 1. Header */}
        <EventDetailHeader
          event={event}
          riskEvent={rawEvent}
          onAcknowledge={canAck ? () => setAckOpen(true) : undefined}
          onOpenCreateCase={handleOpenCreateCase}
          onOpenAssign={() => setAssignOpen(true)}
          onOpenResolve={() => setResolveOpen(true)}
          onOpenVendorData={() => setVendorDataOpen(true)}
          onWatchLive={handleWatchLive}
          updatedNotice={updatedNotice}
        />

        {/* Optimistic Concurrency Conflict Banner */}
        {conflictNotice && (
          <div className="flex items-center justify-between p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-500 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-amber-500 stroke-[1.5]" />
              <span className="font-medium text-foreground">{conflictNotice} Review the changes.</span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConflictNotice(null)}
                className="h-8 px-2.5 text-xs border-border hover:bg-muted cursor-pointer"
              >
                Dismiss
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setConflictNotice(null);
                  window.location.reload();
                }}
                className="h-8 px-2.5 text-xs bg-amber-600 hover:bg-amber-700 text-white font-medium cursor-pointer"
              >
                Reload
              </Button>
            </div>
          </div>
        )}

        {/* 2. Responsive Layout (<1280px single-column order; >=1280px 2-column with sticky rail) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Primary Column (8 cols on >=1280px) */}
          <div className="xl:col-span-8 flex flex-col gap-4 min-w-0">
            {isManual ? (
              <ManualEvidenceCard photo={rawEvent?.manualEvidence?.photo ?? null} video={rawEvent?.manualEvidence?.video ?? null} />
            ) : (
              <EvidenceViewer
                eventId={event.id}
                snapshots={frames}
                capturedTimeMYT={capturedMYT}
                channelName={channelLabel}
                detectionRule={ruleLabel}
                deviceIsOnline={isDeviceOnline}
                deviceSupportsVideo={true}
                hasPermission={true}
                onOpenLightbox={(frameIndex) => {
                  setLightboxFrame(frameIndex);
                  setLightboxOpen(true);
                }}
                onWatchLive={handleWatchLive}
              />
            )}

            {rawEvent && (
              <RiskAssessmentCard
                event={rawEvent}
                canAcknowledge={canAck}
                onAcknowledge={() => setAckOpen(true)}
                historyTriggerRef={riskHistoryTriggerRef}
                onOpenHistory={() => {
                  setHistoryFilter('all');
                  historyReturnRef.current = riskHistoryTriggerRef.current;
                  setHistorySheetOpen(true);
                }}
              />
            )}

            {/* Narrow screens: Tags follow the evidence. */}
            {!hasRail && tagsCard}
            {!hasRail && tagsPreview && <EventTagHistoryCard eventId={event.id} />}
            {!hasRail && rawEvent?.threatId && <EventPreventiveCard eventId={rawEvent.id} threatId={rawEvent.threatId} role={getRoleFromAccountLabel(accountLabel)} />}

            {/* Single-column mobile/tablet inline operational context (<1280px) */}
            <div className="flex flex-col gap-4 xl:hidden">
              <KeyFactsCard
                manual={manualFacts}
                event={event}
                onOpenCreateCase={() => setCreateCaseOpen(true)}
                onOpenAssign={() => setAssignOpen(true)}
              />
              <LocationCard event={event} defaultCollapsed={isPortrait} />
              <EventZoneCard key={`zone-${event.id}`} place={rawEvent?.location} />
            </div>

            <DetectionSpecificationCard event={event} manualDescription={isManual ? rawEvent?.description ?? '' : undefined} />

            {/* Single-column conditional Alert history (<1280px) */}
            <div className="xl:hidden">
              <AlertHistoryCard event={event} />
            </div>

            {!isManual && <VendorDataCard event={event} sourceEvent={rawEvent} />}
          </div>

          {/* Right rail (>=1280px): starts at the same top edge as the left column */}
          <div className="hidden xl:flex xl:col-span-4 flex-col gap-4 self-start">
            <LocationCard event={event} defaultCollapsed={false} />
            <EventZoneCard key={`zone-${event.id}`} place={rawEvent?.location} />
            <KeyFactsCard
              manual={manualFacts}
              event={event}
              onOpenCreateCase={() => setCreateCaseOpen(true)}
              onOpenAssign={() => setAssignOpen(true)}
            />
            {/* Tags describe what the event shows, apart from the risk assessment. */}
            {hasRail && tagsCard}
            {hasRail && tagsPreview && <EventTagHistoryCard eventId={event.id} />}
            {rawEvent?.threatId && <EventPreventiveCard eventId={rawEvent.id} threatId={rawEvent.threatId} role={getRoleFromAccountLabel(accountLabel)} />}
            <AlertHistoryCard event={event} />
          </div>
        </div>
      </main>

      {/* Sticky Bottom Action Bar (<768px mobile or Portrait Tablet) */}
      <div
        className={`fixed bottom-0 inset-x-0 z-30 ${
          isPortrait ? 'flex' : 'flex md:hidden'
        } p-3 bg-card border-t border-border items-center justify-between gap-3`}
      >
        <Button
          size="sm"
          onClick={() => setCreateCaseOpen(true)}
          className={`flex-1 ${
            isTablet ? 'h-[44px] text-sm' : 'h-9 text-xs'
          } bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-2 cursor-pointer`}
        >
          <Briefcase className="size-4 stroke-[1.5]" />
          <span>Create case</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={!isDeviceOnline}
          onClick={handleWatchLive}
          className={`flex-1 ${
            isTablet ? 'h-[44px] text-sm' : 'h-9 text-xs'
          } border-border hover:bg-muted font-medium text-foreground gap-2 cursor-pointer disabled:opacity-40`}
        >
          <Video className="size-4 stroke-[1.5]" />
          <span>Watch live</span>
        </Button>
      </div>

      {/* Action Dialogs */}
      <CreateCaseDialog
        open={createCaseOpen}
        onOpenChange={setCreateCaseOpen}
        event={event as unknown as Parameters<typeof CreateCaseDialog>[0]['event']}
      />

      <DismissEventDialog
        open={dismissOpen}
        onOpenChange={setDismissOpen}
        event={event as unknown as Parameters<typeof DismissEventDialog>[0]['event']}
      />

      <AssignEventDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        event={event as unknown as Parameters<typeof AssignEventDialog>[0]['event']}
      />

      <ResolveEventDialog
        open={resolveOpen}
        onOpenChange={setResolveOpen}
        event={event as unknown as Parameters<typeof ResolveEventDialog>[0]['event']}
      />

      <VendorDataDialog
        open={vendorDataOpen}
        onOpenChange={setVendorDataOpen}
        event={event as unknown as Parameters<typeof VendorDataDialog>[0]['event']}
      />

      <KeyboardShortcutsDialog
        open={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
      />

      <LightboxModal
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        event={event as unknown as Parameters<typeof LightboxModal>[0]['event']}
        initialFrameIndex={lightboxFrame}
      />

      <AcknowledgeDialog event={ackOpen ? (rawEvent as FalconEvent | null) : null} onClose={() => setAckOpen(false)} />

      <RiskHistorySheet
        open={historySheetOpen}
        onOpenChange={setHistorySheetOpen}
        eventId={formatId(event.id)}
        history={riskHistory}
        returnFocusRef={historyReturnRef}
        tagEventId={event.id}
        initialFilter={historyFilter}
      />

    </div>
  );
}
