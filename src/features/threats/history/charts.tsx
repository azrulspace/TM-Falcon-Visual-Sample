import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { changeLabel, type ChangeInterval } from './findings';

/** Vertical bars with the value on top and the labels below. A zero keeps a thin mark. */
export function ValueColumns({ label, items, className, barClass }: { label: string; items: ReadonlyArray<{ key: string; label: string; title: string; value: number; light?: boolean }>; className?: string; barClass?: string }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div role="img" aria-label={label} className="flex flex-col">
      <div className={cn('flex items-end gap-1 border-b border-border', className)}>
        {items.map((item) => (
          <div key={item.key} title={`${item.title}: ${item.value.toLocaleString('en-US')}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            {item.value > 0 && <span className="type-10 tabular-nums text-foreground">{item.value.toLocaleString('en-US')}</span>}
            {/* The value label takes 17 px of the height. */}
            <span className={cn('block w-full rounded-t-sm', item.value > 0 ? 'bg-primary' : 'bg-border-strong', item.light && 'opacity-50', barClass)} style={{ height: item.value > 0 ? `calc((100% - 17px) * ${item.value / max})` : 2 }} />
          </div>
        ))}
      </div>
      <div className="flex gap-1 pt-1.5">
        {items.map((item) => (
          <span key={item.key} className="type-10 min-w-0 flex-1 whitespace-nowrap text-center text-muted-foreground">
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Horizontal bars with a label, the share and the count. `other` draws a thin bar to compare with. */
export function ShareBars({ rows }: { rows: ReadonlyArray<{ label: string; count: number; percent: number; other?: number }> }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const share = (count: number) => (total ? (count / total) * 100 : 0);
  const max = Math.max(1, ...rows.map((row) => Math.max(share(row.count), row.other ?? 0)));
  return (
    <ul className="flex flex-col gap-2.5 text-xs">
      {rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[8.5rem_minmax(0,1fr)_5.5rem] items-center gap-3">
          <span className="text-foreground">{row.label}</span>
          <span className="flex flex-col gap-0.5" aria-hidden="true">
            <span className="block h-2.5 rounded-full bg-primary" style={{ width: `${(share(row.count) / max) * 100}%`, minWidth: row.count ? 2 : 0 }} />
            {row.other !== undefined && <span className="block h-1 rounded-full bg-border-strong" style={{ width: `${(row.other / max) * 100}%` }} />}
          </span>
          <span className="text-right tabular-nums text-foreground">
            {row.percent}% <span className="text-muted-foreground">{row.count.toLocaleString('en-US')}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A table cell bar with its count, longest bar first. */
export function CountBar({ value, max }: { value: number; max: number }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className="block h-2.5 rounded-full bg-primary" style={{ width: `${(value / max) * 85}%`, minWidth: 2 }} />
      <span className="tabular-nums text-foreground">{value.toLocaleString('en-US')}</span>
    </span>
  );
}

/** Changes in percent with their 95% intervals around a "no change" line. */
export function IntervalPlot({ rows, caption }: { rows: readonly ChangeInterval[]; caption: string }) {
  const low = Math.min(...rows.map((row) => row.from));
  const high = Math.max(...rows.map((row) => row.to), 0);
  const at = (value: number) => `${((value - low) / (high - low)) * 100}%`;
  return (
    <figure className="flex flex-col gap-2 px-4 text-xs">
      <div className="grid grid-cols-[9rem_minmax(0,1fr)_3rem] gap-x-3">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <span className="flex h-7 items-center text-foreground">{row.label}</span>
            <span aria-hidden="true" className="relative h-7">
              <span className="absolute inset-y-0.5 w-px bg-foreground" style={{ left: at(0) }} />
              <span className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary opacity-60" style={{ left: at(row.from), right: `calc(100% - ${at(row.to)})` }} />
              <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" style={{ left: at(row.value) }} />
            </span>
            <span className="flex h-7 items-center justify-end tabular-nums text-foreground">{changeLabel(row.value)}</span>
          </div>
        ))}
        <span className="relative col-start-2 h-4">
          <span className="absolute -translate-x-1/2 whitespace-nowrap text-muted-foreground" style={{ left: at(0) }}>
            0% = no change
          </span>
        </span>
      </div>
      <figcaption className="text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}

/** The card of one chart or table: title, what it shows, content and source. */
export function TicketCard({ title, description, source, action, children, className }: { title: string; description: string; source: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn('flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xs', className)}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      {children}
      <SourceLine>{source}</SourceLine>
    </section>
  );
}

export function SourceLine({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">Source: {children}</p>;
}
