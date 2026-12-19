/** Search and sort of the threat tables. Pure, reached by tests. */
export type SortDirection = 'asc' | 'desc';
export type SortValue = string | number | null | undefined;
export interface SortState {
  key: string;
  direction: SortDirection;
}

/** Every word of the query must be in one of the fields, in any order and any case. */
export function matchesQuery(query: string, fields: ReadonlyArray<string | null | undefined>): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fields.filter(Boolean).join(' ').toLowerCase();
  return words.every((word) => text.includes(word));
}

/** Sorted copy; rows with the same value keep their order and rows without a value stay last. */
export function sortRows<T>(rows: readonly T[], valueOf: (row: T) => SortValue, direction: SortDirection): T[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const [x, y] = [valueOf(a) ?? null, valueOf(b) ?? null];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true }));
  });
}

/** A new column starts high to low for numbers and A to Z for text; the same column turns around, then goes back to the first order. */
export function nextSort(current: SortState | null, key: string, first: SortDirection): SortState | null {
  if (current?.key !== key) return { key, direction: first };
  return current.direction === first ? { key, direction: first === 'asc' ? 'desc' : 'asc' } : null;
}
