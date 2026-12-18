import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BentoCard, InfoTip } from '@/components/common/Bento';
import { cn } from '@/lib/utils';
import { TH } from './table';

export interface TableHead {
  label: string;
  align?: 'right';
  /** Read out by screen readers only. */
  hidden?: boolean;
  /** What the column means, in a popover beside its name. */
  info?: string;
  className?: string;
}

/** Head row of a threat table, shared by the framed and unframed tables. */
export function TableHeadRow({ heads }: { heads: readonly TableHead[] }) {
  return (
    <thead className="border-b border-border bg-muted">
      <tr>
        {heads.map((head) => (
          <th key={head.label} scope="col" className={cn(TH, head.align === 'right' && 'text-right', head.className)}>
            {head.hidden ? (
              <span className="sr-only">{head.label}</span>
            ) : head.info ? (
              <span className="inline-flex items-center gap-0.5">
                {head.label}
                <InfoTip label={head.label.toLowerCase()}>{head.info}</InfoTip>
              </span>
            ) : (
              head.label
            )}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export interface TableCardProps {
  label: string;
  heads: TableHead[];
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
  className?: string;
}

/** Card frame of a threat table: scrolls sideways, keeps its head row and shows the footer below. */
export function TableCard({ label, heads, minWidth, footer, children, framed = true, title, icon, description, info, action, className }: TableCardProps) {
  const table = (
    <>
      <div className="overflow-x-auto overscroll-x-contain">
        <table aria-label={label} className={`w-full border-collapse text-xs ${minWidth}`}>
          <TableHeadRow heads={heads} />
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
export const CODE_LINK = 'rounded font-semibold text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary';
