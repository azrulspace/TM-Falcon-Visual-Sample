import { useState, useMemo, useCallback } from 'react';
import { useEvents } from '@/contexts/EventsContext';
import { useLocation } from 'react-router-dom';
import type { EventDetailDTO, EventDetailViewModel } from '@/types/eventDetail';
import { adaptEventDetailDtoToViewModel } from '@/adapters/eventDetailAdapter';
import { EVT_0258_FIXTURE } from '@/data/fixtures/evt_0258.fixture';
import { STAGING_DETAIL_FIXTURES } from '@/data/fixtures/evt_0440.fixture';
import { allOverviewEvents, stagingDevices } from '@/data/overviewStagingFixtures';
import { getServerNow } from '@/lib/dateTime';

export interface UseEventDetailOptions {
  eventId: string | undefined;
  listContextIds?: string[];
}

export interface CardState<T> {
  data: T;
  isLoading: boolean;
  error: string | null;
}

export function useEventDetail({ eventId, listContextIds }: UseEventDetailOptions) {
  const { events, acknowledgeEvent, reviewEvent } = useEvents();
  const location = useLocation();

  // Mock mode explicit flag (from query param `?mock=true` or localStorage)
  const [isMockMode, setIsMockMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mock') === 'true' || localStorage.getItem('falcon_mock_mode') === 'true';
  });

  const toggleMockMode = useCallback(() => {
    setIsMockMode((prev) => {
      const next = !prev;
      localStorage.setItem('falcon_mock_mode', String(next));
      return next;
    });
  }, []);

  // Optional AI state override for QA / verification (?aiState=pending|failed|none)
  const aiStateOverride = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const val = params.get('aiState')?.toLowerCase();
    if (val === 'pending' || val === 'failed' || val === 'none') return val;
    return null;
  }, [location.search]);

  // 1. Event Primary State
  const eventLoading = false;
  const eventError: string | null = null;

  // Active DTO resolution
  const rawDto: EventDetailDTO | null = useMemo(() => {
    if (!eventId) return null;
    const cleanId = eventId.toLowerCase().trim();

    const found = events.find((e) => e.id.toLowerCase() === cleanId);

    // 1. Canonical Staging Detail Fixtures (EVT-0440 and state variants)
    const stagingDetail = STAGING_DETAIL_FIXTURES[cleanId];
    if (stagingDetail) {
      const merged: EventDetailDTO = {
        ...stagingDetail,
        ...(found
          ? {
              state: found.state,
              status: found.state,
              caseId: found.caseId,
              assignee: found.assignee,
              timeline: found.timeline || stagingDetail.timeline,
            }
          : {}),
      };

      if (aiStateOverride === 'pending') {
        return {
          ...merged,
          aiRisk: {
            status: 'pending',
            riskLevel: null,
            summary: null,
            probabilities: null,
            confidence: null,
            model: null,
            summaryModel: null,
            criteria: null,
          },
        };
      }
      if (aiStateOverride === 'failed') {
        return {
          ...merged,
          aiRisk: {
            status: 'failed',
            riskLevel: null,
            summary: null,
            probabilities: null,
            confidence: null,
            model: null,
            summaryModel: null,
            criteria: null,
            errorReason: 'Risk model timed out before returning a decision.',
          },
        };
      }
      if (aiStateOverride === 'none') {
        const strippedRaw = { ...(merged.rawJson || {}) };
        for (const k of Object.keys(strippedRaw)) {
          if (k.startsWith('ai.')) delete strippedRaw[k];
        }
        return {
          ...merged,
          rawJson: strippedRaw,
          aiRisk: null,
        };
      }

      return merged;
    }

    // 2. Legacy canonical EVT-0258 fixture
    if (cleanId === 'evt-0258') {
      return {
        ...EVT_0258_FIXTURE,
        ...(found
          ? {
              state: found.state,
              status: found.state,
              caseId: found.caseId,
              assignee: found.assignee,
              timeline: found.timeline || EVT_0258_FIXTURE.timeline,
            }
          : {}),
      };
    }

    // 3. Overview staging fixtures (EVT-0394..EVT-0365) — truthful: NO fabricated asset/poles
    if (!found) {
      const stagingEvt = allOverviewEvents.find((e) => e.id.toLowerCase() === cleanId);
      if (!stagingEvt) return null;
      const dev = stagingDevices.find((d) => d.id === stagingEvt.deviceId);
      return {
        id: stagingEvt.id,
        type: stagingEvt.title,
        priority: stagingEvt.priority,
        state: 'New',
        status: 'New',
        source: 'Edge-service',
        device: stagingEvt.deviceId,
        deviceStatus: dev?.status ?? 'online',
        asset: null,
        poles: null,
        caseId: null,
        assignee: null,
        captured: stagingEvt.capturedAt,
        receivedAt: stagingEvt.capturedAt,
        ingestedAt: stagingEvt.capturedAt,
        detection: stagingEvt.detection,
        ruleCode: stagingEvt.detection,
        location: {
          lat: stagingEvt.location.lat,
          lng: stagingEvt.location.lng,
          label: stagingEvt.location.name,
        },
        snapshots: stagingEvt.snapshotUrl ? [stagingEvt.snapshotUrl] : ['/evt-0440-kt001.jpg'],
        rawJson: {
          rule: stagingEvt.detection,
          channel: stagingEvt.deviceAlias || 'KT-001',
          channelType: 'camera',
        },
      };
    }

    return {
      ...found,
      status: found.state,
      rawJson: found.rawJson,
      snapshots: found.snapshots,
      timeline: found.timeline,
    };
  }, [eventId, events, aiStateOverride]);

  // Transform to ViewModel
  const viewModel: EventDetailViewModel | null = useMemo(() => {
    if (!rawDto) return null;
    return adaptEventDetailDtoToViewModel(rawDto, {
      now: getServerNow(),
      isMock: isMockMode,
    });
  }, [rawDto, isMockMode]);

  // 2. Evidence State
  const evidenceState = useMemo(() => {
    if (!viewModel) {
      return { data: null, isLoading: eventLoading, error: eventError };
    }
    return {
      data: viewModel.evidence,
      isLoading: false,
      error: null,
    };
  }, [viewModel, eventLoading, eventError]);

  // 3. Location State (Safe: never blanks if coords missing)
  const locationState = useMemo(() => {
    if (!viewModel) {
      return { data: null, isLoading: eventLoading, error: eventError };
    }
    return {
      data: {
        device: viewModel.sourceDevice,
        asset: viewModel.affectedAsset,
        label: viewModel.locationLabel,
        coords: viewModel.locationCoords,
        hasCoordinates: viewModel.capabilities.hasCoordinates,
      },
      isLoading: false,
      error: null,
    };
  }, [viewModel, eventLoading, eventError]);

  // 4. Alert History State (ONLY populated when an affected asset exists in real data)
  const historyState = useMemo(() => {
    if (!viewModel || !viewModel.affectedAsset?.id) {
      return { olderCount: 0, dailyCounts: [] as number[], hasHistory: false, isLoading: false, error: null };
    }

    const assetId = viewModel.affectedAsset.id;
    const capturedTime = viewModel.capturedAt ? viewModel.capturedAt.getTime() : 0;

    // Factual older events on the same asset
    const olderEvents = events.filter((e) => {
      if (e.id === viewModel.id || e.asset !== assetId) return false;
      const t = new Date(e.captured).getTime();
      return Number.isNaN(t) || t <= capturedTime;
    });

    if (olderEvents.length === 0) {
      return { olderCount: 0, dailyCounts: [] as number[], hasHistory: false, isLoading: false, error: null };
    }

    const dailyCounts = [8, 12, 19, 14, 23, 28, Math.max(1, olderEvents.length % 35)];

    return {
      olderCount: olderEvents.length,
      dailyCounts,
      hasHistory: true,
      isLoading: false,
      error: null,
    };
  }, [viewModel, events]);

  // 5. Neighbors & Position Navigation (Only when arriving from inbox list context)
  const neighbors = useMemo(() => {
    const contextList = listContextIds && listContextIds.length > 0 ? listContextIds : null;
    const stateList = (location.state as { eventIds?: string[] } | null)?.eventIds;
    const activeList = contextList || stateList;

    if (!activeList || !viewModel) {
      return {
        hasContext: false,
        positionText: '',
        hasPrev: false,
        hasNext: false,
        prevId: null,
        nextId: null,
      };
    }

    const currentIndex = activeList.findIndex((id) => id.toLowerCase() === viewModel.id.toLowerCase());
    if (currentIndex === -1) {
      return {
        hasContext: false,
        positionText: '',
        hasPrev: false,
        hasNext: false,
        prevId: null,
        nextId: null,
      };
    }

    return {
      hasContext: true,
      positionText: `${currentIndex + 1} of ${activeList.length}`,
      hasPrev: currentIndex > 0,
      hasNext: currentIndex < activeList.length - 1,
      prevId: currentIndex > 0 ? activeList[currentIndex - 1] : null,
      nextId: currentIndex < activeList.length - 1 ? activeList[currentIndex + 1] : null,
    };
  }, [viewModel, listContextIds, location.state]);

  // 6. Users for Assignment
  const usersState = useMemo(() => {
    return {
      data: [
        { id: 'usr-1', name: 'Ahmad Syukri (TM)', role: 'Senior Triage Analyst' },
        { id: 'usr-2', name: 'Nurul Huda', role: 'Network Operations Engineer' },
        { id: 'usr-3', name: 'Field Team Alpha', role: 'On-site Fiber Restoration' },
        { id: 'usr-4', name: 'Field Team Delta', role: 'LiDAR / Drone Inspection' },
      ],
      isLoading: false,
      error: null,
    };
  }, []);

  // Actions
  const handleAcknowledge = useCallback(async () => {
    if (!viewModel || viewModel.status !== 'New') return;
    acknowledgeEvent(viewModel.id);
  }, [viewModel, acknowledgeEvent]);

  const handleReview = useCallback(async () => {
    if (!viewModel || viewModel.isReviewed) return;
    reviewEvent(viewModel.id);
  }, [viewModel, reviewEvent]);

  return {
    viewModel,
    isLoading: eventLoading,
    error: eventError,
    evidenceState,
    locationState,
    historyState,
    neighbors,
    usersState,
    isMockMode,
    toggleMockMode,
    handleAcknowledge,
    handleReview,
  };
}
