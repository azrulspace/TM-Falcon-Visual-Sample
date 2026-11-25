import {
  clipReducer,
  getPollingBackoff,
  type ClipTransitionAction,
  type ClipState,
  type ClipStatus,
} from '../components/evidence/clipStateMachine.ts';

const DEFAULT_VIDEO_URL =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';

interface StoreEntry {
  state: ClipState;
  pollAttempt: number;
  pollTimer: ReturnType<typeof setTimeout> | null;
  timeoutTimer: ReturnType<typeof setTimeout> | null;
  listeners: Set<() => void>;
}

const entries = new Map<string, StoreEntry>();
const globalListeners = new Set<() => void>();

function normalizeEventKey(eventId: string): string {
  return eventId.trim().toUpperCase();
}

function buildInitialClipState(
  initialState?: Partial<ClipState>,
  deviceIsOnline = true,
  deviceSupportsVideo = true,
  hasPermission = true
): ClipState {
  const startingStatus: ClipStatus = !deviceSupportsVideo
    ? 'not_supported'
    : !deviceIsOnline
    ? 'device_offline'
    : !hasPermission
    ? 'no_permission'
    : initialState?.status || 'not_requested';

  return {
    status: startingStatus,
    progress: initialState?.progress ?? 0,
    requestedAt: initialState?.requestedAt ?? null,
    requestedBy: initialState?.requestedBy ?? null,
    videoUrl: initialState?.videoUrl ?? null,
    durationSeconds: initialState?.durationSeconds ?? 38,
    failureReason: initialState?.failureReason ?? null,
    errorMessage: initialState?.errorMessage ?? null,
    windowStartTime: initialState?.windowStartTime ?? '10:30:41 PM',
    windowEndTime: initialState?.windowEndTime ?? '10:31:19 PM',
    isPartial: initialState?.isPartial ?? false,
    version: initialState?.version ?? 1,
    hasNewVersionAvailable: false,
    requestable: initialState?.requestable ?? true,
    autoUploaded: initialState?.autoUploaded ?? false,
    takingLongerThanExpected: false,
  };
}

function notify(entry: StoreEntry) {
  entry.listeners.forEach((fn) => fn());
  globalListeners.forEach((fn) => fn());
}

function clearEntryTimers(entry: StoreEntry) {
  if (entry.pollTimer) {
    clearTimeout(entry.pollTimer);
    entry.pollTimer = null;
  }
  if (entry.timeoutTimer) {
    clearTimeout(entry.timeoutTimer);
    entry.timeoutTimer = null;
  }
}

function scheduleNextPoll(
  key: string,
  entry: StoreEntry,
  onClipReady?: () => void
) {
  const status = entry.state.status;
  if (status !== 'requested' && status !== 'uploading') {
    clearEntryTimers(entry);
    entry.pollAttempt = 0;
    return;
  }

  if (!entry.timeoutTimer) {
    entry.timeoutTimer = setTimeout(() => {
      dispatchEventEvidence(key, { type: 'SET_TAKING_LONGER' });
    }, 45000);
  }

  if (entry.pollTimer) {
    clearTimeout(entry.pollTimer);
  }

  const delay = getPollingBackoff(entry.pollAttempt);
  entry.pollTimer = setTimeout(() => {
    entry.pollTimer = null;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      scheduleNextPoll(key, entry, onClipReady);
      return;
    }

    const current = entry.state;
    if (current.status === 'requested') {
      entry.pollAttempt += 1;
      dispatchEventEvidence(key, { type: 'DEVICE_ACKNOWLEDGED', payload: { progress: 15 } }, onClipReady);
    } else if (current.status === 'uploading') {
      const currentProgress = current.progress || 15;
      entry.pollAttempt += 1;
      if (currentProgress < 85) {
        dispatchEventEvidence(
          key,
          { type: 'UPDATE_PROGRESS', payload: { progress: currentProgress + 35 } },
          onClipReady
        );
      } else {
        dispatchEventEvidence(
          key,
          {
            type: 'UPLOAD_COMPLETE',
            payload: {
              videoUrl: current.videoUrl || DEFAULT_VIDEO_URL,
              durationSeconds: current.durationSeconds || 38,
            },
          },
          onClipReady
        );
        if (onClipReady) onClipReady();
      }
    }
  }, delay);
}

export function getOrCreateEventEvidence(
  eventId: string,
  initialState?: Partial<ClipState>,
  deviceIsOnline = true,
  deviceSupportsVideo = true,
  hasPermission = true
): ClipState {
  const key = normalizeEventKey(eventId);
  let entry = entries.get(key);
  if (!entry) {
    entry = {
      state: buildInitialClipState(initialState, deviceIsOnline, deviceSupportsVideo, hasPermission),
      pollAttempt: 0,
      pollTimer: null,
      timeoutTimer: null,
      listeners: new Set(),
    };
    entries.set(key, entry);
  }
  return entry.state;
}

export function dispatchEventEvidence(
  eventId: string,
  action: ClipTransitionAction,
  onClipReady?: () => void
): ClipState {
  const key = normalizeEventKey(eventId);
  let entry = entries.get(key);
  if (!entry) {
    entry = {
      state: buildInitialClipState(),
      pollAttempt: 0,
      pollTimer: null,
      timeoutTimer: null,
      listeners: new Set(),
    };
    entries.set(key, entry);
  }

  const nextState = clipReducer(entry.state, action);
  if (nextState !== entry.state) {
    entry.state = nextState;
    notify(entry);
  }

  if (entry.state.status === 'requested' || entry.state.status === 'uploading') {
    scheduleNextPoll(key, entry, onClipReady);
  } else {
    clearEntryTimers(entry);
    entry.pollAttempt = 0;
  }

  return entry.state;
}

export function subscribeEventEvidence(eventId: string, listener: () => void): () => void {
  const key = normalizeEventKey(eventId);
  let entry = entries.get(key);
  if (!entry) {
    entry = {
      state: buildInitialClipState(),
      pollAttempt: 0,
      pollTimer: null,
      timeoutTimer: null,
      listeners: new Set(),
    };
    entries.set(key, entry);
  }
  entry.listeners.add(listener);
  return () => {
    entry?.listeners.delete(listener);
  };
}

/**
 * Reset helper primarily for unit tests.
 */
export function resetEventEvidenceStore() {
  entries.forEach((entry) => clearEntryTimers(entry));
  entries.clear();
}
