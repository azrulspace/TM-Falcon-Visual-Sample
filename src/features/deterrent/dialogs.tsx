import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, Wrench } from 'lucide-react';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import type { FalconEvent } from '@/data/events';
import { todayMyt } from '@/features/preventive/rules';
import { useSiteLabel } from '@/features/assets/hooks';
import { calendarDate } from '@/features/threats/calendarDate';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { ConditionBadge } from './badges';
import { CROSSING_LABELS, DETERRENT_CFG } from './config';
import { DeterrentError } from './localAdapter';
import { rollerName, validateInspection, validateObservation } from './rules';
import { deterrentApi } from './store';
import type { CrossingResult, RollerCondition, RollerRow } from './types';

/** The frame, save state and error of both record dialogs. */
function RecordDialog({ open, onOpenChange, title, description, error, saving, submitLabel, onSubmit, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; error: string | null; saving: boolean; submitLabel: string; onSubmit: () => void; children: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-lg">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-sm font-semibold text-foreground">{title}</DialogTitle>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 text-xs">
          {error && (
            <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
              {error}
            </p>
          )}
          {children}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="h-9 px-3.5 text-xs">
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={saving} className="h-9 px-4 text-xs font-semibold">
            {saving ? 'Saving...' : submitLabel}
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}

function useSave(open: boolean) {
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setSubmitted(false);
    setError(null);
  }, [open]);
  const run = async (valid: boolean, save: () => Promise<void>) => {
    setSubmitted(true);
    if (!valid) return;
    setSaving(true);
    setError(null);
    try {
      await save();
    } catch (caught) {
      setError(caught instanceof DeterrentError ? caught.message : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  };
  return { submitted, saving, error, run };
}

const options = (rollers: RollerRow[]) => [{ value: '', label: 'Choose a roller' }, ...rollers.map((row) => ({ value: row.key, label: rollerName(row) }))];

/**
 * Inspect a roller: set its status (Good or Needs maintenance) with a required remark. A roller that
 * needs maintenance is fixed by installing it again, so the dialog can go on to a new installation
 * request for the same span, with the remark as its reason.
 */
export function InspectionDialog({
  open,
  onOpenChange,
  rollers,
  rollerKey,
  current,
  canRequest,
  onRequestInstallation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rollers: RollerRow[];
  /** The roller of the row; null lets the user choose one. */
  rollerKey: string | null;
  /** The latest status of the chosen roller, to start from. */
  current: (key: string) => RollerCondition | null;
  canRequest: boolean;
  onRequestInstallation: (roller: RollerRow, remark: string) => void;
}) {
  const { addToast } = useToast();
  const site = useSiteLabel();
  const today = todayMyt(getServerNow());
  const [key, setKey] = useState('');
  const [condition, setCondition] = useState<RollerCondition>('Good');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [reinstall, setReinstall] = useState(true);
  const { submitted, saving, error, run } = useSave(open);
  useEffect(() => {
    if (!open) return;
    setKey(rollerKey ?? '');
    setCondition((rollerKey && current(rollerKey)) || 'Good');
    setDate(today);
    setNote('');
    setReinstall(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const roller = rollers.find((row) => row.key === key);
  const input = { rollerKey: key, condition, inspectedAt: date, note };
  const errors = validateInspection(input, today);
  const requestAfter = condition === 'Needs maintenance' && canRequest && reinstall;

  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      title={rollerKey && roller ? `Inspect ${roller.code ?? `rollers on ${roller.cableCode}`}` : 'Record inspection'}
      description="Set the status the roller has now and say why. It becomes the condition shown in the inventory."
      error={error}
      saving={saving}
      submitLabel={requestAfter ? 'Save and request installation' : 'Save status'}
      onSubmit={() =>
        void run(!Object.keys(errors).length, async () => {
          await deterrentApi.recordInspection(input);
          addToast('success', `Saved the status: ${condition.toLowerCase()}.`);
          onOpenChange(false);
          if (requestAfter && roller) onRequestInstallation(roller, note.trim());
        })
      }
    >
      {rollerKey && roller ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-border bg-muted px-3 py-2.5">
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Cable span</dt>
            <dd className="font-mono text-foreground">{roller.cableCode}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Site</dt>
            <dd className="text-foreground">{site(roller.siteId)}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">Installed</dt>
            <dd className="text-foreground">{calendarDate(roller.installedAt)}</dd>
          </div>
          <div className="flex flex-col items-start gap-0.5">
            <dt className="text-muted-foreground">Status now</dt>
            <dd>
              <ConditionBadge condition={current(roller.key)} />
            </dd>
          </div>
        </dl>
      ) : (
        <SelectInput label="Roller" value={key} onChange={(value) => { setKey(value); setCondition(current(value) ?? 'Good'); }} options={options(rollers)} error={submitted ? errors.rollerKey : undefined} />
      )}

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 font-semibold text-foreground">Status</legend>
        <div role="radiogroup" aria-label="Status" className="grid grid-cols-2 gap-2">
          {DETERRENT_CFG.conditions.map((value) => {
            const active = condition === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setCondition(value)}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary',
                  active ? (value === 'Good' ? 'border-status-online-border bg-status-online-tint text-status-online' : 'border-status-warning-border bg-status-warning-tint text-status-warning') : 'border-border text-foreground hover:bg-muted',
                )}
              >
                {value === 'Good' ? <CheckCircle2 className="size-4 shrink-0" strokeWidth={1.5} /> : <Wrench className="size-4 shrink-0" strokeWidth={1.5} />}
                <span className="flex flex-col">
                  <span className="font-semibold">{value}</span>
                  <span className={active ? '' : 'text-muted-foreground'}>{value === 'Good' ? 'Works as it should' : 'Damaged, loose or missing'}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <TextAreaField
        label="Remark"
        value={note}
        onChange={setNote}
        rows={3}
        hint={condition === 'Good' ? 'For example: rollers turn freely, no damage.' : 'For example: two rollers are loose and turn on the cable.'}
        error={submitted ? errors.note : undefined}
        counter={`${note.length} / ${DETERRENT_CFG.noteMaxLength}`}
      />
      <TextField label="Inspected on" type="date" max={today} value={date} onChange={setDate} error={submitted ? errors.inspectedAt : undefined} />

      {condition === 'Needs maintenance' &&
        (canRequest ? (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-status-info-border bg-status-info-tint px-3 py-2.5 text-status-info">
            <input type="checkbox" checked={reinstall} onChange={(event) => setReinstall(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-current" />
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold">Request a new installation for this span</span>
              <span>Opens an installation request with the remark as its reason. It then follows the usual approval flow.</span>
            </span>
          </label>
        ) : (
          <p className="rounded-lg border border-border bg-muted px-3 py-2.5 text-muted-foreground">The field team requests a new installation for a roller that needs maintenance.</p>
        ))}
    </RecordDialog>
  );
}

/** Record an animal trying to cross a roller. */
export function ObservationDialog({ open, onOpenChange, rollers, events }: { open: boolean; onOpenChange: (open: boolean) => void; rollers: RollerRow[]; events: FalconEvent[] }) {
  const { addToast } = useToast();
  const today = todayMyt(getServerNow());
  const [key, setKey] = useState('');
  const [result, setResult] = useState<CrossingResult>('unsuccessful');
  const [date, setDate] = useState(today);
  const [animals, setAnimals] = useState('1');
  const [eventId, setEventId] = useState('');
  const [note, setNote] = useState('');
  const { submitted, saving, error, run } = useSave(open);
  useEffect(() => {
    if (!open) return;
    setKey(rollers.length === 1 ? rollers[0].key : '');
    setResult('unsuccessful');
    setDate(today);
    setAnimals('1');
    setEventId('');
    setNote('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const input = { rollerKey: key, result, observedAt: date, animals: animals.trim() ? Number(animals) : null, sourceEventId: eventId || null, note };
  const errors = validateObservation(input, today);

  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Record crossing observation"
      description="Successful means the animal got across the roller. Unsuccessful means the roller stopped it."
      error={error}
      saving={saving}
      submitLabel="Save observation"
      onSubmit={() =>
        void run(!Object.keys(errors).length, async () => {
          await deterrentApi.recordObservation(input);
          addToast('success', 'Saved the observation.');
          onOpenChange(false);
        })
      }
    >
      <SelectInput label="Roller" value={key} onChange={setKey} options={options(rollers)} error={submitted ? errors.rollerKey : undefined} />
      <SelectInput label="Result" value={result} onChange={(value) => setResult(value as CrossingResult)} options={(['unsuccessful', 'successful'] as const).map((value) => ({ value, label: CROSSING_LABELS[value] }))} />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Observed on" type="date" max={today} value={date} onChange={setDate} error={submitted ? errors.observedAt : undefined} />
        <TextField label="Animals" inputMode="numeric" value={animals} onChange={setAnimals} error={submitted ? errors.animals : undefined} />
      </div>
      <SelectInput label="Event that shows it (optional)" value={eventId} onChange={setEventId} options={[{ value: '', label: 'No event' }, ...events.slice(0, 40).map((event) => ({ value: event.id, label: `${event.id} · ${event.type}` }))]} />
      <TextAreaField label="Note (optional)" value={note} onChange={setNote} rows={2} error={submitted ? errors.note : undefined} counter={`${note.length} / ${DETERRENT_CFG.noteMaxLength}`} />
    </RecordDialog>
  );
}
