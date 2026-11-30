import { useMemo, useState } from 'react';
import { CategoryBadge } from './CategoryBadge';
import { DiscardChangesDialog } from '@/components/common/DiscardChangesDialog';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { SaveErrorNotice, type SaveError } from '@/components/common/SaveErrorNotice';
import { Button } from '@/components/ui/button';
import { SiteMapField } from '@/features/sites/SiteMapField';
import { useSites } from '@/features/sites/hooks';
import { parseNumber } from '@/features/sites/rules';
import { ASSET_CATEGORY_CODES, ASSET_CFG } from './config';
import { useAssetsSnapshot, useCategories, useFeatureStates } from './hooks';
import { categoriesOf, normalizeText, toAssetSaveError, validateAsset, wouldCycle, type AssetFieldErrors } from './rules';
import type { Asset, AssetInput } from './types';

const text = (asset: Asset | undefined) => ({
  code: asset?.code ?? '',
  name: asset?.name ?? '',
  categoryCode: asset?.categoryCode ?? '',
  siteId: asset?.siteId ?? '',
  parentId: asset?.parentId ?? '',
  featureStateCode: asset?.featureStateCode ?? '',
  lat: asset ? asset.lat.toFixed(ASSET_CFG.coordinateDecimals) : '',
  lng: asset ? asset.lng.toFixed(ASSET_CFG.coordinateDecimals) : '',
  note: asset?.note ?? '',
});

