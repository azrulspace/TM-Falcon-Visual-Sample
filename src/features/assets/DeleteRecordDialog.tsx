import { useState } from 'react';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { SaveErrorNotice, type SaveError } from '@/components/common/SaveErrorNotice';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { toAssetSaveError } from './rules';

export interface DeleteTarget {
  code: string;
  /** Why the record cannot be deleted. The dialog then only explains. */
  blocked?: string;
  remove: () => Promise<unknown>;
}

function DeleteForm({ target, onClose, onDeleted }: { target: DeleteTarget; onClose: () => void; onDeleted?: () => void }) {
  const { addToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);

  const remove = async () => {
    setSaving(true);
    setError(null);
    try {
      await target.remove();
      addToast('success', `Deleted ${target.code}.`);
      onClose();
      onDeleted?.();
    } catch (caught) {
      setError(toAssetSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle>{target.blocked ? 'This record cannot be deleted' : `Delete ${target.code}`}</DialogTitle>
        <DialogDescription className="text-xs text-foreground">
          {target.blocked ?? `Delete ${target.code}? You can restore it from the Deleted list.`}
        </DialogDescription>
      </DialogHeader>
      <SaveErrorNotice error={error} onRetry={remove} />
      <DialogFooter>
        <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose} disabled={saving}>
          {target.blocked ? 'Close' : 'Cancel'}
        </Button>
        {!target.blocked && (
          <Button variant="destructive" className="h-9 px-4 text-xs font-semibold" onClick={remove} disabled={saving}>
            {saving ? 'Deleting' : error && !error.conflict ? 'Retry' : 'Delete'}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}

/** Soft delete confirmation shared by assets, cables and passive protection. */
export function DeleteRecordDialog({ target, onClose, onDeleted }: { target: DeleteTarget | null; onClose: () => void; onDeleted?: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {target && (
        <ResponsiveDialogContent>
          <DeleteForm key={target.code} target={target} onClose={onClose} onDeleted={onDeleted} />
        </ResponsiveDialogContent>
      )}
    </Dialog>
  );
}
