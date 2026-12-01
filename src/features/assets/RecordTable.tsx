import type { ReactNode } from 'react';
import { PinnedScroll, pinProps, type PinnedColumns } from '@/components/common/PinnedScroll';
import { PlainHeader, SortHeader, TableEmpty, TableError, TableLoading, TablePagination } from '@/components/common/TableParts';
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
  pinLeft = [],
  pinRight = [],
}: Partial<PinnedColumns> & {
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
}) {
  const { isTablet, orientation, viewportWidth } = useUiMode();
  const cards = (isTablet && orientation === 'portrait') || viewportWidth < 768;
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  const pins = { pinLeft, pinRight };
  const pin = (id: string) => pinProps(id, pins);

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
                <li key={row.id} className="space-y-2 p-3 text-xs" onClick={() => onOpen?.(row)}>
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
            <PinnedScroll label={`${label} table, scrolls sideways`} {...pins}>
              <table aria-label={label} className="pin_table pin_table_muted w-full text-xs">
                <thead className="sticky top-0 z-10 bg-muted">
                  <tr>
                    {columns.map((column, index) => {
                      const className = cn(index === 0 && 'pl-4', column.className);
                      if (column.sort && sortKey && onSort)
                        return <SortHeader key={column.key} label={column.label} field={column.sort} sortKey={sortKey} direction={direction} onSort={onSort} className={className} cell={pin(column.key)} />;
                      return (
                        <PlainHeader key={column.key} className={className} cell={pin(column.key)}>
                          {column.controls ? <span className="sr-only">{column.label}</span> : column.label}
                        </PlainHeader>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      data-record={row.id}
                      onClick={() => onOpen?.(row)}
                      className={cn('transition-colors', onOpen && 'cursor-pointer', isTablet ? 'h-14' : 'h-11')}
                    >
                      {columns.map((column, index) => (
                        <td key={column.key} {...pin(column.key)} onClick={column.controls ? stop : undefined} className={cn('whitespace-nowrap px-2 py-2', index === 0 && 'pl-4', column.className)}>
                          {column.render(row)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </PinnedScroll>
          )}
          <TablePagination page={page} pageSize={pageSize} total={total} noun={noun} summary={summary} onPage={onPage} onPageSize={onPageSize} />
        </>
      )}
    </div>
  );
}
