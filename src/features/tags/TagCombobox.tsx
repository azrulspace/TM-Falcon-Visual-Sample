import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TAG_CFG, TAG_MESSAGES, TAG_SCOPE_WORDS } from './config';
import { useTags } from './hooks';
import { normalizeTagName, placeOf, tagNameKey, usedOn } from './rules';
import { tagsApi } from './store';
import type { PickerTarget, Tag, TagReference } from './types';

/** `widen` is an existing tag that is not used in this place yet. Picking it adds the place. */
export type TagPick = { kind: 'tag'; tag: Tag } | { kind: 'widen'; tag: Tag } | { kind: 'create'; name: string };

export const pickName = (pick: TagPick) => (pick.kind === 'create' ? pick.name : pick.tag.name);

/** What the adapter is asked to add for a pick. */
export const pickReference = (pick: TagPick): TagReference => (pick.kind === 'create' ? pick.name : pick.kind === 'widen' ? { widen: pick.tag.id } : pick.tag.id);

interface Option {
  id: string;
  pick: TagPick;
  label: string;
}

/** Highlights the part of a name that matches the typed text. */
function Highlight({ text, query }: { text: string; query: string }) {
  const index = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-primary/15 px-0.5 font-semibold text-foreground">{text.slice(index, index + query.length)}</mark>
      {text.slice(index + query.length)}
    </>
  );
}

/**
 * Keyboard combobox for picking a tag (shared by the asset, event and bulk pickers).
 * Suggests up to the configured number of active tags that contain the text, ignoring case.
 * Arrow keys move, Enter picks, Escape closes. Backspace on an empty field never removes tags.
 */
