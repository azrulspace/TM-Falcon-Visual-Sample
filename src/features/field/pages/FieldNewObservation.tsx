import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { localMinute, validateObservation } from '@/features/deterrent/rules';
import type { NewObservationInput, ObservationStatus } from '@/features/deterrent/types';
import { getServerNow } from '@/lib/dateTime';
import { useFieldActions } from '../actions';
import { FIELD_CFG } from '../config';
import { useSiteRollers } from '../hooks';
import { ActionBar, ChoiceRow, FIELD_TEXTAREA, FieldAlert, FieldCard, FieldGroup, PrimaryLink, SecondaryLink, SentScreen, stillNeeded, Stepper, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { RollerPicker } from '../RollerPicker';

const RESULTS: ReadonlyArray<{ value: ObservationStatus; label: string; hint: string }> = [
  { value: 'successful', label: 'Successful', hint: 'Animals turned back or stayed away' },
  { value: 'unsuccessful', label: 'Unsuccessful', hint: 'An animal still crossed the cable' },
  { value: 'under_observation', label: 'Under observation', hint: 'Too early to say' },
];
const NEEDS: Partial<Record<keyof ReturnType<typeof validateObservation>, string>> = { rollerKey: 'the roller', status: 'the result', note: 'what you saw', animals: 'how many animals' };

/** Whether a roller keeps animals off, as seen on site. Each observation counts in Effectiveness. */
export default function FieldNewObservation() {
  const [params] = useSearchParams();
  const rollers = useSiteRollers();
  const { sendObservation } = useFieldActions();
  const [rollerKey, setRollerKey] = useState<string | null>(params.get('roller') ?? (rollers.length === 1 ? rollers[0].key : null));
  const [status, setStatus] = useState<ObservationStatus | null>(null);
  const [animals, setAnimals] = useState<number | null>(0);
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string | null } | null>(null);
  const roller = rollers.find((row) => row.key === rollerKey);
  const input: NewObservationInput = { rollerKey: roller?.key ?? '', status, observedAt: localMinute(getServerNow()), animals, sourceEventId: '', note: note.trim(), imageName: null, videoName: null, fromField: true };
  const errors = validateObservation(input, input.observedAt);
  const missing = (Object.keys(errors) as Array<keyof typeof errors>).map((key) => NEEDS[key] ?? key);

  const submit = async () => {
    setSubmitted(true);
    if (missing.length) return;
    setSaving(true);
    setError(null);
    try {
      const result = await sendObservation(input, `Observation of ${roller?.code ?? 'a roller'}`);
      setSent({ id: result.queued ? null : result.result.id });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The observation was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (sent)
    return (
      <SentScreen
        queued={!sent.id}
        title="Observation saved"
        actions={
          <>
            {roller?.cableId && <SecondaryLink to={FIELD_PATHS.span(roller.cableId)}>View cable</SecondaryLink>}
            <PrimaryLink to={FIELD_PATHS.home}>Done</PrimaryLink>
          </>
        }
      >
        <p>
          <span className="font-mono text-foreground">{sent.id}</span> for {roller?.code} now counts in Effectiveness.
        </p>
      </SentScreen>
    );

  return (
    <form
      noValidate
      className="flex flex-1 flex-col gap-4 animate-in fade-in duration-200"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <FieldCard>
        <FieldGroup label="Which roller?" error={submitted ? errors.rollerKey : undefined}>
          <RollerPicker rollers={rollers} value={rollerKey} onChange={setRollerKey} />
        </FieldGroup>
      </FieldCard>
      <FieldCard>
        <div className="space-y-5">
          <FieldGroup label="Does the roller work?" error={submitted ? errors.status : undefined}>
            <div role="radiogroup" aria-label="Does the roller work?" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
              {RESULTS.map((option) => (
                <ChoiceRow key={option.value} active={option.value === status} onChoose={() => setStatus(option.value)} title={option.label} detail={option.hint} />
              ))}
            </div>
          </FieldGroup>
          <FieldGroup label="Animals that crossed" htmlFor="animals" error={submitted ? errors.animals : undefined}>
            <Stepper id="animals" value={animals} onChange={setAnimals} min={0} max={999} noun="animal" />
          </FieldGroup>
          <FieldGroup label="What did you see?" htmlFor="observation-note" error={submitted ? errors.note : undefined}>
            <textarea id="observation-note" rows={3} maxLength={FIELD_CFG.noteMaxLength} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Example: a monkey stopped at the roller and climbed down." className={FIELD_TEXTAREA} />
          </FieldGroup>
        </div>
      </FieldCard>
      {error && <FieldAlert>{error}</FieldAlert>}
      <ActionBar note={stillNeeded(missing)}>
        <SubmitButton saving={saving} savingLabel="Saving...">
          Save observation
        </SubmitButton>
      </ActionBar>
    </form>
  );
}
