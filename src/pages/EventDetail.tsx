import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { EventDetailHeader } from '@/components/events/detail/EventDetailHeader';
import { EvidenceViewer } from '@/components/evidence/EvidenceViewer';
import { LocationCard } from '@/components/events/detail/LocationCard';
import { KeyFactsCard } from '@/components/events/detail/KeyFactsCard';
import { DetectionSpecificationCard } from '@/components/events/detail/DetectionSpecificationCard';
import { RiskAssessmentCard } from '@/components/events/detail/RiskAssessmentCard';
import {
  RiskAdjustmentForm,
  type RiskConflictDetails,
} from '@/components/events/detail/RiskAdjustmentForm';
import { RiskConfirmDialog } from '@/components/events/detail/RiskConfirmDialog';
import { RiskUnsavedDialog } from '@/components/events/detail/RiskUnsavedDialog';
import { RiskRestoreDialog } from '@/components/events/detail/RiskRestoreDialog';
import { RiskHistorySheet } from '@/components/events/detail/RiskHistorySheet';
import { VendorDataCard } from '@/components/events/detail/VendorDataCard';
import { AlertHistoryCard } from '@/components/events/detail/AlertHistoryCard';
import { LightboxModal } from '@/components/events/dialogs/LightboxModal';
import { CreateCaseDialog } from '@/components/events/dialogs/CreateCaseDialog';
import { DismissEventDialog } from '@/components/events/dialogs/DismissEventDialog';
import { AssignEventDialog } from '@/components/events/dialogs/AssignEventDialog';
import { ResolveEventDialog } from '@/components/events/dialogs/ResolveEventDialog';
import { VendorDataDialog } from '@/components/events/dialogs/VendorDataDialog';
import { KeyboardShortcutsDialog } from '@/components/events/dialogs/KeyboardShortcutsDialog';
import { useEvents } from '@/contexts/EventsContext';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { useEventDetail } from '@/hooks/useEventDetail';
import { getEventRiskPermissions, getRoleFromAccountLabel } from '@/lib/permissions';
import { Button } from '@/components/ui/button';
import { Briefcase, ArrowLeft, Video, AlertTriangle } from 'lucide-react';
import { formatEventDate } from '@/lib/dateTime';
import { formatId } from '@/lib/utils';
import { useUiMode } from '@/hooks/useUiMode';
import {
  computeRiskAdjustmentDiff,
  validateRiskAdjustment,
} from '@/lib/riskAssessment';
import { createRiskAssessmentAdapter } from '@/adapters/riskAssessmentAdapter';
import type {
  EventDetailViewModel,
  RiskHistoryEntry,
  RiskLevel,
  UserRiskAdjustment,
} from '@/types/eventDetail';

