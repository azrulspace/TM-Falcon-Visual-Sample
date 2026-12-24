import { useLocation } from 'react-router-dom';
import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Filter, LayoutGrid, Search, Table as TableIcon, X } from 'lucide-react';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { filterChipClass } from '@/components/common/filterChip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useEvents } from '@/contexts/EventsContext';
import type { FalconEvent } from '@/data/events';
import { cn } from '@/lib/utils';
import {
  ACK_OPTIONS,
  ORIGIN_OPTIONS,
  CASE_OPTIONS,
  RISK_OPTIONS,
  camerasOf,
  sourceCounts,
  TIME_OPTIONS,
  filterEvents,
  type InboxAck,
  type InboxOrigin,
  type InboxCase,
  type InboxRisk,
  type InboxTime,
} from '@/data/eventSelectors';
import { TagFilter } from '@/features/tags/TagFilter';
import { SiteFilterPill } from '@/features/sites/SiteFilter';
import { tagsPreview, useTagState } from '@/features/tags/store';
import { useUiMode } from '@/hooks/useUiMode';

/** Inbox filters kept in the URL (E1). Filters combine with AND. */
export interface InboxFilters {
  search: string;
  risk?: InboxRisk;
  caseFilter?: InboxCase;
  ack?: InboxAck;
  timeRange?: InboxTime;
  /** Camera or manual events (TFV 358). */
  origin?: InboxOrigin;
  device?: string;
  asset?: string;
  capturedBefore?: string;
  fromEventId?: string;
  /** Comma separated tag ids (any of match). */
  tags?: string;
  /** Site register id. */
  siteId?: string;
}

export const EMPTY_INBOX_FILTERS: InboxFilters = { search: '' };

/** True when any user filter is set (search, Risk, Case, Acknowledgement, Time, tags or site). */
export function hasInboxFilters(f: InboxFilters): boolean {
  return Boolean(f.search || f.risk || f.caseFilter || f.ack || f.timeRange || f.origin || f.tags || f.siteId);
}

export interface InboxToolbarProps {
  filters: InboxFilters;
  setFilters: React.Dispatch<React.SetStateAction<InboxFilters>>;
  filteredCount: number;
  viewMode: 'table' | 'gallery';
  setViewMode: (mode: 'table' | 'gallery') => void;
  /** Tag ids from the URL that still exist. */
  tagFilterIds?: string[];
  /** The site id from the URL when that site still exists. */
  siteId?: string;
  /** Inside a threat page: Risk, Acknowledgement, Time and Source only, always as a table. */
  scoped?: boolean;
  /** Choose the source with a switch, counted over these events, and a camera filter when there are several cameras. */
  sourceEvents?: readonly FalconEvent[];
}

interface ChipProps<T extends string> {
  label: string;
  anyLabel: string;
  value?: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T | undefined) => void;
}

