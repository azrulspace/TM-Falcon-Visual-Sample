import { Filter, Tag as TagIcon } from 'lucide-react';
import { CommandGroup, CommandItem, CommandSeparator } from '@/components/ui/command';
import { useTags } from './hooks';
import { plural, tagUsage, tagUsageHref } from './rules';

/**
 * Global search entries for tags (C15 and C16): find a tag, open the events that use it,
 * and the "Filter events by tag" command.
 */
export function TagCommands({ onNavigate, onFilterEvents }: { onNavigate: (route: string) => void; onFilterEvents: () => void }) {
  const { doc, tags } = useTags();
  return (
    <>
      <CommandGroup heading="Tags">
        <CommandItem value="Filter events by tag" onSelect={onFilterEvents} className="flex cursor-pointer items-center gap-2">
          <Filter className="size-4 shrink-0 text-primary" />
          <span className="text-xs font-semibold text-foreground">Filter events by tag</span>
        </CommandItem>
        {tags.map((tag) => (
          <CommandItem
            key={tag.id}
            value={`tag ${tag.name} events`}
            onSelect={() => onNavigate(tagUsageHref(tag.id))}
            className="flex cursor-pointer items-center gap-2"
          >
            <TagIcon className="size-4 shrink-0 text-primary" />
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-foreground">Tag {tag.name}: events</span>
              <span className="text-xs text-muted-foreground">Open {plural(tagUsage(doc, tag.id).events, 'event')} with this tag</span>
            </div>
          </CommandItem>
        ))}
      </CommandGroup>
      <CommandSeparator />
    </>
  );
}
