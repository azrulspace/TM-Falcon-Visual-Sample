import { useSyncExternalStore, useEffect, useCallback } from 'react';
import {
  type ClipTransitionAction,
  type ClipState,
  type ClipStatus,
} from '@/components/evidence/clipStateMachine';
import {
  getOrCreateEventEvidence,
  dispatchEventEvidence,
  subscribeEventEvidence,
} from '@/stores/eventEvidenceStore';

export interface UseEventEvidenceOptions {
  initialState?: Partial<ClipState>;
  deviceIsOnline?: boolean;
  deviceSupportsVideo?: boolean;
  hasPermission?: boolean;
  previewForcedStatus?: ClipStatus | null;
  onClipReadyToast?: () => void;
}

/**
 * Shared hook connecting EvidenceViewer across Overview map popup, Event inbox peek,
 * and Event detail page via a single per-eventId evidence store (Section 3).
 * Requesting a clip in one view immediately reflects in all other views without reload.
 */
export function useEventEvidence(
  eventId: string,
  {
    initialState,
    deviceIsOnline = true,
    deviceSupportsVideo = true,
    hasPermission = true,
    previewForcedStatus = null,
    onClipReadyToast,
  }: UseEventEvidenceOptions = {}
) {
  const clipState = useSyncExternalStore(
    useCallback((onStoreChange) => subscribeEventEvidence(eventId, onStoreChange), [eventId]),
    () =>
      getOrCreateEventEvidence(
        eventId,
        initialState,
        deviceIsOnline,
        deviceSupportsVideo,
        hasPermission
      ),
    () =>
      getOrCreateEventEvidence(
        eventId,
        initialState,
        deviceIsOnline,
        deviceSupportsVideo,
        hasPermission
      )
  );

  // Sync device online/offline changes
  useEffect(() => {
    dispatchEventEvidence(eventId, {
      type: 'DEVICE_STATUS_CHANGED',
      payload: { deviceIsOnline },
    });
  }, [eventId, deviceIsOnline]);

  // Sync dev preview forced status if active
  useEffect(() => {
    if (!previewForcedStatus) return;
    if (previewForcedStatus === 'ready') {
      dispatchEventEvidence(eventId, {
        type: 'UPLOAD_COMPLETE',
        payload: {
          videoUrl:
            'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          durationSeconds: 38,
        },
      });
    } else if (previewForcedStatus === 'failed') {
      dispatchEventEvidence(eventId, {
        type: 'ENCOUNTER_ERROR',
        payload: {
          failureReason: 'timeout',
          errorMessage: 'Camera did not respond in time',
        },
      });
    } else if (previewForcedStatus === 'expired') {
      dispatchEventEvidence(eventId, {
        type: 'CLIP_EXPIRED',
        payload: { requestable: true },
      });
    } else if (previewForcedStatus === 'uploading') {
      dispatchEventEvidence(eventId, {
        type: 'INITIALIZE',
        payload: { status: 'uploading', progress: 45 },
      });
    } else {
      dispatchEventEvidence(eventId, {
        type: 'INITIALIZE',
        payload: { status: previewForcedStatus },
      });
    }
  }, [eventId, previewForcedStatus]);

  const dispatch = useCallback(
    (action: ClipTransitionAction) => {
      dispatchEventEvidence(eventId, action, onClipReadyToast);
    },
    [eventId, onClipReadyToast]
  );

  const requestClip = useCallback(() => {
    dispatchEventEvidence(
      eventId,
      {
        type: 'REQUEST_CLIP',
        payload: {
          hasPermission,
          deviceIsOnline,
          requestedBy: 'Ahmad Syukri (Operator)',
          requestedAt: new Date().toISOString(),
          idempotencyKey: `req_${eventId}_${Date.now()}`,
        },
      },
      onClipReadyToast
    );
  }, [eventId, hasPermission, deviceIsOnline, onClipReadyToast]);

  const retryRequest = useCallback(() => {
    dispatchEventEvidence(eventId, { type: 'RETRY_REQUEST' }, onClipReadyToast);
  }, [eventId, onClipReadyToast]);

  const applyNewVersion = useCallback(() => {
    dispatchEventEvidence(eventId, { type: 'APPLY_NEW_VERSION' }, onClipReadyToast);
  }, [eventId, onClipReadyToast]);

  return {
    clipState,
    dispatch,
    requestClip,
    retryRequest,
    applyNewVersion,
  };
}
