import { useMemo, useState } from 'react';
import { ChevronDown, MapPin, X } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { TICKET_STATES, ticketExchangeByCode } from './places';
import { exchangesOf, type TicketFilter, type TicketYear } from './summary';

const ALL = 'all';
const YEARS: ReadonlyArray<{ value: TicketYear; label: string }> = [
  { value: 'both', label: 'Both' },
  { value: '2025', label: '2025' },
  { value: '2026', label: '2026' },
];
/** Options drawn at once; typing narrows the list. */
const SHOWN = 100;

/** Searchable exchange picker: code and TM area, limited to the chosen state. */
function ExchangePicker({ id, filter, onPick }: { id: string; filter: TicketFilter; onPick: (code: string | null) => void }) {
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const picked = ticketExchangeByCode(filter.exchange);
  const options = useMemo(() => {
    const text = query.trim().toLowerCase();
    return exchangesOf(filter.state).filter((exchange) => !text || `${exchange.code} ${exchange.area}`.toLowerCase().includes(text));
  }, [filter.state, query]);
  const height = isTablet ? 'h-11 text-sm' : 'h-8 text-xs';
  return (
    <div className="relative">
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setQuery('');
        }}
      >
        <PopoverTrigger
          render={
            <button
              id={id}
              type="button"
              className={cn('flex w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', height, picked ? 'pr-9 text-foreground' : 'text-muted-foreground')}
            />
          }
        >
          <span className="truncate">{picked ? `${picked.code} · ${picked.area}` : 'All exchanges'}</span>
          {!picked && <ChevronDown className="size-3.5 shrink-0" />}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 gap-0 border border-border p-0">
          <Command shouldFilter={false}>
            <CommandInput value={query} onValueChange={setQuery} placeholder="Code or area" className={height} aria-label="Find an exchange" />
            <CommandList>
              <CommandEmpty className="py-6 text-center text-xs text-muted-foreground">No exchange matches.</CommandEmpty>
              {options.slice(0, SHOWN).map((exchange) => (
                <CommandItem
                  key={exchange.code}
                  value={exchange.code}
                  className={cn('gap-2', isTablet ? 'min-h-11 text-sm' : 'text-xs')}
                  onSelect={() => {
                    onPick(exchange.code);
                    setOpen(false);
                  }}
                >
                  <span className="font-mono">{exchange.code}</span>
                  <span className="truncate text-muted-foreground">{exchange.area}</span>
                </CommandItem>
              ))}
              {options.length > SHOWN && <p className="px-2 py-2 text-xs text-muted-foreground">{options.length - SHOWN} more. Type a code or an area.</p>}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {picked && (
        <button
          type="button"
          aria-label="Clear the exchange"
          onClick={() => onPick(null)}
          className={cn('absolute inset-y-0 right-0 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', isTablet ? 'w-11' : 'w-8')}
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/** The filter card: state, exchange and year, the pilot site shortcut and the reset. */
export function TicketFilters({ filter, onChange }: { filter: TicketFilter; onChange: (filter: TicketFilter) => void }) {
  const { isTablet } = useUiMode();
  const button = cn('gap-1.5', isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');
  const pickExchange = (code: string | null) => onChange({ ...filter, exchange: code, state: ticketExchangeByCode(code)?.stateId ?? filter.state });
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4 text-xs shadow-xs">
      <div className="flex w-full flex-col gap-1.5 sm:w-48">
        <label htmlFor="tickets-state" className="text-foreground">
          State
        </label>
        <Select items={[{ value: ALL, label: 'All of Malaysia' }, ...TICKET_STATES.map((state) => ({ value: state.id, label: state.name }))]} value={filter.state ?? ALL} onValueChange={(value) => onChange({ ...filter, state: value === ALL || value === null ? null : value, exchange: null })}>
          <SelectTrigger id="tickets-state" className={cn('bg-background', isTablet ? 'h-11 text-sm' : 'h-8 text-xs')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All of Malaysia</SelectItem>
            {[...TICKET_STATES]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((state) => (
                <SelectItem key={state.id} value={state.id}>
                  {state.name}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex w-full flex-col gap-1.5 sm:w-60">
        <label htmlFor="tickets-exchange" className="text-foreground">
          Exchange
        </label>
        <ExchangePicker id="tickets-exchange" filter={filter} onPick={pickExchange} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span id="tickets-year" className="text-foreground">
          Year
        </span>
        <SegmentedRadio options={YEARS} value={filter.year} onChange={(year) => onChange({ ...filter, year })} labelledBy="tickets-year" />
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Button variant="outline" size="sm" className={button} onClick={() => pickExchange('TPG')}>
          <MapPin className="size-3.5" />
          TPG pilot site
        </Button>
        {(filter.state || filter.year !== 'both') && (
          <Button variant="ghost" size="sm" className={button} onClick={() => onChange({ state: null, exchange: null, year: 'both' })}>
            <X className="size-3.5" />
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
