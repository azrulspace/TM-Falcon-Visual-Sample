import { useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

export interface SearchOption {
  value: string;
  label: string;
  /** A second, quieter line, for example the date of an event. */
  detail?: string;
}

/** Rows kept in the list at once. Typing narrows the rest, and the list says so. */
const MAX_ROWS = 50;

/**
 * A labelled select with a search field inside. Arrow keys move, Enter chooses and Escape closes.
 * Use it when a list is too long to scan, such as rollers or events.
 */
export function SearchSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  emptyText = 'Nothing matches.',
  error,
  disabled,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchOption[];
  /** Shown in the closed field and in the search field. */
  placeholder: string;
  emptyText?: string;
  error?: string;
  disabled?: boolean;
  /** Toolbar size: the label is read out but not shown, and the trigger matches `CardSelect`. */
  compact?: boolean;
}) {
  const id = useId();
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const chosen = options.find((option) => option.value === value);
  const matches = useMemo(() => {
    const words = text.trim().toLowerCase();
    return words ? options.filter((option) => `${option.label} ${option.detail ?? ''}`.toLowerCase().includes(words)) : options;
  }, [options, text]);
  const shown = matches.slice(0, MAX_ROWS);

  const move = (next: number) => {
    const index = Math.max(0, Math.min(shown.length - 1, next));
    setActive(index);
    list.current?.children[index]?.scrollIntoView({ block: 'nearest' });
  };
  const choose = (option: SearchOption | undefined) => {
    if (!option) return;
    onChange(option.value);
    setOpen(false);
  };

  return (
    <div className={compact ? 'contents' : 'space-y-1.5'}>
      <span id={`${id}-label`} className={compact ? 'sr-only' : 'block font-semibold text-foreground'}>
        {label}
      </span>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setText('');
          setActive(0);
        }}
      >
        <PopoverTrigger
          disabled={disabled}
          render={
            <button
              type="button"
              aria-labelledby={`${id}-label ${id}-value`}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
              className={cn(
                'flex items-center justify-between gap-2 border text-left focus:outline-hidden focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-60',
                compact ? 'w-auto rounded-lg bg-transparent font-medium whitespace-nowrap' : 'w-full rounded-md bg-background px-3 text-xs',
                compact ? (isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs') : isTablet ? 'h-11 text-sm' : 'h-9',
                error ? 'border-destructive' : 'border-input',
              )}
            />
          }
        >
          <span id={`${id}-value`} className={cn('min-w-0 truncate', chosen ? 'text-foreground' : 'text-muted-foreground')}>
            {chosen?.label ?? placeholder}
          </span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--anchor-width)] min-w-64 gap-0 border border-border p-0">
          <div className="relative border-b border-border">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls={`${id}-list`}
              aria-activedescendant={shown[active] ? `${id}-option-${active}` : undefined}
              aria-label={placeholder}
              placeholder={placeholder}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setActive(0);
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') move(active + 1);
                else if (event.key === 'ArrowUp') move(active - 1);
                else if (event.key === 'Enter') choose(shown[active]);
                else return;
                event.preventDefault();
              }}
              className={cn('w-full bg-transparent pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden', isTablet ? 'h-11 text-sm' : 'h-9')}
            />
          </div>
          <ul ref={list} id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`} className="max-h-60 overflow-y-auto p-1">
            {shown.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={option.value === value}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(option)}
                className={cn('flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs', isTablet && 'min-h-11', index === active && 'bg-muted')}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-foreground">{option.label}</span>
                  {option.detail && <span className="truncate text-muted-foreground">{option.detail}</span>}
                </span>
                {option.value === value && <Check className="size-3.5 shrink-0 text-foreground" />}
              </li>
            ))}
          </ul>
          <p role="status" className={cn('px-3 pb-2 text-xs text-muted-foreground', shown.length > 0 && matches.length === shown.length && 'sr-only')}>
            {!shown.length ? emptyText : matches.length > shown.length ? `Showing ${shown.length} of ${matches.length}. Type to narrow the list.` : `${matches.length} found.`}
          </p>
        </PopoverContent>
      </Popover>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
