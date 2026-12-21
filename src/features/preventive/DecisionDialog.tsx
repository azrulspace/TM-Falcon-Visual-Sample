import { useEffect, useState } from 'react';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { calendarDate } from '@/features/threats/calendarDate';
import { FIELD_TEAMS } from '@/features/field/rules';
import { getServerNow } from '@/lib/dateTime';
import { PREVENTIVE_CFG, PREVENTIVE_MESSAGES } from './config';
import { PreventiveError } from './localAdapter';
import { todayMyt, validateSchedule } from './rules';
import { preventiveApi } from './store';

/** Approve a request with its installation date and the field team, or reject it with a reason. */
export function DecisionDialog({ requestId, action, onClose }: { requestId: string; action: 'approve' | 'reject' | null; onClose: () => void }) {
  const { addToast } = useToast();
  const today = todayMyt(getServerNow());
  const [date, setDate] = useState('');
  const [team, setTeam] = useState<string>(FIELD_TEAMS[0]);
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<'approve' | 'reject'>('approve');
  useEffect(() => {
    if (!action) return;
    setShown(action);
    setDate('');
    setTeam(FIELD_TEAMS[0]);
    setReason('');
    setSubmitted(false);
    setError(null);
  }, [action]);
  const approve = shown === 'approve';
  const invalid = approve ? validateSchedule(date, today) : reason.trim() ? undefined : PREVENTIVE_MESSAGES.rejectReasonRequired;

  const submit = async () => {
    setSubmitted(true);
    if (invalid) return;
    setSaving(true);
    setError(null);
    try {
      await preventiveApi.actOnRequest(requestId, shown, approve ? { date, team } : { reason });
      addToast('success', approve ? `Approved ${requestId} for ${calendarDate(date)} with ${team}.` : `Rejected ${requestId}.`);
      onClose();
    } catch (caught) {
      setError(caught instanceof PreventiveError ? caught.message : 'Could not save the decision. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={action !== null} onOpenChange={(open) => !open && onClose()}>
      <ResponsiveDialogContent>
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="text-sm font-semibold text-foreground">
            {approve ? 'Approve' : 'Reject'} <span className="font-mono">{requestId}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">{approve ? 'Set the installation date and the field team. The request then shows in the schedule of that team.' : 'The request stays in the list with your reason.'}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 text-xs">
          {error && (
            <p role="alert" className="rounded-lg border border-status-offline-border bg-status-offline-tint px-3 py-2 text-destructive">
              {error}
            </p>
          )}
          {approve ? (
            <>
              <TextField label="Installation date" type="date" min={today} value={date} onChange={setDate} error={submitted ? invalid : undefined} />
              <SelectInput label="Field team" value={team} onChange={setTeam} options={FIELD_TEAMS.map((name) => ({ value: name, label: name }))} />
            </>
          ) : (
            <TextAreaField label="Reason" value={reason} onChange={(value) => setReason(value.slice(0, PREVENTIVE_CFG.reasonMaxLength))} counter={`${reason.length} / ${PREVENTIVE_CFG.reasonMaxLength}`} error={submitted ? invalid : undefined} />
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} className="h-9 px-3.5 text-xs">
            Cancel
          </Button>
          <Button variant={approve ? 'default' : 'destructive'} onClick={() => void submit()} disabled={saving} className="h-9 px-4 text-xs font-semibold">
            {saving ? 'Saving...' : approve ? 'Approve request' : 'Reject request'}
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
