import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { SearchSelect } from '@/components/common/SearchSelect';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import type { FalconEvent } from '@/data/events';
import { calendarDate } from '@/features/threats/calendarDate';
import { formatEventDate, getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { ConditionBadge, InspectionStatusBadge } from './badges';
import { DETERRENT_CFG, DETERRENT_MESSAGES, OBSERVATION_LABELS } from './config';
import { DeterrentError } from './localAdapter';
import { localMinute, rollerName, validateDecision, validateInspection, validateObservation, validateResult } from './rules';
import { deterrentApi, useDeterrent } from './store';
import type { InspectionDecision, ObservationStatus, RollerCondition, RollerInspection, RollerRow } from './types';

const counter = (text: string) => `${text.length} / ${DETERRENT_CFG.textMaxLength}`;

/** The frame, save state and error of the record dialogs. */
function RecordDialog({ open, onOpenChange, title, description, error, saving, submitLabel, onSubmit, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: ReactNode; description: string; error: string | null; saving: boolean; /** Left out when there is nothing to save. */ submitLabel?: string; onSubmit?: () => void; children: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-lg">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-sm font-semibold text-foreground">{title}</DialogTitle>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 text-xs">
          {error && (
            <p role="alert" className="rounded-lg border border-status-offline-border bg-status-offline-tint px-3 py-2 text-destructive">
              {error}
            </p>
          )}
          {children}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="h-9 px-3.5 text-xs">
            {submitLabel ? 'Cancel' : 'Close'}
          </Button>
          {submitLabel && (
            <Button onClick={onSubmit} disabled={saving} className="h-9 px-4 text-xs font-semibold">
              {saving ? 'Saving...' : submitLabel}
            </Button>
          )}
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

/** Roller select, searched by roller code or cable span. */
function RollerField({ rollers, value, onChange, error }: { rollers: RollerRow[]; value: string; onChange: (key: string) => void; error?: string }) {
  const options = useMemo(() => rollers.map((row) => ({ value: row.key, label: rollerName(row) })), [rollers]);
  return <SearchSelect label="Roller" value={value} onChange={onChange} options={options} placeholder="Search by roller or cable span" emptyText="No roller matches." error={error} />;
}

/** Ask for an inspection of a roller. A reviewer decides what happens next. */
export function RequestInspectionDialog({ open, onOpenChange, rollers, rollerKey }: { open: boolean; onOpenChange: (open: boolean) => void; rollers: RollerRow[]; /** Chosen already when the dialog opens from a roller page. */ rollerKey: string | null }) {
  const { addToast } = useToast();
  const { inspections } = useDeterrent();
  const [key, setKey] = useState('');
  const [reason, setReason] = useState('');
  const { submitted, saving, error, run } = useSave(open);
  useEffect(() => {
    if (!open) return;
    setKey(rollerKey ?? '');
    setReason('');
  }, [open, rollerKey]);
  const errors = validateInspection({ rollerKey: key, reason }, inspections);
  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Request an inspection"
      description="A reviewer confirms it needs maintenance, returns it to you, or rejects it."
      error={error}
      saving={saving}
      submitLabel="Request inspection"
      onSubmit={() =>
        void run(!Object.keys(errors).length, async () => {
          const saved = await deterrentApi.requestInspection({ rollerKey: key, reason });
          addToast('success', `Requested ${saved.id}.`);
          onOpenChange(false);
        })
      }
    >
      <RollerField rollers={rollers} value={key} onChange={setKey} error={submitted || errors.rollerKey === DETERRENT_MESSAGES.openInspection ? errors.rollerKey : undefined} />
      <TextAreaField label="Why does it need an inspection?" value={reason} onChange={setReason} counter={counter(reason)} error={submitted ? errors.reason : undefined} />
    </RecordDialog>
  );
}

const DECISIONS: Array<{ value: InspectionDecision; label: string; hint: string }> = [
  { value: 'Confirmed', label: 'Confirm', hint: 'It needs maintenance.' },
  { value: 'Returned', label: 'Return', hint: 'Ask for more detail.' },
  { value: 'Rejected', label: 'Reject', hint: 'No inspection is needed.' },
];

/** Radio choices as bordered rows, one under the other. */
function Choices<T extends string>({ legend, value, onChange, options, error }: { legend: string; value: T | null; onChange: (value: T) => void; options: ReadonlyArray<{ value: T; label: string; hint?: string }>; error?: string }) {
  const name = useId();
  return (
    <fieldset className="space-y-1.5">
      <legend className="mb-1.5 font-semibold text-foreground">{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className={cn('flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-1.5 transition-colors hover:bg-muted', value === option.value ? 'border-ring bg-muted' : 'border-input')}>
          <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} className="size-3.5 shrink-0 accent-primary" />
          <span className="font-medium text-foreground">{option.label}</span>
          {option.hint && <span className="text-muted-foreground">{option.hint}</span>}
        </label>
      ))}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/**
 * One inspection with everything recorded on it, and the step it waits for: the review of a
 * request, the new reason of a returned one, or the result of a confirmed one.
 */
export function InspectionDialog({ inspection, onClose, roller, canReview, canInspect }: { inspection: RollerInspection | null; onClose: () => void; roller: RollerRow; canReview: boolean; canInspect: boolean }) {
  const { addToast } = useToast();
  const open = inspection !== null;
  // Keeps the last record on screen while the dialog closes.
  const last = useRef(inspection);
  if (inspection) last.current = inspection;
  const item = last.current;
  const [decision, setDecision] = useState<InspectionDecision>('Confirmed');
  const [condition, setCondition] = useState<RollerCondition | null>(null);
  const [text, setText] = useState('');
  const [date, setDate] = useState('');
  const { submitted, saving, error, run } = useSave(open);
  useEffect(() => {
    if (!inspection) return;
    setDecision('Confirmed');
    setCondition(null);
    setText(inspection.status === 'Returned' ? inspection.reason : '');
    setDate(localMinute(getServerNow()).slice(0, 10));
  }, [inspection]);
  if (!item) return null;

  const step = item.status === 'Requested' && canReview ? 'review' : item.status === 'Returned' && canInspect ? 'resend' : item.status === 'Confirmed' && canInspect ? 'result' : null;
  const noteError = validateDecision(decision, text);
  const reasonError = validateInspection({ rollerKey: 'any', reason: text }).reason;
  const result = { condition, inspectedAt: date, findings: text };
  const resultErrors = validateResult(result, localMinute(getServerNow()).slice(0, 10));
  const valid = step === 'review' ? !noteError : step === 'resend' ? !reasonError : !Object.keys(resultErrors).length;
  const save = () =>
    run(valid, async () => {
      if (step === 'review') await deterrentApi.reviewInspection(item.id, decision, text);
      else if (step === 'resend') await deterrentApi.resendInspection(item.id, text);
      else await deterrentApi.completeInspection(item.id, result);
      addToast('success', step === 'review' ? `${decision} ${item.id}.` : step === 'resend' ? `Sent ${item.id} again.` : `Completed ${item.id}.`);
      onClose();
    });
  const facts: Array<[string, ReactNode]> = [
    ['Status', <InspectionStatusBadge key="status" status={item.status} />],
    ['Roller', rollerName(roller)],
    ['Requested by', `${item.requestedBy}, ${formatEventDate(item.requestedAt)}`],
    ['Reason', item.reason],
    ...(item.reviewedBy ? ([['Reviewed by', `${item.reviewedBy}, ${formatEventDate(item.reviewedAt)}`]] as Array<[string, ReactNode]>) : []),
    ...(item.reviewNote ? ([['Review note', item.reviewNote]] as Array<[string, ReactNode]>) : []),
    ...(item.status === 'Completed'
      ? ([
          ['Inspected', `${calendarDate(item.inspectedAt!)} by ${item.inspectedBy}`],
          ['Condition', <ConditionBadge key="condition" condition={item.condition} />],
          ['Findings', item.findings],
        ] as Array<[string, ReactNode]>)
      : []),
  ];
  return (
    <RecordDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={
        <>
          Inspection <span className="font-mono">{item.id}</span>
        </>
      }
      description={step === 'review' ? 'Confirm that it needs maintenance, return it, or reject it.' : step === 'resend' ? 'The reviewer returned it. Add what is missing and send it again.' : step === 'result' ? 'Record what the inspection found. It becomes the condition of the roller.' : 'What was asked and what was found.'}
      error={error}
      saving={saving}
      submitLabel={step === 'review' ? DECISIONS.find((entry) => entry.value === decision)!.label : step === 'resend' ? 'Send again' : step === 'result' ? 'Complete inspection' : undefined}
      onSubmit={() => void save()}
    >
      <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-2">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      {step === 'review' && (
        <>
          <Choices legend="Decision" value={decision} onChange={setDecision} options={DECISIONS} />
          <TextAreaField label={decision === 'Confirmed' ? 'Note (optional)' : 'Why?'} value={text} onChange={setText} rows={2} counter={counter(text)} error={submitted ? noteError : undefined} />
        </>
      )}
      {step === 'resend' && <TextAreaField label="Why does it need an inspection?" value={text} onChange={setText} counter={counter(text)} error={submitted ? reasonError : undefined} />}
      {step === 'result' && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectInput label="Condition" value={condition ?? ''} onChange={(value) => setCondition((value || null) as RollerCondition | null)} error={submitted ? resultErrors.condition : undefined} options={[{ value: '', label: 'Choose a condition' }, ...DETERRENT_CFG.conditions.map((value) => ({ value, label: value }))]} />
            <TextField label="Inspection date" type="date" max={localMinute(getServerNow()).slice(0, 10)} value={date} onChange={setDate} error={submitted ? resultErrors.inspectedAt : undefined} />
          </div>
          <TextAreaField label="Findings" value={text} onChange={setText} counter={counter(text)} error={submitted ? resultErrors.findings : undefined} />
        </>
      )}
    </RecordDialog>
  );
}

