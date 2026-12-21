/**
 * Offline queue of the field app: a write made while the device is offline is kept in this browser
 * and sent in order once it is online again. The queue does not know how to send an action; the
 * app passes one handler per kind. Pure: no React.
 */
import { createMemoryTextStorage, type TextStorage } from '../../lib/jsonStorage.ts';
import { FIELD_CFG } from './config.ts';
import type { QueuedAction } from './types.ts';

export interface QueueState {
  items: QueuedAction[];
  /** True while the queue is being sent. */
  syncing: boolean;
}

export type QueueHandlers = Partial<Record<QueuedAction['kind'], (payload: unknown, item: QueuedAction) => Promise<unknown>>>;

export interface QueueStore {
  getSnapshot(): QueueState;
  subscribe(listener: () => void): () => void;
  enqueue(kind: QueuedAction['kind'], label: string, payload: unknown): QueuedAction;
  /** Replaces the payload, so a later retry skips the steps that already went through. */
  update(id: string, payload: unknown): void;
  remove(id: string): void;
  /** Sends the items in order and stops at the first failure, which keeps its message. */
  flush(handlers: QueueHandlers): Promise<{ sent: number; failed: number }>;
}

/** A video lives in this page only: its address means nothing after the app was closed. */
const withoutPageAddress = (_key: string, value: unknown) => (typeof value === 'string' && value.startsWith('blob:') ? null : value);

const EMPTY: QueueState = { items: [], syncing: false };

function parse(text: string | null): QueuedAction[] {
  if (!text) return [];
  try {
    const value = JSON.parse(text) as { version?: number; items?: QueuedAction[] };
    return value.version === FIELD_CFG.schemaVersion && Array.isArray(value.items) ? value.items : [];
  } catch {
    return [];
  }
}

export function createQueueStore(storage: TextStorage = createMemoryTextStorage(FIELD_CFG.queueKey), now: () => Date = () => new Date()): QueueStore {
  const listeners = new Set<() => void>();
  let state: QueueState = { ...EMPTY, items: parse(storage.read()) };
  let seq = 0;
  const emit = () => listeners.forEach((listener) => listener());
  const set = (patch: Partial<QueueState>) => {
    const items = patch.items ?? state.items;
    if (patch.items) {
      try {
        storage.write(JSON.stringify({ version: FIELD_CFG.schemaVersion, items }, withoutPageAddress));
      } catch {
        // Storage is full or blocked: the queue still holds the action until this page closes.
      }
    }
    state = { ...state, ...patch, items };
    emit();
  };
  storage.onExternalChange(() => {
    state = { ...state, items: parse(storage.read()) };
    emit();
  });

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    enqueue(kind, label, payload) {
      seq += 1;
      const at = now();
      const item: QueuedAction = { id: `Q-${at.getTime()}-${seq}`, kind, label, payload, queuedAt: at.toISOString() };
      set({ items: [...state.items, item] });
      return item;
    },
    update(id, payload) {
      set({ items: state.items.map((item) => (item.id === id ? { ...item, payload } : item)) });
    },
    remove(id) {
      set({ items: state.items.filter((item) => item.id !== id) });
    },
    async flush(handlers) {
      if (state.syncing) return { sent: 0, failed: 0 };
      set({ syncing: true });
      let sent = 0;
      let failed = 0;
      try {
        for (const item of [...state.items]) {
          const handler = handlers[item.kind];
          if (!handler) continue;
          try {
            const current = state.items.find((entry) => entry.id === item.id) ?? item;
            await handler(current.payload, current);
            set({ items: state.items.filter((entry) => entry.id !== item.id) });
            sent += 1;
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            set({ items: state.items.map((entry) => (entry.id === item.id ? { ...entry, error: message } : entry)) });
            failed += 1;
            break;
          }
        }
      } finally {
        set({ syncing: false });
      }
      return { sent, failed };
    },
  };
}
