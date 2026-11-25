import { useEventEvidence, type UseEventEvidenceOptions } from './useEventEvidence';

export interface UseClipLifecycleOptions extends UseEventEvidenceOptions {
  eventId: string;
}

/**
 * Backwards-compatible wrapper delegating directly to the shared `useEventEvidence` hook
 * and per-eventId evidence store (zero duplicated clip lifecycle logic).
 */
export function useClipLifecycle({ eventId, ...options }: UseClipLifecycleOptions) {
  return useEventEvidence(eventId, options);
}
