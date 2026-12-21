import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/contexts/ToastContext';
import { useAssetsSnapshot } from '@/features/assets/hooks';
import { OBSERVATION_LABELS } from '@/features/deterrent/config';
import { crossingSummary, localMinute, protectedCables } from '@/features/deterrent/rules';
import { useDeterrent, useRollers } from '@/features/deterrent/store';
import type { ObservationStatus } from '@/features/deterrent/types';
import { formatAbsoluteMYT, getServerNow } from '@/lib/dateTime';
import { EMPTY_VALUE } from '@/lib/utils';
import { useFieldActions } from '../actions';
import { FIELD_CFG } from '../config';
import { ChipGroup, FieldAlert, FieldCard, FieldGroup, QueuedNotice } from '../parts';
import { FIELD_PATHS } from '../paths';

const RESULTS: ReadonlyArray<{ value: ObservationStatus; label: string }> = [
  { value: 'successful', label: 'Successful' },
  { value: 'unsuccessful', label: 'Unsuccessful' },
  { value: 'under_observation', label: 'Under observation' },
];

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="type-18 font-mono font-bold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

/**
 * One cable span: its rollers, its observations, and the form that records whether the rollers
 * kept the animals off. Each observation counts in Effectiveness.
 */
export default function FieldSpan() {
  const { cableId } = useParams();
  const { addToast } = useToast();
  const { cables } = useAssetsSnapshot();
  const rollers = useRollers();
  const { observations } = useDeterrent();
  const { sendObservation } = useFieldActions();
  const cable = cables.find((item) => item.id === cableId);
  const own = useMemo(() => rollers.filter((row) => row.cableId === cableId), [rollers, cableId]);
  const line = protectedCables(own)[0];
  const keys = new Set(own.map((row) => row.key));
  const spanObservations = observations.filter((item) => keys.has(item.rollerKey));
  const summary = crossingSummary(spanObservations);

  const [rollerKey, setRollerKey] = useState<string | null>(null);
  const [status, setStatus] = useState<ObservationStatus | null>(null);
  const [animals, setAnimals] = useState('0');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);

  if (!cable) return <Navigate to={FIELD_PATHS.home} replace />;
  const chosenKey = rollerKey ?? own[0]?.key ?? null;
  const animalCount = animals.trim() === '' ? null : Number(animals);
  const problems = {
    roller: chosenKey ? undefined : 'This span has no roller yet.',
    status: status ? undefined : 'Choose the result of the observation.',
    animals: animalCount === null || !Number.isInteger(animalCount) || animalCount < 0 ? 'Enter the number of animals, 0 or more.' : undefined,
    note: !note.trim() ? 'Write what you saw.' : note.length > FIELD_CFG.noteMaxLength ? 'A note can have up to 500 characters.' : undefined,
  };
  const invalid = Object.values(problems).some(Boolean);

  const submit = async () => {
    setSubmitted(true);
    if (invalid || !chosenKey) return;
    setSaving(true);
    setError(null);
    try {
      const result = await sendObservation(
        { rollerKey: chosenKey, status, observedAt: localMinute(getServerNow()), animals: animalCount, sourceEventId: '', note: note.trim(), imageName: null, videoName: null, fromField: true },
        `Observation span ${cable.spanLabel ?? cable.code}`,
      );
      if (result.queued) {
        setQueued(true);
      } else {
        addToast('success', `Saved observation ${result.result.id}. Effectiveness is updated.`);
      }
      setStatus(null);
      setAnimals('0');
      setNote('');
      setSubmitted(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The observation was not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <FieldCard title={`Span ${cable.spanLabel ?? cable.code}`} icon={<Shield className="size-4 text-foreground" strokeWidth={1.5} />}>
        <p className="mb-3 text-xs text-muted-foreground">{cable.name || cable.code}</p>
        <div className="grid grid-cols-3 gap-2">
          <Figure label="Roller" value={String(line?.rollers ?? 0)} />
          <Figure label="Protected" value={line ? `${Math.round(line.lengthM * 10) / 10} m` : EMPTY_VALUE} />
          <Figure label="Success rate" value={summary.successRate === null ? EMPTY_VALUE : `${summary.successRate}%`} />
        </div>
        {own.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            Roller: <span className="font-mono">{own.map((row) => row.code).join(', ')}</span>
          </p>
        )}
      </FieldCard>

      <FieldCard title="Record observation">
        {queued && <div className="mb-3"><QueuedNotice what="This observation" /></div>}
        {error && <div className="mb-3"><FieldAlert>{error}</FieldAlert></div>}
        {own.length === 0 ? (
          <p className="text-xs text-muted-foreground">This span has no roller yet. Observations are recorded after installation.</p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {own.length > 1 && (
              <FieldGroup label="Roller" error={submitted ? problems.roller : undefined}>
                <ChipGroup label="Roller" value={chosenKey} onChange={setRollerKey} options={own.map((row) => ({ value: row.key, label: row.code }))} />
              </FieldGroup>
            )}
            <FieldGroup label="Result" error={submitted ? problems.status : undefined}>
              <ChipGroup label="Result" value={status} onChange={setStatus} options={RESULTS} />
            </FieldGroup>
            <FieldGroup label="Animals crossing" htmlFor="animals" error={submitted ? problems.animals : undefined}>
              <input
                id="animals"
                inputMode="numeric"
                value={animals}
                onChange={(event) => setAnimals(event.target.value.replace(/\D/g, ''))}
                className="h-11 w-28 rounded-lg border border-input bg-background px-3 font-mono text-sm tabular-nums text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
              />
            </FieldGroup>
            <FieldGroup label="Note" htmlFor="observation-note" error={submitted ? problems.note : undefined}>
              <textarea
                id="observation-note"
                rows={2}
                value={note}
                placeholder="Example: a monkey stopped at the roller and climbed down."
                onChange={(event) => setNote(event.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
              />
            </FieldGroup>
            <Button type="submit" disabled={saving} className="h-11 w-full text-sm font-semibold">
              {saving ? 'Saving...' : 'Save observation'}
            </Button>
          </form>
        )}
      </FieldCard>

      <FieldCard title="Observation history">
        {spanObservations.length ? (
          <ul className="space-y-3">
            {spanObservations.map((item) => (
              <li key={item.id} className="border-l-2 border-border pl-3 text-xs">
                <p className="font-semibold text-foreground">
                  {OBSERVATION_LABELS[item.status]} · {item.animals} hewan
                </p>
                <p className="text-muted-foreground">
                  {item.by}
                  {item.role ? ` as ${item.role}` : ''} · {formatAbsoluteMYT(item.observedAt)}
                </p>
                {item.note && <p className="mt-0.5 text-foreground">{item.note}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No observations on this span yet.</p>
        )}
      </FieldCard>
    </div>
  );
}
