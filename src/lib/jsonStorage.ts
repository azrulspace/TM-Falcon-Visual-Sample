/**
 * Storage for one JSON text document, shared by the prototype adapters (tags, sites).
 * The browser driver uses localStorage and the storage event, so a second tab refreshes
 * without a reload. The memory drivers back tests and isolated self checks.
 */
export interface TextStorage {
  readonly key: string;
  read(): string | null;
  write(text: string): void;
  /** Called when another tab changed the stored document. Returns an unsubscribe function. */
  onExternalChange(listener: () => void): () => void;
}

export function createMemoryTextStorage(key: string, initial: string | null = null): TextStorage {
  let value = initial;
  return {
    key,
    read: () => value,
    write: (text) => {
      value = text;
    },
    onExternalChange: () => () => {},
  };
}

export function createBrowserTextStorage(key: string): TextStorage {
  return {
    key,
    read: () => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    write: (text) => {
      window.localStorage.setItem(key, text);
    },
    onExternalChange: (listener) => {
      const handler = (event: StorageEvent) => {
        if (event.key === key || event.key === null) listener();
      };
      window.addEventListener('storage', handler);
      return () => window.removeEventListener('storage', handler);
    },
  };
}

/** Two memory storages that share one value and tell each other about writes, like two tabs. */
export function createLinkedTextStorages(key: string, initial: string | null): [TextStorage, TextStorage] {
  let value = initial;
  const listeners: [Set<() => void>, Set<() => void>] = [new Set(), new Set()];
  const view = (side: 0 | 1): TextStorage => ({
    key,
    read: () => value,
    write: (text) => {
      value = text;
      listeners[side === 0 ? 1 : 0].forEach((listener) => listener());
    },
    onExternalChange: (listener) => {
      listeners[side].add(listener);
      return () => listeners[side].delete(listener);
    },
  });
  return [view(0), view(1)];
}
