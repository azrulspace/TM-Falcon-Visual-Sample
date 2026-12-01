import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { plural, tagUsageHref } from './rules';

/** An event count that opens the Event inbox already filtered by the tag. Zero shows a plain 0. */
export function TagUsageLink({ tagId, tagName, count, className }: { tagId: string; tagName: string; count: number; className?: string }) {
  if (!count) return <span className={cn('font-mono tabular-nums text-muted-foreground', className)}>0</span>;
  return (
    <Link
      to={tagUsageHref(tagId)}
      onClick={(event) => event.stopPropagation()}
      aria-label={`${plural(count, 'event')} use ${tagName}. Open the filtered Event inbox.`}
      className={cn('rounded font-mono tabular-nums text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary', className)}
    >
      {count}
    </Link>
  );
}
