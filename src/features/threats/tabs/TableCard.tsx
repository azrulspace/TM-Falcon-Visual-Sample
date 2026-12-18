import type { ReactNode } from 'react';
import { TH } from './table';

export interface TableHead {
  label: string;
  align?: 'right';
  /** Read out by screen readers only. */
  hidden?: boolean;
}

/** Card frame of a threat table: scrolls sideways, keeps its head row and shows the footer below. */
export function TableCard({ label, heads, minWidth, footer, children, framed = true }: { label: string; heads: TableHead[]; /** A Tailwind min width class, for example min-w-[860px]. */ minWidth: string; footer?: ReactNode; children: ReactNode; /** False when the table sits inside a card already. */ framed?: boolean }) {
  return (
    <div className={framed ? 'overflow-hidden rounded-xl border border-border bg-card shadow-xs' : undefined}>
      <div className="overflow-x-auto">
        <table aria-label={label} className={`w-full border-collapse text-xs ${minWidth}`}>
          <thead className="border-b border-border bg-muted">
            <tr>
              {heads.map((head) => (
                <th key={head.label} scope="col" className={head.align === 'right' ? `${TH} text-right` : TH}>
                  {head.hidden ? <span className="sr-only">{head.label}</span> : head.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">{children}</tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}

/** Link style of a record code inside a threat table. */
export const CODE_LINK = 'rounded text-link hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary';
