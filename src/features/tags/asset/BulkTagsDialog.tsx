import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { TAG_CFG, TAG_MESSAGES } from '../config';
import { useTags } from '../hooks';
import { assetLinksOf, bulkSummaryText, plural, tagErrorMessage, toSaveError, type SaveError } from '../rules';
import { SaveErrorNotice } from '../SaveErrorNotice';
import { tagsApi } from '../store';
import { TagDialogContent } from '../TagDialogContent';
import { pickReference } from '../TagCombobox';
import { TagPicker, type TagPick } from '../TagPicker';
import type { BulkAction } from '../types';
import { BulkSummary } from './BulkSummary';

function BulkForm({ operation, assets, onClose }: { operation: 'add' | 'remove'; assets: string[]; onClose: () => void }) {
  const { doc } = useTags();
  const { addToast } = useToast();
  const [pick, setPick] = useState<TagPick | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const [result, setResult] = useState<BulkAction | null>(null);
  const overLimit = assets.length > TAG_CFG.maxBulkAssets;
  const onSelection = [...new Set(assets.flatMap((id) => assetLinksOf(doc, id).map((link) => link.tagId)))];
  const tagRef = pick ? pickReference(pick) : '';

  let preview: BulkAction | null = null;
  let previewError = '';
  if (pick && !overLimit && !result) {
    try {
      preview = tagsApi.previewBulkAssetTags(operation, assets, tagRef);
    } catch (caught) {
      previewError = tagErrorMessage(caught);
    }
  }

  const apply = async () => {
    if (!pick || overLimit || saving) return;
    setSaving(true);
    setError(null);
    try {
      const bulk = await tagsApi.bulkAssetTags(operation, assets, tagRef);
      setResult(bulk);
      addToast('success', bulk.summary);
    } catch (caught) {
      setError(toSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(bulkSummaryText(tagsApi.getSnapshot(), result).text);
      addToast('info', 'Summary copied.');
    } catch {
      addToast('error', 'Unable to copy the summary.');
    }
  };

  const title =
    operation === 'add' ? `Add tag to ${plural(assets.length, 'asset')}` : `Remove tag from ${plural(assets.length, 'asset')}`;

  return (
    <div className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle>{result ? 'Bulk action results' : title}</DialogTitle>
        <DialogDescription>
          {result ? 'Here is what changed.' : operation === 'add' ? 'Choose one tag to add, or type a new one.' : 'Choose one tag that is on the selected assets.'}
        </DialogDescription>
      </DialogHeader>

      {result ? (
        <BulkSummary bulk={result} />
      ) : overLimit ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
          {TAG_MESSAGES.bulkLimit}
        </p>
      ) : (
        <>
          <TagPicker mode="bulk" selected={pick} onChange={setPick} allowCreate={operation === 'add'} onlyIds={operation === 'remove' ? onSelection : undefined} />
          {previewError && (
            <p role="alert" className="text-destructive">
              {previewError}
            </p>
          )}
          <p aria-live="polite" className="rounded-lg border border-border bg-muted p-3 text-foreground">
            This will apply to {plural(assets.length, 'asset')}.
            {preview && operation === 'add' && preview.skippedAssets.length > 0 && ` ${plural(preview.skippedAssets.length, 'asset')} at the tag limit will be skipped.`}
          </p>
          {operation === 'remove' && pick && pick.kind !== 'create' && assets.some((id) => assetLinksOf(doc, id).some((link) => link.tagId === pick.tag.id && link.source === 'Device detected')) && (
            <p className="text-muted-foreground">Device detected tags may be added again if the device detects them.</p>
          )}
          <SaveErrorNotice error={error} onRetry={apply} />
        </>
      )}

      <DialogFooter>
        {result ? (
          <>
            <Button variant="outline" className="h-9 gap-1.5 px-3.5 text-xs" onClick={copy}>
              <Copy className="size-3.5" />
              Copy summary
            </Button>
            <Button className="h-9 px-4 text-xs font-semibold" onClick={onClose}>
              Done
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose} disabled={saving}>
              {overLimit ? 'Close' : 'Cancel'}
            </Button>
            {!overLimit && (
              <Button className="h-9 px-4 text-xs font-semibold" disabled={!pick || Boolean(previewError) || saving} onClick={apply}>
                {saving ? 'Saving' : error && !error.conflict ? 'Retry' : operation === 'add' ? 'Add tag' : 'Remove tag'}
              </Button>
            )}
          </>
        )}
      </DialogFooter>
    </div>
  );
}

/** Bulk add or remove one tag from the selected assets (Run 2, section 4.7). */
export function BulkTagsDialog({ open, operation, assets, onClose }: { open: boolean; operation: 'add' | 'remove'; assets: string[]; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && (
        <TagDialogContent>
          <BulkForm operation={operation} assets={assets} onClose={onClose} />
        </TagDialogContent>
      )}
    </Dialog>
  );
}
