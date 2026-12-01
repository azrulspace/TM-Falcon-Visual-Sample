import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { TAG_MESSAGES, type TagPlace } from './config';
import { useTags } from './hooks';
import { tagNameKey, usedOn } from './rules';
import type { Tag } from './types';

interface TagFilterProps {
  /** Only tags used in this place are listed. */
  place: TagPlace;
  selected: string[];
  onChange: (ids: string[]) => void;
  /** Optional number of items per tag in the current scope. */
  counts?: Map<string, number>;
  /** Open the popover on first render (command palette entry). */
  defaultOpen?: boolean;
}

/** The searchable checkbox list. Used inside the popover, or inline inside another panel. */
export function TagFilterPanel({ place, selected, onChange, counts }: TagFilterProps) {
  const { tags } = useTags();
  const { isTablet } = useUiMode();
  const [search, setSearch] = useState('');
  const options = tags
    .filter((tag) => tag.status !== 'Pending' && usedOn(tag, place) && tag.nameKey.includes(tagNameKey(search)))
    .sort((a, b) => Number(a.status === 'Inactive') - Number(b.status === 'Inactive') || a.nameKey.localeCompare(b.nameKey));
  const toggle = (tag: Tag) => onChange(selected.includes(tag.id) ? selected.filter((id) => id !== tag.id) : [...selected, tag.id]);

  return (
    <div className="flex flex-col gap-2 text-xs">
      <div className="flex items-center justify-between border-b border-border pb-1.5 font-semibold">
        <span>Filter by tag</span>
        {selected.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="font-medium text-link hover:text-link-hover hover:underline">
            Clear
          </button>
        )}
      </div>
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        aria-label="Search tags to filter by"
        placeholder="Search tags"
        className="h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
      />
      <ul aria-label="Tags" className="max-h-60 overflow-auto">
        {options.map((tag) => (
          <li key={tag.id}>
            <label className={cn('flex cursor-pointer items-center gap-2 rounded px-2 hover:bg-muted', isTablet ? 'min-h-11' : 'min-h-8')}>
              <Checkbox checked={selected.includes(tag.id)} onCheckedChange={() => toggle(tag)} className="size-3.5" />
              <span className={cn('truncate', tag.status === 'Inactive' && 'text-muted-foreground')}>{tag.name}</span>
              {tag.status === 'Inactive' && <span className="text-muted-foreground">Inactive</span>}
              {counts && <span className="ml-auto font-mono tabular-nums text-muted-foreground">{counts.get(tag.id) ?? 0}</span>}
            </label>
          </li>
        ))}
        {!options.length && <li className="px-2 py-2 text-muted-foreground">No tags found.</li>}
      </ul>
    </div>
  );
}

/**
 * Multi select tag filter of the Event inbox (FR 12 to FR 14). Lists active and inactive tags,
 * because events keep deactivated tags. Several tags match any of them.
 */
export function TagFilter({ place, selected, onChange, counts, defaultOpen }: TagFilterProps) {
  const { tags } = useTags();
  const { isTablet } = useUiMode();
  const names = selected.flatMap((id) => tags.filter((tag) => tag.id === id).map((tag) => tag.name));
  const label = names.length === 0 ? 'Tags' : names.length === 1 ? `Tags: ${names[0]}` : `Tags: ${names.length} selected`;

  return (
    <Popover defaultOpen={defaultOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              'flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
              isTablet ? 'h-11 px-3.5' : 'h-7 px-2.5',
              selected.length ? 'border-primary bg-primary/10 font-semibold text-primary' : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          />
        }
      >
        <span>{label}</span>
        <ChevronDown className="size-3 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 border border-border bg-popover p-2 text-xs">
        <TagFilterPanel place={place} selected={selected} onChange={onChange} counts={counts} />
      </PopoverContent>
    </Popover>
  );
}

/** Notice for tag ids in a URL that no longer exist (section 3.10 item 3). */
export function UnknownTagsNotice({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div role="status" className="rounded-lg border border-status-info-border bg-status-info-tint px-3 py-2 text-xs text-status-info">
      {TAG_MESSAGES.unknownUrlTags}
    </div>
  );
}