/** A native file field with its rule under the label. Only the file name is kept in the prototype. */
function FileField({ label, hint, accept, types, maxBytes, message, onChange }: { label: string; hint: string; accept: string; types: readonly string[]; maxBytes: number; message: string; onChange: (name: string | null, error: boolean) => void }) {
  const id = useId();
  const [error, setError] = useState(false);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-semibold text-foreground">
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        aria-describedby={`${id}-hint`}
        aria-invalid={error}
        onChange={(event) => {
          const file = event.target.files?.[0];
          const invalid = Boolean(file && (!types.includes(file.type) || file.size > maxBytes));
          setError(invalid);
          onChange(file && !invalid ? file.name : null, invalid);
        }}
        className={cn(
          'block w-full cursor-pointer rounded-md border bg-background text-xs text-muted-foreground file:mr-3 file:h-9 file:cursor-pointer file:border-0 file:border-r file:border-solid file:border-border file:bg-muted file:px-3 file:text-xs file:font-medium file:text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary',
          error ? 'border-destructive' : 'border-input',
        )}
      />
      <p id={`${id}-hint`} className={error ? 'text-destructive' : 'text-muted-foreground'} role={error ? 'alert' : undefined}>
        {error ? message : hint}
      </p>
    </div>
  );
}

const OBSERVATION_OPTIONS = (Object.keys(OBSERVATION_LABELS) as ObservationStatus[]).map((value) => ({ value, label: OBSERVATION_LABELS[value] }));

