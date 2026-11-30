import { Filter, Tag as TagIcon } from 'lucide-react';
import { CommandGroup, CommandItem, CommandSeparator } from '@/components/ui/command';
import { useTags } from './hooks';
import { plural, tagUsage, tagUsageHref, usedOn } from './rules';

/**
 * Global search entries for tags (C15 and C16): find a tag, open the assets or events that use it,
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
        {tags.flatMap((tag) => {
          const usage = tagUsage(doc, tag.id);
          const kinds = (['assets', 'events'] as const).filter((kind) => usedOn(tag, kind === 'assets' ? 'Asset' : 'Event'));
          return kinds.map((kind) => (
            <CommandItem
              key={`${tag.id}-${kind}`}
              value={`tag ${tag.name} ${kind}`}
              onSelect={() => onNavigate(tagUsageHref(kind, tag.id))}
              className="flex cursor-pointer items-center gap-2"
            >
              <TagIcon className="size-4 shrink-0 text-primary" />
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-foreground">
                  Tag {tag.name}: {kind}
                </span>
                <span className="text-xs text-muted-foreground">
                  Open {kind === 'assets' ? plural(usage.assets, 'asset') : plural(usage.events, 'event')} with this tag
                </span>
              </div>
            </CommandItem>
          ));
        })}
      </CommandGroup>
      <CommandSeparator />
    </>
  );
}
