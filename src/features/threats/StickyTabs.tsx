import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { tabsFitOneRow } from './stickyTabsLayout';
import type { TodayRow } from './today';

/**
 * The tabs of Animal and rodent stay in view while the page scrolls, over the full width of <main> (the negative
 * offsets undo its padding). At the top of the page the section tabs stand on a line with the page tabs under it.
 * Once content passes below, they fold into one bar: section tabs, page tabs and Needs action on one centre line, or
 * on two rows where the screen is too narrow (`tabsFitOneRow`). The outer box keeps its height, so nothing jumps.
 */
export function StickyTabs({ sections, action, children }: { sections: ReactNode; action: ReactNode; children?: ReactNode }) {
  const { viewportWidth } = useUiMode();
  const mark = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  /** Height of the box before it folds, or null while it is at its place. */
  const [stuck, setStuck] = useState<number | null>(null);
  useEffect(() => {
    if (!mark.current) return;
    const observer = new IntersectionObserver(([entry]) => setStuck((now) => (entry.isIntersecting ? null : (now ?? box.current?.offsetHeight ?? 0))), { root: mark.current.closest('main') });
    observer.observe(mark.current);
    return () => observer.disconnect();
  }, []);
  const folded = stuck !== null;
  const oneRow = folded && tabsFitOneRow(viewportWidth);
  return (
    <>
      <div ref={mark} aria-hidden="true" className="h-px" />
      <div ref={box} style={folded ? { height: stuck } : undefined} className={cn('print-hidden pointer-events-none sticky -top-4 z-30 -mx-4 lg:-top-6 lg:-mx-6', children ? 'mb-6' : 'mb-4')}>
        <div className={cn('pointer-events-auto flex bg-background px-4 lg:px-6', oneRow ? 'items-center gap-6' : 'flex-col', folded && 'border-b border-border', folded && !oneRow && children && 'pb-3')}>
          <div className={cn('flex min-w-0 items-center justify-between gap-3', !folded && 'border-b border-border', oneRow && children ? 'shrink-0' : 'w-full')}>
            <div className="min-w-0">{sections}</div>
            {!(oneRow && children) && action}
          </div>
          {children && <div className={cn('min-w-0', oneRow ? 'flex-1' : folded ? 'pt-2' : 'pt-4')}>{children}</div>}
          {oneRow && children && action}
        </div>
      </div>
    </>
  );
}

const TONE: Record<TodayRow['tone'], string> = {
  critical: 'border-status-offline-border bg-status-offline-tint text-destructive',
  warning: 'border-status-warning-border bg-status-warning-tint text-status-warning',
  info: 'border-status-info-border bg-status-info-tint text-status-info',
};

/**
 * The way to the waiting work, at the right end of the section tabs and in view on every page. It is a list of work
 * from all sections, not a section, so it does not stand between them. The count has the colour of the most urgent work.
 */
export function NeedsActionLink({ to, count, tone, active }: { to: string; count: number; tone?: TodayRow['tone']; active: boolean }) {
  const { isTablet } = useUiMode();
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex shrink-0 items-center gap-2 rounded-lg border font-medium text-foreground transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
        isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs',
        active ? 'border-ring bg-segment-active font-semibold' : 'border-border bg-card hover:bg-muted',
      )}
    >
      <ListChecks aria-hidden="true" className={cn('shrink-0', isTablet ? 'size-4' : 'size-3.5')} strokeWidth={1.75} />
      <span className="sr-only sm:not-sr-only">Needs action</span>
      {count > 0 && (
        <span className={cn('rounded-full border px-1.5 font-mono text-xs font-semibold tabular-nums', TONE[tone ?? 'info'])}>
          {count > 99 ? '99+' : count}
          <span className="sr-only"> waiting</span>
        </span>
      )}
    </Link>
  );
}
