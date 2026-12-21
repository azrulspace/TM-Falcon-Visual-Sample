import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DETERRENT_CFG } from '@/features/deterrent/config';
import { openInspection, validateInspection } from '@/features/deterrent/rules';
import { useDeterrent } from '@/features/deterrent/store';
import { useFieldActions } from '../actions';
import { useSiteRollers } from '../hooks';
import { ActionBar, FIELD_TEXTAREA, FieldAlert, FieldCard, FieldGroup, PrimaryLink, SecondaryLink, SentScreen, stillNeeded, SubmitButton } from '../parts';
import { FIELD_PATHS } from '../paths';
import { RollerPicker } from '../RollerPicker';

const NEEDS = { rollerKey: 'the roller', reason: 'the reason' } as const;

/** Ask to check a roller: which one, and why. It then waits under Tasks until someone sets a date. */
export default function FieldNewInspection() {
  const [params] = useSearchParams();
  const rollers = useSiteRollers();
  const { inspections } = useDeterrent();
  const { sendInspectionRequest } = useFieldActions();
  const isBlocked = (key: string) => (openInspection(inspections, key) ? 'Already has an open inspection' : null);
  const asked = params.get('roller');
  const [rollerKey, setRollerKey] = useState<string | null>(asked && !isBlocked(asked) ? asked : null);
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string | null } | null>(null);
  const errors = validateInspection({ rollerKey: rollerKey ?? '', reason });
  const missing = (Object.keys(errors) as Array<keyof typeof NEEDS>).map((key) => NEEDS[key]);
  const roller = rollers.find((row) => row.key === rollerKey);

  const submit = async () => {
    setSubmitted(true);
    if (missing.length || !rollerKey) return;
    setSaving(true);
    setError(null);
    try {
      const result = await sendInspectionRequest({ rollerKey, reason }, `Inspection request for ${roller?.code ?? 'a roller'}`);
      setSent({ id: result.queued ? null : result.result.id });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request was not sent. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (sent)
    return (
      <SentScreen
        queued={!sent.id}
        title="Request sent"
        actions={
          <>
            {sent.id && <SecondaryLink to={FIELD_PATHS.inspection(sent.id)}>Set a date now</SecondaryLink>}
            <PrimaryLink to={FIELD_PATHS.home}>Done</PrimaryLink>
          </>
        }
      >
        <p>
          <span className="font-mono text-foreground">{sent.id}</span> for {roller?.code} needs a date. Your team or an Operator can set it.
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
          <RollerPicker rollers={rollers} value={rollerKey} onChange={setRollerKey} blocked={isBlocked} />
        </FieldGroup>
      </FieldCard>
      <FieldCard>
        <FieldGroup label="What is wrong?" htmlFor="inspection-reason" error={submitted ? errors.reason : undefined}>
          <textarea id="inspection-reason" rows={3} maxLength={DETERRENT_CFG.textMaxLength} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Example: the roller hangs loose on one side." className={FIELD_TEXTAREA} />
        </FieldGroup>
      </FieldCard>
      {error && <FieldAlert>{error}</FieldAlert>}
      <ActionBar note={stillNeeded(missing)}>
        <SubmitButton saving={saving} savingLabel="Sending...">
          Send request
        </SubmitButton>
      </ActionBar>
    </form>
  );
}
