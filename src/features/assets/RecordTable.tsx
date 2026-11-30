import type { ReactNode } from 'react';
import { PlainHeader, SortHeader, TableEmpty, TableError, TableLoading, TablePagination } from '@/components/common/TableParts';
import { Checkbox } from '@/components/ui/checkbox';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

export interface RecordColumn<T, K extends string = never> {
  key: string;
  label: string;
  /** Sortable columns name their sort key. */
  sort?: K;
  /** A column of controls: its header text is for screen readers and cells do not open the row. */
  controls?: boolean;
  className?: string;
  render: (record: T) => ReactNode;
}

/** Row checkboxes, for lists with bulk actions. */
export interface RecordSelection<T> {
  selected: ReadonlySet<string>;
  label: (record: T) => string;
  onToggle: (id: string) => void;
  /** Selects or clears every row on the page. */
  onTogglePage: (ids: string[], select: boolean) => void;
}

/**
 * Register table with loading, error, empty and pagination states. Portrait tablets and narrow
 * screens show one card per record. A click on a row opens the record.
 */
export function RecordTable<T extends { id: string }, K extends string = never>({
  label,
  rows,
  columns,
  sortKey,
  direction = 'asc',
  onSort,
  onOpen,
  load,
  empty,
  summary,
  page,
  pageSize,
  total,
  noun,
  onPage,
  onPageSize,
  selection,
}: {
  label: string;
  rows: T[];
  columns: RecordColumn<T, K>[];
  sortKey?: K;
  direction?: 'asc' | 'desc';
  onSort?: (key: K) => void;
  onOpen?: (record: T) => void;
  load: { status: 'loading' | 'ready' | 'error'; message?: string; retry: () => void };
  empty: { icon: ReactNode; title: string; action?: ReactNode };
  summary: string;
  page: number;
  pageSize: number;
  total: number;
  noun: [string, string];
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  selection?: RecordSelection<T>;
}) {
  const { isTablet, orientation, viewportWidth } = useUiMode();
  const cards = (isTablet && orientation === 'portrait') || viewportWidth < 768;
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  const pageIds = rows.map((row) => row.id);
  const chosen = selection ? pageIds.filter((id) => selection.selected.has(id)).length : 0;
  const box = (row: T) =>
    selection && (
      <label className={cn('flex cursor-pointer items-center justify-center', isTablet ? 'size-11' : 'size-7')} onClick={stop}>
        <Checkbox checked={selection.selected.has(row.id)} onCheckedChange={() => selection.onToggle(row.id)} aria-label={`Select ${selection.label(row)}`} className="size-4" />
      </label>
    );

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      {load.status === 'loading' ? (
        <TableLoading label={`Loading ${noun[1]}`} />
      ) : load.status === 'error' ? (
        <TableError message={load.message ?? 'Unable to load. Try again.'} onRetry={load.retry} />
      ) : (
        <>
          {total === 0 ? (
            <TableEmpty icon={empty.icon} title={empty.title} action={empty.action} />
          ) : cards ? (
            <ul aria-label={label} className="divide-y divide-border">
              {rows.map((row) => (
                <li key={row.id} className={cn('space-y-2 p-3 text-xs', selection?.selected.has(row.id) && 'bg-primary/10')} onClick={() => onOpen?.(row)}>
                  {box(row)}
                  {columns.map((column) =>
                    column.controls ? (
                      <div key={column.key} className="flex justify-end" onClick={stop}>
                        {column.render(row)}
                      </div>
                    ) : (
                      <div key={column.key} className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">{column.label}</span>
                        <span className="min-w-0 text-right text-foreground">{column.render(row)}</span>
                      </div>
                    ),
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="overflow-x-auto">
              <table aria-label={label} className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10 border-b border-border bg-muted">
                  <tr>
                    {selection && (
                      <th scope="col" className="w-9 px-2 py-2.5">
                        <label className={cn('flex cursor-pointer items-center justify-center', isTablet ? 'size-11' : 'size-7')}>
                          <Checkbox
                            checked={chosen > 0 && chosen === pageIds.length ? true : chosen > 0 ? 'indeterminate' : false}
                            onCheckedChange={() => selection.onTogglePage(pageIds, chosen < pageIds.length)}
                            aria-label="Select all rows on this page"
                            className="size-4"
                          />
                        </label>
                      </th>
                    )}
                    {columns.map((column, index) => {
                      const className = cn(index === 0 && 'pl-4', column.className);
                      if (column.sort && sortKey && onSort)
                        return <SortHeader key={column.key} label={column.label} field={column.sort} sortKey={sortKey} direction={direction} onSort={onSort} className={className} />;
                      return (
                        <PlainHeader key={column.key} className={className}>
                          {column.controls ? <span className="sr-only">{column.label}</span> : column.label}
                        </PlainHeader>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      data-record={row.id}
                      onClick={() => onOpen?.(row)}
                      className={cn('transition-colors', selection?.selected.has(row.id) ? 'bg-primary/10' : 'hover:bg-muted', onOpen && 'cursor-pointer', isTablet ? 'h-14' : 'h-11')}
                    >
                      {selection && (
                        <td className="w-9 px-2 py-2" onClick={stop}>
                          {box(row)}
                        </td>
                      )}
                      {columns.map((column, index) => (
                        <td key={column.key} onClick={column.controls ? stop : undefined} className={cn('whitespace-nowrap px-2 py-2', index === 0 && 'pl-4', column.className)}>
                          {column.render(row)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination page={page} pageSize={pageSize} total={total} noun={noun} summary={summary} onPage={onPage} onPageSize={onPageSize} />
        </>
      )}
    </div>
  );
}