export default function EventDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { events, acknowledgeEvent, updateEventRiskOverride } = useEvents();
  const { accountLabel, previewDataMode } = useAppContext();
  const { addToast } = useToast();
  const { isTablet, orientation } = useUiMode();
  const isPortrait = isTablet && orientation === 'portrait';

  const isPreviewMode = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return previewDataMode || params.get('preview') === '1';
  }, [previewDataMode, location.search]);

  const roleOverride = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get('role') || accountLabel;
  }, [location.search, accountLabel]);

  const riskAdapter = useMemo(
    () => createRiskAssessmentAdapter(isPreviewMode),
    [isPreviewMode]
  );

  const riskPermissions = useMemo(
    () =>
      getEventRiskPermissions(getRoleFromAccountLabel(roleOverride), {
        hasAdjustEndpoint: riskAdapter.capabilities.canAdjust,
      }),
    [roleOverride, riskAdapter.capabilities.canAdjust]
  );

  // Load canonical ViewModel & neighbors via useEventDetail
  const {
    viewModel,
    neighbors,
    handleAcknowledge: hookAcknowledge,
    handleReview: hookReview,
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

  // Dialog states
  const [createCaseOpen, setCreateCaseOpen] = useState(false);
  const [dismissOpen, setDismissOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [vendorDataOpen, setVendorDataOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxFrame, setLightboxFrame] = useState(0);
  const [isAcknowledging, setIsAcknowledging] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);

  // Risk adjustment & audit history state (Phase 5 adapter-backed persistence)
  const riskTitleRef = useRef<HTMLHeadingElement>(null);
  const [riskAdjustment, setRiskAdjustment] = useState<UserRiskAdjustment | null>(null);
  const [riskHistory, setRiskHistory] = useState<RiskHistoryEntry[]>([]);
  const [isEditingRisk, setIsEditingRisk] = useState(false);
  const [draftRiskLevel, setDraftRiskLevel] = useState<RiskLevel>('Low');
  const [draftRiskNote, setDraftRiskNote] = useState('');
  const [draftRiskReason, setDraftRiskReason] = useState('');
  const [confirmRiskOpen, setConfirmRiskOpen] = useState(false);
  const [unsavedRiskOpen, setUnsavedRiskOpen] = useState(false);
  const [restoreRiskOpen, setRestoreRiskOpen] = useState(false);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);
  const [isSavingRisk, setIsSavingRisk] = useState(false);
  const [isRestoringRisk, setIsRestoringRisk] = useState(false);
  const [riskSaveError, setRiskSaveError] = useState<string | null>(null);
  const [riskConflict, setRiskConflict] = useState<RiskConflictDetails | null>(null);
  const [riskLiveAnnouncement, setRiskLiveAnnouncement] = useState('');

  // Stable primitive signature to prevent effect re-firing on unrelated EventsContext updates
  const aiRiskRef = useRef(viewModel?.aiRisk ?? null);
  aiRiskRef.current = viewModel?.aiRisk ?? null;
  const capturedRef = useRef(viewModel?.captured ?? null);
  capturedRef.current = viewModel?.captured ?? null;
  const aiRiskSignature = `${viewModel?.aiRisk?.status ?? 'none'}:${viewModel?.aiRisk?.riskLevel ?? ''}:${viewModel?.aiRisk?.summary ?? ''}`;

  // Hydrate persisted adjustment & history from RiskAssessmentAdapter
  useEffect(() => {
    if (!event?.id) return;
    let cancelled = false;
    void riskAdapter.getState(event.id, aiRiskRef.current, capturedRef.current).then((state) => {
      if (cancelled) return;
      setRiskAdjustment(state.adjustment);
      setRiskHistory(state.history);
      if (state.adjustment) {
        updateEventRiskOverride(event.id, state.adjustment.riskLevel, true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [event?.id, aiRiskSignature, riskAdapter, updateEventRiskOverride]);

  const baselineRiskLevel: RiskLevel | null =
    riskAdjustment?.riskLevel ?? viewModel?.aiRisk?.riskLevel ?? null;
  const baselineRiskNote: string =
    riskAdjustment?.note ?? viewModel?.aiRisk?.summary ?? '';

  const draftValidation = useMemo(
    () =>
      validateRiskAdjustment({
        selectedLevel: draftRiskLevel,
        baselineLevel: baselineRiskLevel,
        note: draftRiskNote,
        baselineNote: baselineRiskNote,
        reason: draftRiskReason,
      }),
    [draftRiskLevel, baselineRiskLevel, draftRiskNote, baselineRiskNote, draftRiskReason]
  );

  // Browser unload protection when editing with unsaved changes
  useEffect(() => {
    if (!isEditingRisk || !draftValidation.isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isEditingRisk, draftValidation.isDirty]);

  const handleStartAdjustRisk = useCallback(() => {
    const startLevel: RiskLevel = baselineRiskLevel || 'Low';
    setDraftRiskLevel(startLevel);
    setDraftRiskNote(baselineRiskNote);
    setDraftRiskReason('');
    setRiskSaveError(null);
    setRiskConflict(null);
    setIsEditingRisk(true);
  }, [baselineRiskLevel, baselineRiskNote]);

  const handleRequestCancelRisk = useCallback(() => {
    if (draftValidation.isDirty) {
      setPendingNavAction(null);
      setUnsavedRiskOpen(true);
    } else {
      setIsEditingRisk(false);
      setRiskSaveError(null);
      setRiskConflict(null);
    }
  }, [draftValidation.isDirty]);

  const handleDiscardRiskEdits = useCallback(() => {
    setUnsavedRiskOpen(false);
    setIsEditingRisk(false);
    setRiskSaveError(null);
    setRiskConflict(null);
    if (pendingNavAction) {
      const fn = pendingNavAction;
      setPendingNavAction(null);
      fn();
    }
  }, [pendingNavAction]);

  const handleConfirmSaveRisk = useCallback(async () => {
    if (!event || isSavingRisk) return;
    setIsSavingRisk(true);
    setRiskSaveError(null);
    setRiskConflict(null);
    try {
      const params = new URLSearchParams(location.search);
      const rawSim = params.get('riskSim');
      const simMode =
        rawSim === 'error' || rawSim === 'conflict' || rawSim === 'forbidden' ? rawSim : null;

      const actorName = (accountLabel || 'Ahmad Syukri').replace(/\s*\(sample\)\s*/i, '').trim();
      const result = await riskAdapter.adjustRisk({
        eventId: event.id,
        aiRisk: viewModel?.aiRisk ?? null,
        capturedAt: viewModel?.captured ?? null,
        riskLevel: draftRiskLevel,
        note: draftRiskNote,
        reason: draftRiskReason,
        actor: actorName || 'Ahmad Syukri',
        actorRole: getRoleFromAccountLabel(roleOverride),
        expectedVersion: riskAdjustment?.version ?? 0,
        simMode,
      });

      if (!result.ok) {
        setConfirmRiskOpen(false);
        if (result.code === 'CONFLICT' && result.conflict) {
          setRiskConflict(result.conflict);
        } else {
          setRiskSaveError(result.message);
        }
        return;
      }

      setRiskAdjustment(result.adjustment);
      setRiskHistory(result.history);
      updateEventRiskOverride(event.id, result.adjustment.riskLevel, true);
      setConfirmRiskOpen(false);
      setIsEditingRisk(false);
      setRiskLiveAnnouncement(
        `Risk assessment saved as ${result.adjustment.riskLevel} by ${result.adjustment.adjustedBy}.`
      );
      addToast('success', 'Risk assessment saved');
      setTimeout(() => riskTitleRef.current?.focus(), 40);
    } catch (err: unknown) {
      setConfirmRiskOpen(false);
      setRiskSaveError(err instanceof Error ? err.message : 'Unable to save risk assessment.');
    } finally {
      setIsSavingRisk(false);
    }
  }, [
    event,
    isSavingRisk,
    location.search,
    accountLabel,
    riskAdapter,
    viewModel?.aiRisk,
    viewModel?.captured,
    draftRiskLevel,
    draftRiskNote,
    draftRiskReason,
    roleOverride,
    riskAdjustment?.version,
    updateEventRiskOverride,
    addToast,
  ]);

  const handleConfirmRestoreRisk = useCallback(async () => {
    if (!event || isRestoringRisk) return;
    setIsRestoringRisk(true);
    try {
      const actorName = (accountLabel || 'Ahmad Syukri').replace(/\s*\(sample\)\s*/i, '').trim();
      const result = await riskAdapter.restoreAiRisk({
        eventId: event.id,
        aiRisk: viewModel?.aiRisk ?? null,
        capturedAt: viewModel?.captured ?? null,
        actor: actorName || 'Ahmad Syukri',
        actorRole: getRoleFromAccountLabel(roleOverride),
      });

      if (!result.ok) {
        addToast('error', result.message);
        return;
      }

      const aiLevel: RiskLevel = viewModel?.aiRisk?.riskLevel ?? 'Low';
      setRiskAdjustment(null);
      setRiskHistory(result.history);
      updateEventRiskOverride(event.id, aiLevel, false);
      setRestoreRiskOpen(false);
      setRiskLiveAnnouncement(`Original AI risk assessment (${aiLevel}) restored.`);
      addToast('success', 'AI assessment restored');
      setTimeout(() => riskTitleRef.current?.focus(), 40);
    } finally {
      setIsRestoringRisk(false);
    }
  }, [
    event,
    isRestoringRisk,
    accountLabel,
    riskAdapter,
    viewModel?.aiRisk,
    viewModel?.captured,
    roleOverride,
    updateEventRiskOverride,
    addToast,
  ]);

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
      if (isEditingRisk && draftValidation.isDirty) {
        setPendingNavAction(() => () => navigate(`/events/${target}`, { state: location.state }));
        setUnsavedRiskOpen(true);
        return;
      }
      navigate(`/events/${target}`, { state: location.state });
    }
  }, [neighbors.hasPrev, neighbors.prevId, navigate, location.state, isEditingRisk, draftValidation.isDirty]);

  const handleNext = useCallback(() => {
    if (neighbors.hasNext && neighbors.nextId) {
      const target = neighbors.nextId;
      if (isEditingRisk && draftValidation.isDirty) {
        setPendingNavAction(() => () => navigate(`/events/${target}`, { state: location.state }));
        setUnsavedRiskOpen(true);
        return;
      }
      navigate(`/events/${target}`, { state: location.state });
    }
  }, [neighbors.hasNext, neighbors.nextId, navigate, location.state, isEditingRisk, draftValidation.isDirty]);

  // Review action (staging header)
  const handleReview = useCallback(async () => {
    if (!event || isReviewing) return;
    setIsReviewing(true);
    try {
      await hookReview();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : `Failed to review ${event.id}`;
      addToast('error', msg);
    } finally {
      setIsReviewing(false);
    }
  }, [event, isReviewing, hookReview, addToast]);

  // Optimistic Acknowledge Action
  const handleAcknowledge = useCallback(async () => {
    if (!event || isAcknowledging) return;
    setIsAcknowledging(true);
    try {
      if (hookAcknowledge) {
        await hookAcknowledge();
      } else {
        acknowledgeEvent(event.id);
      }
      addToast('success', `Event ${event.id} acknowledged`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : `Failed to acknowledge event ${event.id}`;
      addToast('error', msg);
    } finally {
      setIsAcknowledging(false);
    }
  }, [event, isAcknowledging, hookAcknowledge, acknowledgeEvent, addToast]);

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
        if (currentStatus === 'New') {
          e.preventDefault();
          handleReview();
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
    handleReview,
  ]);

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
          effectivePriority={riskAdjustment?.riskLevel ?? event.priority}
          isRiskAdjusted={Boolean(riskAdjustment)}
          isReviewing={isReviewing}
          isAcknowledging={isAcknowledging}
          onReview={handleReview}
          onAcknowledge={handleAcknowledge}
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

            <RiskAssessmentCard
              aiRisk={vm?.aiRisk ?? null}
              adjustment={riskAdjustment}
              permissions={riskPermissions}
              isPreviewMode={isPreviewMode}
              isEditing={isEditingRisk}
              onStartAdjust={handleStartAdjustRisk}
              onOpenHistory={() => setHistorySheetOpen(true)}
              onRequestRestore={() => setRestoreRiskOpen(true)}
              titleRef={riskTitleRef}
              liveAnnouncement={riskLiveAnnouncement}
              editorSlot={
                <RiskAdjustmentForm
                  aiRisk={vm?.aiRisk ?? null}
                  baselineLevel={baselineRiskLevel}
                  baselineNote={baselineRiskNote}
                  selectedLevel={draftRiskLevel}
                  note={draftRiskNote}
                  reason={draftRiskReason}
                  onChangeLevel={setDraftRiskLevel}
                  onChangeNote={setDraftRiskNote}
                  onChangeReason={setDraftRiskReason}
                  onCancel={handleRequestCancelRisk}
                  onReviewAndSave={() => setConfirmRiskOpen(true)}
                  saveError={riskSaveError}
                  onRetrySave={handleConfirmSaveRisk}
                  conflict={riskConflict}
                  onReloadConflict={() => {
                    if (riskConflict) {
                      setRiskAdjustment({
                        riskLevel: riskConflict.riskLevel,
                        note: riskConflict.note,
                        reason: riskConflict.reason || '',
                        adjustedBy: riskConflict.actor,
                        adjustedAt: riskConflict.timestamp,
                        version: riskConflict.version,
                        previousLevel: baselineRiskLevel || 'Low',
                        isPreview: isPreviewMode,
                      });
                    }
                    setRiskConflict(null);
                  }}
                  isSubmitting={isSavingRisk}
                />
              }
            />

            {/* Single-column mobile/tablet inline operational context (<1280px) */}
            <div className="flex flex-col gap-4 xl:hidden">
              <KeyFactsCard
                event={event}
                onOpenCreateCase={() => setCreateCaseOpen(true)}
                onOpenAssign={() => setAssignOpen(true)}
              />
              <LocationCard event={event} defaultCollapsed={isPortrait} />
            </div>

            <DetectionSpecificationCard event={event} />

            {/* Single-column conditional Alert history (<1280px) */}
            <div className="xl:hidden">
              <AlertHistoryCard event={event} />
            </div>

            <VendorDataCard event={event} />
          </div>

          {/* Sticky Right Rail (>=1280px) */}
          <div className="hidden xl:flex xl:col-span-4 flex-col gap-4 sticky top-6 self-start max-h-[calc(100vh-3rem)] overflow-y-auto">
            <LocationCard event={event} defaultCollapsed={false} />
            <KeyFactsCard
              event={event}
              onOpenCreateCase={() => setCreateCaseOpen(true)}
              onOpenAssign={() => setAssignOpen(true)}
            />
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

      <RiskConfirmDialog
        open={confirmRiskOpen}
        onOpenChange={setConfirmRiskOpen}
        diff={computeRiskAdjustmentDiff({
          fromLevel: baselineRiskLevel,
          toLevel: draftRiskLevel,
          fromNote: baselineRiskNote,
          toNote: draftRiskNote,
          reason: draftRiskReason,
        })}
        caseId={event.caseId}
        isPreviewMode={isPreviewMode}
        isSaving={isSavingRisk}
        onConfirm={handleConfirmSaveRisk}
      />

      <RiskUnsavedDialog
        open={unsavedRiskOpen}
        onKeepEditing={() => {
          setUnsavedRiskOpen(false);
          setPendingNavAction(null);
        }}
        onDiscard={handleDiscardRiskEdits}
      />

      <RiskRestoreDialog
        open={restoreRiskOpen}
        onOpenChange={setRestoreRiskOpen}
        currentLevel={riskAdjustment?.riskLevel ?? 'Low'}
        aiLevel={vm?.aiRisk?.riskLevel ?? 'Low'}
        isRestoring={isRestoringRisk}
        onConfirmRestore={handleConfirmRestoreRisk}
      />

      <RiskHistorySheet
        open={historySheetOpen}
        onOpenChange={setHistorySheetOpen}
        eventId={formatId(event.id)}
        history={riskHistory}
        isPreviewMode={isPreviewMode}
      />
    </div>
  );
}
