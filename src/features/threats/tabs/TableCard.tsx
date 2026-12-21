import type { LucideIcon } from 'lucide-react';
import { ArrowDown, ArrowUp, ArrowUpDown, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BentoCard, InfoTip } from '@/components/common/Bento';
import { Button, buttonVariants } from '@/components/ui/button';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { PINNED, TD_ACTION, TH } from './table';
import type { SortDirection } from './tableRules';
import type { TableSort } from './usePage';

export interface TableHead {
  label: string;
  align?: 'right';
  /** Read out by screen readers only. */
  hidden?: boolean;
  /** What the column means, in a popover beside its name. */
  info?: string;
  className?: string;
  /** Makes the column sortable: the key of its value in `useTableView`. */
  sortKey?: string;
  /** The order of the first click. Numbers start high to low, text A to Z. */
  first?: SortDirection;
  /** The column of the row actions: it stays in view when the table scrolls sideways. */
  action?: boolean;
}

/** The name of a sortable column. The arrows always show, so a reader can tell it sorts without hovering. */
function SortButton({ head, sort }: { head: TableHead; sort: TableSort }) {
  const { isTablet } = useUiMode();
  const active = sort.state?.key === head.sortKey ? sort.state : null;
  const Arrow = !active ? ArrowUpDown : active!.direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => sort.onSort(head.sortKey!, head.first ?? (head.align === 'right' ? 'desc' : 'asc'))}
      className={cn('inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet && 'min-h-11', active && 'font-semibold text-foreground')}
    >
      {head.label}
      <Arrow aria-hidden="true" className="size-3 shrink-0" />
    </button>
  );
}

/** Head row of a threat table, shared by the framed and unframed tables. */
export function TableHeadRow({ heads, sort }: { heads: readonly TableHead[]; sort?: TableSort }) {
  return (
    <thead className="border-b border-border bg-muted">
      <tr>
        {heads.map((head) => {
          const sortable = Boolean(sort && head.sortKey);
          const active = sortable && sort!.state?.key === head.sortKey;
          const name = sortable ? <SortButton head={head} sort={sort!} /> : head.label;
          return (
            <th
              key={head.label}
              scope="col"
              aria-sort={!sortable ? undefined : !active ? 'none' : sort!.state!.direction === 'asc' ? 'ascending' : 'descending'}
              className={cn(TH, head.align === 'right' && 'text-right', head.action && `${PINNED} w-px bg-muted`, head.className)}
            >
              {head.hidden ? (
                <span className="sr-only">{head.label}</span>
              ) : head.info ? (
                <span className="inline-flex items-center gap-0.5">
                  {name}
                  <InfoTip label={head.label.toLowerCase()}>{head.info}</InfoTip>
                </span>
              ) : (
                name
              )}
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

export interface TableCardProps {
  label: string;
  heads: TableHead[];
  sort?: TableSort;
  /** A Tailwind min width class, for example min-w-[860px]. */
  minWidth: string;
  footer?: ReactNode;
  children: ReactNode;
  /** False when the table sits inside a card already. */
  framed?: boolean;
  /** With a title the table sits in a bento card (shell with header, raised panel). */
  title?: string;
  icon?: LucideIcon;
  description?: ReactNode;
  info?: ReactNode;
  action?: ReactNode;
  /** Search and filters above the table, see `TableToolbar`. */
  toolbar?: ReactNode;
  className?: string;
}

/** Card frame of a threat table: scrolls sideways, keeps its head row and shows the footer below. */
export function TableCard({ label, heads, minWidth, sort, footer, children, framed = true, title, icon, description, info, action, toolbar, className }: TableCardProps) {
  const table = (
    <>
      {toolbar}
      <div className="overflow-x-auto overscroll-x-contain">
        <table aria-label={label} className={`w-full border-collapse text-xs ${minWidth}`}>
          <TableHeadRow heads={heads} sort={sort} />
          <tbody className="divide-y divide-border">{children}</tbody>
        </table>
      </div>
      {footer}
    </>
  );
  if (framed && title)
    return (
      <BentoCard flush title={title} icon={icon} description={description} info={info} action={action} className={className}>
        {table}
      </BentoCard>
    );
  return <div className={cn(framed && 'overflow-hidden rounded-xl border border-border bg-card shadow-xs', className)}>{table}</div>;
}

/** Link style of a record code inside a threat table. */
export const CODE_LINK = 'rounded font-semibold text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary';

/** The row above a table: search and filters on the left, the number of rows they leave on the right. */
export function TableToolbar({ children, count }: { children: ReactNode; count?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
      {children}
      {count && (
        <p role="status" aria-live="polite" className="ml-auto text-xs tabular-nums text-muted-foreground">
          {count}
        </p>
      )}
    </div>
  );
}

/** One table row that says nothing matches, with the way back. */
export function NoMatchRow({ columns, message, onClear, clearable = true }: { columns: number; message: string; onClear: () => void; /** False when there is nothing to clear in this table. */ clearable?: boolean }) {
  const { isTablet } = useUiMode();
  return (
    <tr>
      <td colSpan={columns} className="px-4 py-10">
        <div className="flex flex-col items-center gap-3 text-center text-xs text-muted-foreground">
          <SearchX aria-hidden="true" className="size-5" strokeWidth={1.5} />
          {message}
          {clearable && (
            <Button variant="outline" size="sm" onClick={onClear} className={isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs'}>
              Clear filters
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}

/** The last cell of a row: its actions as visible buttons, so nobody has to hover to find them. */
export function ActionCell({ children }: { children: ReactNode }) {
  return (
    <td className={TD_ACTION}>
      <span className="flex items-center justify-end gap-2">{children}</span>
    </td>
  );
}

/** A row action: a link when `to` is set, a button otherwise. `name` completes the label for screen readers ("Open ROL-0004"). */
export function RowAction({ label, name, icon: Icon, to, onClick, quiet = false }: { label: string; name: string; icon?: LucideIcon; to?: string; onClick?: () => void; /** For a second action beside the main one. */ quiet?: boolean }) {
  const { isTablet } = useUiMode();
  const className = cn('gap-1.5 font-medium', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-2.5 text-xs');
  const variant = quiet ? 'ghost' : 'outline';
  const body = (
    <>
      {Icon && <Icon aria-hidden="true" className="size-3.5" />}
      {label}
    </>
  );
  return to ? (
    <Link to={to} aria-label={`${label}: ${name}`} onClick={(event) => event.stopPropagation()} className={cn(buttonVariants({ variant, size: 'sm' }), className)}>
      {body}
    </Link>
  ) : (
    <Button
      variant={variant}
      size="sm"
      aria-label={`${label}: ${name}`}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
      className={className}
    >
      {body}
    </Button>
  );
}
