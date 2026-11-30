import { useRef, useState, type ComponentProps } from 'react';
import { Plus, Tags } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/contexts/ToastContext';
import { TAG_CFG, TAG_MESSAGES } from '../config';
import { useAssetTags, useCan, useTagsLoad } from '../hooks';
import { assetLabel, tagErrorMessage, toSaveError, type SaveError } from '../rules';
import { SaveErrorNotice } from '../SaveErrorNotice';
import { tagsApi } from '../store';
import { PreviewNotice } from '../PreviewNotice';
import { TagChip } from '../TagChip';
import { TagDialogContent } from '../TagDialogContent';
import { TagPicker, type TagPick } from '../TagPicker';
import type { AssetTagLink } from '../types';


/**
 * Add several tags to one asset in a single save. Shared by the asset Tags card and the
 * row menu of the pole list, so both follow the same rules.
 */
export function AddAssetTagsDialog({
  assetId,
  open,
  onOpenChange,
  finalFocus,
  nameAsset = false,
}: {
  assetId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: ComponentProps<typeof TagDialogContent>['finalFocus'];
  /** Puts the asset identifier in the title, for places that list many assets. */
  nameAsset?: boolean;
}) {
  const [shownId, setShownId] = useState(assetId);
  const [wasOpen, setWasOpen] = useState(open);
  const [picks, setPicks] = useState<TagPick[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const { items, count, limit } = useAssetTags(shownId);
  const { addToast } = useToast();

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setShownId(assetId);
      setPicks([]);
      setError(null);
    }
  }

  const save = async () => {
    if (!picks.length || saving) return;
    setSaving(true);
    setError(null);
    try {
      const result = await tagsApi.addAssetTags(
        shownId,
        picks.map((pick) => (pick.kind === 'tag' ? pick.tag.id : pick.name)),
      );
      const added = result.added.length;
      const target = nameAsset ? ` to ${assetLabel(shownId)}` : '';
      addToast('success', added === 1 ? `Added ${result.added[0].name}${target}.` : `Added ${added} tags${target}.`);
      onOpenChange(false);
    } catch (caught) {
      setError(toSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && onOpenChange(false)}>
      <TagDialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>{nameAsset ? `Add tags to ${assetLabel(shownId)}` : 'Add tags'}</DialogTitle>
          <DialogDescription>Pick tags or type a new one. You can add several before saving.</DialogDescription>
        </DialogHeader>
        <TagPicker mode="asset" assignedIds={items.map(({ tag }) => tag.id)} selected={picks} onChange={setPicks} remaining={limit - count} />
        {count >= limit && <p className="text-xs text-muted-foreground">{TAG_MESSAGES.assetLimit}</p>}
        <SaveErrorNotice error={error} onRetry={save} />
        <DialogFooter>
          <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button className="h-9 px-4 text-xs font-semibold" disabled={!picks.length || saving} onClick={save}>
            {saving ? 'Saving' : error && !error.conflict ? 'Retry' : picks.length === 1 ? 'Add 1 tag' : `Add ${picks.length} tags`}
          </Button>
        </DialogFooter>
      </TagDialogContent>
    </Dialog>
  );
}

/** Tags card on the asset detail (Run 2, section 4.3). */
export function AssetTagsCard({ assetId, readOnly = false }: { assetId: string; /** Shows the tags without controls, for deleted assets. */ readOnly?: boolean }) {
  const { items, count, limit } = useAssetTags(assetId);
  const canEdit = useCan('tags.edit') && !readOnly;
  const load = useTagsLoad();
  const { addToast } = useToast();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [confirmLink, setConfirmLink] = useState<AssetTagLink | null>(null);
  const [confirmError, setConfirmError] = useState<SaveError | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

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
          <Button ref={addButtonRef} size="sm" variant="outline" className="h-8 gap-1.5 px-3 text-xs" onClick={() => setAdding(true)} disabled={count >= limit} title={count >= limit ? TAG_MESSAGES.assetLimit : undefined}>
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
              <Button size="sm" variant="outline" className="h-8 px-3 text-xs" onClick={() => setAdding(true)}>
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
        {canEdit && count >= limit && <p className="text-muted-foreground">{TAG_MESSAGES.assetLimit}</p>}
      </div>
      <div className="border-t border-border px-4 py-2.5">
        <PreviewNotice />
      </div>

      <AddAssetTagsDialog assetId={assetId} open={adding} onOpenChange={setAdding} finalFocus={addButtonRef} />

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
