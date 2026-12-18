import { cn } from '@/lib/utils';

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
