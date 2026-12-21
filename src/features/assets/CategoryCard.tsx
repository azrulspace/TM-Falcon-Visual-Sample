import { createElement, useState, type CSSProperties } from 'react';
import { ChevronDown } from 'lucide-react';
import { TextField } from '@/components/common/FormFields';
import { SaveErrorNotice, type SaveError } from '@/components/common/SaveErrorNotice';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useToast } from '@/contexts/ToastContext';
import { CategoryAvatar } from './CategoryBadge';
import { ColourField } from './ColourField';
import { categoryVariables } from './colours';
import { ASSET_CFG, CATEGORY_ICON_KEYS } from './config';
import { assetsApi, useCategories } from './hooks';
import { CATEGORY_ICONS, categoryIcon, readCategoryColour } from './palette';
import { toAssetSaveError, validateCategory } from './rules';
import type { Category } from './types';

const trigger = 'flex h-9 items-center justify-between gap-2 rounded-md border border-border bg-background px-3 text-xs text-foreground outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40';

/** One category: its name, colour and icon. The code and the kind cannot change. */
export function CategoryCard({ category, editable }: { category: Category; editable: boolean }) {
  const { categories } = useCategories();
  const { addToast } = useToast();
  // Unsaved changes sit on top of the stored category, so a change from elsewhere still shows.
  const [draft, setDraft] = useState<Partial<Pick<Category, 'name' | 'colour' | 'icon'>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const [preview, setPreview] = useState<string>();
  const value = { name: category.name, colour: category.colour, icon: category.icon, ...draft };
  const dirty = value.name !== category.name || value.colour !== category.colour || value.icon !== category.icon;
  const errors = validateCategory(categories, category.code, value);
  const set = (patch: typeof draft) => {
    setDraft((current) => ({ ...current, ...patch }));
    setError(null);
  };

  const save = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!dirty || saving || Object.keys(errors).length) return;
    setSaving(true);
    setError(null);
    try {
      await assetsApi.saveCategory(category.code, value);
      setDraft({});
      addToast('success', 'Category saved.');
    } catch (caught) {
      setError(toAssetSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label={`Category ${category.code}`} className="space-y-3 rounded-xl border border-border bg-card p-4 text-xs shadow-xs">
      <div className="flex items-center gap-2">
        <CategoryAvatar code={category.code} colour={preview ?? value.colour} icon={value.icon} />
        <h2 className="font-mono text-sm font-semibold text-foreground">{category.code}</h2>
        <Badge variant="outline" className="rounded-[6px] text-muted-foreground">
          {category.kind}
        </Badge>
      </div>
      {editable ? (
        <form noValidate onSubmit={save} className="grid grid-cols-1 items-start gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
          <TextField label="Name" value={value.name} onChange={(name) => set({ name })} error={dirty ? errors.name : undefined} counter={`${value.name.trim().length} of ${ASSET_CFG.categoryNameMaxLength}`} />
          <ColourField code={category.code} value={value.colour} onPreview={setPreview} onApply={(colour) => set({ colour })} />
          <div className="space-y-1.5">
            <span className="block font-semibold text-foreground">Icon</span>
            <DropdownMenu>
              <DropdownMenuTrigger render={<button type="button" aria-label={`Icon of ${category.code}: ${CATEGORY_ICONS[value.icon]?.label ?? value.icon}`} className={`${trigger} w-36`} />}>
                <span className="flex items-center gap-2">
                  {createElement(categoryIcon(value.icon), { className: 'size-3.5' })}
                  {CATEGORY_ICONS[value.icon]?.label ?? value.icon}
                </span>
                <ChevronDown className="size-3.5 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="z-50 w-44 border border-border bg-popover text-xs">
                <DropdownMenuRadioGroup value={value.icon} onValueChange={(icon) => set({ icon: String(icon) })}>
                  {CATEGORY_ICON_KEYS.map((key) => (
                    <DropdownMenuRadioItem key={key} value={key} className="cursor-pointer gap-2">
                      {createElement(categoryIcon(key), { className: 'size-3.5 text-muted-foreground' })}
                      {CATEGORY_ICONS[key].label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Button type="submit" className="h-9 px-4 text-xs font-semibold sm:mt-6" disabled={!dirty || saving || Boolean(Object.keys(errors).length)}>
            {saving ? 'Saving' : 'Save'}
          </Button>
        </form>
      ) : (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Name</dt>
            <dd className="text-foreground">{category.name}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Colour</dt>
            <dd className="flex items-center gap-2 text-foreground">
              <span className="category_swatch size-3 rounded" style={categoryVariables(category.colour) as CSSProperties} aria-hidden="true" />
              <span className="font-mono">{readCategoryColour(category.colour)}</span>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Icon</dt>
            <dd className="text-foreground">{CATEGORY_ICONS[category.icon]?.label ?? category.icon}</dd>
          </div>
        </dl>
      )}
      <SaveErrorNotice error={error} onRetry={() => void save()} />
    </section>
  );
}
