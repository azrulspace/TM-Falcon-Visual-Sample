import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Asks before a form with unsaved changes is left. */
export function DiscardChangesDialog({ open, onOpenChange, onDiscard, subject }: { open: boolean; onOpenChange: (open: boolean) => void; onDiscard: () => void; subject: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent>
        <DialogHeader>
          <DialogTitle>Discard changes?</DialogTitle>
          <DialogDescription className="text-xs">Your changes to this {subject} are not saved.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={() => onOpenChange(false)}>
            Keep editing
          </Button>
          <Button type="button" variant="destructive" className="h-9 px-4 text-xs font-semibold" onClick={onDiscard}>
            Discard
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
