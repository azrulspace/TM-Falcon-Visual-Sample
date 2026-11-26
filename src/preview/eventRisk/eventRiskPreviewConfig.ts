/**
 * Event Risk Preview Configuration & Session Scenario Store.
 *
 * Hard boundary:
 * - Strictly disabled in production builds (`import.meta.env.PROD === true`)
 *   unless explicitly opted in at build time (`VITE_ENABLE_EVENT_RISK_PREVIEW === 'true'`).
 * - Stores preview session state in `sessionStorage` + in-memory cache so reloads
 *   preserve reviewer adjustments during a session, and "Reset preview" clears it.
 */

export type EventRiskDataScenario =
  | 'ai_only'
  | 'adjusted'
  | 'adjusted_reassessed'
  | 'restored'
  | 'ai_pending'
  | 'ai_failed'
  | 'no_ai'
  | 'linked_case_open'
  | 'linked_case_closed';

export type EventRiskSaveBehavior = 'succeeds' | 'fails' | 'conflict' | 'no_permission_save';
export type EventRiskHistoryBehavior = 'normal' | 'loading' | 'empty' | 'error';

export interface EventRiskPreviewSession {
  enabled: boolean;
  dataScenario: EventRiskDataScenario;
  saveBehavior: EventRiskSaveBehavior;
  noPermissionRole: boolean;
  slowNetwork: boolean;
  historyBehavior: EventRiskHistoryBehavior;
}

const SESSION_KEY = 'falcon_event_risk_preview_session_v2';
export const EVENT_RISK_PREVIEW_CHANGED_EVENT = 'falcon-event-risk-preview-changed';

export const DEFAULT_EVENT_RISK_PREVIEW_SESSION: EventRiskPreviewSession = {
  enabled: false,
  dataScenario: 'ai_only',
  saveBehavior: 'succeeds',
  noPermissionRole: false,
  slowNetwork: false,
  historyBehavior: 'normal',
};

let memorySession: EventRiskPreviewSession | null = null;

/**
 * Returns true ONLY when the runtime is allowed to mount Event Risk Preview tools.
 * Strictly returns false in production builds unless `VITE_ENABLE_EVENT_RISK_PREVIEW=true`.
 */
export function isEventRiskPreviewAllowed(): boolean {
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, unknown> }).env
      : undefined;

  if (metaEnv?.PROD === true && metaEnv?.VITE_ENABLE_EVENT_RISK_PREVIEW !== 'true') {
    return false;
  }
  if (
    typeof process !== 'undefined' &&
    process.env?.NODE_ENV === 'production' &&
    process.env?.VITE_ENABLE_EVENT_RISK_PREVIEW !== 'true'
  ) {
    return false;
  }
  return true;
}

/**
 * Returns true when the Event Risk Preview adapter is actively enabled for the current session.
 * Activated by URL `?preview=1` / `?preview=true`, AppContext `previewDataMode`, or Preview Lab toggle.
 */
export function isEventRiskPreviewActive(options?: {
  urlSearch?: string;
  appPreviewFlag?: boolean;
}): boolean {
  if (!isEventRiskPreviewAllowed()) {
    return false;
  }

  const search =
    options?.urlSearch !== undefined
      ? options.urlSearch
      : typeof window !== 'undefined'
      ? window.location.search
      : '';
  const params = new URLSearchParams(search);
  if (params.get('preview') === '0' || params.get('preview') === 'false') {
    return false;
  }
  if (params.get('preview') === '1' || params.get('preview') === 'true') {
    return true;
  }
  if (options?.appPreviewFlag) {
    return true;
  }

  return getEventRiskPreviewSession().enabled;
}

export function getEventRiskPreviewSession(): EventRiskPreviewSession {
  if (!isEventRiskPreviewAllowed()) {
    return { ...DEFAULT_EVENT_RISK_PREVIEW_SESSION };
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<EventRiskPreviewSession>;
        memorySession = { ...DEFAULT_EVENT_RISK_PREVIEW_SESSION, ...parsed };
        return memorySession;
      }
    } catch {
      // Fall back to memory
    }
  }

  return memorySession ? { ...memorySession } : { ...DEFAULT_EVENT_RISK_PREVIEW_SESSION };
}

export function setEventRiskPreviewSession(
  updater:
    | Partial<EventRiskPreviewSession>
    | ((prev: EventRiskPreviewSession) => EventRiskPreviewSession)
): EventRiskPreviewSession {
  if (!isEventRiskPreviewAllowed()) {
    return { ...DEFAULT_EVENT_RISK_PREVIEW_SESSION };
  }

  const current = getEventRiskPreviewSession();
  const next = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
  memorySession = next;

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(EVENT_RISK_PREVIEW_CHANGED_EVENT, { detail: next }));
  }

  return next;
}

export function resetEventRiskPreviewSession(keepEnabled = true): EventRiskPreviewSession {
  const next: EventRiskPreviewSession = {
    ...DEFAULT_EVENT_RISK_PREVIEW_SESSION,
    enabled: keepEnabled,
  };
  memorySession = next;

  if (typeof window !== 'undefined') {
    try {
      if (keepEnabled) {
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
      } else {
        window.sessionStorage.removeItem(SESSION_KEY);
      }
      // Clear all session-stored preview risk records
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith('falcon_preview_risk_v2:')) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        window.sessionStorage.removeItem(k);
      }
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(EVENT_RISK_PREVIEW_CHANGED_EVENT, { detail: next }));
  }

  return next;
}
