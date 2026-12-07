/**
 * The single manual events store (TFV 358). Prototype data lives in this browser; production
 * gets the read only adapter until the events service accepts manual events.
 */
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { MANUAL_EVENT_CFG } from './config';
import { createManualEventsStore, readOnlyManualEventsStore } from './localAdapter';

export const manualEventsPreview = (import.meta.env.DEV || import.meta.env.VITE_DEMO_DATA === 'true') && import.meta.env.VITE_TAGS_PREVIEW !== 'false';

export const manualEventsStore = manualEventsPreview ? createManualEventsStore(createBrowserTextStorage(MANUAL_EVENT_CFG.storageKey)) : readOnlyManualEventsStore;
