import { cn } from '@/lib/utils';
import { plural } from './rules';
import { openTagEvents } from './tagEventsRequest';

/** An events count that opens the Events dialog of the tag. Zero shows a plain 0. */
export function TagUsageButton({
  tagId,
  tagName,
  count,
  onOpen,
  returnFocus,
  className,
}: {
  tagId: string;
  tagName: string;
  count: number;
  /** Runs before the dialog opens, for example to close a popover. */
  onOpen?: () => void;
  /** Where focus goes when the dialog closes. Default is this button. */
  returnFocus?: () => HTMLElement | null;
  className?: string;
}) {
  if (!count) return <span className={cn('font-mono tabular-nums text-muted-foreground', className)}>0</span>;
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        const button = event.currentTarget;
        onOpen?.();
        openTagEvents(tagId, returnFocus ?? (() => (button.isConnected ? button : null)));
      }}
      aria-label={`View ${plural(count, 'event')} tagged ${tagName}`}
      className={cn('cursor-pointer rounded font-mono tabular-nums text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', className)}
    >
      {count}
    </button>
  );
}
