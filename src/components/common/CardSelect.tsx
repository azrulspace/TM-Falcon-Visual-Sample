import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

/** Compact dropdown in the header or toolbar of a card: what a chart shows, or which rows a table keeps. */
export function CardSelect<T extends string>({ label, value, onChange, options, className }: { /** Read out by screen readers, for example "Period of the chart". */ label: string; value: T; onChange: (value: T) => void; options: ReadonlyArray<{ value: T; label: string }>; className?: string }) {
  const { isTablet } = useUiMode();
  return (
    <Select items={options} value={value} onValueChange={(next) => next !== null && onChange(next)}>
      <SelectTrigger aria-label={label} className={cn('w-auto gap-2 whitespace-nowrap rounded-lg font-medium text-foreground', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end" className="max-h-80">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} className={isTablet ? 'min-h-11 text-sm' : 'text-xs'}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
