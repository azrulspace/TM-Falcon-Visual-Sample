import { cn } from '@/lib/utils';
import type { ObservationSummary } from './impact';

const animals = (n: number) => `${n} ${n === 1 ? 'animal' : 'animals'}`;

/** How many of the animals that came were kept off, as one bar with the counts in words under it. */
export function StoppedBar({ summary, className }: { summary: Pick<ObservationSummary, 'share' | 'turnedBack' | 'crossed'>; className?: string }) {
  const { share, turnedBack, crossed } = summary;
  if (share === null) return <span className="text-muted-foreground">Not counted yet</span>;
  return (
    <span className={cn('grid min-w-48 grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-2 gap-y-1', className)}>
      <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
      </span>
      <span className="text-right font-mono font-semibold tabular-nums text-foreground">{share}%</span>
      <span className="col-span-2 text-muted-foreground">{`${turnedBack} of ${animals(turnedBack + crossed)} turned back`}</span>
    </span>
  );
}
