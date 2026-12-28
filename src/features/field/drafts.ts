/**
 * Unfinished work of the field app: every photo, number and answer is kept the moment it is given, so
 * going back, a phone call or a reload loses nothing. One draft per form. Pure: no React.
 *
 * ponytail: localStorage, about 5 MB. When it is full the draft lives until the app closes, and `kept`
 * says so. Move photos to IndexedDB when the real service is connected.
 */
type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const PREFIX = 'falcon_field_draft:';
/** A video has an address of this page only, so it is left out of the stored copy. */
const storable = (_key: string, value: unknown) => (value && typeof value === 'object' && 'url' in value && String(value.url).startsWith('blob:') ? null : value);

export interface Draft<T> {
  value: T;
  /** False when the browser had no room, so the draft is lost when the app closes. */
  kept: boolean;
}

export function createDraftStore(storage: () => DraftStorage | null) {
  const cache = new Map<string, Draft<unknown> | null>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  const attempt = <R,>(run: (store: DraftStorage) => R): R | undefined => {
    try {
      const store = storage();
      return store ? run(store) : undefined;
    } catch {
      return undefined;
    }
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    read<T>(key: string): Draft<T> | null {
      if (!cache.has(key)) {
        const value = attempt((store) => JSON.parse(store.getItem(PREFIX + key) ?? 'null') as T | null);
        cache.set(key, value ? { value, kept: true } : null);
      }
      return cache.get(key) as Draft<T> | null;
    },
    write<T>(key: string, value: T) {
      const kept = attempt((store) => {
        store.setItem(PREFIX + key, JSON.stringify(value, storable));
        return true;
      });
      cache.set(key, { value, kept: Boolean(kept) });
      emit();
    },
    clear(key: string) {
      attempt((store) => store.removeItem(PREFIX + key));
      cache.set(key, null);
      emit();
    },
  };
}
