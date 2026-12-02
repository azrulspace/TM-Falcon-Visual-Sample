/**
 * Connection state of the event feed (Live, Reconnecting, Offline). A prototype override chosen in
 * Prototype tools, kept in sessionStorage. A real adapter would report it from the socket.
 */
import { useSyncExternalStore } from 'react';
import { EVENTS_CFG, type EventConnectionState } from '@/data/eventsConfig';

const listeners = new Set<() => void>();

function read(): EventConnectionState {
  try {
    const stored = window.sessionStorage.getItem(EVENTS_CFG.connectionStorageKey);
    if (stored && (EVENTS_CFG.connectionStates as readonly string[]).includes(stored)) return stored as EventConnectionState;
  } catch {
    // Storage can be blocked.
  }
  return 'Live';
}

let current: EventConnectionState = typeof window === 'undefined' ? 'Live' : read();

export function setEventConnection(next: EventConnectionState) {
  current = next;
  try {
    window.sessionStorage.setItem(EVENTS_CFG.connectionStorageKey, next);
  } catch {
    // The change lasts until reload.
  }
  listeners.forEach((listener) => listener());
}

export function useEventConnection(): EventConnectionState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => current,
  );
}
