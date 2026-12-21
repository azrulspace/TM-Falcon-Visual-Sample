import { Search, X } from 'lucide-react';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** Search box of a card or table: filters as you type, with a clear button. Escape clears it too. */
export function SearchField({ label, value, onChange, placeholder, className }: { /** Read out by screen readers, for example "Search rollers". */ label: string; value: string; onChange: (value: string) => void; placeholder: string; className?: string }) {
  const { isTablet } = useUiMode();
  return (
    <div className={cn('relative w-full sm:w-64', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        role="searchbox"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !value) return;
          event.stopPropagation();
          onChange('');
        }}
        className={cn('w-full rounded-lg border border-input bg-card pl-8 text-foreground shadow-xs placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary', isTablet ? 'h-11 pr-11 text-sm' : 'h-8 pr-8 text-xs')}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear the search"
          onClick={() => onChange('')}
          className={cn('absolute inset-y-0 right-0 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet ? 'w-11' : 'w-8')}
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
