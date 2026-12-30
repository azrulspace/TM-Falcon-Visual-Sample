import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { SearchSelect } from '@/components/common/SearchSelect';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { FIELD_TEAMS } from '@/features/field/config';
import { EvidencePicker } from '@/features/manualEvents/EvidencePicker';
import type { EvidenceFile } from '@/features/manualEvents/types';
import { calendarDate } from '@/features/threats/calendarDate';
import { formatEventDate, getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { ConditionBadge, InspectionStatusBadge } from './badges';
import { DETERRENT_CFG, DETERRENT_MESSAGES } from './config';
import { comparedChecks, IMPACT_CFG, statusOfCheck } from './impact';
import { DeterrentError } from './localAdapter';
import { localMinute, rollerName, validateDecision, validateInspection, validateObservation, validatePlan, validateResult } from './rules';
import { deterrentApi, useDeterrent } from './store';
import type { InspectionDecision, RollerCondition, RollerInspection, RollerRow } from './types';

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
      description="An Operator or an Admin then sets the date and the field team, asks you for more detail, or rejects it."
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
  { value: 'Confirmed', label: 'Schedule', hint: 'Set the date and the field team.' },
  { value: 'Returned', label: 'Return', hint: 'Ask the requester for more detail.' },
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
  const [team, setTeam] = useState<string>(FIELD_TEAMS[0]);
  const { submitted, saving, error, run } = useSave(open);
  useEffect(() => {
    if (!inspection) return;
    setTeam(FIELD_TEAMS[0]);
    setDecision('Confirmed');
    setCondition(null);
    setText(inspection.status === 'Returned' ? inspection.reason : '');
    setDate(localMinute(getServerNow()).slice(0, 10));
  }, [inspection]);
  if (!item) return null;

  const step = item.status === 'Requested' && canReview ? 'review' : item.status === 'Returned' && canInspect ? 'resend' : item.status === 'Confirmed' && canInspect ? 'result' : null;
  const today = localMinute(getServerNow()).slice(0, 10);
  const noteError = validateDecision(decision, text);
  const planErrors: ReturnType<typeof validatePlan> = decision === 'Confirmed' ? validatePlan({ date, team }, today) : {};
  const reasonError = validateInspection({ rollerKey: 'any', reason: text }).reason;
  const result = { condition, inspectedAt: date, findings: text };
  const resultErrors = validateResult(result, today);
  const valid = step === 'review' ? !noteError && !Object.keys(planErrors).length : step === 'resend' ? !reasonError : !Object.keys(resultErrors).length;
  const save = () =>
    run(valid, async () => {
      if (step === 'review') await deterrentApi.reviewInspection(item.id, decision, text, { date, team });
      else if (step === 'resend') await deterrentApi.resendInspection(item.id, text);
      else await deterrentApi.completeInspection(item.id, result);
      addToast('success', step === 'review' ? decision === 'Confirmed' ? `Scheduled ${item.id} for ${calendarDate(date)} with ${team}.` : `${decision} ${item.id}.` : step === 'resend' ? `Sent ${item.id} again.` : `Completed ${item.id}.`);
      onClose();
    });
  const facts: Array<[string, ReactNode]> = [
    ['Status', <InspectionStatusBadge key="status" status={item.status} />],
    ['Roller', rollerName(roller)],
    ['Requested by', `${item.requestedBy}, ${formatEventDate(item.requestedAt)}`],
    ['Reason', item.reason],
    ...(item.reviewedBy ? ([['Reviewed by', `${item.reviewedBy}, ${formatEventDate(item.reviewedAt)}`]] as Array<[string, ReactNode]>) : []),
    ...(item.plannedFor ? ([['Planned for', [calendarDate(item.plannedFor), item.assignedTeam].filter(Boolean).join(' with ')]] as Array<[string, ReactNode]>) : []),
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
      description={step === 'review' ? 'Choose what happens with this request.' : step === 'resend' ? 'It came back because more detail is needed. Add it and send the request again.' : step === 'result' ? 'Record what you found. The condition you choose is then shown on the roller.' : 'Why it was requested and what was found.'}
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
          {decision === 'Confirmed' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField label="Inspection date" type="date" min={today} value={date} onChange={setDate} error={submitted ? planErrors.date : undefined} />
              <SelectInput label="Field team" value={team} onChange={setTeam} options={FIELD_TEAMS.map((name) => ({ value: name, label: name }))} />
            </div>
          )}
          <TextAreaField label={decision === 'Confirmed' ? 'Note (optional)' : 'Why?'} value={text} onChange={setText} rows={2} counter={counter(text)} error={submitted ? noteError : undefined} />
        </>
      )}
      {step === 'resend' && <TextAreaField label="Why does it need an inspection?" value={text} onChange={setText} counter={counter(text)} error={submitted ? reasonError : undefined} />}
      {step === 'result' && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectInput label="Condition" value={condition ?? ''} onChange={(value) => setCondition((value || null) as RollerCondition | null)} error={submitted ? resultErrors.condition : undefined} options={[{ value: '', label: 'Choose a condition' }, ...DETERRENT_CFG.conditions.map((value) => ({ value, label: value }))]} />
            <TextField label="Inspection date" type="date" max={today} value={date} onChange={setDate} error={submitted ? resultErrors.inspectedAt : undefined} />
          </div>
          <TextAreaField label="Findings" value={text} onChange={setText} counter={counter(text)} error={submitted ? resultErrors.findings : undefined} />
        </>
      )}
    </RecordDialog>
  );
}

