import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { useUiMode } from '@/hooks/useUiMode';
import { cn, formatId } from '@/lib/utils';
import type { RiskAdjustmentDiff } from '@/lib/riskAssessment';

export interface RiskConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  diff: RiskAdjustmentDiff;
  hasAiAssessment?: boolean;
  caseId?: string | null;
  isPreviewMode?: boolean;
  isSaving?: boolean;
  onConfirm: () => void;
}

export const RiskConfirmDialog: React.FC<RiskConfirmDialogProps> = ({
  open,
  onOpenChange,
  diff,
  hasAiAssessment = true,
  caseId = null,
  isPreviewMode = false,
  isSaving = false,
  onConfirm,
}) => {
  const { isTablet } = useUiMode();
  const [showNoteDiff, setShowNoteDiff] = useState(false);
  const isAddingNew = diff.fromLevel === null;
  const dialogTitle = isAddingNew
    ? 'Save this risk assessment?'
    : 'Save the adjusted risk assessment?';

  const body = (
    <div className="flex flex-col gap-4 text-xs font-sans">
      {/* Change Summary Box (Cases closure confirmation pattern) */}
      <div
        data-testid="risk-confirm-summary"
        className="p-3.5 rounded-lg border border-border bg-muted flex flex-col gap-3"
      >
        {/* Risk Level Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Risk level</span>
          <div className="flex items-center gap-1.5">
            {isAddingNew ? (
              <PriorityBadge priority={diff.toLevel} size="sm" />
            ) : diff.levelChanged && diff.fromLevel ? (
              <>
                <PriorityBadge priority={diff.fromLevel} size="sm" />
                <ChevronRight className="size-3.5 text-muted-foreground stroke-[1.5]" />
                <PriorityBadge priority={diff.toLevel} size="sm" />
              </>
            ) : (
              <>
                <PriorityBadge priority={diff.toLevel} size="sm" />
                <span className="text-xs text-muted-foreground">(unchanged)</span>
              </>
            )}
          </div>
        </div>

        {/* Note Row */}
        <div className="flex flex-col gap-2 pt-2.5 border-t border-border">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {isAddingNew ? 'Note' : diff.noteChanged ? 'Note: changed' : 'Note: unchanged'}
            </span>
            {!isAddingNew && diff.noteChanged && (
              <button
                type="button"
                onClick={() => setShowNoteDiff((v) => !v)}
                data-testid="risk-confirm-show-changes-btn"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                <span>{showNoteDiff ? 'Hide changes' : 'Show changes'}</span>
                <ChevronDown
                  className={cn(
                    'size-3.5 transition-transform stroke-[1.5]',
                    showNoteDiff && 'rotate-180'
                  )}
                />
              </button>
            )}
          </div>

          {isAddingNew && diff.toNote && (
            <p className="text-xs text-foreground leading-5">{diff.toNote}</p>
          )}

          {!isAddingNew && diff.noteChanged && showNoteDiff && (
            <div
              data-testid="risk-confirm-note-diff"
              className="p-2.5 rounded-md bg-card border border-border flex flex-col gap-2"
            >
              {diff.fromNote && (
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-medium text-muted-foreground">Before</span>
                  <p className="text-xs text-muted-foreground">{diff.fromNote}</p>
                </div>
              )}
              <div className="flex flex-col gap-0.5 pt-1.5 border-t border-border">
                <span className="text-xs font-medium text-muted-foreground">After</span>
                <p className="text-xs text-foreground">{diff.toNote}</p>
              </div>
            </div>
          )}
        </div>

        {/* Reason Row */}
        {diff.reason && (
          <div className="flex flex-col gap-1 pt-2.5 border-t border-border">
            <span className="text-xs text-muted-foreground">Reason</span>
            <p className="text-xs text-foreground leading-5">{diff.reason}</p>
          </div>
        )}
      </div>

      {/* True Consequences */}
      <div className="flex flex-col gap-1.5 text-xs text-muted-foreground leading-5">
        <span className="font-semibold text-foreground">What happens next</span>
        <ul className="list-disc pl-4 space-y-1">
          <li>Recorded in the audit log with your name and the time.</li>
          {hasAiAssessment && <li>The AI assessment is kept.</li>}
          {isAddingNew ? (
            <li>Event priority is set to {diff.toLevel}.</li>
          ) : (
            diff.levelChanged &&
            diff.fromLevel && (
              <li>
                Event priority changes from {diff.fromLevel} to {diff.toLevel}.
              </li>
            )
          )}
          {caseId && (
            <li data-testid="risk-confirm-linked-case-consequence">
              Case {formatId(caseId)} is not changed. Its activity log will record this adjustment.
            </li>
          )}
          {isPreviewMode && (
            <li>Preview mode: stored in session storage only, not saved to the server.</li>
          )}
        </ul>
      </div>
    </div>
  );

  const footerButtons = (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isSaving}
        onClick={() => onOpenChange(false)}
        data-testid="risk-confirm-cancel-btn"
        className={cn(
          isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-3.5 text-xs',
          'border-border hover:bg-muted text-foreground cursor-pointer'
        )}
      >
        Cancel
      </Button>
      <Button
        type="button"
        size="sm"
        disabled={isSaving}
        onClick={onConfirm}
        data-testid="risk-confirm-save-btn"
        className={cn(
          isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-4 text-xs',
          'bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-1.5 cursor-pointer'
        )}
      >
        {isSaving && <Loader2 className="size-3.5 animate-spin stroke-[1.5]" />}
        <span>{isSaving ? 'Saving...' : 'Confirm and save'}</span>
      </Button>
    </>
  );

  if (isTablet) {
    return (
      <Sheet open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
        <SheetContent
          side="bottom"
          data-testid="risk-confirm-dialog"
          className="rounded-t-xl max-h-[85vh] overflow-y-auto bg-card border-border"
        >
          <SheetHeader className="text-left">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary shrink-0 stroke-[1.5]" />
              <SheetTitle className="text-sm font-semibold text-foreground">
                {dialogTitle}
              </SheetTitle>
            </div>
            <SheetDescription className="text-xs text-muted-foreground">
              Review the changes below before saving.
            </SheetDescription>
          </SheetHeader>
          <div className="p-4">{body}</div>
          <SheetFooter className="flex-row justify-end gap-2">{footerButtons}</SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
      <DialogContent
        data-testid="risk-confirm-dialog"
        className="sm:max-w-lg bg-card border border-border p-5"
      >
        <DialogHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary shrink-0 stroke-[1.5]" />
            <DialogTitle className="text-sm font-semibold text-foreground">
              {dialogTitle}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Review the changes below before saving.
          </DialogDescription>
        </DialogHeader>
        {body}
        <DialogFooter className="bg-muted border-t border-border mt-1">
          {footerButtons}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
