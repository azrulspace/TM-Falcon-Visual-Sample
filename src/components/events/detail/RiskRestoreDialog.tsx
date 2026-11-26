import React from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import type { RiskLevel } from '@/types/eventDetail';

export interface RiskRestoreDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentLevel: RiskLevel;
  aiLevel: RiskLevel;
  isRestoring?: boolean;
  onConfirmRestore: () => void;
}

export const RiskRestoreDialog: React.FC<RiskRestoreDialogProps> = ({
  open,
  onOpenChange,
  currentLevel,
  aiLevel,
  isRestoring = false,
  onConfirmRestore,
}) => {
  const { isTablet } = useUiMode();

  const body = (
    <div className="flex flex-col gap-3 text-xs font-sans">
      <div className="p-3.5 rounded-lg bg-muted border border-border flex items-center justify-between gap-2">
        <span className="text-muted-foreground">Risk level</span>
        <div className="flex items-center gap-2">
          <PriorityBadge priority={currentLevel} size="sm" />
          <span className="text-muted-foreground">to</span>
          <PriorityBadge priority={aiLevel} size="sm" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground leading-5">
        The card will return to showing the original AI assessment. Your previous adjustment and this restore action remain in the audit history.
      </p>
    </div>
  );

  const footer = (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isRestoring}
        onClick={() => onOpenChange(false)}
        data-testid="risk-restore-cancel-btn"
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
        disabled={isRestoring}
        onClick={onConfirmRestore}
        data-testid="risk-restore-confirm-btn"
        className={cn(
          isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-4 text-xs',
          'bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-1.5 cursor-pointer'
        )}
      >
        {isRestoring && <Loader2 className="size-3.5 animate-spin stroke-[1.5]" />}
        <span>{isRestoring ? 'Restoring...' : 'Restore AI assessment'}</span>
      </Button>
    </>
  );

  if (isTablet) {
    return (
      <Sheet open={open} onOpenChange={(next) => !isRestoring && onOpenChange(next)}>
        <SheetContent
          side="bottom"
          data-testid="risk-restore-dialog"
          className="rounded-t-xl bg-card border-border"
        >
          <SheetHeader className="text-left">
            <div className="flex items-center gap-2">
              <RotateCcw className="size-4 text-primary shrink-0 stroke-[1.5]" />
              <SheetTitle className="text-sm font-semibold text-foreground">
                Restore the AI assessment?
              </SheetTitle>
            </div>
            <SheetDescription className="text-xs text-muted-foreground">
              Revert the displayed risk level back to the AI result.
            </SheetDescription>
          </SheetHeader>
          <div className="p-4">{body}</div>
          <SheetFooter className="flex-row justify-end gap-2">{footer}</SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isRestoring && onOpenChange(next)}>
      <DialogContent
        data-testid="risk-restore-dialog"
        className="sm:max-w-md bg-card border border-border p-5"
      >
        <DialogHeader>
          <div className="flex items-center gap-2">
            <RotateCcw className="size-4 text-primary shrink-0 stroke-[1.5]" />
            <DialogTitle className="text-sm font-semibold text-foreground">
              Restore the AI assessment?
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Revert the displayed risk level back to the AI result.
          </DialogDescription>
        </DialogHeader>
        {body}
        <DialogFooter className="bg-muted border-t border-border mt-1">{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