const PHASES = [
  { value: 'after' as const, label: 'After installation' },
  { value: 'before' as const, label: 'Before installation' },
];
const MINUTES = IMPACT_CFG.minutes.map((minutes) => ({ value: String(minutes), label: minutes < 60 ? `${minutes} minutes` : minutes === 60 ? '1 hour' : `${minutes / 60} hours` }));

/** What a person counts in one check. Shared by the check dialog and the record installation form. */
export interface CheckCounts {
  minutes: string;
  animals: string;
  damage: string;
}
export const EMPTY_COUNTS: CheckCounts = { minutes: '60', animals: '', damage: '' };
export const countsOf = (counts: CheckCounts) => ({ minutes: Number(counts.minutes), animals: counts.animals.trim() ? Number(counts.animals) : null, damage: counts.damage.trim() ? Number(counts.damage) : 0 });

/** Watching time, animals that crossed and new damage. */
export function CheckFields({ value, onChange, errors }: { value: CheckCounts; onChange: (value: CheckCounts) => void; errors: Partial<Record<'minutes' | 'animals' | 'damage', string>> }) {
  return (
    <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-3">
      <SelectInput label="Watched for" value={value.minutes} onChange={(minutes) => onChange({ ...value, minutes })} options={MINUTES} error={errors.minutes} />
      <TextField label="Animals that crossed" inputMode="numeric" placeholder="0" value={value.animals} onChange={(animals) => onChange({ ...value, animals })} error={errors.animals} />
      <TextField label="New bite marks or cuts" inputMode="numeric" placeholder="0" value={value.damage} onChange={(damage) => onChange({ ...value, damage })} error={errors.damage} />
    </div>
  );
}

/**
 * Record an effectiveness check: how many animals crossed while a person watched, before or after the
 * installation. The result is worked out from the numbers, so nobody has to judge it.
 */
export function CheckDialog({ open, onOpenChange, rollers, rollerKey, startPhase = 'after' }: { open: boolean; onOpenChange: (open: boolean) => void; rollers: RollerRow[]; rollerKey: string | null; startPhase?: 'before' | 'after' }) {
  const { addToast } = useToast();
  const { observations } = useDeterrent();
  const [key, setKey] = useState('');
  const [phase, setPhase] = useState<'before' | 'after'>('after');
  const [observedAt, setObservedAt] = useState('');
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<EvidenceFile | null>(null);
  const { submitted, saving, error, run } = useSave(open);
  const roller = rollers.find((row) => row.key === key);
  useEffect(() => {
    if (!open) return;
    setKey(rollerKey ?? '');
    setPhase(startPhase);
    setObservedAt(startPhase === 'before' ? '' : localMinute(getServerNow()));
    setCounts(EMPTY_COUNTS);
    setNote('');
    setPhoto(null);
  }, [open, rollerKey, startPhase]);
  const { before } = comparedChecks(observations.filter((item) => item.rollerKey === key));
  const numbers = countsOf(counts);
  const input = {
    rollerKey: key,
    phase,
    ...numbers,
    status: statusOfCheck({ phase, ...numbers, animals: numbers.animals ?? 0 }, before),
    observedAt,
    sourceEventId: '',
    note,
    imageName: photo?.name ?? null,
    videoName: null,
    photo: photo?.url ?? null,
  };
  const errors = validateObservation(input, localMinute(getServerNow()));
  // The day must be on the right side of the installation, or the comparison would be wrong.
  const day = observedAt.slice(0, 10);
  const wrongSide = roller && day ? (phase === 'before' ? day > roller.installedAt : day < roller.installedAt) : false;
  const dateError = wrongSide ? `This roller was installed on ${calendarDate(roller!.installedAt)}. Choose a day ${phase === 'before' ? 'up to' : 'from'} that date.` : submitted ? errors.observedAt : undefined;
  const photoError = photo && !photo.url ? DETERRENT_MESSAGES.imageInvalid : undefined;
  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Record a check"
      description="Watch the cable, count the animals that cross it, and enter the numbers here. The result is worked out for you."
      error={error}
      saving={saving}
      submitLabel="Save check"
      onSubmit={() =>
        void run(!Object.keys(errors).length && !wrongSide && !photoError, async () => {
          await deterrentApi.recordObservation(input);
          addToast('success', `Saved the ${phase} check of ${roller?.code ?? 'the roller'}.`);
          onOpenChange(false);
        })
      }
    >
      <RollerField rollers={rollers} value={key} onChange={setKey} error={submitted ? errors.rollerKey : undefined} />
      <div className="flex flex-col gap-1.5">
        <span id="check-phase" className="font-semibold text-foreground">Was this before or after the rollers went on?</span>
        <SegmentedRadio labelledBy="check-phase" options={PHASES} value={phase} onChange={setPhase} className="w-fit" />
      </div>
      <TextField label="Date and time" type="datetime-local" max={localMinute(getServerNow())} value={observedAt} onChange={setObservedAt} error={dateError} />
      <CheckFields value={counts} onChange={setCounts} errors={submitted ? errors : { damage: errors.damage }} />
      <TextAreaField label="Note (optional)" value={note} onChange={setNote} rows={2} counter={counter(note)} error={errors.note} />
      <EvidencePicker kind="photo" maxEdge={1024} value={photo} onChange={setPhoto} error={photoError} />
    </RecordDialog>
  );
}
