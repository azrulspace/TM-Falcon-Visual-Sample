import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IMPACT_CFG, impactResult, RESULT_LABELS, statusOfCounts } from '@/features/deterrent/impact';
import { localMinute, validateObservation } from '@/features/deterrent/rules';
import type { CrossingObservation, NewObservationInput } from '@/features/deterrent/types';
import { watchedText } from '@/features/deterrent/watchedText';
import { getServerNow } from '@/lib/dateTime';
import { useFieldActions } from '../actions';
import { FIELD_CFG } from '../config';
import { useSiteRollers } from '../hooks';
import { ActionBar, ChipGroup, FIELD_TEXTAREA, FieldAlert, FieldCard, FieldGroup, PrimaryLink, SecondaryLink, SentScreen, stillNeeded, Stepper, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { RollerPicker } from '../RollerPicker';

const MINUTES = IMPACT_CFG.minutes.map((minutes) => ({ value: String(minutes), label: watchedText(minutes) }));
const NEEDS: Partial<Record<keyof ReturnType<typeof validateObservation>, string>> = { rollerKey: 'the roller', note: 'what you saw', turnedBack: 'how many turned back', animals: 'how many got across' };

/** How many animals a roller turned back, as seen on site. Each observation counts in Effectiveness. */
export default function FieldNewObservation() {
  const [params] = useSearchParams();
  const rollers = useSiteRollers();
  const { sendObservation } = useFieldActions();
  const [rollerKey, setRollerKey] = useState<string | null>(params.get('roller') ?? (rollers.length === 1 ? rollers[0].key : null));
  const [minutes, setMinutes] = useState('30');
  const [turnedBack, setTurnedBack] = useState<number | null>(0);
  const [animals, setAnimals] = useState<number | null>(0);
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string | null } | null>(null);
  const roller = rollers.find((row) => row.key === rollerKey);
  const counts = { turnedBack: turnedBack ?? -1, animals: animals ?? 0 };
  // The counts give the result, so nobody has to judge it.
  const input: NewObservationInput = { rollerKey: roller?.key ?? '', status: statusOfCounts(counts), observedAt: localMinute(getServerNow()), minutes: Number(minutes), turnedBack: counts.turnedBack, animals, sourceEventId: '', note: note.trim(), imageName: null, videoName: null, fromField: true };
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
          <FieldGroup label="How long did you watch?">
            <ChipGroup label="How long did you watch?" options={MINUTES} value={minutes} onChange={setMinutes} />
          </FieldGroup>
          <FieldGroup label="Animals that turned back" htmlFor="turned-back" error={submitted ? errors.turnedBack : undefined}>
            <Stepper id="turned-back" value={turnedBack} onChange={setTurnedBack} min={0} max={999} noun="animal turned back" />
          </FieldGroup>
          <FieldGroup label="Animals that got across" htmlFor="animals" error={submitted ? errors.animals : undefined}>
            <Stepper id="animals" value={animals} onChange={setAnimals} min={0} max={999} noun="animal got across" />
          </FieldGroup>
          <p role="status" className="rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
            {turnedBack || animals ? `Result of this visit: ${RESULT_LABELS[impactResult([input as CrossingObservation])]}` : 'No animals seen. This visit does not change the result.'}
          </p>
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
