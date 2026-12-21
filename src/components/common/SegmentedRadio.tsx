import type { KeyboardEvent } from 'react';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

export interface SegmentedRadioProps<T extends string> {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  /** Id of the visible label. Use `label` when there is none. */
  labelledBy?: string;
  label?: string;
  className?: string;
}

/** One choice out of a few, in one track. Arrow keys move the choice. */
export function SegmentedRadio<T extends string>({ options, value, onChange, labelledBy, label, className }: SegmentedRadioProps<T>) {
  const { isTablet } = useUiMode();
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (options.findIndex((option) => option.value === value) + step + options.length) % options.length;
    onChange(options[next].value);
    (event.currentTarget.children[next] as HTMLElement).focus();
  };
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} aria-label={label} onKeyDown={onKeyDown} className={cn('flex gap-0.5 rounded-lg border border-border bg-muted p-0.5', isTablet ? 'h-11' : 'h-8', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          onClick={() => onChange(option.value)}
          className={cn('whitespace-nowrap rounded-md px-3 transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', isTablet ? 'text-sm' : 'text-xs', value === option.value ? 'bg-segment-active font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground')}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
