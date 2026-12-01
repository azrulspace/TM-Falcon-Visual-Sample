/** Which tag the Events dialog shows. One dialog serves every screen, mounted once by AppShell. */
import { useSyncExternalStore } from 'react';
import { canViewTagEvents } from './tagEvents';
import { tagsApi } from './store';

export interface TagEventsRequest {
  tagId: string;
  open: boolean;
  /** Element that gets focus back when the dialog closes. */
  returnFocus: () => HTMLElement | null;
  key: number;
}

let request: TagEventsRequest | null = null;
const listeners = new Set<() => void>();

function set(next: TagEventsRequest | null) {
  request = next;
  listeners.forEach((listener) => listener());
}

export function openTagEvents(tagId: string, returnFocus: () => HTMLElement | null) {
  if (!canViewTagEvents(tagsApi.getTag(tagId))) return;
  set({ tagId, open: true, returnFocus, key: (request?.key ?? 0) + 1 });
}

export function closeTagEvents() {
  if (request?.open) set({ ...request, open: false });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const snapshot = () => request;

export function useTagEventsRequest() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
