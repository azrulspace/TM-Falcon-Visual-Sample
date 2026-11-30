import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { TAG_SCOPE_WORDS } from './config';
import { useTags } from './hooks';
import { tagUsageHref, usedOn } from './rules';

/**
 * A usage count that opens the matching list already filtered by the tag. A place the tag is
 * not used in reads "Not used on events" instead.
 */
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
  const place = kind === 'assets' ? 'Asset' : 'Event';
  const tag = useTags().getTag(tagId);
  if (tag && !count && !usedOn(tag, place)) return <span className="text-muted-foreground">Not used on {TAG_SCOPE_WORDS[place].many}</span>;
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
