import { cn } from '@/lib/utils';

/**
 * The one style of a filter chip in list toolbars (36px, 44px on tablet): Risk, Case, Site, Tags and so on.
 * `active` is true when the chip holds a value.
 */
export function filterChipClass(active: boolean, isTablet: boolean) {
  return cn(
    'flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
    isTablet ? 'h-11' : 'h-9',
    active ? 'border-ring bg-segment-active font-semibold text-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
  );
}
