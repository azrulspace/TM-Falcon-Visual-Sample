import { Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { MEASURES } from './query';
import { ToggleChip } from './parts';
import { blocked, compareLabel, FIELD, FIELD_GROUPS, FIELDS, rateBlocked, settle, valuesOf, yearsIn, type CompareBy, type ExploreQuery, type FieldId } from './model';

const useControl = () => (useUiMode().isTablet ? 'h-11 px-4 text-sm' : 'h-8 px-3 text-xs');
type Change = (query: ExploreQuery) => void;

/** The trigger of a question control: its name, then what it is set to. */
function Trigger({ name, value }: { name: string; value: string }) {
  return (
    <>
      <span className="text-muted-foreground">{name}</span>
      <span className="font-semibold text-foreground">{value}</span>
      <ChevronDown className="size-3.5 text-muted-foreground" />
    </>
  );
}

/** Measure: each one with a short line; the full definition and unit are on the card. The rate says why when the view cannot have it. */
export function MeasureMenu({ query, onChange }: { query: ExploreQuery; onChange: Change }) {
  const control = useControl();
  const current = MEASURES.find((m) => m.value === query.measure)!;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" className={cn('gap-1.5 font-medium', control)} />}>
        <Trigger name="Measure" value={current.label} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {MEASURES.map((m) => {
          const why = m.value === 'rate' ? rateBlocked(query) : null;
          return (
            <DropdownMenuItem key={m.value} disabled={why !== null} className="items-start text-xs" onClick={() => onChange(settle({ ...query, measure: m.value }))}>
              <Check className={cn('mt-0.5 size-3.5 shrink-0', query.measure !== m.value && 'invisible')} />
              <span className="flex flex-col">
                <span className="font-medium text-foreground">{m.label}</span>
                <span className="text-muted-foreground">{why ?? m.short}</span>
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Group by or Compare: every field in its group. A field that cannot be used here stays in the list,
 * disabled, with the reason under its name. Compare also offers the labelled baseline.
 */
export function FieldMenu({ use, query, onChange }: { use: 'groupBy' | 'compare'; query: ExploreQuery; onChange: Change }) {
  const control = useControl();
  const current: CompareBy | null = use === 'groupBy' ? query.groupBy : query.compare;
  const pick = (id: CompareBy | null) => onChange(settle(use === 'groupBy' ? { ...query, groupBy: id as FieldId } : { ...query, compare: id, years: [] }));
  const item = (id: CompareBy, label: string) => {
    const why = blocked(id, use, query);
    return (
      <DropdownMenuItem key={id} disabled={why !== null} className="items-start text-xs" onClick={() => pick(id)}>
        <Check className={cn('mt-0.5 size-3.5 shrink-0', current !== id && 'invisible')} />
        <span className="flex flex-col">
          <span>{label}</span>
          {why && <span className="text-muted-foreground">{why}</span>}
        </span>
      </DropdownMenuItem>
    );
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" className={cn('gap-1.5 font-medium', control)} />}>
        <Trigger name={use === 'groupBy' ? 'Group by' : 'Compare'} value={current ? compareLabel(current) : 'None'} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96 w-72">
        {use === 'compare' && (
          <>
            <DropdownMenuItem className="text-xs" onClick={() => pick(null)}>
              <Check className={cn('size-3.5', current !== null && 'invisible')} />
              No comparison
            </DropdownMenuItem>
            {item('baseline', 'Baseline: the place one level up')}
            <DropdownMenuSeparator />
          </>
        )}
        {FIELD_GROUPS.map((group, i) => (
          <DropdownMenuGroup key={group}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-xs">{group}</DropdownMenuLabel>
            {FIELDS.filter((f) => f.group === group).map((f) => item(f.id, f.label))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Which years a year comparison shows. None picked means every year in the period. */
export function YearPicker({ query, onChange }: { query: ExploreQuery; onChange: Change }) {
  const years = yearsIn(query);
  const shown = query.years.length ? query.years : years;
  const toggle = (y: string) => {
    const next = shown.includes(y) ? shown.filter((x) => x !== y) : [...shown, y].sort();
    // Keep at least one year; all of them is the same as none picked.
    if (next.length) onChange({ ...query, years: next.length === years.length ? [] : next });
  };
  return (
    <div role="group" aria-label="Years to compare" className="flex flex-wrap items-center gap-1.5">
      {years.map((y) => (
        <ToggleChip key={y} pressed={shown.includes(y)} onClick={() => toggle(y)}>
          {y}
        </ToggleChip>
      ))}
    </div>
  );
}

/**
 * Filters: a menu of the fields that can be filtered, each opening its values as checkboxes.
 * A tick applies at once and the menu stays open. Picked values show beside the field; a field
 * that cannot be filtered here stays in the list, disabled, with the reason.
 */
export function FilterPanel({ query, onChange }: { query: ExploreQuery; onChange: Change }) {
  const control = useControl();
  const { isTablet } = useUiMode();
  const active = Object.values(query.filters).filter((v) => v?.length).length;
  const toggle = (id: FieldId, key: string) => {
    const kept = query.filters[id] ?? [];
    const next = kept.includes(key) ? kept.filter((k) => k !== key) : [...kept, key];
    const filters = { ...query.filters };
    if (next.length) filters[id] = next;
    else delete filters[id];
    onChange(settle({ ...query, filters }));
  };
  const groups = FIELD_GROUPS.filter((g) => FIELDS.some((f) => f.group === g && !f.noFilter));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" className={cn('gap-1.5 font-medium', control)} />}>
        <SlidersHorizontal className="size-3.5" />
        Filters
        {active > 0 && <span className="rounded-full bg-primary px-1.5 font-mono text-xs font-bold tabular-nums text-primary-foreground">{active}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96 w-72">
        {groups.map((group, i) => (
          <DropdownMenuGroup key={group}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-xs">{group}</DropdownMenuLabel>
            {FIELDS.filter((f) => f.group === group && !f.noFilter).map((f) => {
              const why = blocked(f.id, 'filter', query);
              const values = valuesOf(f, query);
              const kept = query.filters[f.id] ?? [];
              return (
                <DropdownMenuSub key={f.id}>
                  <DropdownMenuSubTrigger disabled={why !== null} className="items-start text-xs data-disabled:opacity-50">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span>{f.label}</span>
                      {why && <span className="text-muted-foreground">{why}</span>}
                    </span>
                    {kept.length > 0 && <span className="rounded-full bg-primary px-1.5 font-mono text-xs font-bold tabular-nums text-primary-foreground">{kept.length}</span>}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="min-w-44">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="text-xs">{f.label}</DropdownMenuLabel>
                      {values.map((v) => (
                        <DropdownMenuCheckboxItem key={v.key} className={cn('text-xs', isTablet && 'min-h-11 text-sm')} checked={kept.includes(v.key)} onCheckedChange={() => toggle(f.id, v.key)}>
                          {v.label}
                        </DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              );
            })}
          </DropdownMenuGroup>
        ))}
        {active > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-xs" onClick={() => onChange(settle({ ...query, filters: {} }))}>
              <X className="size-3.5" />
              Clear filters
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A value label without its explanation in brackets: "Q2 (Apr–Jun)" gives "Q2". */
const short = (label: string) => label.replace(/\s*\(.*\)$/, '');

/**
 * "Filtered by": one short chip per filtered field (two values, then "+N", the full list on hover),
 * and one link that clears them all. Its own row, so many filters never crowd the scope controls.
 */
export function FilterChips({ query, onChange }: { query: ExploreQuery; onChange: Change }) {
  const active = (Object.entries(query.filters) as Array<[FieldId, string[]]>).filter(([, v]) => v.length);
  if (!active.length) return null;
  const remove = (id: FieldId) => {
    const filters = { ...query.filters };
    delete filters[id];
    onChange(settle({ ...query, filters }));
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2 text-xs">
      <span className="font-semibold text-foreground">Filtered by</span>
      {active.map(([id, keys]) => {
        const labels = valuesOf(FIELD[id], query).filter((v) => keys.includes(v.key)).map((v) => v.label);
        const shown = `${labels.slice(0, 2).map(short).join(', ')}${labels.length > 2 ? ` +${labels.length - 2}` : ''}`;
        const full = `${FIELD[id].label}: ${labels.join(', ')}`;
        return (
          <span key={id} title={full} className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-muted pl-2.5 pr-1 font-medium text-foreground">
            <span className="text-muted-foreground">{FIELD[id].label}:</span>
            {shown}
            <button type="button" aria-label={`Remove filter ${full}`} onClick={() => remove(id)} className="rounded p-0.5 text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
              <X className="size-3" />
            </button>
          </span>
        );
      })}
      <Button variant="link" size="sm" className="h-7 px-1 text-xs" onClick={() => onChange(settle({ ...query, filters: {} }))}>
        Clear filters
      </Button>
    </div>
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
