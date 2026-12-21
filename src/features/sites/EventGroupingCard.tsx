import { useId, useState } from 'react';
import { SaveErrorNotice, type SaveError } from '@/components/common/SaveErrorNotice';
import { Button } from '@/components/ui/button';
import { useToast } from '@/contexts/ToastContext';
import { cn } from '@/lib/utils';
import { sitesApi } from './store';
import { toSiteSaveError, validateDistanceText, validateWindowText } from './rules';
import type { Site } from './types';

function NumberField({ label, help, value, onChange, error, disabled }: { label: string; help: string; value: string; onChange: (value: string) => void; error?: string; disabled: boolean }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-semibold text-foreground">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
        className={cn(
          'h-9 w-full rounded-md border bg-background px-3 font-mono text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60',
          error ? 'border-destructive' : 'border-input',
        )}
      />
      <p id={`${id}-help`} className="text-muted-foreground">
        {help}
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** "Event grouping" card with its own form, dirty state and Save button (section 5.3 item 2). */
export function EventGroupingCard({ site, disabled = false }: { site: Site; disabled?: boolean }) {
  const { addToast } = useToast();
  const [distance, setDistance] = useState(String(site.groupingDistanceM));
  const [windowText, setWindowText] = useState(String(site.relatedWindowMin));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const distanceError = validateDistanceText(distance);
  const windowError = validateWindowText(windowText);
  const dirty = distance.trim() !== String(site.groupingDistanceM) || windowText.trim() !== String(site.relatedWindowMin);

  const save = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!dirty || distanceError || windowError || saving || disabled) return;
    setSaving(true);
    setError(null);
    try {
      await sitesApi.updateGrouping(site.id, Number(distance.trim()), Number(windowText.trim()));
      addToast('success', 'Event grouping saved.');
    } catch (caught) {
      setError(toSiteSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={save} aria-labelledby={`grouping-${site.id}`} className="rounded-xl border border-border bg-card text-xs shadow-xs">
      <div className="border-b border-border px-4 py-3">
        <h2 id={`grouping-${site.id}`} className="text-sm font-semibold text-foreground">
          Event grouping
        </h2>
      </div>
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NumberField
            label="Grouping distance (m)"
            help="Events within this distance of each other form one group."
            value={distance}
            onChange={(value) => {
              setDistance(value);
              setError(null);
            }}
            error={distanceError}
            disabled={disabled}
          />
          <NumberField
            label="Related events time window (min)"
            help="Events this many minutes before or after the selected event count as related."
            value={windowText}
            onChange={(value) => {
              setWindowText(value);
              setError(null);
            }}
            error={windowError}
            disabled={disabled}
          />
        </div>
        <SaveErrorNotice error={error} onRetry={() => void save()} />
        <div className="border-t border-border pt-3.5">
          <Button type="submit" disabled={disabled || saving || !dirty || Boolean(distanceError || windowError)} className="h-9 px-4 text-xs font-semibold">
            {saving ? 'Saving' : 'Save'}
          </Button>
        </div>
      </div>
    </form>
  );
}
