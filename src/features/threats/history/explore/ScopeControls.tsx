import { useState } from 'react';
import { Bookmark, CalendarRange, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { CardSelect } from '@/components/common/CardSelect';
import { SearchSelect } from '@/components/common/SearchSelect';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { TICKET_STATES } from '../places';
import { exchangesOf } from '../summary';
import {  FIRST_MONTH, LAST_MONTH, monthName, PERIODS, type HistoryFilters } from './query';
import { FieldGroup, ToggleChip } from './parts';
import type { SavedView } from './savedViews';

const useControl = () => (useUiMode().isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');

/** My views: the views saved in this browser, and Save this view with a name. */
export function SavedViewsMenu({ views, onLoadView, onDeleteView, onSave, className }: { views: SavedView[]; onLoadView: (view: SavedView) => void; onDeleteView: (id: string) => void; onSave: (name: string) => void; className?: string }) {
  const control = useControl();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="sm" className={cn('gap-1.5', control, className)} />}>
          <Bookmark className="size-3.5" />
          My views{views.length ? ` (${views.length})` : ''}
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs">Saved in this browser</DropdownMenuLabel>
            {views.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">No saved views yet. Save the view you have set up to start the next review from it.</p>}
            {views.map((view) => (
              <DropdownMenuItem key={view.id} onClick={() => onLoadView(view)} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate">{view.name}</span>
                <button
                  type="button"
                  aria-label={`Delete ${view.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDeleteView(view.id);
                  }}
                  className="rounded p-1 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setSaving(true)} className="gap-2 text-xs">
            <Plus className="size-3.5" />
            Save this view
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {saving && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSave(name);
            setName('');
            setSaving(false);
          }}
          className="flex items-center gap-1.5"
        >
          <label htmlFor="view-name" className="text-xs font-semibold text-foreground">
            Name
          </label>
          <input id="view-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setSaving(false)} placeholder="For example: Sabah morning peak" className={cn('w-56 rounded-md border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary', control)} />
          <Button type="submit" size="sm" className={cn('font-semibold', control)}>
            Save view
          </Button>
          <Button type="button" variant="ghost" size="sm" className={control} onClick={() => setSaving(false)}>
            Cancel
          </Button>
        </form>
      )}
    </>
  );
}

function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

/** Where the view looks: Malaysia, one state or one exchange. Always visible, so a place is one choice away, not a scroll to the table. */
export function PlacePicker({ filters, onChange }: { filters: HistoryFilters; onChange: (filters: HistoryFilters) => void }) {
  const exchanges = filters.state ? exchangesOf(filters.state) : [];
  return (
    <Labelled label="Location">
      <SearchSelect compact label="State" placeholder="Search states" emptyText="No state matches." value={filters.state ?? 'all'} onChange={(v) => onChange({ ...filters, state: v === 'all' ? null : v, exchange: null, cable: null, cabinet: null })} options={[{ value: 'all', label: 'All of Malaysia' }, ...TICKET_STATES.map((s) => ({ value: s.id, label: s.name }))]} />
      {filters.state && <SearchSelect compact label="Exchange" placeholder="Search by code or area" emptyText="No exchange matches." value={filters.exchange ?? 'all'} onChange={(v) => onChange({ ...filters, exchange: v === 'all' ? null : v, cable: null, cabinet: null })} options={[{ value: 'all', label: 'All exchanges' }, ...exchanges.map((e) => ({ value: e.code, label: e.code, detail: e.area }))]} />}
    </Labelled>
  );
}

/**
 * The months the view covers, always visible: the one filter almost every review changes. One button
 * names the range; its popover holds the quick periods and the custom months.
 */
export function PeriodPicker({ filters, onChange }: { filters: HistoryFilters; onChange: (filters: HistoryFilters) => void }) {
  const control = useControl();
  const [open, setOpen] = useState(false);
  const months = Array.from({ length: LAST_MONTH - FIRST_MONTH + 1 }, (_, i) => ({ value: String(FIRST_MONTH + i), label: monthName(FIRST_MONTH + i) }));
  const range = filters.from === filters.to ? monthName(filters.from) : `${monthName(filters.from)} – ${monthName(filters.to)}`;
  return (
    <Labelled label="Period">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<Button variant="outline" size="sm" className={cn('gap-2 rounded-lg font-medium text-foreground', control)} />}>
          <CalendarRange className="size-3.5 shrink-0 text-muted-foreground" />
          {range}
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" className="flex w-80 flex-col gap-4 border border-border p-3 text-xs">
          <FieldGroup label="Quick periods">
            {PERIODS.map((p) => (
              <ToggleChip
                key={p.id}
                pressed={filters.from === p.from && filters.to === p.to}
                onClick={() => {
                  onChange({ ...filters, from: p.from, to: p.to });
                  setOpen(false);
                }}
              >
                {p.label}
              </ToggleChip>
            ))}
          </FieldGroup>
          <FieldGroup label="Custom">
            <CardSelect label="From month" value={String(filters.from)} onChange={(v) => onChange({ ...filters, from: Number(v), to: Math.max(Number(v), filters.to) })} options={months} />
            <span className="self-center text-muted-foreground">to</span>
            <CardSelect label="To month" value={String(filters.to)} onChange={(v) => onChange({ ...filters, to: Number(v), from: Math.min(Number(v), filters.from) })} options={months} />
          </FieldGroup>
        </PopoverContent>
      </Popover>
    </Labelled>
  );
}
