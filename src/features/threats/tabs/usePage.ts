import { useState } from 'react';
import { matchesQuery, nextSort, sortRows, type SortDirection, type SortState, type SortValue } from './tableRules';

/** Client side pages of a threat table: the rows to show and the props of `TablePagination`. */
export function usePage<T>(rows: T[]) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  return {
    rows: rows.slice((current - 1) * pageSize, current * pageSize),
    footer: {
      page: current,
      pageSize,
      total: rows.length,
      onPage: setPage,
      onPageSize: (size: number) => {
        setPageSize(size);
        setPage(1);
      },
    },
  };
}

export interface TableSort {
  state: SortState | null;
  onSort: (key: string, first: SortDirection) => void;
}

/**
 * Search, sort and pages of a threat table. `fields` are the texts a search looks in and `values`
 * the value each sortable column orders by (its key is `sortKey` of the head).
 */
export function useTableView<T>(all: readonly T[], { fields, values, initialQuery = '' }: { fields: (row: T) => ReadonlyArray<string | null | undefined>; values: Record<string, (row: T) => SortValue>; initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [state, setState] = useState<SortState | null>(null);
  const found = all.filter((row) => matchesQuery(query, fields(row)));
  const { rows, footer } = usePage(state && values[state.key] ? sortRows(found, values[state.key], state.direction) : found);
  const sort: TableSort = {
    state,
    onSort: (key, first) => {
      setState(nextSort(state, key, first));
      footer.onPage(1);
    },
  };
  return {
    rows,
    footer,
    sort,
    query,
    search: (value: string) => {
      setQuery(value);
      footer.onPage(1);
    },
  };
}
