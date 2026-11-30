import { createElement } from 'react';
import { Boxes, RadioTower, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { TAG_CFG, TAG_MESSAGES, TAG_SCOPE_WORDS, type TagPlace } from './config';
import { orderScopes } from './rules';

/** One icon per place. A new place in the config needs an entry here. */
const SCOPE_ICONS: Record<TagPlace, LucideIcon> = { Asset: Boxes, Event: RadioTower };

/** Where a tag can be used, as neutral chips with an icon and text. */
export function TagScopeChips({ scopes }: { scopes: readonly TagPlace[] }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {orderScopes(scopes).map((place) => (
        <Badge key={place} variant="outline" className="gap-1 rounded-[6px] text-muted-foreground">
          {createElement(SCOPE_ICONS[place], { className: 'size-3', 'aria-hidden': true })}
          {TAG_SCOPE_WORDS[place].label}
        </Badge>
      ))}
    </span>
  );
}

/** The "Use on" checkbox group of the create and change dialogs. */
export function TagScopeFields({
  id,
  value,
  onChange,
  showError,
}: {
  id: string;
  value: TagPlace[];
  onChange: (scopes: TagPlace[]) => void;
  /** Show "Choose at least one place." when nothing is checked. */
  showError: boolean;
}) {
  const { isTablet } = useUiMode();
  const invalid = showError && value.length === 0;
  return (
    <fieldset className="space-y-1.5" aria-describedby={`${id}-help ${id}-error`}>
      <legend className="mb-1.5 font-semibold text-foreground">Use on</legend>
      <div className="flex flex-wrap gap-2">
        {TAG_CFG.tagScopes.map((place) => (
          <label key={place} className={cn('flex cursor-pointer items-center gap-2 rounded-md border border-border px-3', isTablet ? 'min-h-11' : 'min-h-9', value.includes(place) && 'border-primary bg-primary/10')}>
            <Checkbox
              checked={value.includes(place)}
              onCheckedChange={(checked) => onChange(orderScopes(checked ? [...value, place] : value.filter((item) => item !== place)))}
              aria-invalid={invalid}
              className="size-4"
            />
            {TAG_SCOPE_WORDS[place].label}
          </label>
        ))}
      </div>
      <p id={`${id}-help`} className="text-muted-foreground">
        {TAG_MESSAGES.scopeHelp}
      </p>
      <p id={`${id}-error`} role={invalid ? 'alert' : undefined} className="min-h-4 text-destructive">
        {invalid && TAG_MESSAGES.scopeEmpty}
      </p>
    </fieldset>
  );
}
