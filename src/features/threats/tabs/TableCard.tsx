import type { LucideIcon } from 'lucide-react';
import { ArrowDown, ArrowUp, ArrowUpDown, MoreHorizontal, SearchX } from 'lucide-react';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BentoCard, InfoTip } from '@/components/common/Bento';
import { Button, buttonVariants } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useUiMode } from '@/hooks/useUiMode';
import { scrolledUnder } from '@/lib/pinnedColumns';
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
    <thead className="bg-accent">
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
              className={cn(TH, head.align === 'right' && 'text-right', head.action && `${PINNED} w-px bg-accent`, head.className)}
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

/** Sideways scroll of a threat table. It tells the pinned action column when other columns pass under it, the only time its line shows. */
export function TableScroll({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const mark = () => element.toggleAttribute('data-under', scrolledUnder(element.scrollLeft, element.clientWidth, element.scrollWidth).right);
    mark();
    const observer = new ResizeObserver(mark);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    element.addEventListener('scroll', mark, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', mark);
    };
  }, []);
  return (
    <div ref={box} className="group/scroll overflow-x-auto overscroll-x-contain">
      {children}
    </div>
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
      <TableScroll>
        <table aria-label={label} className={`w-full border-collapse text-xs ${minWidth}`}>
          <TableHeadRow heads={heads} sort={sort} />
          <tbody className="divide-y divide-border">{children}</tbody>
        </table>
      </TableScroll>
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
    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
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

export interface RowMenuItem {
  label: string;
  icon: LucideIcon;
  to?: string;
  onClick?: () => void;
  /** Why the action cannot be used now. It shows under the label, since a disabled item has no tooltip. */
  disabledReason?: string;
}

/**
 * The three dot menu of a row, for rows with two or more actions. A row with one action keeps a
 * visible button (`RowAction`). `name` completes the label for screen readers.
 */
export function RowMenu({ name, items }: { name: string; items: readonly RowMenuItem[] }) {
  const { isTablet } = useUiMode();
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={`Actions for ${name}`}
            onClick={(event) => event.stopPropagation()}
            className={cn('flex items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary data-[popup-open]:bg-accent data-[popup-open]:text-foreground', isTablet ? 'size-11' : 'size-8')}
          />
        }
      >
        <MoreHorizontal aria-hidden="true" className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 border border-border" onClick={(event) => event.stopPropagation()}>
        {items.map(({ label, icon: Icon, to, onClick, disabledReason }) => (
          <DropdownMenuItem key={label} disabled={Boolean(disabledReason)} onClick={() => (to ? navigate(to) : onClick?.())} className={cn('cursor-pointer items-start gap-2.5 px-2 text-xs', isTablet ? 'min-h-11 py-3 text-sm' : 'py-2')}>
            <Icon aria-hidden="true" className="mt-0.5 size-3.5 text-muted-foreground" strokeWidth={1.5} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span>{label}</span>
              {disabledReason && <span className="text-xs text-muted-foreground">{disabledReason}</span>}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
