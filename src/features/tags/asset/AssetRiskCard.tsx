import { useId, useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import { History, ShieldAlert } from 'lucide-react';
import { SeverityBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/contexts/ToastContext';
import { getServerNow } from '@/lib/dateTime';
import { cn } from '@/lib/utils';
import { TAG_CFG, TAG_MESSAGES, type RiskLevel } from '../config';
import { useCan, useRiskReview, useTagSession, useTagsLoad } from '../hooks';
import { formatDayMYT, toSaveError, type SaveError } from '../rules';
import { SaveErrorNotice } from '../SaveErrorNotice';
import { tagsApi } from '../store';
import { TagDialogContent } from '../TagDialogContent';

const LEVEL_DOT: Record<RiskLevel, string> = {
  Low: 'bg-severity-low',
  Medium: 'bg-severity-medium',
  High: 'bg-severity-high',
};

function ReviewForm({
  assetId,
  initialLevel,
  onDone,
  onCancel,
  onDirtyChange,
}: {
  assetId: string;
  initialLevel?: RiskLevel;
  onDone: () => void;
  onCancel: (dirty: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { actor } = useTagSession();
  const { addToast } = useToast();
  const [level, setLevel] = useState<RiskLevel | ''>(initialLevel ?? '');
  const [note, setNote] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const [today] = useState(() => formatDayMYT(getServerNow().toISOString()));
  const noteId = useId();
  const ackId = useId();
  const dirty = level !== (initialLevel ?? '') || note.trim() !== '' || acknowledged;
  const tooLong = note.length > TAG_CFG.riskNoteMaxLength;
  const canSave = Boolean(level) && acknowledged && !tooLong && !saving;
  useLayoutEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const save = async () => {
    if (!canSave || !level) return;
    setSaving(true);
    setError(null);
    try {
      await tagsApi.saveRiskReview(assetId, level, note, acknowledged);
      addToast('success', 'Risk level saved.');
      onDone();
    } catch (caught) {
      setError(toSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle>Review risk</DialogTitle>
        <DialogDescription>Choose the risk level for this asset after reviewing it. Tags do not change it.</DialogDescription>
      </DialogHeader>
      <fieldset>
        <legend className="mb-2 font-semibold text-foreground">Risk level</legend>
        <div role="radiogroup" className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-muted p-0.5">
          {TAG_CFG.riskLevels.map((option) => (
            <label
              key={option}
              className={cn(
                'inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-3 focus-within:ring-1 focus-within:ring-primary',
                level === option ? 'bg-card font-semibold text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <input type="radio" name={`risk-${assetId}`} value={option} checked={level === option} onChange={() => setLevel(option)} className="sr-only" />
              <span aria-hidden="true" className={cn('size-2 rounded-full', LEVEL_DOT[option])} />
              {option}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor={noteId} className="font-semibold text-foreground">
            Note (optional)
          </label>
          <span className={cn('font-mono tabular-nums', tooLong ? 'text-destructive' : 'text-muted-foreground')}>
            {note.length} of {TAG_CFG.riskNoteMaxLength}
          </span>
        </div>
        <textarea
          id={noteId}
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          aria-invalid={tooLong}
          className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        {tooLong && <p role="alert" className="text-destructive">Notes can have up to {TAG_CFG.riskNoteMaxLength} characters.</p>}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Review date</dt>
        <dd className="text-foreground">{today}</dd>
        <dt className="text-muted-foreground">Reviewer</dt>
        <dd className="text-foreground">{actor}</dd>
      </dl>
      <label htmlFor={ackId} className="flex cursor-pointer items-start gap-2 text-foreground">
        <input id={ackId} type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} className="mt-0.5" />
        <span>I have reviewed this asset and confirm this risk level.</span>
      </label>
      <SaveErrorNotice error={error} onRetry={save} />
      <DialogFooter>
        <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={() => onCancel(dirty)} disabled={saving}>
          Cancel
        </Button>
        <Button className="h-9 px-4 text-xs font-semibold" disabled={!canSave} onClick={save}>
          {saving ? 'Saving' : error && !error.conflict ? 'Retry' : 'Confirm and save'}
        </Button>
      </DialogFooter>
    </div>
  );
}

/** The risk review dialog with its discard prompt, shared by the risk card and the asset list rows. */
export function RiskReviewDialog({
  assetId,
  open,
  onClose,
  finalFocus,
}: {
  assetId: string;
  open: boolean;
  onClose: () => void;
  finalFocus?: ComponentProps<typeof TagDialogContent>['finalFocus'];
}) {
  const { review } = useRiskReview(assetId);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  const [formKey, setFormKey] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setFormKey((key) => key + 1);
      setDirty(false);
      setConfirmDiscard(false);
    }
  }
  const requestClose = (isDirty: boolean) => {
    if (isDirty) setConfirmDiscard(true);
    else onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && requestClose(dirty)}>
      <TagDialogContent finalFocus={finalFocus}>
        {confirmDiscard ? (
          <div className="space-y-4 text-xs">
            <DialogHeader>
              <DialogTitle>Discard changes?</DialogTitle>
              <DialogDescription>Your risk review is not saved yet.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={() => setConfirmDiscard(false)}>
                Keep editing
              </Button>
              <Button
                variant="destructive"
                className="h-9 px-4 text-xs font-semibold"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
              >
                Discard
              </Button>
            </DialogFooter>
          </div>
        ) : null}
        <div className={confirmDiscard ? 'hidden' : undefined}>
          <ReviewForm key={`${assetId}:${formKey}`} assetId={assetId} initialLevel={review?.level} onDone={onClose} onCancel={requestClose} onDirtyChange={setDirty} />
        </div>
      </TagDialogContent>
    </Dialog>
  );
}

/** Risk card on the asset detail (Run 2, section 4.4). Risk is chosen by a person, never derived from tags. */
export function AssetRiskCard({ assetId, readOnly = false }: { assetId: string; /** Shows the level without controls, for deleted assets. */ readOnly?: boolean }) {
  const { review, history } = useRiskReview(assetId);
  const canReview = useCan('risk.review') && !readOnly;
  const load = useTagsLoad();
  const [reviewing, setReviewing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const reviewButtonRef = useRef<HTMLButtonElement>(null);
  const historyButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <section aria-labelledby={`risk-heading-${assetId}`} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2">
        <div className="flex items-center gap-1.5">
          <ShieldAlert className="size-4 text-primary" />
          <h3 id={`risk-heading-${assetId}`} className="text-sm font-semibold text-foreground">
            Risk level
          </h3>
        </div>
        {canReview && tagsApi.available && (
          <Button
            ref={reviewButtonRef}
            size="sm"
            variant="outline"
            className="h-8 px-3 text-xs"
            onClick={() => setReviewing(true)}
          >
            Review risk
          </Button>
        )}
      </div>
      <div className="flex-1 space-y-2 p-4 text-xs">
        {load.status === 'loading' ? (
          <div className="space-y-2" role="status" aria-label="Loading risk level">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-4 w-56" />
          </div>
        ) : load.status === 'error' ? (
          <SaveErrorNotice error={{ message: load.message ?? 'Unable to load the risk level. Try again.', conflict: false }} onRetry={load.retry} />
        ) : (
          <>
            <div>
              {review ? (
                <SeverityBadge severity={review.level} />
              ) : (
                <span className="inline-flex h-6 items-center rounded-full border border-border px-2.5 text-muted-foreground">Not reviewed</span>
              )}
            </div>
            <p className="text-muted-foreground">
              {review ? `Last reviewed ${formatDayMYT(review.reviewedAt)} by ${review.reviewedBy}` : 'No one has reviewed the risk of this asset yet.'}
            </p>
            {review?.note && <p className="text-foreground">{review.note}</p>}
            <p className="text-muted-foreground">{TAG_MESSAGES.riskSafety}</p>
            {history.length > 0 && (
              <button ref={historyButtonRef} type="button" onClick={() => setHistoryOpen(true)} className="inline-flex items-center gap-1 rounded text-link outline-none hover:text-link-hover hover:underline focus-visible:ring-1 focus-visible:ring-primary">
                <History className="size-3.5" />
                Risk history ({history.length})
              </button>
            )}
          </>
        )}
      </div>

      <RiskReviewDialog assetId={assetId} open={reviewing} onClose={() => setReviewing(false)} finalFocus={reviewButtonRef} />

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <TagDialogContent finalFocus={historyButtonRef}>
          <DialogHeader>
            <DialogTitle>Risk history</DialogTitle>
            <DialogDescription>Every saved review for this asset, newest first.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-2 text-xs">
            {history.map((item) => (
              <li key={item.id} className="space-y-1 rounded-lg border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <SeverityBadge severity={item.level} size="sm" />
                  <span className="text-muted-foreground">{formatDayMYT(item.reviewedAt)}</span>
                </div>
                <p className="text-foreground">Reviewed by {item.reviewedBy}</p>
                {item.note && <p className="text-muted-foreground">{item.note}</p>}
              </li>
            ))}
          </ol>
        </TagDialogContent>
      </Dialog>
    </section>
  );
}
