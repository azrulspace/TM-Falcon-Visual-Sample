import { useRef, useState } from 'react';
import { Plus, Tags } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/contexts/ToastContext';
import { TAG_CFG } from '../config';
import { useAssetTags, useCan, useTagsLoad } from '../hooks';
import { tagErrorMessage, toSaveError, type SaveError } from '../rules';
import { SaveErrorNotice } from '../SaveErrorNotice';
import { tagsApi } from '../store';
import { PreviewNotice } from '../PreviewNotice';
import { TagChip } from '../TagChip';
import { TagDialogContent } from '../TagDialogContent';
import { TagPicker, type TagPick } from '../TagPicker';
import type { AssetTagLink } from '../types';


/** Tags card on the asset detail (Run 2, section 4.3). */
export function AssetTagsCard({ assetId }: { assetId: string }) {
  const { items, count, limit } = useAssetTags(assetId);
  const canEdit = useCan('tags.edit');
  const load = useTagsLoad();
  const { addToast } = useToast();
  const [adding, setAdding] = useState(false);
  const [picks, setPicks] = useState<TagPick[]>([]);
  const [saving, setSaving] = useState(false);
  const [addError, setAddError] = useState<SaveError | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [confirmLink, setConfirmLink] = useState<AssetTagLink | null>(null);
  const [confirmError, setConfirmError] = useState<SaveError | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const openAdd = () => {
    setPicks([]);
    setAddError(null);
    setAdding(true);
  };

  const saveAdd = async () => {
    if (!picks.length || saving) return;
    setSaving(true);
    setAddError(null);
    try {
      const result = await tagsApi.addAssetTags(
        assetId,
        picks.map((pick) => (pick.kind === 'tag' ? pick.tag.id : pick.name)),
      );
      const added = result.added.length;
      addToast('success', added === 1 ? `Added ${result.added[0].name}.` : `Added ${added} tags.`);
      setAdding(false);
    } catch (error) {
      setAddError(toSaveError(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (link: AssetTagLink, name: string) => {
    setRemoving(link.tagId);
    try {
      const removed = await tagsApi.removeAssetTag(assetId, link.tagId);
      addToast('success', `Removed ${name}.`, undefined, {
        action: {
          label: 'Undo',
          onClick: () => {
            tagsApi.restoreAssetTag(removed).catch((error: unknown) => addToast('error', tagErrorMessage(error)));
          },
        },
      });
      return true;
    } catch (error) {
      addToast('error', tagErrorMessage(error), undefined, { action: { label: 'Retry', onClick: () => void remove(link, name) } });
      return false;
    } finally {
      setRemoving(null);
    }
  };

  const confirmRemove = async () => {
    if (!confirmLink) return;
    setConfirmError(null);
    setRemoving(confirmLink.tagId);
    try {
      const removed = await tagsApi.removeAssetTag(assetId, confirmLink.tagId);
      const name = tagsApi.getTag(removed.tagId)?.name ?? 'tag';
      addToast('success', `Removed ${name}.`, undefined, {
        action: { label: 'Undo', onClick: () => void tagsApi.restoreAssetTag(removed).catch((error: unknown) => addToast('error', tagErrorMessage(error))) },
      });
      setConfirmLink(null);
    } catch (error) {
      setConfirmError(toSaveError(error));
    } finally {
      setRemoving(null);
    }
  };

  const remaining = limit - count;

  return (
    <section aria-labelledby={`tags-heading-${assetId}`} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2">
        <div className="flex items-center gap-1.5">
          <Tags className="size-4 text-primary" />
          <h3 id={`tags-heading-${assetId}`} ref={headingRef} tabIndex={-1} className="text-sm font-semibold text-foreground outline-none">
            Tags
          </h3>
          <span className="font-mono text-xs text-muted-foreground">
            {count} of {limit}
          </span>
        </div>
        {canEdit && tagsApi.available && (
          <Button ref={addButtonRef} size="sm" variant="outline" className="h-8 gap-1.5 px-3 text-xs" onClick={openAdd} disabled={count >= limit} title={count >= limit ? `An asset can have up to ${TAG_CFG.maxTagsPerAsset} tags.` : undefined}>
            <Plus className="size-3.5" />
            Add tags
          </Button>
        )}
      </div>
      <div className="flex-1 space-y-3 p-4 text-xs">
        {load.status === 'loading' ? (
          <div className="flex gap-2" role="status" aria-label="Loading tags">
            <Skeleton className="h-6 w-20" />
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-6 w-24" />
          </div>
        ) : load.status === 'error' ? (
          <SaveErrorNotice error={{ message: load.message ?? 'Unable to load tags. Try again.', conflict: false }} onRetry={load.retry} />
        ) : count === 0 ? (
          <div className="space-y-2">
            <p className="text-muted-foreground">No tags yet.</p>
            {canEdit && tagsApi.available && (
              <Button size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={openAdd}>
                Add the first tag
              </Button>
            )}
          </div>
        ) : (
          <ul aria-label="Tags on this asset" className="flex flex-wrap gap-1.5">
            {items.map(({ link, tag }) => (
              <li key={tag.id}>
                <TagChip
                  tagId={tag.id}
                  link={link}
                  saving={removing === tag.id}
                  onRemove={
                    canEdit && (link.source === 'Manual' || TAG_CFG.allowRemoveDeviceDetectedTag)
                      ? () => {
                          if (link.source === 'Device detected') {
                            setConfirmError(null);
                            setConfirmLink(link);
                          } else void remove(link, tag.name);
                        }
                      : undefined
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="border-t border-border px-4 py-2.5">
        <PreviewNotice />
      </div>

      <Dialog open={adding} onOpenChange={(open) => !open && !saving && setAdding(false)}>
        <TagDialogContent finalFocus={addButtonRef}>
          <DialogHeader>
            <DialogTitle>Add tags</DialogTitle>
            <DialogDescription>Pick tags or type a new one. You can add several before saving.</DialogDescription>
          </DialogHeader>
          <TagPicker mode="asset" assignedIds={items.map(({ tag }) => tag.id)} selected={picks} onChange={setPicks} remaining={remaining} />
          <SaveErrorNotice error={addError} onRetry={saveAdd} />
          <DialogFooter>
            <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={() => setAdding(false)} disabled={saving}>
              Cancel
            </Button>
            <Button className="h-9 px-4 text-xs font-semibold" disabled={!picks.length || saving} onClick={saveAdd}>
              {saving ? 'Saving' : addError && !addError.conflict ? 'Retry' : picks.length === 1 ? 'Add 1 tag' : `Add ${picks.length} tags`}
            </Button>
          </DialogFooter>
        </TagDialogContent>
      </Dialog>

      <Dialog open={confirmLink !== null} onOpenChange={(open) => !open && setConfirmLink(null)}>
        <TagDialogContent finalFocus={headingRef}>
          <DialogHeader>
            <DialogTitle>Remove tag</DialogTitle>
            <DialogDescription className="text-xs text-foreground">Remove this device detected tag? It may be added again if the device detects it.</DialogDescription>
          </DialogHeader>
          <SaveErrorNotice error={confirmError} />
          <DialogFooter>
            <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={() => setConfirmLink(null)}>
              Cancel
            </Button>
            <Button variant="destructive" className="h-9 px-4 text-xs font-semibold" disabled={removing !== null} onClick={confirmRemove}>
              {removing ? 'Saving' : confirmError && !confirmError.conflict ? 'Retry' : 'Remove tag'}
            </Button>
          </DialogFooter>
        </TagDialogContent>
      </Dialog>
    </section>
  );
}
