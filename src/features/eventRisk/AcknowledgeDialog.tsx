import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAppContext } from '@/contexts/AppContext';
import { useEvents } from '@/contexts/EventsContext';
import { aiLevelOf } from '@/data/eventSelectors';
import type { FalconEvent } from '@/data/events';
import { useUiMode } from '@/hooks/useUiMode';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { EVENT_RISK_CFG } from './config';
import { aiLabel, reasonRequired, startLevel, validateAcknowledge } from './rules';
import type { AckLevel } from './types';

/** What was typed when Escape or a click outside closed the dialog. Opening the same event again brings it back. */
const drafts = new Map<string, { level: AckLevel | null; reason: string }>();

/**
 * Acknowledge dialog (TFV 342): shows the AI level, a Risk level field that starts at it and one
 * Reason field. The reason is optional when the level stays, and required when it changes or when
 * an event with no AI level gets one. After acknowledge the level cannot change.
 */
export function AcknowledgeDialog({ event, onClose, finalFocus }: { event: Pick<FalconEvent, 'id' | 'priority' | 'aiRated'> | null; onClose: () => void; /** Where the focus goes after closing. Default: the element that opened it. */ finalFocus?: () => HTMLElement | true }) {
  return (
    <Dialog open={event !== null} onOpenChange={(open) => !open && onClose()}>
      <ResponsiveDialogContent finalFocus={finalFocus}>{event && <AcknowledgeForm key={event.id} event={event} onClose={onClose} />}</ResponsiveDialogContent>
    </Dialog>
  );
}

function AcknowledgeForm({ event, onClose }: { event: Pick<FalconEvent, 'id' | 'priority' | 'aiRated'>; onClose: () => void }) {
  const { acknowledgeEvent } = useEvents();
  const { accountLabel, actor } = useAppContext();
  const { isTablet } = useUiMode();
  const ai = aiLevelOf(event as FalconEvent);
  const [level, setLevel] = useState<AckLevel | null>(() => (drafts.has(event.id) ? drafts.get(event.id)!.level : startLevel(ai)));
  const [reason, setReason] = useState(() => drafts.get(event.id)?.reason ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const fieldId = useId();
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const required = reasonRequired(ai, level);
  const validation = validateAcknowledge(ai, level, reason);
  const options: Array<AckLevel | null> = [...EVENT_RISK_CFG.levels, ...(ai === null ? [null] : [])];

  useEffect(() => {
    if (reason) drafts.set(event.id, { level, reason });
    else drafts.delete(event.id);
  }, [event.id, level, reason]);

  useEffect(() => {
    if (submitted && validation) reasonRef.current?.focus();
  }, [submitted, validation]);

  const submit = (formEvent: React.FormEvent) => {
    formEvent.preventDefault();
    setSubmitted(true);
    if (validation) return;
    try {
      acknowledgeEvent(event.id, { level, reason, actor: actor.name || 'Operator', role: getRoleFromAccountLabel(accountLabel) });
      drafts.delete(event.id);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to acknowledge. Try again.');
    }
  };

  const control = isTablet ? 'min-h-11 px-4 text-sm' : 'min-h-9 px-3 text-xs';
  return (
    <form onSubmit={submit} noValidate className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle>
          Acknowledge <span className="font-mono">{event.id}</span>
        </DialogTitle>
        <DialogDescription>The risk level you choose is saved with the acknowledge and cannot change later.</DialogDescription>
      </DialogHeader>
      <div className="flex items-center gap-2" data-testid="ack-ai-level">
        <span className="font-semibold text-foreground">{aiLabel(ai, (event as FalconEvent).origin === 'manual' ? 'manual' : 'ai')}</span>
        {ai && <PriorityBadge priority={ai} size="sm" />}
      </div>
      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 font-semibold text-foreground">Risk level</legend>
        <div role="radiogroup" aria-label="Risk level" className="flex flex-wrap gap-2">
          {options.map((option) => (
            <label key={option ?? 'none'} className={cn('flex cursor-pointer items-center gap-2 rounded-md border border-border', control, level === option && 'border-primary bg-primary/10 font-semibold')}>
              <input type="radio" name={`${fieldId}-level`} checked={level === option} onChange={() => setLevel(option)} />
              {option ?? 'No level'}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <label htmlFor={`${fieldId}-reason`} className="block font-semibold text-foreground">
          Reason <span className="font-normal text-muted-foreground">{required ? '(required)' : '(optional)'}</span>
        </label>
        <textarea
          ref={reasonRef}
          id={`${fieldId}-reason`}
          value={reason}
          onChange={(change) => setReason(change.target.value)}
          rows={3}
          maxLength={EVENT_RISK_CFG.reasonMaxLength + 50}
          aria-invalid={submitted && Boolean(validation)}
          aria-describedby={`${fieldId}-error`}
          className={cn('w-full rounded-md border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/40', submitted && validation ? 'border-destructive' : 'border-input')}
        />
        <p id={`${fieldId}-error`} role={submitted && validation ? 'alert' : undefined} className="min-h-4 text-destructive">
          {submitted && validation}
        </p>
      </div>
      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" className={cn('text-xs', isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-3.5')}
          onClick={() => {
            drafts.delete(event.id);
            onClose();
          }}
        >
          Cancel
        </Button>
        <Button type="submit" className={cn('font-semibold', isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-4 text-xs')}>
          Acknowledge
        </Button>
      </DialogFooter>
    </form>
  );
}
