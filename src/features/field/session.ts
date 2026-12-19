/**
 * The session role store: which role the signed in user views the system as. Saved in this browser
 * (a broken or blocked storage falls back to memory), shared by every tab. Pure: no React.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import { FIELD_CFG, FIELD_MESSAGES } from './config.ts';
import { canSwitchRole, isSessionRole } from './rules.ts';
import type { FieldUser, SessionRole, SessionState } from './types.ts';

export interface SessionStore {
  getSnapshot(): SessionState;
  subscribe(listener: () => void): () => void;
  /** Throws when the user may not switch role. */
  setViewAsRole(role: SessionRole, user: FieldUser | null): void;
  resetRole(): void;
}

const EMPTY: SessionState = { viewAsRole: null };

function parse(text: string | null): SessionState {
  if (!text) return EMPTY;
  try {
    const value = JSON.parse(text) as Partial<SessionState>;
    return isSessionRole(value.viewAsRole) ? { viewAsRole: value.viewAsRole } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function createSessionStore(storage: TextStorage = createMemoryTextStorage(FIELD_CFG.sessionKey)): SessionStore {
  const listeners = new Set<() => void>();
  let state = parse(storage.read());
  const save = (next: SessionState) => {
    state = next;
    try {
      if (next.viewAsRole) storage.write(JSON.stringify(next));
      else storage.write(JSON.stringify(EMPTY));
    } catch {
      // Storage can be blocked (private mode). The role lasts until reload.
    }
    listeners.forEach((listener) => listener());
  };
  storage.onExternalChange(() => {
    state = parse(storage.read());
    listeners.forEach((listener) => listener());
  });
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setViewAsRole(role, user) {
      if (!canSwitchRole(user)) throw new Error(FIELD_MESSAGES.switchForbidden);
      save({ viewAsRole: role === user!.role ? null : role });
    },
    resetRole() {
      if (state.viewAsRole) save(EMPTY);
    },
  };
}
