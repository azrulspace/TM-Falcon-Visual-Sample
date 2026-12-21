import { cn, EMPTY_VALUE } from '@/lib/utils';
import { crossingsPerHour } from './impact';
import type { CrossingObservation } from './types';

type Counted = Pick<CrossingObservation, 'animals' | 'minutes'>;

/** Crossings per hour before and after as two bars on one scale, so the drop is seen before it is read. */
export function ImpactBars({ before, after, max, className }: { before: Counted | null; after: Counted | null; /** The highest value on the page, which fills the bar. */ max: number; className?: string }) {
  const rows = [
    { label: 'Before', value: before && crossingsPerHour(before), tone: 'bg-border-strong' },
    { label: 'After', value: after && crossingsPerHour(after), tone: 'bg-primary' },
  ];
  return (
    <span className={cn('grid min-w-52 grid-cols-[2.75rem_minmax(0,1fr)_2rem] items-center gap-x-2 gap-y-1', className)}>
      {rows.map(({ label, value, tone }) => (
        <span key={label} className="contents">
          <span className="text-muted-foreground">{label}</span>
          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
            {value !== null && <span className={cn('block h-full rounded-full', tone)} style={{ width: `${max && value ? Math.max(4, (value / max) * 100) : 0}%` }} />}
          </span>
          <span className={cn('text-right font-mono tabular-nums', value === null ? 'text-muted-foreground' : 'font-semibold text-foreground')}>{value ?? EMPTY_VALUE}</span>
        </span>
      ))}
    </span>
  );
}

/** The change in words and percent, for example "88% fewer". */
export const changeText = (change: number | null) => (change === null ? 'Not yet' : change === 0 ? 'No change' : `${Math.abs(change)}% ${change < 0 ? 'fewer' : 'more'}`);
