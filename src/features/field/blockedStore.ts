/** The single store of jobs that could not be done. Prototype data in development and the demo build only. */
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { preventivePreview } from '@/features/preventive/store';
import { createBlockedStore, readOnlyBlockedStore } from './blocked';
import { FIELD_CFG } from './config';

export const blockedStore = preventivePreview ? createBlockedStore(createBrowserTextStorage(FIELD_CFG.blockedKey)) : readOnlyBlockedStore;
