import { ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { useSites } from './hooks';

/** Native site select used inside panels and filter bars. Empty value means every site. */
export function SiteFilterSelect({ value, onChange, className }: { value?: string; onChange: (siteId: string | undefined) => void; className?: string }) {
  const { sites } = useSites();
  return (
    <select
      aria-label="Site"
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value || undefined)}
      className={cn('h-8 w-full rounded-lg border border-border bg-card px-2.5 text-xs text-foreground shadow-xs focus:outline-none focus:ring-1 focus:ring-primary', className)}
    >
      <option value="">All sites</option>
      {sites.map((site) => (
        <option key={site.id} value={site.id}>
          {site.name}
        </option>
      ))}
    </select>
  );
}

/** Site filter pill matching the Event inbox filter row. */
export function SiteFilterPill({ value, onChange }: { value?: string; onChange: (siteId: string | undefined) => void }) {
  const { sites } = useSites();
  const { isTablet } = useUiMode();
  const name = sites.find((site) => site.id === value)?.name;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              'flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
              isTablet ? 'h-11 px-3.5' : 'h-7 px-2.5',
              name ? 'border-primary bg-primary/10 font-semibold text-primary' : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          />
        }
      >
        <span>{name ? `Site: ${name}` : 'Site'}</span>
        <ChevronDown className="size-3 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 border border-border bg-popover p-2 text-xs">
        <p className="font-semibold">Filter by site</p>
        <SiteFilterSelect value={value} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}
