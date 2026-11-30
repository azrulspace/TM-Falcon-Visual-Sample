import { useState, useMemo, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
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
import { EventTagsCard } from '@/features/tags/event/EventTagsCard';
import { tagsPreview } from '@/features/tags/store';
import { LightboxModal } from '@/components/events/dialogs/LightboxModal';
import { CreateCaseDialog } from '@/components/events/dialogs/CreateCaseDialog';
import { DismissEventDialog } from '@/components/events/dialogs/DismissEventDialog';
import { AssignEventDialog } from '@/components/events/dialogs/AssignEventDialog';
import { ResolveEventDialog } from '@/components/events/dialogs/ResolveEventDialog';
import { VendorDataDialog } from '@/components/events/dialogs/VendorDataDialog';
import { KeyboardShortcutsDialog } from '@/components/events/dialogs/KeyboardShortcutsDialog';
import { useEvents } from '@/contexts/EventsContext';
import { useCases } from '@/contexts/CasesContext';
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
import {
  createRiskAssessmentAdapter,
  getCurrentHistoryEntryId,
} from '@/adapters/riskAssessmentAdapter';
import {
  EVENT_RISK_PREVIEW_CHANGED_EVENT,
  getEventRiskPreviewSession,
  isEventRiskPreviewActive,
  isEventRiskPreviewAllowed,
  resetEventRiskPreviewSession,
  type EventRiskDataScenario,
  type EventRiskPreviewSession,
} from '@/preview/eventRisk/eventRiskPreviewConfig';
import type {
  AiRiskAssessment,
  EventDetailViewModel,
  LinkedCaseReference,
  NewerAiAssessmentNotice,
  RiskHistoryEntry,
  RiskLevel,
  UserRiskAdjustment,
} from '@/types/eventDetail';

// Strictly tree-shaken / excluded from default production builds unless preview is allowed
const LazyEventRiskPreviewLabSheet = isEventRiskPreviewAllowed()
  ? lazy(() =>
      import('@/preview/eventRisk/EventRiskPreviewLabSheet').then((m) => ({
        default: m.EventRiskPreviewLabSheet,
      }))
    )
  : null;

export default function EventDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { events, acknowledgeEvent, updateEventRiskOverride } = useEvents();
  const { recordSourceEventRiskAdjustment } = useCases();
  const { accountLabel, previewDataMode } = useAppContext();
  const { addToast } = useToast();
  const { isTablet, orientation, viewportWidth } = useUiMode();
  // The right rail starts at the xl breakpoint. The Tags card is mounted in one place only.
  const hasRail = viewportWidth >= 1280;
  const isPortrait = isTablet && orientation === 'portrait';

  const [previewSession, setPreviewSession] = useState<EventRiskPreviewSession>(() =>
    getEventRiskPreviewSession()
  );

  useEffect(() => {
    if (!isEventRiskPreviewAllowed()) return;
    const sync = () => setPreviewSession(getEventRiskPreviewSession());
    window.addEventListener(EVENT_RISK_PREVIEW_CHANGED_EVENT, sync);
    return () => window.removeEventListener(EVENT_RISK_PREVIEW_CHANGED_EVENT, sync);
  }, []);

  const isPreviewMode = useMemo(
    () =>
      isEventRiskPreviewActive({
        urlSearch: location.search,
        appPreviewFlag: previewDataMode || previewSession.enabled,
      }),
    [location.search, previewDataMode, previewSession.enabled]
  );

  const roleOverride = useMemo(() => {
    if (isPreviewMode && previewSession.noPermissionRole) {
      return 'Viewer (read-only)';
    }
    const params = new URLSearchParams(location.search);
    return params.get('role') || accountLabel;
  }, [isPreviewMode, previewSession.noPermissionRole, location.search, accountLabel]);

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
  const riskHistoryTriggerRef = useRef<HTMLButtonElement>(null);
  const [riskAdjustment, setRiskAdjustment] = useState<UserRiskAdjustment | null>(null);
  const [riskHistory, setRiskHistory] = useState<RiskHistoryEntry[]>([]);
  const [newerAiUnapplied, setNewerAiUnapplied] = useState<NewerAiAssessmentNotice | null>(null);
  const [riskVersion, setRiskVersion] = useState<number>(0);
  const [isEditingRisk, setIsEditingRisk] = useState(false);
  const [draftRiskLevel, setDraftRiskLevel] = useState<RiskLevel>('Low');
  const [draftRiskNote, setDraftRiskNote] = useState('');
  const [draftRiskReason, setDraftRiskReason] = useState('');
  const [confirmRiskOpen, setConfirmRiskOpen] = useState(false);
  const [unsavedRiskOpen, setUnsavedRiskOpen] = useState(false);
  const [restoreRiskOpen, setRestoreRiskOpen] = useState(false);
  const [historySheetOpen, setHistorySheetOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('openHistory') === '1';
  });
  // The history panel opens on every change from the risk card, and on Tags from the Tags card.
  const [historyFilter, setHistoryFilter] = useState<'all' | 'tags'>('all');
  const historyReturnRef = useRef<HTMLButtonElement | null>(null);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);
  const [isSavingRisk, setIsSavingRisk] = useState(false);
  const [isRestoringRisk, setIsRestoringRisk] = useState(false);
  const [riskSaveError, setRiskSaveError] = useState<string | null>(null);
  const [riskSaveErrorIsPermission, setRiskSaveErrorIsPermission] = useState(false);
  const [riskConflict, setRiskConflict] = useState<RiskConflictDetails | null>(null);
  const [riskLiveAnnouncement, setRiskLiveAnnouncement] = useState('');

  // Effective AI Risk under Preview Lab scenario overrides (pending / failed / none)
  const effectiveAiRisk: AiRiskAssessment | null = useMemo(() => {
    if (isPreviewMode) {
      if (previewSession.dataScenario === 'ai_pending') {
        return {
          status: 'pending',
          riskLevel: null,
          summary: null,
          probabilities: null,
          confidence: null,
          model: null,
          summaryModel: null,
          criteria: null,
        };
      }
      if (previewSession.dataScenario === 'ai_failed') {
        return {
          status: 'failed',
          riskLevel: null,
          summary: null,
          probabilities: null,
          confidence: null,
          model: null,
          summaryModel: null,
          criteria: null,
          errorReason: 'Risk model timed out before returning a decision.',
        };
      }
      if (previewSession.dataScenario === 'no_ai') {
        return null;
      }
    }
    return viewModel?.aiRisk ?? null;
  }, [isPreviewMode, previewSession.dataScenario, viewModel?.aiRisk]);

  // Effective linked case reference (real event.caseId or Preview Lab linked-case scenario)
  const effectiveLinkedCase: LinkedCaseReference | null = useMemo(() => {
    if (event?.caseId) {
      return { id: event.caseId, status: 'Open' };
    }
    if (isPreviewMode && previewSession.dataScenario === 'linked_case_open') {
      return { id: 'CAS-0007', status: 'In progress' };
    }
    if (isPreviewMode && previewSession.dataScenario === 'linked_case_closed') {
      return { id: 'CAS-0004', status: 'Closed' };
    }
    return null;
  }, [event?.caseId, isPreviewMode, previewSession.dataScenario]);

  // Stable primitive signature to prevent effect re-firing on unrelated EventsContext updates
  const aiRiskRef = useRef(effectiveAiRisk);
  aiRiskRef.current = effectiveAiRisk;
  const capturedRef = useRef(viewModel?.captured ?? null);
  capturedRef.current = viewModel?.captured ?? null;
  const aiRiskSignature = `${effectiveAiRisk?.status ?? 'none'}:${effectiveAiRisk?.riskLevel ?? ''}:${effectiveAiRisk?.summary ?? ''}`;

  // Hydrate persisted adjustment & history from RiskAssessmentAdapter
  useEffect(() => {
    if (!event?.id) return;
    let cancelled = false;
    void riskAdapter.getState(event.id, aiRiskRef.current, capturedRef.current).then((state) => {
      if (cancelled) return;
      setRiskAdjustment(state.adjustment);
      setRiskHistory(state.history);
      setNewerAiUnapplied(state.newerAiUnapplied);
      setRiskVersion(state.version);
      if (state.adjustment) {
        updateEventRiskOverride(event.id, state.adjustment.riskLevel, true, {
          fromLevel: state.adjustment.previousLevel ?? state.adjustment.riskLevel,
          toLevel: state.adjustment.riskLevel,
          aiLevel: aiRiskRef.current?.riskLevel || 'Low',
          aiConfidence: aiRiskRef.current?.confidence ?? null,
          actor: state.adjustment.adjustedBy,
          timestamp: state.adjustment.adjustedAt,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [event?.id, aiRiskSignature, riskAdapter, updateEventRiskOverride]);

  const handleApplyPreviewScenario = useCallback(
    (scenario: EventRiskDataScenario) => {
      if (!event?.id || !riskAdapter.seedScenario) return;
      setIsEditingRisk(false);
      setRiskSaveError(null);
      setRiskConflict(null);
      const seeded = riskAdapter.seedScenario(
        event.id,
        scenario,
        viewModel?.aiRisk ?? null,
        viewModel?.captured ?? null
      );
      setRiskAdjustment(seeded.adjustment);
      setRiskHistory(seeded.history);
      setNewerAiUnapplied(seeded.newerAiUnapplied);
      setRiskVersion(seeded.version);
      const aiLevel = viewModel?.aiRisk?.riskLevel ?? 'Low';
      updateEventRiskOverride(
        event.id,
        seeded.adjustment?.riskLevel ?? aiLevel,
        Boolean(seeded.adjustment)
      );
    },
    [event?.id, riskAdapter, viewModel?.aiRisk, viewModel?.captured, updateEventRiskOverride]
  );

  const handleResetPreview = useCallback(() => {
    if (event?.id) {
      riskAdapter.resetEventPreview?.(event.id);
    }
    resetEventRiskPreviewSession(true);
    setIsEditingRisk(false);
    setRiskSaveError(null);
    setRiskConflict(null);
    setRiskAdjustment(null);
    setNewerAiUnapplied(null);
    setRiskVersion(0);
    if (event?.id) {
      const aiLevel = viewModel?.aiRisk?.riskLevel ?? 'Low';
      updateEventRiskOverride(event.id, aiLevel, false);
      void riskAdapter.getState(event.id, viewModel?.aiRisk ?? null, viewModel?.captured ?? null).then((s) => {
        setRiskHistory(s.history);
      });
    }
  }, [event?.id, riskAdapter, viewModel?.aiRisk, viewModel?.captured, updateEventRiskOverride]);

  const baselineRiskLevel: RiskLevel | null =
    riskAdjustment?.riskLevel ?? effectiveAiRisk?.riskLevel ?? null;
  const baselineRiskNote: string =
    riskAdjustment?.note ?? effectiveAiRisk?.summary ?? '';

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
    setRiskSaveErrorIsPermission(false);
    setRiskConflict(null);
    try {
      const params = new URLSearchParams(location.search);
      const rawSim = params.get('riskSim');
      const labSim =
        isPreviewMode && previewSession.saveBehavior === 'fails'
          ? 'error'
          : isPreviewMode && previewSession.saveBehavior === 'conflict'
          ? 'conflict'
          : isPreviewMode && previewSession.saveBehavior === 'no_permission_save'
          ? 'forbidden'
          : null;
      const simMode =
        rawSim === 'error' || rawSim === 'conflict' || rawSim === 'forbidden'
          ? rawSim
          : labSim;

      const actorName = (accountLabel || 'Operator')
        .replace(/\s*\(sample\)\s*/i, '')
        .trim();
      const result = await riskAdapter.adjustRisk({
        eventId: event.id,
        aiRisk: effectiveAiRisk,
        capturedAt: viewModel?.captured ?? null,
        riskLevel: draftRiskLevel,
        note: draftRiskNote,
        reason: draftRiskReason,
        actor: actorName || 'Operator',
        actorRole: getRoleFromAccountLabel(roleOverride),
        expectedVersion: riskVersion,
        simMode,
        delayMsOverride: isPreviewMode && previewSession.slowNetwork ? 1400 : undefined,
      });

      if (!result.ok) {
        setConfirmRiskOpen(false);
        if (result.code === 'CONFLICT' && result.conflict) {
          setRiskConflict(result.conflict);
        } else {
          setRiskSaveErrorIsPermission(result.code === 'FORBIDDEN');
          setRiskSaveError(result.message);
        }
        return;
      }

      setRiskAdjustment(result.adjustment);
      setRiskHistory(result.history);
      setNewerAiUnapplied(result.newerAiUnapplied);
      setRiskVersion(result.adjustment.version);
      updateEventRiskOverride(event.id, result.adjustment.riskLevel, true, {
        fromLevel: result.adjustment.previousLevel ?? result.adjustment.riskLevel,
        toLevel: result.adjustment.riskLevel,
        aiLevel: effectiveAiRisk?.riskLevel || 'Low',
        aiConfidence: effectiveAiRisk?.confidence ?? null,
        actor: result.adjustment.adjustedBy,
        timestamp: result.adjustment.adjustedAt,
      });
      if (effectiveLinkedCase) {
        recordSourceEventRiskAdjustment(effectiveLinkedCase.id, {
          eventId: formatId(event.id),
          fromLevel: result.adjustment.previousLevel ?? 'None',
          toLevel: result.adjustment.riskLevel,
          actor: result.adjustment.adjustedBy,
          timestamp: result.adjustment.adjustedAt,
        });
      }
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
    effectiveAiRisk,
    effectiveLinkedCase,
    isPreviewMode,
    previewSession.saveBehavior,
    previewSession.slowNetwork,
    viewModel?.captured,
    draftRiskLevel,
    draftRiskNote,
    draftRiskReason,
    roleOverride,
    riskVersion,
    updateEventRiskOverride,
    recordSourceEventRiskAdjustment,
    addToast,
  ]);

  const handleConfirmRestoreRisk = useCallback(async (restoreNote?: string) => {
    if (!event || isRestoringRisk) return;
    setIsRestoringRisk(true);
    try {
      const actorName = (accountLabel || 'Operator')
        .replace(/\s*\(sample\)\s*/i, '')
        .trim();
      const result = await riskAdapter.restoreAiRisk({
        eventId: event.id,
        aiRisk: effectiveAiRisk,
        capturedAt: viewModel?.captured ?? null,
        actor: actorName || 'Operator',
        actorRole: getRoleFromAccountLabel(roleOverride),
        restoreNote,
        delayMsOverride: isPreviewMode && previewSession.slowNetwork ? 1400 : undefined,
      });

      if (!result.ok) {
        addToast('error', result.message);
        return;
      }

      const aiLevel: RiskLevel = effectiveAiRisk?.riskLevel ?? 'Low';
      setRiskAdjustment(null);
      setRiskHistory(result.history);
      setNewerAiUnapplied(null);
      setRiskVersion((v) => v + 1);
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
          onGuardNavigate={(proceed) => {
            if (isEditingRisk && draftValidation.isDirty) {
              setPendingNavAction(() => proceed);
              setUnsavedRiskOpen(true);
              return;
            }
            proceed();
          }}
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
              aiRisk={effectiveAiRisk}
              adjustment={riskAdjustment}
              newerAiUnapplied={newerAiUnapplied}
              linkedCase={effectiveLinkedCase}
              historyCount={riskHistory.length}
              permissions={riskPermissions}
              isPreviewMode={isPreviewMode}
              isEditing={isEditingRisk}
              onStartAdjust={handleStartAdjustRisk}
              onOpenHistory={() => {
                setHistoryFilter('all');
                historyReturnRef.current = riskHistoryTriggerRef.current;
                setHistorySheetOpen(true);
              }}
              onRequestRestore={() => setRestoreRiskOpen(true)}
              onResetPreview={isPreviewMode ? handleResetPreview : undefined}
              titleRef={riskTitleRef}
              historyTriggerRef={riskHistoryTriggerRef}
              liveAnnouncement={riskLiveAnnouncement}
              editorSlot={
                <RiskAdjustmentForm
                  aiRisk={effectiveAiRisk}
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
                  saveErrorIsPermission={riskSaveErrorIsPermission}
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
                      setRiskVersion(riskConflict.version);
                    }
                    setRiskConflict(null);
                  }}
                  isSubmitting={isSavingRisk}
                />
              }
            />

            {/* Narrow screens: Tags follow the risk assessment. */}
            {!hasRail && tagsCard}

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
          <div className="hidden xl:flex xl:col-span-4 flex-col gap-4 sticky top-6 self-start max-h-[calc(100dvh-7rem)] overflow-y-auto [&>*]:shrink-0">
            <LocationCard event={event} defaultCollapsed={false} />
            <KeyFactsCard
              event={event}
              onOpenCreateCase={() => setCreateCaseOpen(true)}
              onOpenAssign={() => setAssignOpen(true)}
            />
            {/* Tags describe what the event shows, apart from the risk assessment. */}
            {hasRail && tagsCard}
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
        hasAiAssessment={Boolean(effectiveAiRisk && effectiveAiRisk.status === 'done')}
        caseId={effectiveLinkedCase?.id ?? event.caseId}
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
        aiLevel={effectiveAiRisk?.riskLevel ?? 'Low'}
        isRestoring={isRestoringRisk}
        onConfirmRestore={handleConfirmRestoreRisk}
      />

      <RiskHistorySheet
        open={historySheetOpen}
        onOpenChange={setHistorySheetOpen}
        eventId={formatId(event.id)}
        history={riskHistory}
        currentEntryId={getCurrentHistoryEntryId(riskAdjustment, riskHistory)}
        isCurrentlyAdjusted={Boolean(riskAdjustment)}
        canRestore={riskPermissions.canRestoreAiRisk}
        onRequestRestore={() => setRestoreRiskOpen(true)}
        isPreviewMode={isPreviewMode}
        status={isPreviewMode ? previewSession.historyBehavior : 'normal'}
        onRetryLoad={() => {
          if (isPreviewMode) {
            setPreviewSession((prev) => ({ ...prev, historyBehavior: 'normal' }));
          }
        }}
        returnFocusRef={historyReturnRef}
        tagEventId={event.id}
        initialFilter={historyFilter}
      />

      {/* Preview Lab (strictly excluded from default production builds) */}
      {LazyEventRiskPreviewLabSheet && (
        <Suspense fallback={null}>
          <LazyEventRiskPreviewLabSheet
            onApplyScenario={handleApplyPreviewScenario}
            onResetPreview={handleResetPreview}
          />
        </Suspense>
      )}
    </div>
  );
}