export function TagCombobox({
  scope,
  noun,
  excludeIds,
  onPick,
  label,
  placeholder = 'Add a tag',
  allowCreate = true,
  limitMessage,
  autoFocus,
  disabled,
  inputId,
  restrictToIds,
}: {
  scope: PickerTarget;
  noun: 'asset' | 'event' | 'selection';
  excludeIds: string[];
  /** Return false to keep the typed text, for example when a save failed. */
  onPick: (pick: TagPick) => boolean | void | Promise<boolean | void>;
  label: string;
  placeholder?: string;
  allowCreate?: boolean;
  /** Shown when another pick would go over the limit. */
  limitMessage?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  inputId?: string;
  /** Only offer these tags, whatever their status (bulk remove). */
  restrictToIds?: string[];
}) {
  const { doc, tags } = useTags();
  const generatedId = useId();
  const id = inputId ?? generatedId;
  const listId = `${id}-list`;
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [notice, setNotice] = useState('');
  const [navigated, setNavigated] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const normalized = normalizeTagName(text);
  const key = tagNameKey(text);
  const exact = key ? tags.find((tag) => tag.nameKey === key) : undefined;
  const place = placeOf(scope);
  const words = TAG_SCOPE_WORDS[place];
  const widenable = !restrictToIds && exact && exact.status === 'Active' && !usedOn(exact, place) ? exact : undefined;

  const options = useMemo<Option[]>(() => {
    const excluded = new Set(excludeIds);
    // Ask for extra rows so the visible list still holds the limit after excluding chosen tags.
    const pool = restrictToIds
      ? tags.filter((tag) => restrictToIds.includes(tag.id) && (!key || tag.nameKey.includes(key)))
      : tagsApi.suggestTags(normalized, scope, TAG_CFG.suggestionLimit + excluded.size);
    const suggestions = pool
      .filter((tag) => !excluded.has(tag.id))
      .slice(0, TAG_CFG.suggestionLimit)
      .sort((a, b) => Number(b.nameKey === key) - Number(a.nameKey === key));
    const list: Option[] = suggestions.map((tag) => ({ id: tag.id, pick: { kind: 'tag', tag }, label: tag.name }));
    // An exact name that is used elsewhere can be allowed here too. It leads the list.
    if (widenable) list.unshift({ id: widenable.id, pick: { kind: 'widen', tag: widenable }, label: `Use "${widenable.name}" on ${words.many} too` });
    if (allowCreate && !restrictToIds && normalized && !exact && normalized.length <= TAG_CFG.nameMaxLength) {
      list.push({ id: `create:${key}`, pick: { kind: 'create', name: normalized }, label: `Create "${normalized}" for ${words.many} only` });
    }
    return list;
    // doc identity changes on every write, so suggestions refresh at once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, normalized, key, scope, excludeIds.join('|'), (restrictToIds ?? []).join('|'), allowCreate, exact]);

  const passiveNotice = (() => {
    if (!normalized) return '';
    if (normalized.length > TAG_CFG.nameMaxLength) return TAG_MESSAGES.nameTooLong;
    if (exact?.status === 'Inactive' && !restrictToIds) return TAG_MESSAGES.deactivated;
    if (exact && excludeIds.includes(exact.id)) return noun === 'selection' ? `${exact.name} is already selected.` : `${exact.name} is already on this ${noun}.`;
    return '';
  })();
  const shownNotice = notice || passiveNotice;
  const activeIndex = Math.min(active, Math.max(0, options.length - 1));
  const activeOption = open ? options[activeIndex] : undefined;

  const listRef = useRef<HTMLUListElement>(null);
  // Inside a scrolling panel, such as the event side column, the open list is brought into view.
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open, options.length]);

  const choose = async (option: Option | undefined) => {
    if (!option) {
      if (passiveNotice) setNotice(passiveNotice);
      return;
    }
    if (limitMessage) {
      setNotice(limitMessage);
      return;
    }
    const result = await onPick(option.pick);
    if (result === false) return;
    setText('');
    setNotice('');
    setActive(0);
    setOpen(false);
    inputRef.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setNavigated(true);
      setActive((index) => (options.length ? (index + 1) % options.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setNavigated(true);
      setActive((index) => (options.length ? (index - 1 + options.length) % options.length : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!normalized && !open) return;
      if (exact && !navigated) {
        // A typed name that matches an existing tag picks that tag, or explains why nothing is added.
        void choose(options.find((option) => option.id === exact.id));
        return;
      }
      void choose(open && options[activeIndex] ? options[activeIndex] : options.find((option) => option.pick.kind === 'create'));
    } else if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    }
  };

  return (
    <div className="relative space-y-1">
      <input
        ref={inputRef}
        id={id}
        role="combobox"
        aria-label={label}
        aria-expanded={open && options.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? `${listId}-${activeIndex}` : undefined}
        aria-describedby={`${id}-notice`}
        autoFocus={autoFocus}
        disabled={disabled}
        value={text}
        placeholder={placeholder}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(0);
          setNotice('');
          setNavigated(false);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="h-9 w-full rounded-md border border-border bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
      />
      {open && options.length > 0 && (
        // Arrow keys move through the list from the field, so the scrolling list itself takes no Tab stop.
        <ul ref={listRef} id={listId} role="listbox" tabIndex={-1} aria-label="Tag suggestions" className="absolute inset-x-0 top-10 z-50 max-h-64 overflow-auto rounded-md border border-border bg-popover p-1 shadow-xs">
          {!normalized && <li className="px-2 py-1 text-xs text-muted-foreground" aria-hidden="true">Suggested tags</li>}
          {options.map((option, index) => (
            <li
              key={option.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => void choose(option)}
              className={cn('flex min-h-9 cursor-pointer items-center gap-2 rounded px-2 text-xs', index === activeIndex ? 'bg-muted text-foreground' : 'text-foreground')}
            >
              {option.pick.kind === 'tag' ? <Check className="size-3.5 text-transparent" aria-hidden="true" /> : <Plus className="size-3.5 text-muted-foreground" />}
              <span className="truncate">{option.pick.kind === 'tag' ? <Highlight text={option.label} query={normalized} /> : option.label}</span>
              {option.pick.kind === 'tag' && <span className="ml-auto text-muted-foreground">{option.pick.tag.source}</span>}
            </li>
          ))}
        </ul>
      )}
      <p id={`${id}-notice`} role={shownNotice ? 'status' : undefined} aria-live="polite" className={cn('min-h-4 text-xs', notice ? 'text-destructive' : 'text-muted-foreground')}>
        {shownNotice}
      </p>
    </div>
  );
}
