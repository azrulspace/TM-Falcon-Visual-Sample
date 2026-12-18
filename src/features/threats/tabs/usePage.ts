import { useState } from 'react';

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