/** Add and edit form for an asset, with the map picker of the site form. */
export function AssetForm({ asset, submitLabel, savingLabel, onSubmit, onCancel }: { asset?: Asset; submitLabel: string; savingLabel: string; onSubmit: (input: AssetInput) => Promise<void>; onCancel: () => void }) {
  const snapshot = useAssetsSnapshot();
  const { sites, getSite } = useSites();
  const { categories } = useCategories();
  const { featureStates } = useFeatureStates();
  const [initial] = useState(() => text(asset));
  const [values, setValues] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const [discard, setDiscard] = useState(false);
  const fallback = getSite(values.siteId) ?? sites.find((site) => !site.isSystem) ?? sites[0];
  const [centre, setCentre] = useState({ lat: asset?.lat ?? fallback.lat, lng: asset?.lng ?? fallback.lng });

  const lat = parseNumber(values.lat);
  const lng = parseNumber(values.lng);
  const input: AssetInput = {
    code: values.code,
    name: values.name,
    categoryCode: values.categoryCode,
    siteId: values.siteId,
    parentId: values.parentId || null,
    featureStateCode: values.featureStateCode || null,
    lat,
    lng,
    note: values.note,
  };
  const errors: AssetFieldErrors = validateAsset(snapshot, input, asset?.id);
  // Errors appear for fields the user has changed, and for every field after a submit. Nothing
  // appears on blur, so the buttons never move under the pointer.
  const show = (field: Exclude<keyof AssetFieldErrors, 'location'>) => (submitted || values[field] !== initial[field] ? errors[field] : undefined);
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  const point = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;

  const set = (patch: Partial<typeof initial>) => {
    setValues((current) => ({ ...current, ...patch }));
    setError(null);
  };

  const parents = useMemo(
    () =>
      snapshot.assets
        .filter((item) => !item.deleted && item.siteId === values.siteId && item.id !== asset?.id && !(asset && wouldCycle(snapshot.assetById, asset.id, item.id)))
        .map((item) => ({ value: item.id, label: item.code })),
    [snapshot, values.siteId, asset],
  );

  const chooseSite = (siteId: string) => {
    set({ siteId, parentId: '' });
    const site = getSite(siteId);
    if (site && !point) setCentre({ lat: site.lat, lng: site.lng });
  };

  const typeCoordinate = (key: 'lat' | 'lng') => (value: string) => {
    set({ [key]: value });
    const a = parseNumber(key === 'lat' ? value : values.lat);
    const b = parseNumber(key === 'lng' ? value : values.lng);
    if (a !== null && b !== null && Math.abs(a) <= 90 && Math.abs(b) <= 180) setCentre({ lat: a, lng: b });
  };

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ ...input, code: normalizeText(input.code), name: normalizeText(input.name) });
    } catch (caught) {
      setError(toAssetSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  const locationError = submitted || (values.lat !== initial.lat && values.lng !== initial.lng) ? errors.location : undefined;

  return (
    <form noValidate onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-4 text-xs shadow-xs">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Code" value={values.code} onChange={(code) => set({ code })} error={show('code')} autoFocus={!asset} counter={`${normalizeText(values.code).length} of ${ASSET_CFG.codeMaxLength}`} />
        <TextField label="Name" value={values.name} onChange={(name) => set({ name })} error={show('name')} counter={`${normalizeText(values.name).length} of ${ASSET_CFG.nameMaxLength}`} />
        <SelectInput
          label="Category"
          adornment={values.categoryCode && <CategoryBadge code={values.categoryCode} />}
          value={values.categoryCode}
          onChange={(categoryCode) => set({ categoryCode })}
          error={show('categoryCode')}
          options={[{ value: '', label: 'Choose a category' }, ...categoriesOf(categories, ASSET_CATEGORY_CODES).map((item) => ({ value: item.code, label: `${item.code}, ${item.name}` }))]}
        />
        <SelectInput label="Site" value={values.siteId} onChange={chooseSite} error={show('siteId')} options={[{ value: '', label: 'Choose a site' }, ...sites.map((site) => ({ value: site.id, label: site.name }))]} />
        <SelectInput
          label="Parent (optional)"
          value={values.parentId}
          onChange={(parentId) => set({ parentId })}
          error={errors.parentId}
          disabled={!values.siteId}
          hint={values.siteId ? undefined : 'Choose a site first.'}
          options={[{ value: '', label: 'Not set' }, ...parents]}
        />
        <SelectInput
          label="Feature state"
          value={values.featureStateCode}
          onChange={(featureStateCode) => set({ featureStateCode })}
          error={errors.featureStateCode}
          options={[{ value: '', label: 'Not set' }, ...featureStates.map((state) => ({ value: state.code, label: state.name }))]}
        />
      </div>
      <fieldset className="space-y-3">
        <legend className="mb-1.5 font-semibold text-foreground">Location</legend>
        <SiteMapField
          label="Asset location map"
          value={point}
          centre={centre}
          onPick={(location) => {
            set({ lat: location.lat.toFixed(ASSET_CFG.coordinateDecimals), lng: location.lng.toFixed(ASSET_CFG.coordinateDecimals) });
          }}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label="Latitude" value={values.lat} onChange={typeCoordinate('lat')} inputMode="decimal" />
          <TextField label="Longitude" value={values.lng} onChange={typeCoordinate('lng')} inputMode="decimal" />
        </div>
        {locationError && (
          <p role="alert" className="text-destructive">
            {locationError}
          </p>
        )}
        <p className="text-muted-foreground">Click the map or drag the marker.</p>
      </fieldset>
      <TextAreaField label="Note" value={values.note} onChange={(note) => set({ note })} error={errors.note} counter={`${values.note.length} of ${ASSET_CFG.noteMaxLength}`} />
      <SaveErrorNotice error={error && { ...error, conflict: error.conflict && Boolean(asset) }} onRetry={() => void submit()} />
      <div className="flex items-center gap-2 border-t border-border pt-3.5">
        <Button type="submit" disabled={saving || (Boolean(asset) && !dirty)} className="h-9 px-4 text-xs font-semibold">
          {saving ? savingLabel : submitLabel}
        </Button>
        <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" disabled={saving} onClick={() => (dirty ? setDiscard(true) : onCancel())}>
          Cancel
        </Button>
      </div>
      <DiscardChangesDialog open={discard} onOpenChange={setDiscard} onDiscard={onCancel} subject="asset" />
    </form>
  );
}
