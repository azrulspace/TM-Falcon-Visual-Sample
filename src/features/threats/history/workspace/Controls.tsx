import { useState } from 'react';
import { Bookmark, CalendarRange, ChevronDown, Plus, RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { CardSelect } from '@/components/common/CardSelect';
import { InfoTip } from '@/components/common/Bento';
import { SearchSelect } from '@/components/common/SearchSelect';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { TICKET_STATES } from '../places';
import { exchangesOf } from '../summary';
import { ANIMALS } from '../tickets';
import { AREAS, chartChoices, FIRST_MONTH, COMPARES, filterChips, GROUPS, hourLabel, LAST_MONTH, MEASURES, monthName, PERIODS, PLACEMENTS, PRESETS, resolvedChart, sameQuery, WEEKDAY_NAMES, type HistoryFilters, type HistoryQuery } from './query';
import { RAIN_BANDS, type RainBand } from './weather';
import { FieldGroup, ToggleChip } from './parts';
import type { SavedView } from './savedViews';

const useControl = () => (useUiMode().isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');

/** Ready-made questions, then the views saved in this browser. */
export function PresetStrip({ query, onPreset, views, onLoadView, onDeleteView, onSave }: { query: HistoryQuery; onPreset: (query: HistoryQuery) => void; views: SavedView[]; onLoadView: (view: SavedView) => void; onDeleteView: (id: string) => void; onSave: (name: string) => void }) {
  const control = useControl();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span id="presets-label" className="text-xs font-semibold text-muted-foreground">
        Start from
      </span>
      <div role="group" aria-labelledby="presets-label" className="flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => {
          const active = sameQuery(preset.query, query);
          return (
            <Tooltip key={preset.id}>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onPreset(preset.query)}
                    className={cn('rounded-lg border font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary', control, active ? 'border-ring bg-segment-active font-semibold text-foreground shadow-xs' : 'border-border bg-card text-muted-foreground hover:text-foreground')}
                  />
                }
              >
                {preset.label}
              </TooltipTrigger>
              <TooltipContent className="max-w-64 text-xs">{preset.question}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="sm" className={cn('ml-auto gap-1.5', control)} />}>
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
    </div>
  );
}

