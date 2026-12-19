/**
 * The session role store: which role the signed in user views the system as. Saved in this browser
 * (a broken or blocked storage falls back to memory), shared by every tab. Pure: no React.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import { FIELD_CFG, FIELD_MESSAGES } from './config.ts';
import { canSwitchRole, FIELD_TEAMS, isSessionRole } from './rules.ts';
import type { FieldUser, SessionRole, SessionState } from './types.ts';

export interface SessionStore {
  getSnapshot(): SessionState;
  subscribe(listener: () => void): () => void;
  /** Throws when the user may not switch role. A team applies to the Field role only. */
  setViewAsRole(role: SessionRole, user: FieldUser | null, team?: string | null): void;
  resetRole(): void;
}

const EMPTY: SessionState = { viewAsRole: null, viewAsTeam: null };

const isTeam = (value: unknown): value is string => typeof value === 'string' && (FIELD_TEAMS as readonly string[]).includes(value);

function parse(text: string | null): SessionState {
  if (!text) return EMPTY;
  try {
    const value = JSON.parse(text) as Partial<SessionState>;
    if (!isSessionRole(value.viewAsRole)) return EMPTY;
    return { viewAsRole: value.viewAsRole, viewAsTeam: value.viewAsRole === 'Field' && isTeam(value.viewAsTeam) ? value.viewAsTeam : null };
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
    setViewAsRole(role, user, team = null) {
      if (!canSwitchRole(user)) throw new Error(FIELD_MESSAGES.switchForbidden);
      const viewAsRole = role === user!.role ? null : role;
      save({ viewAsRole, viewAsTeam: viewAsRole === 'Field' && isTeam(team) ? team : null });
    },
    resetRole() {
      if (state.viewAsRole) save(EMPTY);
    },
  };
}
