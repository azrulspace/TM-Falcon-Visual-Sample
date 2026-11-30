import { useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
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
  match?: 'any' | 'all';
  onMatchChange?: (match: 'any' | 'all') => void;
  /** Optional number of items per tag in the current scope. */
  counts?: Map<string, number>;
  /** Open the popover on first render (command palette entry). */
  defaultOpen?: boolean;
}

/** The searchable checkbox list. Used inside the popover, or inline inside another panel. */
export function TagFilterPanel({ place, selected, onChange, match, onMatchChange, counts }: TagFilterProps) {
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
      {match && onMatchChange && (
        <div role="radiogroup" aria-label="Tag matching" className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-0.5">
          {(['any', 'all'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={match === mode}
              onClick={() => onMatchChange(mode)}
              className={cn('h-7 rounded-md font-medium', match === mode ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground')}
            >
              Match {mode}
            </button>
          ))}
        </div>
      )}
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
 * Multi select tag filter shared by the Poles list and the Event inbox (section 3.2 item 7).
 * Lists active and inactive tags, because items keep deactivated tags.
 * Pass `match` and `onMatchChange` to offer "Match any" or "Match all" (assets only).
 */
export function TagFilter({ place, selected, onChange, match, onMatchChange, counts, defaultOpen }: TagFilterProps) {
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
        <TagFilterPanel place={place} selected={selected} onChange={onChange} match={match} onMatchChange={onMatchChange} counts={counts} />
      </PopoverContent>
    </Popover>
  );
}

/** Selected tags as removable chips in a filter summary row. */
export function TagFilterChips({ selected, onChange, match }: { selected: string[]; onChange: (ids: string[]) => void; match?: 'any' | 'all' }) {
  const { getTag } = useTags();
  if (!selected.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" aria-label="Selected tag filters" role="group">
      <span className="text-muted-foreground">{match === 'all' ? 'Has all of:' : 'Has any of:'}</span>
      {selected.map((id) => {
        const name = getTag(id)?.name ?? id;
        return (
          <span key={id} className="inline-flex h-7 items-center gap-1 rounded-full border border-primary bg-primary/10 pl-2.5 pr-1.5 font-medium text-primary">
            {name}
            <button type="button" aria-label={`Remove ${name} filter`} onClick={() => onChange(selected.filter((item) => item !== id))} className="flex size-4 items-center justify-center rounded-full hover:bg-primary/15">
              <X className="size-3" />
            </button>
          </span>
        );
      })}
      <button type="button" onClick={() => onChange([])} className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
        Clear tags
      </button>
    </div>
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
