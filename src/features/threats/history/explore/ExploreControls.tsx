import { useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { ToggleChip } from '../workspace/parts';
import { blocked, FIELD, FIELD_GROUPS, FIELDS, settle, valuesOf, type ExploreQuery, type FieldId } from './model';

const useControl = () => (useUiMode().isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');

/**
 * Show by or Compare: every field in its group, one menu for both. A field the view already uses
 * another way stays in the list, disabled, with the reason under its name.
 */
export function FieldMenu({ use, query, onChange }: { use: 'showBy' | 'compare'; query: ExploreQuery; onChange: (query: ExploreQuery) => void }) {
  const control = useControl();
  const current = use === 'showBy' ? query.showBy : query.compare;
  const pick = (id: FieldId | null) => onChange(settle(use === 'showBy' ? { ...query, showBy: id ?? 'month' } : { ...query, compare: id }));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" className={cn('gap-1.5 font-medium', control)} />}>
        <span className="text-muted-foreground">{use === 'showBy' ? 'Show by' : 'Compare'}</span>
        <span className="font-semibold text-foreground">{current ? FIELD[current].label : 'None'}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96 w-72">
        {use === 'compare' && (
          <>
            <DropdownMenuItem className="text-xs" onClick={() => pick(null)}>
              <Check className={cn('size-3.5', current !== null && 'invisible')} />
              No comparison
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {FIELD_GROUPS.map((group, i) => (
          <DropdownMenuGroup key={group}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-xs">{group}</DropdownMenuLabel>
            {FIELDS.filter((f) => f.group === group).map((f) => {
              const why = blocked(f.id, use, query);
              return (
                <DropdownMenuItem key={f.id} disabled={why !== null} className="items-start text-xs" onClick={() => pick(f.id)}>
                  <Check className={cn('mt-0.5 size-3.5', current !== f.id && 'invisible')} />
                  <span className="flex flex-col">
                    <span>{f.label}</span>
                    {why && <span className="text-muted-foreground">{why}</span>}
                  </span>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** + Filter: pick a field, then the values to keep. A field that cannot be filtered says why. */
export function AddFilter({ query, onChange }: { query: ExploreQuery; onChange: (query: ExploreQuery) => void }) {
  const control = useControl();
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<FieldId | null>(null);
  const toggle = (id: FieldId, key: string) => {
    const kept = query.filters[id] ?? [];
    const next = kept.includes(key) ? kept.filter((k) => k !== key) : [...kept, key];
    const filters = { ...query.filters };
    if (next.length) filters[id] = next;
    else delete filters[id];
    onChange(settle({ ...query, filters }));
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setField(null);
      }}
    >
      <PopoverTrigger render={<Button variant="ghost" size="sm" className={cn('gap-1.5 font-medium text-link hover:text-link-hover', control)} />}>
        <Plus className="size-3.5" />
        Filter
      </PopoverTrigger>
      <PopoverContent align="start" className="flex max-h-[28rem] w-80 flex-col gap-3 overflow-y-auto border border-border p-3 text-xs">
        {field === null ? (
          FIELD_GROUPS.filter((g) => FIELDS.some((f) => f.group === g && !f.noFilter)).map((group) => (
            <div key={group} role="group" aria-label={group} className="flex flex-col gap-0.5">
              <span className="px-2 pb-1 font-semibold text-muted-foreground">{group}</span>
              {FIELDS.filter((f) => f.group === group && !f.noFilter).map((f) => {
                const why = blocked(f.id, 'filter', query);
                const kept = query.filters[f.id]?.length;
                return (
                  <button key={f.id} type="button" disabled={why !== null} onClick={() => setField(f.id)} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-foreground hover:bg-muted focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary disabled:cursor-not-allowed disabled:text-muted-foreground disabled:hover:bg-transparent">
                    <span className="flex flex-col">
                      <span>{f.label}</span>
                      {why && <span className="text-muted-foreground">{why}</span>}
                    </span>
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      {kept ? <span className="font-mono tabular-nums">{kept}</span> : null}
                      <ChevronRight className="size-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          ))
        ) : (
          <div className="flex flex-col gap-3">
            <button type="button" onClick={() => setField(null)} className="flex items-center gap-1 self-start font-medium text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
              <ChevronLeft className="size-3.5" />
              All fields
            </button>
            <div role="group" aria-label={`${FIELD[field].label}: keep only`} className="flex flex-col gap-1.5">
              <span className="font-semibold text-foreground">{FIELD[field].label}: keep only</span>
              <div className="flex flex-wrap gap-1.5">
                {valuesOf(FIELD[field], query).map((v) => (
                  <ToggleChip key={v.key} pressed={query.filters[field]?.includes(v.key) ?? false} onClick={() => toggle(field, v.key)}>
                    {v.label}
                  </ToggleChip>
                ))}
              </div>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** One removable chip per filtered field. */
export function FilterChips({ query, onChange }: { query: ExploreQuery; onChange: (query: ExploreQuery) => void }) {
  const active = (Object.entries(query.filters) as Array<[FieldId, string[]]>).filter(([, v]) => v.length);
  return (
    <>
      {active.map(([id, keys]) => {
        const labels = valuesOf(FIELD[id], query).filter((v) => keys.includes(v.key)).map((v) => v.label);
        const label = `${FIELD[id].label}: ${labels.join(', ')}`;
        return (
          <span key={id} className="inline-flex h-7 max-w-80 items-center gap-1 rounded-md border border-border bg-muted pl-2.5 pr-1 text-xs font-medium text-foreground">
            <span className="truncate">{label}</span>
            <button
              type="button"
              aria-label={`Remove filter ${label}`}
              onClick={() => {
                const filters = { ...query.filters };
                delete filters[id];
                onChange(settle({ ...query, filters }));
              }}
              className="rounded p-0.5 text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
            >
              <X className="size-3" />
            </button>
          </span>
        );
      })}
    </>
  );
}

/** "Narrowed by …" on a card that a pick on another chart changed, with the way back. */
export function NarrowedNote({ by, onClear }: { by: string[]; onClear: () => void }) {
  if (!by.length) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-status-info-border bg-status-info-tint px-3 py-1.5 text-xs text-foreground">
      <span>
        Narrowed by <span className="font-semibold">{by.join(', ')}</span>
      </span>
      <button type="button" onClick={onClear} className="font-semibold text-link hover:text-link-hover hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
        Clear
      </button>
    </p>
  );
}