/** Measure, group by, compare, chart and weather window, plus the way back to my view. */
export function QueryBar({ query, onChange, mine, onReturn, weather }: { query: HistoryQuery; onChange: (query: HistoryQuery) => void; mine: HistoryQuery | null; onReturn: () => void; weather: boolean }) {
  const control = useControl();
  const measure = MEASURES.find((m) => m.value === query.measure)!;
  const resolved = resolvedChart(query);
  // Line or bars only for a time axis; the default stays 'auto' so presets still match.
  const autoChart = resolvedChart({ ...query, chart: 'auto' });
  const pickChart = (value: 'line' | 'bars') => onChange({ ...query, chart: value === autoChart ? 'auto' : value });
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Labelled label="Measure">
        <CardSelect label="Measure" value={query.measure} onChange={(value) => onChange({ ...query, measure: value })} options={MEASURES.map((m) => ({ value: m.value, label: m.label }))} />
        <InfoTip label={measure.label.toLowerCase()}>
          <p className="text-foreground">Unit: {measure.unit}</p>
          <p>{measure.definition}</p>
        </InfoTip>
      </Labelled>
      <Labelled label="Group by">
        <CardSelect label="Group by" value={query.groupBy} onChange={(value) => onChange({ ...query, groupBy: value, chart: 'auto' })} options={GROUPS.map((g) => ({ value: g.value, label: g.label }))} />
      </Labelled>
      <Labelled label="Compare">
        <CardSelect label="Compare" value={query.compare} onChange={(value) => onChange({ ...query, compare: value, chart: 'auto' })} options={COMPARES.map((c) => ({ value: c.value, label: c.label }))} />
        <InfoTip label="the comparison">
          <p>{COMPARES.find((c) => c.value === query.compare)!.hint}</p>
        </InfoTip>
      </Labelled>
      {chartChoices(query).includes('line') && (
        <Labelled label="Chart">
          <SegmentedRadio label="Chart" value={resolved as 'line' | 'bars'} onChange={pickChart} options={[{ value: 'line', label: 'Line' }, { value: 'bars', label: 'Bars' }]} />
        </Labelled>
      )}
      {weather && (
        <Labelled label="Rain window">
          <SegmentedRadio label="Rain window" value={query.window} onChange={(value) => onChange({ ...query, window: value })} options={[{ value: 'day', label: 'Whole day' }, { value: 'hour', label: 'Same hour' }]} />
          <InfoTip label="rain window">
            <p className="text-foreground">Whole day: the rain on the asset's local calendar day. A fault at 10:15 falls on a rainy day if rain first fell at 16:00.</p>
            <p>Same hour: the observation covering the hour of the fault. CHIRPS v3 is daily, so this window will need hourly rainfall later.</p>
            <p>Unknown: a missing observation. Kept apart, and its count is shown.</p>
          </InfoTip>
        </Labelled>
      )}
      {mine && !sameQuery(mine, query) && (
        <Tooltip>
          <TooltipTrigger render={<Button variant="outline" size="sm" className={cn('ml-auto gap-1.5', control)} onClick={onReturn} />}>
            <RotateCcw className="size-3.5" />
            Return to my view
          </TooltipTrigger>
          <TooltipContent className="max-w-64 text-xs">Investigate, a place name in the table or a link changed this view. This brings back the view you set yourself.</TooltipContent>
        </Tooltip>
      )}
    </div>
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
      <SearchSelect compact label="State" placeholder="Search states" emptyText="No state matches." value={filters.state ?? 'all'} onChange={(v) => onChange({ ...filters, state: v === 'all' ? null : v, exchange: null })} options={[{ value: 'all', label: 'All of Malaysia' }, ...TICKET_STATES.map((s) => ({ value: s.id, label: s.name }))]} />
      {filters.state && <SearchSelect compact label="Exchange" placeholder="Search by code or area" emptyText="No exchange matches." value={filters.exchange ?? 'all'} onChange={(v) => onChange({ ...filters, exchange: v === 'all' ? null : v })} options={[{ value: 'all', label: 'All exchanges' }, ...exchanges.map((e) => ({ value: e.code, label: e.code, detail: e.area }))]} />}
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

const toggle = <T,>(list: readonly T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** Active filters as removable chips, and the popover that adds or changes them. */
export function FilterBar({ filters, onChange }: { filters: HistoryFilters; onChange: (filters: HistoryFilters) => void }) {
  const control = useControl();
  // Location and period have their own pickers, so they are not chips here.
  const chips = filterChips(filters).filter((chip) => chip.id !== 'state' && chip.id !== 'exchange' && chip.id !== 'period');
  const hours = Array.from({ length: 25 }, (_, h) => ({ value: String(h), label: hourLabel(h % 24) + (h === 24 ? ' (end)' : '') }));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => (
        <span key={chip.id} className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card pl-2.5 pr-1 text-xs font-medium text-foreground">
          {chip.label}
          <button type="button" aria-label={`Remove filter ${chip.label}`} onClick={() => onChange(chip.clear(filters))} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
            <X className="size-3" />
          </button>
        </span>
      ))}
      <Popover>
        <PopoverTrigger render={<Button variant="ghost" size="sm" className={cn('gap-1.5 text-link', control)} />}>
          <SlidersHorizontal className="size-3.5" />
          {chips.length ? 'Change filters' : 'More filters'}
        </PopoverTrigger>
        <PopoverContent align="start" className="flex max-h-[70vh] w-[26rem] flex-col gap-4 overflow-y-auto border border-border p-4 text-xs">
          <FieldGroup label="Time of day">
            <CardSelect label="From hour" value={String(filters.hours?.[0] ?? 0)} onChange={(v) => onChange({ ...filters, hours: rangeOf(Number(v), filters.hours?.[1] ?? 24) })} options={hours.slice(0, 24)} />
            <span className="self-center text-muted-foreground">to</span>
            <CardSelect label="To hour" value={String(filters.hours?.[1] ?? 24)} onChange={(v) => onChange({ ...filters, hours: rangeOf(filters.hours?.[0] ?? 0, Number(v)) })} options={hours.slice(1)} />
          </FieldGroup>
          <FieldGroup label="Day of week">
            {WEEKDAY_NAMES.map((name, d) => (
              <ToggleChip key={name} pressed={filters.weekdays.includes(d)} onClick={() => onChange({ ...filters, weekdays: toggle(filters.weekdays, d) })}>
                {name}
              </ToggleChip>
            ))}
          </FieldGroup>
          <FieldGroup label="Rain band">
            {RAIN_BANDS.map((band) => (
              <ToggleChip key={band.id} pressed={filters.rain.includes(band.id)} onClick={() => onChange({ ...filters, rain: toggle<RainBand>(filters.rain, band.id) })}>
                <span aria-hidden="true" className={cn('size-2 rounded-full', band.swatch)} />
                {band.label}
              </ToggleChip>
            ))}
          </FieldGroup>
          <FieldGroup label="Cable placement">
            {PLACEMENTS.map((p) => (
              <ToggleChip key={p} pressed={filters.placement.includes(p)} onClick={() => onChange({ ...filters, placement: toggle(filters.placement, p) })}>
                {p}
              </ToggleChip>
            ))}
          </FieldGroup>
          <FieldGroup label="Area type">
            {AREAS.map((a) => (
              <ToggleChip key={a} pressed={filters.area.includes(a)} onClick={() => onChange({ ...filters, area: toggle(filters.area, a) })}>
                {a}
              </ToggleChip>
            ))}
          </FieldGroup>
          <FieldGroup label="Animal named on the ticket">
            {ANIMALS.map((a) => (
              <ToggleChip key={a} pressed={filters.animal.includes(a)} onClick={() => onChange({ ...filters, animal: toggle(filters.animal, a) })}>
                {a === 'Animal, type not named' ? 'Not named' : a}
              </ToggleChip>
            ))}
          </FieldGroup>
        </PopoverContent>
      </Popover>
      {chips.length > 0 && (
        <Button variant="ghost" size="sm" className={cn('text-muted-foreground', control)} onClick={() => onChange({ ...filters, hours: null, weekdays: [], rain: [], placement: [], area: [], animal: [] })}>
          Clear all
        </Button>
      )}
    </div>
  );
}

const rangeOf = (from: number, to: number): [number, number] | null => (from === 0 && to === 24 ? null : from < to ? [from, to] : [from, Math.min(24, from + 1)]);

/** The temporary selection made by clicking the charts. */
export function SelectionBar({ chips, onClear }: { chips: Array<{ id: string; label: string; clear: () => void }>; onClear: () => void }) {
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-status-info-border bg-status-info-tint px-3 py-1.5 text-xs">
      <span className="font-semibold text-foreground">Selected</span>
      {chips.map((chip) => (
        <span key={chip.id} className="inline-flex h-7 items-center gap-1 rounded-md border border-status-info-border bg-card pl-2.5 pr-1 font-medium text-foreground">
          {chip.label}
          <button type="button" aria-label={`Clear selection ${chip.label}`} onClick={chip.clear} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
            <X className="size-3" />
          </button>
        </span>
      ))}
      <span className="text-muted-foreground">narrows the heatmap, the table and the finding.</span>
      <Button variant="link" size="sm" className="ml-auto h-7 px-1 text-xs" onClick={onClear}>
        Clear selection (Esc)
      </Button>
    </div>
  );
}