/** Record what was seen at a roller. The person who records it decides whether the protection works. */
export function ObservationDialog({ open, onOpenChange, rollers, rollerKey, events }: { open: boolean; onOpenChange: (open: boolean) => void; rollers: RollerRow[]; rollerKey: string | null; events: FalconEvent[] }) {
  const { addToast } = useToast();
  const [key, setKey] = useState('');
  const [eventId, setEventId] = useState('');
  const [observedAt, setObservedAt] = useState('');
  const [animals, setAnimals] = useState('');
  const [status, setStatus] = useState<ObservationStatus | null>(null);
  const [note, setNote] = useState('');
  const [image, setImage] = useState<{ name: string | null; invalid: boolean }>({ name: null, invalid: false });
  const [video, setVideo] = useState<{ name: string | null; invalid: boolean }>({ name: null, invalid: false });
  const { submitted, saving, error, run } = useSave(open);
  useEffect(() => {
    if (!open) return;
    setKey(rollerKey ?? '');
    setEventId('');
    setObservedAt(localMinute(getServerNow()));
    setAnimals('');
    setStatus(null);
    setNote('');
    setImage({ name: null, invalid: false });
    setVideo({ name: null, invalid: false });
  }, [open, rollerKey]);
  const eventOptions = useMemo(() => events.map((event) => ({ value: event.id, label: `${event.id} · ${event.type}`, detail: formatEventDate(event.captured) })), [events]);
  const input = { rollerKey: key, status, observedAt, animals: animals.trim() ? Number(animals) : null, sourceEventId: eventId, note, imageName: image.name, videoName: video.name };
  const errors = validateObservation(input, localMinute(getServerNow()));
  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Record observation"
      description="Record what you saw. You decide whether the protection works."
      error={error}
      saving={saving}
      submitLabel="Record observation"
      onSubmit={() =>
        void run(!Object.keys(errors).length && !image.invalid && !video.invalid, async () => {
          const saved = await deterrentApi.recordObservation(input);
          addToast('success', `Recorded ${saved.id}.`);
          onOpenChange(false);
        })
      }
    >
      <RollerField rollers={rollers} value={key} onChange={setKey} error={submitted ? errors.rollerKey : undefined} />
      <SearchSelect label="Event" value={eventId} onChange={setEventId} options={eventOptions} placeholder="Search by event code or type" emptyText="No event matches." error={submitted ? errors.sourceEventId : undefined} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Observed at" type="datetime-local" max={localMinute(getServerNow())} value={observedAt} onChange={setObservedAt} error={submitted ? errors.observedAt : undefined} />
        <TextField label="Animals seen" inputMode="numeric" placeholder="0" value={animals} onChange={setAnimals} error={submitted ? errors.animals : undefined} />
      </div>
      <Choices legend="Status" value={status} onChange={setStatus} options={OBSERVATION_OPTIONS} error={submitted ? errors.status : undefined} />
      <TextAreaField label="What did you see?" value={note} onChange={setNote} counter={counter(note)} error={submitted ? errors.note : undefined} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FileField label="Image (optional)" hint="JPEG or PNG, up to 10 MB." accept="image/jpeg,image/png" types={['image/jpeg', 'image/png']} maxBytes={DETERRENT_CFG.imageMaxBytes} message={DETERRENT_MESSAGES.imageInvalid} onChange={(name, invalid) => setImage({ name, invalid })} />
        <FileField label="Video (optional)" hint="MP4 or MOV, up to 100 MB." accept="video/mp4,video/quicktime" types={['video/mp4', 'video/quicktime']} maxBytes={DETERRENT_CFG.videoMaxBytes} message={DETERRENT_MESSAGES.videoInvalid} onChange={(name, invalid) => setVideo({ name, invalid })} />
      </div>
    </RecordDialog>
  );
}
