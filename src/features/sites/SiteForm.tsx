import { useId, useState } from 'react';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { SaveErrorNotice, type SaveError } from '@/components/common/SaveErrorNotice';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { SITE_CFG } from './config';
import { normalizeSiteName, parseNumber, toSiteSaveError, validateCoordinateText, validateSiteName } from './rules';
import { SiteMapField } from './SiteMapField';
import type { Site, SiteInput } from './types';

const inputClass =
  'h-9 w-full rounded-md border bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60';

function Field({
  label,
  value,
  onChange,
  onBlur,
  error,
  disabled,
  autoFocus,
  inputMode,
  counter,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  inputMode?: 'decimal' | 'text';
  counter?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="font-semibold text-foreground">
          {label}
        </label>
        {counter && <span className="font-mono tabular-nums text-muted-foreground">{counter}</span>}
      </div>
      <input
        id={id}
        value={value}
        autoFocus={autoFocus}
        disabled={disabled}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(inputClass, error ? 'border-destructive' : 'border-border', inputMode === 'decimal' && 'font-mono')}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Create and edit form for a site (sections 5.2 and 5.3): name, map picker and coordinates. */
export function SiteForm({
  sites,
  site,
  initialCentre,
  submitLabel,
  savingLabel,
  disabled = false,
  note,
  onSubmit,
  onCancel,
}: {
  sites: Site[];
  /** The site being edited. Leave out for a new site. */
  site?: Site;
  initialCentre: { lat: number; lng: number };
  submitLabel: string;
  savingLabel: string;
  disabled?: boolean;
  /** Line shown under the map once the point has moved. */
  note?: (moved: boolean) => string | undefined;
  onSubmit: (input: SiteInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(site?.name ?? '');
  const [latText, setLatText] = useState(site ? String(site.lat) : '');
  const [lngText, setLngText] = useState(site ? String(site.lng) : '');
  const [centre, setCentre] = useState(site ? { lat: site.lat, lng: site.lng } : initialCentre);
  const [touched, setTouched] = useState<{ name?: boolean; lat?: boolean; lng?: boolean }>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const nameError = validateSiteName(sites, name, site?.id);
  const coordinates = validateCoordinateText(latText, lngText);
  const valid = !nameError && !coordinates.location && !coordinates.lat && !coordinates.lng;
  const lat = parseNumber(latText);
  const lng = parseNumber(lngText);
  const picked = lat !== null && lng !== null && !coordinates.lat && !coordinates.lng ? { lat, lng } : null;
  const dirty = site
    ? normalizeSiteName(name) !== site.name || lat !== site.lat || lng !== site.lng
    : Boolean(name || latText || lngText);
  const moved = Boolean(site && picked && (picked.lat !== site.lat || picked.lng !== site.lng));
  const show = (field: 'name' | 'lat' | 'lng') => submitted || touched[field];
  const locationError = (submitted || (touched.lat && touched.lng)) ? coordinates.location : undefined;

  /** Typed coordinates move the marker and bring it into view. */
  const type = (setter: (value: string) => void, other: string, isLat: boolean) => (value: string) => {
    setter(value);
    setError(null);
    const next = validateCoordinateText(isLat ? value : other, isLat ? other : value);
    const a = parseNumber(isLat ? value : other);
    const b = parseNumber(isLat ? other : value);
    if (!next.location && !next.lat && !next.lng && a !== null && b !== null) setCentre({ lat: a, lng: b });
  };

  const pick = (location: { lat: number; lng: number }) => {
    const round = (value: number) => Number(value.toFixed(SITE_CFG.coordinateDecimals));
    setLatText(String(round(location.lat)));
    setLngText(String(round(location.lng)));
    setTouched((current) => ({ ...current, lat: true, lng: true }));
    setError(null);
  };

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setSubmitted(true);
    if (!valid || !picked || saving || disabled) return;
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ name, lat: picked.lat, lng: picked.lng });
    } catch (caught) {
      setError(toSiteSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      onKeyDown={(event) => {
        // Enter on an invalid form shows what is missing, because the submit button is disabled.
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) setSubmitted(true);
      }}
      className="space-y-4 rounded-xl border border-border bg-card p-4 text-xs shadow-xs"
    >
      <Field
        label="Name"
        value={name}
        onChange={(value) => {
          setName(value);
          setError(null);
        }}
        onBlur={() => setTouched((current) => ({ ...current, name: true }))}
        error={show('name') ? nameError : undefined}
        disabled={disabled}
        autoFocus={!site}
        counter={`${normalizeSiteName(name).length} of ${SITE_CFG.nameMaxLength}`}
      />
      <SiteMapField value={picked} centre={centre} onPick={pick} disabled={disabled} />
      {note?.(moved) && (
        <p role="status" className="text-muted-foreground">
          {note(moved)}
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Latitude" value={latText} onChange={type(setLatText, lngText, true)} onBlur={() => setTouched((current) => ({ ...current, lat: true }))} error={show('lat') && !coordinates.location ? coordinates.lat : undefined} disabled={disabled} inputMode="decimal" />
        <Field label="Longitude" value={lngText} onChange={type(setLngText, latText, false)} onBlur={() => setTouched((current) => ({ ...current, lng: true }))} error={show('lng') && !coordinates.location ? coordinates.lng : undefined} disabled={disabled} inputMode="decimal" />
      </div>
      {locationError && (
        <p role="alert" className="text-destructive">
          {locationError}
        </p>
      )}
      <p className="text-muted-foreground">Click the map or drag the marker.</p>
      {/* A create conflict keeps the typed values, so it offers Retry. Editing a changed site offers Reload. */}
      <SaveErrorNotice error={error && { ...error, conflict: error.conflict && Boolean(site) }} onRetry={() => void submit()} />
      <div className="flex items-center gap-2 border-t border-border pt-3.5">
        <Button type="submit" disabled={disabled || saving || !valid || (Boolean(site) && !dirty)} className="h-9 px-4 text-xs font-semibold">
          {saving ? savingLabel : submitLabel}
        </Button>
        <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" disabled={saving} onClick={() => (dirty ? setConfirmDiscard(true) : onCancel())}>
          Cancel
        </Button>
      </div>

      <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <ResponsiveDialogContent>
          <DialogHeader>
            <DialogTitle>Discard changes?</DialogTitle>
            <DialogDescription className="text-xs">Your changes to this site are not saved.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={() => setConfirmDiscard(false)}>
              Keep editing
            </Button>
            <Button type="button" variant="destructive" className="h-9 px-4 text-xs font-semibold" onClick={onCancel}>
              Discard
            </Button>
          </DialogFooter>
        </ResponsiveDialogContent>
      </Dialog>
    </form>
  );
}
