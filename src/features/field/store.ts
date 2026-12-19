/**
 * The single session role store of the app. UI reads it through `useSession` and the app context,
 * never through storage.
 */
import { createBrowserTextStorage } from '@/lib/jsonStorage';
import { FIELD_CFG } from './config';
import { createSessionStore } from './session';

export const sessionStore = createSessionStore(createBrowserTextStorage(FIELD_CFG.sessionKey));
