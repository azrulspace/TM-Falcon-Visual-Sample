import { useMemo, useState } from 'react';
import { DiscardChangesDialog } from '@/components/common/DiscardChangesDialog';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { SaveErrorNotice, type SaveError } from '@/components/common/SaveErrorNotice';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { useSites } from '@/features/sites/hooks';
import { parseNumber } from '@/features/sites/rules';
import { getServerNow } from '@/lib/dateTime';
import { ASSET_CFG, ASSET_MESSAGES, PROTECTION_CABLE_CODE, PROTECTION_TYPE_CODES } from './config';
import { cableLine, lineLengthM, lineMidpoint } from './geometry';
import { useAssetsSnapshot, useCategories } from './hooks';
import { LineMap } from './LineMap';
import { readCategoryColour, readImageryCategoryColour } from './palette';
import { categoriesOf, formatLength, spanName, todayMYT, toAssetSaveError, validateProtection } from './rules';
import type { Cable, PassiveProtection, ProtectionInput } from './types';

/** Cable categories drawn on the picker. Only distribution spans can be chosen. */
const DRAWN = ['FCBL', PROTECTION_CABLE_CODE];

/** Add and edit form of a passive protection record, with the span picker map. */
export function ProtectionForm({ record, start, submitLabel, onSubmit, onCancel }: { record?: PassiveProtection; /** Values a new record begins with, for example the place of a request. */ start?: Partial<Pick<PassiveProtection, 'siteId' | 'cableId' | 'lat' | 'lng' | 'installedAt'>>; submitLabel: string; onSubmit: (input: ProtectionInput) => Promise<void>; onCancel: () => void }) {
  const snapshot = useAssetsSnapshot();
  const { sites, getSite } = useSites();
  const { categories, getCategory } = useCategories();
  const { addToast } = useToast();
  const firstSite = sites.find((site) => !site.isSystem)?.id ?? sites[0].id;
  const [initial] = useState(() => ({
    typeCode: record?.typeCode ?? PROTECTION_TYPE_CODES[0],
    siteId: record?.siteId ?? start?.siteId ?? firstSite,
    cableId: record?.cableId ?? start?.cableId ?? '',
    lat: record?.lat ?? start?.lat ?? 0,
    lng: record?.lng ?? start?.lng ?? 0,
    length: record ? String(record.lengthM) : '',
    installedAt: record?.installedAt ?? start?.installedAt ?? '',
    note: record?.note ?? '',
  }));
  const [values, setValues] = useState(initial);
  const [spanText, setSpanText] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const [discard, setDiscard] = useState(false);
  const [pendingSite, setPendingSite] = useState<string | null>(null);
  const set = (patch: Partial<typeof initial>) => {
    setValues((current) => ({ ...current, ...patch }));
    setError(null);
  };

  const cable = values.cableId ? snapshot.cableById.get(values.cableId) : undefined;
  const homeOf = (item: Cable) => getSite(item.homeSiteId) ?? getSite(item.siteId)!;
  const spanLength = cable ? (cable.lengthM ?? lineLengthM(cableLine(cable, homeOf(cable)))) : 0;
  const input: ProtectionInput = { typeCode: values.typeCode, siteId: values.siteId, cableId: values.cableId, lat: values.lat, lng: values.lng, lengthM: parseNumber(values.length), installedAt: values.installedAt, note: values.note };
  const errors = validateProtection(cable, input, spanLength, todayMYT(getServerNow()));
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  const show = (field: 'length' | 'installedAt', message: string | undefined) => (submitted || values[field] !== initial[field] ? message : undefined);

  const spans = useMemo(
    () => snapshot.cables.filter((item) => !item.deleted && item.siteId === values.siteId && DRAWN.includes(item.categoryCode)),
    [snapshot, values.siteId],
  );
  const feederColour = getCategory('FCBL')?.colour;
  const distributionColour = getCategory(PROTECTION_CABLE_CODE)?.colour;
  const lines = useMemo(() => {
    const colour: Record<string, string> = { FCBL: readImageryCategoryColour(feederColour), [PROTECTION_CABLE_CODE]: readImageryCategoryColour(distributionColour) };
    return spans.map((item) => ({
      id: item.id,
      points: cableLine(item, getSite(item.homeSiteId) ?? getSite(item.siteId)!),
      colour: colour[item.categoryCode],
      width: item.id === values.cableId ? 7 : item.categoryCode === PROTECTION_CABLE_CODE ? 2.5 : 2,
    }));
  }, [spans, getSite, feederColour, distributionColour, values.cableId]);
  const protectionColour = getCategory(values.typeCode)?.colour;
  const marker = useMemo(
    () => (values.cableId ? { lat: values.lat, lng: values.lng, colour: readCategoryColour(protectionColour) } : null),
    [values.cableId, values.lat, values.lng, protectionColour],
  );
  const site = getSite(values.siteId);
  const opened = record ?? (start?.lat !== undefined && start.lng !== undefined ? { siteId: start.siteId, lat: start.lat, lng: start.lng } : null);
  const focus = opened && values.siteId === opened.siteId ? { lat: opened.lat, lng: opened.lng, zoom: 15.5 } : site ? { lat: site.lat, lng: site.lng, zoom: 14 } : null;

  const pick = (ids: string[], point: { lat: number; lng: number }) => {
    const target = ids.map((id) => snapshot.cableById.get(id)).find((item) => item?.categoryCode === PROTECTION_CABLE_CODE);
    if (!target) {
      addToast('warning', ASSET_MESSAGES.wrongSpan);
      return;
    }
    setSpanText(target.code);
    set({ cableId: target.id, lat: point.lat, lng: point.lng });
  };

  /** Keyboard route to the same choice: an exact span code places the point mid span. */
  const typeSpan = (text: string) => {
    setSpanText(text);
    const target = spans.find((item) => item.categoryCode === PROTECTION_CABLE_CODE && item.code.toLowerCase() === text.trim().toLowerCase());
    if (target) set({ cableId: target.id, ...lineMidpoint(cableLine(target, homeOf(target))) });
  };

  const changeSite = (siteId: string) => {
    setSpanText('');
    set({ siteId, cableId: '' });
    setPendingSite(null);
  };

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSubmit(input);
    } catch (caught) {
      setError(toAssetSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-4 text-xs shadow-xs">
      <SelectInput label="Protection type" value={values.typeCode} onChange={(typeCode) => set({ typeCode })} options={categoriesOf(categories, PROTECTION_TYPE_CODES).map((item) => ({ value: item.code, label: item.name }))} />
      <SelectInput
        label="Site"
        value={values.siteId}
        onChange={(siteId) => (values.cableId ? setPendingSite(siteId) : changeSite(siteId))}
        hint="Moves the map to the site and loads its cables."
        options={sites.map((entry) => ({ value: entry.id, label: entry.name }))}
      />
      <fieldset className="space-y-2">
        <legend className="mb-1.5 font-semibold text-foreground">Cable span</legend>
        <LineMap label="Cable spans of the site" lines={lines} fitKey={values.siteId} focus={focus} marker={marker} onPickLine={pick} className="h-96" />
        <p role="status" className="font-mono text-foreground">
          {cable ? [cable.categoryCode, spanName(cable), formatLength(spanLength)].join(' · ') : 'No span chosen'}
        </p>
        <p className="text-muted-foreground">Click the Distribution Cable (FDCBL) span where the protection is.</p>
        <TextField label="Or type the span code" value={spanText} onChange={typeSpan} hint={spans.length ? undefined : 'This site has no cables.'} />
        {submitted && errors.span && (
          <p role="alert" className="text-destructive">
            {errors.span}
          </p>
        )}
      </fieldset>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Length (m)" value={values.length} onChange={(length) => set({ length })} inputMode="decimal" hint="Centred on the point you clicked." error={show('length', errors.lengthM)} />
        <TextField label="Installation date" type="date" max={todayMYT(getServerNow())} value={values.installedAt} onChange={(installedAt) => set({ installedAt })} error={show('installedAt', errors.installedAt)} />
      </div>
      <TextAreaField label="Note" value={values.note} onChange={(note) => set({ note })} counter={`${values.note.length} of ${ASSET_CFG.noteMaxLength}`} error={errors.note} />
      <p className="text-muted-foreground">Position on the span is approximate. Confirm on site.</p>
      <SaveErrorNotice error={error && { ...error, conflict: error.conflict && Boolean(record) }} onRetry={() => void submit()} />
      <div className="flex items-center gap-2 border-t border-border pt-3.5">
        <Button type="submit" disabled={saving || (Boolean(record) && !dirty)} className="h-9 px-4 text-xs font-semibold">
          {saving ? 'Saving' : submitLabel}
        </Button>
        <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" disabled={saving} onClick={() => (dirty ? setDiscard(true) : onCancel())}>
          Cancel
        </Button>
      </div>
      <DiscardChangesDialog open={discard} onOpenChange={setDiscard} onDiscard={onCancel} subject="protection" />
      <Dialog open={pendingSite !== null} onOpenChange={(open) => !open && setPendingSite(null)}>
        <ResponsiveDialogContent>
          <DialogHeader>
            <DialogTitle>Change site?</DialogTitle>
            <DialogDescription className="text-xs">The chosen span is cleared when the site changes.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={() => setPendingSite(null)}>
              Keep site
            </Button>
            <Button type="button" className="h-9 px-4 text-xs font-semibold" onClick={() => pendingSite && changeSite(pendingSite)}>
              Change site
            </Button>
          </DialogFooter>
        </ResponsiveDialogContent>
      </Dialog>
    </form>
  );
}
