import { useState } from 'react';

/** Keeps a page number in range when the list under it shrinks, and starts over when the list itself changes. */
export function usePage(listKey: string, total: number, size: number) {
  const [state, setState] = useState({ key: listKey, page: 1, size });
  const pages = Math.max(1, Math.ceil(total / state.size));
  const page = state.key === listKey ? Math.min(state.page, pages) : 1;
  return {
    page,
    size: state.size,
    setPage: (next: number) => setState({ key: listKey, page: next, size: state.size }),
    setSize: (next: number) => setState({ key: listKey, page: 1, size: next }),
  };
}
