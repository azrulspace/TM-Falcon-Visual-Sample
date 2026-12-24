import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useEventTags } from '../hooks';
import { TagChip } from '../TagChip';

/**
 * Up to two tag chips and a "+N" popover for event rows, cards and popups (same style as the assets list).
 * Renders nothing when the event has no tags, so dense rows stay quiet, unless a table column
 * passes an empty label. `hideTagId` leaves out a tag that every row of the list shares.
 */
export function EventTagSummary({ eventId, max = 2, hideTagId, className, emptyLabel }: { eventId: string; max?: number; hideTagId?: string; className?: string; emptyLabel?: string }) {
  const items = useEventTags(eventId).items.filter(({ tag }) => tag.id !== hideTagId);
  if (!items.length) return emptyLabel ? <span className="text-muted-foreground">{emptyLabel}</span> : null;
  return (
    <span className={cn('flex items-center gap-1 whitespace-nowrap', className)} onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
      {items.slice(0, max).map(({ link, tag }) => (
        <TagChip key={tag.id} tagId={tag.id} link={link} className={items.length > 1 ? 'max-w-24' : 'max-w-40'} />
      ))}
      {items.length > max && (
        <Popover>
          <PopoverTrigger
            openOnHover
            render={
              <button
                type="button"
                aria-label={`Show all ${items.length} tags on ${eventId}`}
                className="inline-flex h-6 items-center rounded-full border border-border bg-muted px-2 font-mono text-xs text-muted-foreground outline-hidden hover:text-foreground focus-visible:ring-1 focus-visible:ring-primary"
              />
            }
          >
            +{items.length - max}
          </PopoverTrigger>
          <PopoverContent className="w-72 border border-border">
            <p className="text-xs font-semibold text-foreground">All tags on {eventId}</p>
            <ul className="flex flex-wrap gap-1.5">
              {items.map(({ link, tag }) => (
                <li key={tag.id}>
                  <TagChip tagId={tag.id} link={link} />
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
}
