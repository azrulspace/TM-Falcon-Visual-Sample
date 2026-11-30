import { Combobox } from '@base-ui/react/combobox';
import { Check } from 'lucide-react';
import { normalizeTagName, TAG_CONFIG, type Tag } from './model';

interface Props {
  tags: Tag[];
  selected: string[];
  assigned?: string[];
  search: string;
  onSearch: (value: string) => void;
  onChange: (ids: string[]) => void;
  newName?: { selected: boolean; onChange: (selected: boolean) => void };
  describe?: (tag: Tag) => string;
}

export function LegacyTagPicker({
  tags,
  selected,
  assigned = [],
  search,
  onSearch,
  onChange,
  newName,
  describe,
}: Props) {
  const query = normalizeTagName(search);
  const options = tags.filter((tag) =>
    tag.name.toLowerCase().includes(query.toLowerCase()),
  );
  const newKey = 'new:' + query;
  const canCreate = Boolean(
    newName && query && query.length <= TAG_CONFIG.maxNameLength,
  );
  const ids = options.map((tag) => tag.id);
  if (canCreate) ids.push(newKey);
  const values = [
    ...assigned,
    ...selected,
    ...(newName?.selected ? [newKey] : []),
  ];
  return (
    <Combobox.Root<string, true>
      multiple
      inline
      open
      filter={null}
      filteredItems={ids}
      value={values}
      inputValue={search}
      onValueChange={(next) => {
        onChange(next.filter((id) => id !== newKey && !assigned.includes(id)));
        newName?.onChange(next.includes(newKey));
      }}
    >
      <Combobox.Input
        onChange={(event) => onSearch(event.currentTarget.value)}
        aria-label="Search tags"
        placeholder="Search tags"
        className="w-full h-11 rounded-md border border-border bg-background px-3 text-sm"
      />
      <Combobox.List
        aria-label="Available tags"
        className="max-h-60 overflow-auto"
      >
        {ids.map((id) => {
          const tag = options.find((item) => item.id === id);
          const description = tag && (describe?.(tag) || tag.source);
          return (
            <Combobox.Item
              key={id}
              value={id}
              disabled={assigned.includes(id)}
              className="flex min-h-11 items-center gap-2 px-2 text-sm cursor-pointer data-highlighted:bg-muted data-disabled:text-muted-foreground"
            >
              <span
                className="inline-flex size-4 items-center justify-center rounded border border-border"
                aria-hidden="true"
              >
                {values.includes(id) && <Check className="size-4" />}
              </span>
              <span>{tag ? tag.name : 'Add “' + query + '” as a new tag'}</span>
              <span className="text-xs text-muted-foreground">
                {assigned.includes(id) ? 'Already on this asset' : description}
              </span>
            </Combobox.Item>
          );
        })}
      </Combobox.List>
      {!ids.length && (
        <p className="text-xs text-muted-foreground">
          {query.length > TAG_CONFIG.maxNameLength
            ? 'Use ' + TAG_CONFIG.maxNameLength + ' characters or fewer.'
            : 'No matching tags'}
        </p>
      )}
      <span className="sr-only" aria-live="polite">
        {selected.length + Number(Boolean(newName?.selected))} tags selected
      </span>
    </Combobox.Root>
  );
}
