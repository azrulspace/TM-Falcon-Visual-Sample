import React from 'react';
import { AlertTriangle } from 'lucide-react';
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
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';

export interface RiskUnsavedDialogProps {
  open: boolean;
  onKeepEditing: () => void;
  onDiscard: () => void;
}

export const RiskUnsavedDialog: React.FC<RiskUnsavedDialogProps> = ({
  open,
  onKeepEditing,
  onDiscard,
}) => {
  const { isTablet } = useUiMode();

  const footer = (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onKeepEditing}
        data-testid="risk-unsaved-keep-btn"
        className={cn(
          isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-3.5 text-xs',
          'border-border hover:bg-muted text-foreground cursor-pointer'
        )}
      >
        Keep editing
      </Button>
      <Button
        type="button"
        size="sm"
        onClick={onDiscard}
        data-testid="risk-unsaved-discard-btn"
        className={cn(
          isTablet ? 'h-11 px-4 text-sm' : 'h-9 px-3.5 text-xs',
          'bg-destructive hover:bg-destructive/90 text-destructive-foreground font-semibold cursor-pointer'
        )}
      >
        Discard
      </Button>
    </>
  );

  if (isTablet) {
    return (
      <Sheet open={open} onOpenChange={(next) => !next && onKeepEditing()}>
        <SheetContent
          side="bottom"
          data-testid="risk-unsaved-dialog"
          className="rounded-t-xl bg-card border-border"
        >
          <SheetHeader className="text-left">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-500 shrink-0 stroke-[1.5]" />
              <SheetTitle className="text-sm font-semibold text-foreground">
                Discard changes?
              </SheetTitle>
            </div>
            <SheetDescription className="text-xs text-muted-foreground">
              Your unsaved edits to this risk assessment will be lost.
            </SheetDescription>
          </SheetHeader>
          <SheetFooter className="flex-row justify-end gap-2">{footer}</SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onKeepEditing()}>
      <DialogContent
        data-testid="risk-unsaved-dialog"
        className="sm:max-w-md bg-card border border-border p-5"
      >
        <DialogHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-amber-500 shrink-0 stroke-[1.5]" />
            <DialogTitle className="text-sm font-semibold text-foreground">
              Discard changes?
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Your unsaved edits to this risk assessment will be lost.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="bg-muted border-t border-border mt-2">{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
