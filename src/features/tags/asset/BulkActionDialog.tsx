import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTagState } from '../hooks';
import { TagDialogContent } from '../TagDialogContent';
import { BulkSummary } from './BulkSummary';

/** The record of one bulk action, opened from the history of any asset it touched. */
export function BulkActionDialog({ bulkId, onClose, finalFocus }: { bulkId: string | null; onClose: () => void; finalFocus?: ComponentProps<typeof TagDialogContent>['finalFocus'] }) {
  const doc = useTagState();
  const bulk = bulkId ? doc.bulkActions.find((item) => item.id === bulkId) : undefined;
  return (
    <Dialog open={bulkId !== null} onOpenChange={(open) => !open && onClose()}>
      <TagDialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>Bulk action</DialogTitle>
          <DialogDescription>One action applied to several assets.</DialogDescription>
        </DialogHeader>
        {bulk ? <BulkSummary bulk={bulk} showMeta /> : <p className="text-xs text-muted-foreground">This bulk action record is no longer available.</p>}
        <DialogFooter>
          <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </TagDialogContent>
    </Dialog>
  );
}
