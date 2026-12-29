import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useAppContext } from '@/contexts/AppContext';
import { useToast } from '@/contexts/ToastContext';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { useFieldActions } from './actions';
import { BLOCKED_REASONS, validateBlocked } from './blocked';
import { FIELD_CFG } from './config';
import { PhotoTile } from './media';
import { ChoiceRow, FIELD_TEXTAREA, FieldAlert, FieldGroup, PRIMARY, TASK_ACTION } from './parts';
import { FIELD_PATHS } from './paths';
import type { Task } from './types';
import { type BlockedDraft, EMPTY_BLOCKED, useDraft } from './useDraft';

/** The way out of a task that cannot be done: why, a photo if it helps, and it goes to the Operator. The task stays open. */
export function CantDo({ task }: { task: Task }) {
  const navigate = useNavigate();
  const { accountLabel, actor } = useAppContext();
  const { addToast } = useToast();
  const { sendBlocked } = useFieldActions();
  const { draft, patch, clear } = useDraft<BlockedDraft>(`cant:${task.id}`, () => EMPTY_BLOCKED);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    const problem = validateBlocked(draft);
    setError(problem ?? null);
    if (problem) return;
    setSaving(true);
    try {
      const title = TASK_ACTION[task.type];
      const result = await sendBlocked({ input: { taskId: task.id, title, place: task.place, ...draft }, actor: { name: actor.name, role: getRoleFromAccountLabel(accountLabel) } }, `Could not do: ${title}`);
      clear();
      addToast('success', result.queued ? 'Saved on this device. It goes to the Operator when there is signal.' : 'Sent to the Operator. The task stays open.');
      navigate(FIELD_PATHS.tasks);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'It was not sent. Try again.');
      setSaving(false);
    }
  };

  return (
    <Sheet>
      <SheetTrigger render={<button type="button" className="h-11 rounded-md px-3 text-xs font-medium text-link hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary" />}>Can't do this task?</SheetTrigger>
      <SheetContent side="bottom" className="mx-auto flex max-h-[90dvh] w-full max-w-[480px] flex-col gap-0 rounded-t-xl p-0">
        <div className="px-4 pb-3 pr-14 pt-5">
          <SheetTitle className="type-18 font-semibold text-foreground">Why can't you do it?</SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">The task stays open. The Operator reads the reason and sets a new date.</SheetDescription>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          <div role="radiogroup" aria-label="Reason" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            {BLOCKED_REASONS.map((reason) => (
              <ChoiceRow
                key={reason}
                active={draft.reason === reason}
                onChoose={() => {
                  setError(null);
                  patch({ reason });
                }}
                title={reason}
              />
            ))}
          </div>
          {draft.reason && (
            <>
              <FieldGroup label={draft.reason === 'Something else' ? 'What is it?' : 'Note (optional)'} htmlFor="cant-note">
                <textarea id="cant-note" rows={2} maxLength={FIELD_CFG.noteMaxLength} value={draft.note} onChange={(event) => patch({ note: event.target.value })} className={FIELD_TEXTAREA} />
              </FieldGroup>
              <PhotoTile label="Photo (optional)" value={draft.photo} onChange={(photo) => patch({ photo })} />
            </>
          )}
          {error && <FieldAlert>{error}</FieldAlert>}
        </div>
        <div className="flex border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => void send()} disabled={saving} className={PRIMARY}>
            {saving ? 'Sending...' : 'Send to Operator'}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
