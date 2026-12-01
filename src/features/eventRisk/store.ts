/**
 * The single store of acknowledged risk levels, saved in this browser (prototype).
 * EventsContext merges it into the events, so every page reads the same level.
 */
import { useSyncExternalStore } from 'react';
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { EVENT_RISK_STORAGE_KEY } from './config';
import { createEventRiskStore } from './localAdapter';
import type { EventRiskDocument } from './types';

export const eventRiskStore = createEventRiskStore(createBrowserTextStorage(EVENT_RISK_STORAGE_KEY));

export function useEventRiskState(): EventRiskDocument {
  return useSyncExternalStore(eventRiskStore.subscribe, eventRiskStore.getSnapshot, eventRiskStore.getSnapshot);
}
