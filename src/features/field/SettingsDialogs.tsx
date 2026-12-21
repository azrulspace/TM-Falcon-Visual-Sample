import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { InlineNote } from '@/components/common/InlineNote';
import { TextField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/contexts/ToastContext';
import { formatEventDate } from '@/lib/dateTime';
import { FIELD_CFG } from './config';
import { useFieldSettings, useSession } from './hooks';
import { FieldError } from './inspections';
import { validateChecklist, type AiSource } from './settings';
import { fieldSettingsStore } from './settingsStore';

function SaveError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-status-offline-border bg-status-offline-tint px-3 py-2 text-destructive">
      {message}
    </p>
  );
}

/** Who changed a setting last, from the history of the settings document. */
function LastChange({ what }: { what: 'checklist' | 'aiSources' }) {
  const { history } = useFieldSettings();
  const last = history.find((item) => item.what === what);
  return <p className="text-xs text-muted-foreground">{last ? `Last changed by ${last.by} (${last.role}), ${formatEventDate(last.at)}.` : 'Not changed yet: the default of the prototype is in use.'}</p>;
}

/**
 * Admin editor of the inspection checklist that the field app shows on every roller inspection.
 * Staging has no inspection checklist yet, so the default is a proposal to confirm with the TM field team.
 */
export function ChecklistDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { addToast } = useToast();
  const { actualUser, role } = useSession();
  const { checklist } = useFieldSettings();
  const [items, setItems] = useState<string[]>(checklist);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setItems(checklist);
    setSubmitted(false);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const invalid = validateChecklist(items);

  const save = async () => {
    setSubmitted(true);
    if (invalid) return;
    setSaving(true);
    setError(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, FIELD_CFG.simulatedLatencyMs));
      fieldSettingsStore.saveChecklist(items, { name: actualUser?.name ?? role, role });
      addToast('success', `Saved the inspection checklist with ${items.length} ${items.length === 1 ? 'item' : 'items'}.`);
      onOpenChange(false);
    } catch (caught) {
      setError(caught instanceof FieldError ? caught.message : 'Could not save the checklist. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-lg">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-sm font-semibold text-foreground">Inspection checklist</DialogTitle>
          <DialogDescription className="text-xs">The items a field team marks Pass or Issue on every roller inspection. An Issue creates an event with its photo.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-xs">
          <SaveError message={error} />
          <InlineNote variant="info" compact>
            Staging has no inspection checklist yet. The default items are a proposal to confirm with the TM field team.
          </InlineNote>
          <ol className="flex flex-col gap-2">
            {items.map((item, index) => (
              <li key={index} className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <TextField
                    label={`Item ${index + 1}`}
                    value={item}
                    onChange={(value) => setItems((current) => current.map((entry, at) => (at === index ? value.slice(0, FIELD_CFG.checklistItemMaxLength) : entry)))}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove item ${index + 1}`}
                  disabled={items.length <= 1}
                  onClick={() => setItems((current) => current.filter((_, at) => at !== index))}
                  className="size-9 shrink-0"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </li>
            ))}
          </ol>
          <div>
            <Button type="button" variant="outline" disabled={items.length >= FIELD_CFG.checklistMaxItems} onClick={() => setItems((current) => [...current, ''])} className="h-8 gap-1.5 px-3 text-xs">
              <Plus className="size-3.5" />
              Add item
            </Button>
          </div>
          {submitted && invalid && (
            <p role="alert" className="text-destructive">
              {invalid}
            </p>
          )}
          <LastChange what="checklist" />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="h-9 px-3.5 text-xs">
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving} className="h-9 px-4 text-xs font-semibold">
            {saving ? 'Saving...' : 'Save checklist'}
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}

const SOURCES: ReadonlyArray<{ id: AiSource; label: string; description: string }> = [
  { id: 'eventDensity', label: 'Event density', description: 'Adds the Animal and rodent events recorded in the cabinet areas of the street, as Hotspots counts them.' },
  { id: 'openRequests', label: 'Open installation requests', description: 'Adds the roller requests still requested or approved on the street.' },
];

/**
 * Admin settings of the AI risk areas: the forecast is always the base; event density and open requests
 * add their facts to the reason of each area. The order stays the forecast's until the weights are agreed.
 */
export function AiSourcesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { addToast } = useToast();
  const { actualUser, role } = useSession();
  const { aiSources } = useFieldSettings();
  const [sources, setSources] = useState(aiSources);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setSources(aiSources);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, FIELD_CFG.simulatedLatencyMs));
      fieldSettingsStore.saveAiSources(sources, { name: actualUser?.name ?? role, role });
      addToast('success', 'Saved the AI risk area sources.');
      onOpenChange(false);
    } catch (caught) {
      setError(caught instanceof FieldError ? caught.message : 'Could not save the sources. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-lg">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-sm font-semibold text-foreground">AI risk area sources</DialogTitle>
          <DialogDescription className="text-xs">The facts that explain why a street is an AI risk area. The field app shows the reason, never the chance.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-xs">
          <SaveError message={error} />
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            <li className="flex items-start gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">Forecast, Top 10 streets</p>
                <p className="text-muted-foreground">Always on. Ranks the streets. High risk starts at a chance of 40%, the others are Medium risk.</p>
              </div>
              <Switch checked disabled aria-label="Forecast, always on" />
            </li>
            {SOURCES.map((source) => (
              <li key={source.id} className="flex items-start gap-3 px-3 py-2.5">
                <label htmlFor={`ai-source-${source.id}`} className="min-w-0 flex-1 cursor-pointer">
                  <span className="block font-semibold text-foreground">{source.label}</span>
                  <span className="block text-muted-foreground">{source.description}</span>
                </label>
                <Switch id={`ai-source-${source.id}`} checked={sources[source.id]} onCheckedChange={(checked) => setSources((current) => ({ ...current, [source.id]: checked }))} />
              </li>
            ))}
          </ul>
          <InlineNote variant="neutral" compact>
            The weights of these sources are not agreed with the developers yet, so they add to the reason and do not change the order.
          </InlineNote>
          <LastChange what="aiSources" />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="h-9 px-3.5 text-xs">
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving} className="h-9 px-4 text-xs font-semibold">
            {saving ? 'Saving...' : 'Save sources'}
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