/** One single select filter chip: shows "Risk: High" when set. */
function FilterChip<T extends string>({ label, anyLabel, value, options, onChange }: ChipProps<T>) {
  const { isTablet } = useUiMode();
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);
  const items: ReadonlyArray<{ value: T | undefined; label: string }> = [{ value: undefined, label: anyLabel }, ...options];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={filterChipClass(Boolean(current), isTablet)}
          />
        }
      >
        <span>{current ? `${label}: ${current.label}` : label}</span>
        <ChevronDown className="size-3.5 opacity-70" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-52 p-1 text-xs">
        <div role="listbox" aria-label={label} className="flex flex-col">
          {items.map((item) => {
            const selected = item.value === value;
            return (
              <button
                key={item.label}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(item.value);
                  setOpen(false);
                }}
                className={cn('flex items-center justify-between rounded-md px-2 text-left hover:bg-muted', isTablet ? 'h-11' : 'h-8', selected && 'font-semibold text-foreground')}
              >
                <span>{item.label}</span>
                {selected && <Check className="size-3.5 text-primary" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Event inbox toolbar (staging): search with the "/" shortcut, then Risk, Case, Acknowledgement and Time. */
export const InboxToolbar: React.FC<InboxToolbarProps> = ({ filters, setFilters, filteredCount, viewMode, setViewMode, tagFilterIds = [], siteId, scoped = false, sourceEvents }) => {
  const location = useLocation();
  const openRequest = (location.state as { openTagFilter?: boolean } | null)?.openTagFilter ? location.key : null;
  // Kept in state: the page rewrites the URL after mounting, which clears the navigation state.
  const [tagFilterKey, setTagFilterKey] = useState(openRequest);
  if (openRequest && openRequest !== tagFilterKey) setTagFilterKey(openRequest);
  const { events } = useEvents();
  const { isTablet } = useUiMode();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [localSearch, setLocalSearch] = useState(filters.search);

  useEffect(() => setLocalSearch(filters.search), [filters.search]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (localSearch.trim() !== filters.search) setFilters((prev) => ({ ...prev, search: localSearch.trim() }));
    }, 250);
    return () => clearTimeout(timer);
  }, [localSearch, filters.search, setFilters]);

  // "/" focuses the search.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Events per tag within the other filters, shown next to each option.
  const tagDoc = useTagState();
  const tagCounts = React.useMemo(() => {
    const scope = new Set(
      filterEvents(events, {
        search: filters.search,
        risk: filters.risk,
        caseFilter: filters.caseFilter,
        ack: filters.ack,
        timeRange: filters.timeRange,
        origin: filters.origin,
        device: filters.device,
        asset: filters.asset,
        capturedBefore: filters.capturedBefore,
        siteId,
      }).map((event) => event.id),
    );
    const counts = new Map<string, number>();
    for (const link of tagDoc.eventLinks) if (scope.has(link.eventId)) counts.set(link.tagId, (counts.get(link.tagId) ?? 0) + 1);
    return counts;
  }, [events, filters, tagDoc, siteId]);

  const set = <K extends keyof InboxFilters>(key: K, value: InboxFilters[K]) => setFilters((prev) => ({ ...prev, [key]: value }));
  const clearAll = () => setFilters((prev) => ({ ...EMPTY_INBOX_FILTERS, device: sourceEvents ? undefined : prev.device, asset: prev.asset, capturedBefore: prev.capturedBefore, fromEventId: prev.fromEventId }));

  const sources = sourceCounts(sourceEvents ?? []);
  const cameras = camerasOf(sourceEvents ?? []);
  const filtered = hasInboxFilters(filters) || Boolean(sourceEvents && filters.device);

  const searchHeight = isTablet ? 'h-11' : 'h-9';

  return (
    <div className={cn('flex flex-col', scoped && !filtered && 'mb-3')}>
      {/* Row 1: filters on the left, search and view toggle on the right */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {sourceEvents && (
            <SegmentedRadio
              label="Source"
              className={isTablet ? undefined : 'h-9'}
              value={filters.origin === 'field' ? 'manual' : (filters.origin ?? 'all')}
              onChange={(next) => set('origin', next === 'all' ? undefined : next)}
              options={[
                { value: 'all', label: `All ${sources.all}` },
                { value: 'camera', label: `Cameras ${sources.camera}` },
                { value: 'manual', label: `People ${sources.manual}` },
              ]}
            />
          )}
          <span className="flex shrink-0 items-center gap-1.5 pr-1 font-medium text-muted-foreground">
            <Filter className="size-3.5" />
            <span>Filter:</span>
          </span>
          <FilterChip label="Risk" anyLabel="Any" value={filters.risk} options={RISK_OPTIONS} onChange={(v) => set('risk', v)} />
          {!scoped && <FilterChip label="Case" anyLabel="Any" value={filters.caseFilter} options={CASE_OPTIONS} onChange={(v) => set('caseFilter', v)} />}
          <FilterChip label="Acknowledgement" anyLabel="Any acknowledgement" value={filters.ack} options={ACK_OPTIONS} onChange={(v) => set('ack', v)} />
          <FilterChip label="Time" anyLabel="Any time" value={filters.timeRange} options={TIME_OPTIONS} onChange={(v) => set('timeRange', v)} />
          {!sourceEvents && <FilterChip label="Source" anyLabel="Any" value={filters.origin} options={ORIGIN_OPTIONS} onChange={(v) => set('origin', v)} />}
          {sourceEvents && (cameras.length > 1 || filters.device) && (
            <FilterChip label="Camera" anyLabel="Any camera" value={filters.device} options={cameras.map((id) => ({ value: id, label: id }))} onChange={(v) => set('device', v)} />
          )}
          {/* Only an older link narrows to field reports; the switch says People. */}
          {sourceEvents && filters.origin === 'field' && (
            <button type="button" aria-label="Remove filter Field report" onClick={() => set('origin', 'manual')} className={filterChipClass(true, isTablet)}>
              Field report
              <X className="size-3.5 opacity-70" />
            </button>
          )}
          {!scoped && <SiteFilterPill value={siteId} onChange={(id) => set('siteId', id)} />}
          {tagsPreview && !scoped && (
            <TagFilter
              key={tagFilterKey ?? 'tag-filter'}
              defaultOpen={tagFilterKey !== null}
              selected={tagFilterIds}
              onChange={(ids) => set('tags', ids.length ? ids.join(',') : undefined)}
              counts={tagCounts}
            />
          )}
        </div>

        <div className="flex w-full items-center gap-2 lg:w-auto">
          <div className="relative min-w-0 flex-1 lg:w-80 lg:flex-none">
            <label htmlFor="event-inbox-search" className="sr-only">
              Search events
            </label>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <input
              id="event-inbox-search"
              ref={searchInputRef}
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search by ID, type or device"
              className={cn(
                'w-full pl-8 pr-8 text-xs bg-card border border-input rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary shadow-xs',
                searchHeight,
                isTablet && 'text-sm',
              )}
            />
            {localSearch ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setLocalSearch('');
                  set('search', '');
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 size-6 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            ) : (
              <kbd className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-muted px-1.5 font-mono text-xs text-muted-foreground pointer-events-none">/</kbd>
            )}
          </div>
          {!scoped && <div role="group" aria-label="View" className={cn('flex shrink-0 items-center gap-0.5 rounded-lg border border-border bg-muted p-0.5', searchHeight === 'h-11' ? 'h-12' : 'h-9')}>
            {([
              { mode: 'table' as const, label: 'Table view', Icon: TableIcon },
              { mode: 'gallery' as const, label: 'Gallery view', Icon: LayoutGrid },
            ]).map(({ mode, label, Icon }) => (
              <button
                key={mode}
                type="button"
                aria-label={label}
                aria-pressed={viewMode === mode}
                onClick={() => setViewMode(mode)}
                className={cn(
                  'flex items-center justify-center rounded-md transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary',
                  isTablet ? 'size-11' : 'size-7',
                  viewMode === mode ? 'bg-segment-active text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>}
        </div>
      </div>

      {/* Row 2: count and Clear filters */}
      <div className={cn('mb-2 mt-3 flex h-6 items-center gap-3 text-xs text-muted-foreground', scoped && !filtered && 'sr-only')}>
        <span className="tabular-nums" aria-live="polite">
          {filteredCount} {filteredCount === 1 ? 'event' : 'events'}
        </span>
        {filtered && (
          <button type="button" onClick={clearAll} className="font-medium text-primary hover:underline">
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
};
