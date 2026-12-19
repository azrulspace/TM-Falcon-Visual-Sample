/** The single offline queue of the field app, kept in this browser. */
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { FIELD_CFG } from './config';
import { createQueueStore } from './queue';

export const queueStore = createQueueStore(createBrowserTextStorage(FIELD_CFG.queueKey));
