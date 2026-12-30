import type { ReactNode, ThHTMLAttributes } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** Sortable column header, same markup as the Poles table. */
export function SortHeader<K extends string>({
  label,
  field,
  sortKey,
  direction,
  onSort,
  className,
  cell,
}: {
  label: string;
  field: K;
  sortKey: K;
  direction: 'asc' | 'desc';
  onSort: (field: K) => void;
  className?: string;
  /** Extra attributes of the header cell, such as column pinning. */
  cell?: ThHTMLAttributes<HTMLTableCellElement>;
}) {
  const active = sortKey === field;
  return (
    <th {...cell} scope="col" aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('px-2 py-2.5 text-left', className)}>
      <button
        type="button"
        onClick={() => onSort(field)}
        className={cn(
          'group inline-flex items-center gap-1.5 rounded text-xs font-semibold uppercase tracking-wider text-muted-foreground outline-hidden hover:text-foreground focus-visible:ring-1 focus-visible:ring-primary',
          active && 'text-foreground',
        )}
      >
        <span>{label}</span>
        {active ? (
          direction === 'asc' ? <ArrowUp className="size-3 text-primary" /> : <ArrowDown className="size-3 text-primary" />
        ) : (
          <ArrowUpDown className="size-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
        )}
      </button>
    </th>
  );
}

export function PlainHeader({ children, className, cell }: { children?: ReactNode; className?: string; cell?: ThHTMLAttributes<HTMLTableCellElement> }) {
  return (
    <th {...cell} scope="col" className={cn('px-2 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground', className)}>
      {children}
    </th>
  );
}

/** Page sizes offered by the other list pages. */
const PAGE_SIZES = [10, 25, 50, 100] as const;

/** Pagination footer with the same page size options as the other list pages. */
export function TablePagination({
  page,
  pageSize,
  total,
  noun,
  onPage,
  onPageSize,
  summary,
  range = false,
}: {
  page: number;
  pageSize: number;
  total: number;
  noun: [string, string];
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  /** A record count line such as "7,052 assets". It replaces the range text and shows "Page 1 of N". */
  summary?: string;
  /** The staging list footer: "Showing 1–5 of 5 records" and "Page 1 of 1" with icon buttons. */
  range?: boolean;
}) {
  const { isTablet } = useUiMode();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border bg-card p-4 text-xs">
      {summary ? (
        <div className="font-medium tabular-nums text-muted-foreground" role="status" aria-live="polite">
          {summary}
        </div>
      ) : range ? (
        <div className="text-muted-foreground" role="status" aria-live="polite">
          Showing{' '}
          <span className="font-semibold tabular-nums text-foreground">
            {start}–{end}
          </span>{' '}
          of <span className="font-semibold tabular-nums text-foreground">{total}</span> {total === 1 ? noun[0] : noun[1]}
        </div>
      ) : (
      <div className="text-muted-foreground">
        Showing <span className="font-semibold tabular-nums text-foreground">{start}</span> to{' '}
        <span className="font-semibold tabular-nums text-foreground">{end}</span> of{' '}
        <span className="font-semibold tabular-nums text-foreground">{total}</span> {total === 1 ? noun[0] : noun[1]}
      </div>
      )}
      <div className="flex items-center gap-4 sm:gap-6">
        <label className="flex items-center gap-2 text-muted-foreground">
          <span>Rows per page</span>
          <span className="relative flex h-8 items-center rounded-md border border-border bg-card">
            <select
              value={pageSize}
              onChange={(event) => onPageSize(Number(event.target.value))}
              className="h-full cursor-pointer appearance-none bg-transparent pl-2.5 pr-7 text-xs font-medium text-foreground outline-hidden"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 size-3.5 text-muted-foreground" />
          </span>
        </label>
        {summary ? (
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap px-1 font-medium tabular-nums text-foreground">
              Page {page.toLocaleString('en-US')} of {pages.toLocaleString('en-US')}
            </span>
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} className={cn('gap-1', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
              <ChevronLeft className="size-3.5" />
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} className={cn('gap-1', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs')}>
              Next
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        ) : (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page" className={cn('p-0', isTablet ? 'size-11' : 'size-8')}>
            <ChevronLeft className="size-4" />
          </Button>
          <span className={cn('text-center font-medium tabular-nums text-foreground', range ? 'px-2' : 'w-12 font-mono')}>{range ? `Page ${page} of ${pages}` : `${page} / ${pages}`}</span>
          <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page" className={cn('p-0', isTablet ? 'size-11' : 'size-8')}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        )}
      </div>
    </div>
  );
}

export function TableLoading({ label, rows = 5 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-label={label} className="space-y-2 p-4">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </div>
  );
}

export function TableError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <AlertCircle className="size-5 text-destructive" />
      <p className="text-sm font-semibold text-foreground">{message}</p>
      <Button size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function TableEmpty({ icon, title, action }: { icon: ReactNode; title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">{icon}</div>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {action}
    </div>
  );
}

export const tableFieldClass =
  'h-8 rounded-lg border border-input bg-card px-2.5 text-xs text-foreground shadow-xs focus:outline-hidden focus:ring-1 focus:ring-primary';
