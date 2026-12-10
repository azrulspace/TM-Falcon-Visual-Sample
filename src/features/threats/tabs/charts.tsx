import { cn } from '@/lib/utils';

/** Labelled horizontal bars, each with its count. */
export function Bars({ rows, colour }: { rows: ReadonlyArray<{ label: string; count: number; key?: string }>; colour?: (key?: string) => string }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <ul className="flex flex-col gap-3 p-4">
      {rows.map((row) => (
        <li key={row.label} className="flex flex-col gap-1.5 text-xs">
          <span className="flex items-center justify-between gap-3">
            <span className="truncate text-foreground">{row.label}</span>
            <span className="font-mono tabular-nums text-muted-foreground">{row.count}</span>
          </span>
          <span className="h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span className={cn('block h-full rounded-full', colour ? colour(row.key) : 'bg-primary')} style={{ width: `${(row.count / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical columns over time, with two grid lines, a title and the highest value. */
export function Columns({ title, note, values, titles, axis, label }: { title: string; note: string; values: number[]; titles: string[]; axis: string[]; label: string }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex flex-col gap-2 p-4">
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">{title}</span>
        <span className="tabular-nums">{note}</span>
      </div>
      <div role="img" aria-label={label} className="relative flex h-32 items-end gap-1 border-b border-border">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
        {values.map((value, index) => (
          <div key={titles[index]} className="group relative flex h-full flex-1 items-end justify-center" title={titles[index]}>
            {value > 0 && <div className="w-full max-w-6 rounded-t-sm bg-primary opacity-60 transition-opacity group-hover:opacity-100" style={{ height: `${Math.max(6, (value / max) * 100)}%` }} />}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        {axis.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
    </div>
  );
}

/** A strip of labelled numbers, split by hairlines. */
export function StatStrip({ items, className }: { items: ReadonlyArray<{ label: string; value: string | number }>; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-2 lg:grid-cols-4', className)}>
      {items.map((item, index) => (
        <div key={item.label} className={cn('flex flex-col gap-1 border-border px-4 py-3', index % 2 === 1 && 'border-l', index >= 2 && 'border-t lg:border-t-0', index >= 1 && 'lg:border-l')}>
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="text-2xl font-bold tabular-nums text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
