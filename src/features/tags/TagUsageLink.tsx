import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { tagUsageHref } from './rules';

/** A usage count that opens the matching list already filtered by the tag. */
export function TagUsageLink({
  kind,
  tagId,
  tagName,
  count,
  className,
}: {
  kind: 'assets' | 'events';
  tagId: string;
  tagName: string;
  count: number;
  className?: string;
}) {
  const noun = kind === 'assets' ? (count === 1 ? 'asset' : 'assets') : count === 1 ? 'event' : 'events';
  return (
    <Link
      to={tagUsageHref(kind, tagId)}
      onClick={(event) => event.stopPropagation()}
      aria-label={`${count} ${noun} use ${tagName}. Open the filtered list.`}
      className={cn('font-mono tabular-nums text-link hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded', className)}
    >
      {count}
    </Link>
  );
}
