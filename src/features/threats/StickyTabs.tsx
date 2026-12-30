import type { ReactNode } from 'react';
import { ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import type { TodayRow } from './today';

/**
 * The tabs of Animal and rodent stay fixed under the header while the page scrolls, over the full width of <main>
 * (the negative offsets undo its padding). They keep one shape, so nothing moves or jumps: the section tabs with
 * Needs action, a line, the page tabs, and a line that parts them from the content passing below.
 */
export function StickyTabs({ sections, action, children }: { sections: ReactNode; action: ReactNode; children?: ReactNode }) {
  return (
    <div className="print-hidden sticky -top-4 z-30 -mx-4 mb-6 bg-background lg:-top-6 lg:-mx-6">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 lg:px-6">
        <div className="min-w-0">{sections}</div>
        {action}
      </div>
      {children && <div className="border-b border-border px-4 py-4 lg:px-6">{children}</div>}
    </div>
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
