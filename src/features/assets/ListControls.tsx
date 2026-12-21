import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { tableFieldClass } from '@/components/common/TableParts';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** The selected segment looks like the other toolbar tabs of the app. */
export const segmentClass = 'px-3 text-xs aria-selected:bg-segment-active aria-selected:font-semibold aria-selected:text-foreground aria-selected:shadow-xs';

/** The Active and Deleted segmented control of the register lists. */
export function ActiveDeletedSwitch({ value, onChange }: { value: 'active' | 'deleted'; onChange: (value: 'active' | 'deleted') => void }) {
  const { isTablet } = useUiMode();
  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as 'active' | 'deleted')}>
      <TabsList aria-label="Show records" className={cn(isTablet && 'h-11')}>
        <TabsTrigger value="active" className={cn(segmentClass, isTablet && 'px-4 text-sm')}>
          Active
        </TabsTrigger>
        <TabsTrigger value="deleted" className={cn(segmentClass, isTablet && 'px-4 text-sm')}>
          Deleted
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

/** Search box. The typed text shows at once and follows the address when it changes elsewhere. */
export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const { isTablet } = useUiMode();
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  useEffect(() => {
    if (text === value) return;
    const timer = window.setTimeout(() => onChange(text), 120);
    return () => window.clearTimeout(timer);
  }, [text, value, onChange]);
  return (
    <div className="relative w-full sm:w-64">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input
        ref={ref}
        type="text"
        aria-label={label}
        placeholder={label}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className={cn(tableFieldClass, 'w-full pl-8 pr-8', isTablet && 'h-11 text-sm')}
      />
      {text && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setText('');
            onChange('');
            ref.current?.focus();
          }}
          className="absolute right-1.5 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function SelectFilter({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }> }) {
  const { isTablet } = useUiMode();
  return (
    <span className="relative inline-flex">
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className={cn(tableFieldClass, 'cursor-pointer appearance-none pr-8', isTablet && 'h-11 text-sm', value && 'border-primary')}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    </span>
  );
}
