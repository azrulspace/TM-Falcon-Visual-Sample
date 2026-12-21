import { useState, useSyncExternalStore, type CSSProperties, type FormEvent } from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUiMode } from '@/hooks/useUiMode';
import { contrastRatio, normalizeHex } from '@/lib/colour';
import { cn } from '@/lib/utils';
import { categoryVariables, isPaletteKey } from './colours';
import { ASSET_CFG, ASSET_MESSAGES, CATEGORY_COLOURS } from './config';
import { readCategoryColour, readDarkSurface } from './palette';

/** Palette keys resolve to another hex value when the theme changes. */
function subscribeTheme(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  return () => observer.disconnect();
}
const themeOf = () => document.documentElement.className;

const swatch = (colour: string) => categoryVariables(colour) as CSSProperties;

function ColourPanel({ value, onPreview, onDone }: { value: string; onPreview: (colour: string) => void; onDone: (colour: string) => void }) {
  const { isTablet } = useUiMode();
  const [pending, setPending] = useState(value);
  const [text, setText] = useState(() => readCategoryColour(value));
  const invalid = normalizeHex(text) === null;
  // Palette colours have a value made for each theme, so only a custom colour can be hard to see.
  const faint = !invalid && !isPaletteKey(pending) && contrastRatio(pending, readDarkSurface()) < ASSET_CFG.colourMinContrast;

  const choose = (colour: string, shown = readCategoryColour(colour)) => {
    setPending(colour);
    setText(shown);
    onPreview(colour);
  };
  const type = (next: string) => {
    setText(next);
    const hex = normalizeHex(next);
    if (hex) {
      setPending(hex);
      onPreview(hex);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // The popover sits inside the card form in the component tree, so the submit stops here.
    event.stopPropagation();
    if (!invalid) onDone(pending);
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-3 text-xs">
      <div>
        <p className="mb-1.5 font-semibold text-foreground">Presets</p>
        <div role="radiogroup" aria-label="Preset colours" className="grid grid-cols-5 gap-2">
          {CATEGORY_COLOURS.map((colour) => (
            <button
              key={colour}
              type="button"
              role="radio"
              aria-checked={pending === colour}
              aria-label={colour}
              title={colour}
              onClick={() => choose(colour)}
              style={swatch(colour)}
              className={cn('category_avatar flex items-center justify-center rounded-md outline-hidden focus-visible:ring-2 focus-visible:ring-ring', isTablet ? 'size-11' : 'size-9')}
            >
              {pending === colour && <Check className="size-4" />}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="font-semibold text-foreground">Custom</p>
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Pick a custom colour"
            value={readCategoryColour(pending).toLowerCase()}
            onChange={(event) => {
              const hex = normalizeHex(event.target.value);
              if (hex) choose(hex, hex);
            }}
            className={cn('shrink-0 cursor-pointer rounded-md border border-input bg-background p-1 outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40', isTablet ? 'h-11 w-14' : 'h-9 w-12')}
          />
          <input
            aria-label="Hex colour"
            aria-invalid={invalid}
            value={text}
            spellCheck={false}
            onChange={(event) => type(event.target.value)}
            onBlur={() => {
              const hex = normalizeHex(text);
              if (hex) setText(hex);
            }}
            className={cn('w-full rounded-md border bg-background px-3 font-mono text-xs text-foreground outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40', isTablet ? 'h-11' : 'h-9', invalid ? 'border-destructive' : 'border-input')}
          />
        </div>
        {invalid && (
          <p role="alert" className="text-destructive">
            {ASSET_MESSAGES.badColour}
          </p>
        )}
        {faint && (
          <p role="status" className="flex items-start gap-1.5 text-status-warning">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {ASSET_MESSAGES.faintColour}
          </p>
        )}
      </div>
      <div className="flex justify-end border-t border-border pt-2.5">
        <Button type="submit" disabled={invalid} className={cn('px-4 text-xs font-semibold', isTablet ? 'h-11' : 'h-8')}>
          Done
        </Button>
      </div>
    </form>
  );
}

/**
 * Colour field of a category: a swatch button with its hex value. The popover offers the presets
 * and any custom colour. Done puts the choice on the card draft, Escape discards it.
 */
export function ColourField({
  code,
  value,
  onPreview,
  onApply,
}: {
  code: string;
  value: string;
  /** The colour being tried, or undefined once the popover closes. */
  onPreview: (colour: string | undefined) => void;
  onApply: (colour: string) => void;
}) {
  const [open, setOpen] = useState(false);
  useSyncExternalStore(subscribeTheme, themeOf, themeOf);
  const hex = readCategoryColour(value);
  const close = () => {
    setOpen(false);
    onPreview(undefined);
  };
  return (
    <div className="space-y-1.5">
      <span className="block font-semibold text-foreground">Colour</span>
      <Popover open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label={`Colour for ${code}, current ${hex}`}
              className="flex h-9 w-32 items-center gap-2 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40"
            />
          }
        >
          <span aria-hidden="true" data-swatch style={swatch(value)} className="category_swatch size-5 shrink-0 rounded border border-border" />
          <span className="font-mono">{hex}</span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 border border-border">
          <ColourPanel
            value={value}
            onPreview={onPreview}
            onDone={(colour) => {
              onApply(colour);
              close();
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
