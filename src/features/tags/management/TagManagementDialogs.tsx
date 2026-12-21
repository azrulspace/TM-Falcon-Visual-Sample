import { useId, useMemo, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { cn } from '@/lib/utils';
import { TAG_CFG, TAG_MESSAGES } from '../config';
import { useTagState } from '../hooks';
import { findDuplicate, inUseMessage, isTagsError, mergeImpact, normalizeTagName, plural, tagErrorMessage, tagUsage, validateTagName, visibleTags } from '../rules';
import { tagsApi } from '../store';
import { TagDialogContent } from '../TagDialogContent';
import { openTagEvents } from '../tagEventsRequest';
import type { CatalogAction } from './TagCatalogTable';

interface SaveState {
  saving: boolean;
  error: string;
  conflict: boolean;
  retryable: boolean;
}

const IDLE: SaveState = { saving: false, error: '', conflict: false, retryable: false };

/** Runs a save and turns adapter errors into the dialog states (section 4.5 item 6). */
function useSave() {
  const [state, setState] = useState<SaveState>(IDLE);
  const run = async (save: () => Promise<void>) => {
    setState({ ...IDLE, saving: true });
    try {
      await save();
      setState(IDLE);
      return true;
    } catch (error) {
      const code = isTagsError(error) ? error.code : 'failure';
      setState({ saving: false, error: tagErrorMessage(error), conflict: code === 'conflict', retryable: code === 'failure' });
      return false;
    }
  };
  return { ...state, run, reset: () => setState(IDLE) };
}

function SaveError({ state }: { state: SaveState }) {
  if (!state.error) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <div className="flex-1 space-y-2">
        <p>{state.error}</p>
        {state.conflict && (
          <Button size="sm" variant="outline" className="h-8 gap-1.5 px-3 text-xs" onClick={() => window.location.reload()}>
            <RefreshCw className="size-3.5" />
            Reload
          </Button>
        )}
      </div>
    </div>
  );
}

const inputClass = 'h-9 w-full rounded-md border bg-background px-3 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/40';

/** Create and rename share one field with the same rules and messages. */
function NameForm({
  mode,
  tagId,
  onClose,
  onFocusTag,
}: {
  mode: 'create' | 'rename';
  tagId?: string;
  onClose: () => void;
  onFocusTag: (name: string) => void;
}) {
  const doc = useTagState();
  const { addToast } = useToast();
  const tag = tagId ? doc.tags.find((item) => item.id === tagId) : undefined;
  const [name, setName] = useState(tag?.name ?? '');
  const [touched, setTouched] = useState(false);
  const save = useSave();
  const fieldId = useId();
  const live = visibleTags(doc);
  const validation = validateTagName(live, name, tagId);
  const duplicate = validation === TAG_MESSAGES.nameDuplicate ? findDuplicate(live, name, tagId) : undefined;
  const length = normalizeTagName(name).length;
  const usage = tag ? tagUsage(doc, tag.id) : undefined;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (validation || save.saving) return;
    const ok = await save.run(async () => {
      if (mode === 'create') {
        const created = await tagsApi.createTag(name, 'User created');
        addToast('success', `Created tag ${created.name}.`);
      } else if (tag) {
        const renamed = await tagsApi.renameTag(tag.id, name);
        addToast('success', renamed.name === tag.name ? 'No change to save.' : `Renamed ${tag.name} to ${renamed.name}.`);
      }
    });
    if (ok) onClose();
  };

  return (
    <form onSubmit={submit} className="space-y-4 text-xs" noValidate>
      <DialogHeader>
        <DialogTitle>{mode === 'create' ? 'Create tag' : 'Rename tag'}</DialogTitle>
        <DialogDescription>
          {mode === 'create'
            ? 'New tags are active at once and can be used on events.'
            : `This changes the name on ${plural(usage?.events ?? 0, 'event')}.`}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor={fieldId} className="font-semibold text-foreground">
            Tag name
          </label>
          <span id={`${fieldId}-count`} className={cn('font-mono tabular-nums', length > TAG_CFG.nameMaxLength ? 'text-destructive' : 'text-muted-foreground')}>
            {length} of {TAG_CFG.nameMaxLength}
          </span>
        </div>
        <input
          id={fieldId}
          autoFocus
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setTouched(true);
            save.reset();
          }}
          aria-invalid={touched && Boolean(validation)}
          aria-describedby={`${fieldId}-count ${fieldId}-error`}
          className={cn(inputClass, touched && validation ? 'border-destructive' : 'border-input')}
        />
        <p id={`${fieldId}-error`} role={touched && validation ? 'alert' : undefined} className="min-h-4 text-destructive">
          {touched && validation}
          {touched && duplicate && (
            <>
              {' '}
              <button
                type="button"
                className="text-link underline hover:text-link-hover"
                onClick={() => {
                  onClose();
                  onFocusTag(duplicate.name);
                }}
              >
                View {duplicate.name}
              </button>
            </>
          )}
        </p>
      </div>
      <SaveError state={save} />
      <DialogFooter>
        <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.saving} className="h-9 px-4 text-xs font-semibold">
          {save.saving ? 'Saving' : save.retryable ? 'Retry' : mode === 'create' ? 'Create tag' : 'Rename'}
        </Button>
      </DialogFooter>
    </form>
  );
}

function MergeForm({ initialIds, onClose, onViewHistory }: { initialIds: string[]; onClose: () => void; onViewHistory: () => void }) {
  const doc = useTagState();
  const { addToast } = useToast();
  const save = useSave();
  const live = useMemo(() => visibleTags(doc), [doc]);
  const [ids, setIds] = useState(initialIds);
  const selected = ids.flatMap((id) => live.filter((tag) => tag.id === id));
  const usageOf = (id: string) => tagUsage(doc, id).events;
  const defaultSurvivor = [...selected].sort((a, b) => usageOf(b.id) - usageOf(a.id))[0]?.id ?? '';
  const [chosen, setChosen] = useState('');
  const survivorId = selected.some((tag) => tag.id === chosen) ? chosen : defaultSurvivor;
  const survivor = selected.find((tag) => tag.id === survivorId);
  const impact = mergeImpact(doc, selected.map((tag) => tag.id));
  const others = live.filter((tag) => !ids.includes(tag.id));

  const submit = async () => {
    if (selected.length < 2 || !survivor || save.saving) return;
    const count = selected.length;
    const ok = await save.run(async () => {
      await tagsApi.mergeTags(selected.map((tag) => tag.id), survivor.id);
    });
    if (ok) {
      addToast('success', `Merged ${count} tags into ${survivor.name}.`, undefined, { action: { label: 'View history', onClick: onViewHistory } });
      onClose();
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle>Merge tags</DialogTitle>
        <DialogDescription>Every event using these tags moves to the tag you keep. The others are retired.</DialogDescription>
      </DialogHeader>
      {others.length > 0 && (
        <label className="block space-y-1.5">
          <span className="font-semibold text-foreground">{selected.length < 2 ? 'Merge with' : 'Add another tag'}</span>
          <select
            value=""
            onChange={(event) => event.target.value && setIds((current) => [...current, event.target.value])}
            className={cn(inputClass, 'border-input')}
          >
            <option value="">Choose a tag</option>
            {others.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {selected.length > 0 && (
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 font-semibold text-foreground">Tag to keep</legend>
          {selected.map((tag) => {
            return (
              <label key={tag.id} className={cn('flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3', survivorId === tag.id ? 'border-primary bg-primary/10' : 'border-border')}>
                <input type="radio" name="merge-survivor" checked={survivorId === tag.id} onChange={() => setChosen(tag.id)} />
                <span className="font-semibold text-foreground">{tag.name}</span>
                <span className="text-muted-foreground">{plural(usageOf(tag.id), 'event')}</span>
                {ids.length > initialIds.length && !initialIds.includes(tag.id) && (
                  <button type="button" className="ml-auto text-muted-foreground hover:text-foreground" onClick={() => setIds((current) => current.filter((id) => id !== tag.id))}>
                    Remove
                  </button>
                )}
              </label>
            );
          })}
        </fieldset>
      )}
      {survivor && selected.length >= 2 && (
        <p className="rounded-lg border border-border bg-muted p-3 text-foreground" aria-live="polite">
          {plural(impact.events, 'event')} will use {survivor.name}. Events that have more than one of these tags will show it once.
        </p>
      )}
      <SaveError state={save} />
      <DialogFooter>
        <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" disabled={selected.length < 2 || save.saving} className="h-9 px-4 text-xs font-semibold" onClick={submit}>
          {save.saving ? 'Saving' : save.retryable ? 'Retry' : 'Merge tags'}
        </Button>
      </DialogFooter>
    </div>
  );
}

function DeactivateForm({ tagId, onClose }: { tagId: string; onClose: () => void }) {
  const doc = useTagState();
  const { addToast } = useToast();
  const save = useSave();
  const tag = doc.tags.find((item) => item.id === tagId);
  if (!tag) return null;
  const submit = async () => {
    const ok = await save.run(async () => {
      await tagsApi.setTagStatus(tag.id, 'Inactive');
    });
    if (ok) {
      addToast('success', `Deactivated ${tag.name}.`);
      onClose();
    }
  };
  return (
    <div className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle>Deactivate tag</DialogTitle>
        <DialogDescription className="text-xs text-foreground">{tag.name} will no longer be suggested. Existing events keep it.</DialogDescription>
      </DialogHeader>
      <SaveError state={save} />
      <DialogFooter>
        <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" disabled={save.saving} className="h-9 px-4 text-xs font-semibold" onClick={submit}>
          {save.saving ? 'Saving' : save.retryable ? 'Retry' : 'Deactivate'}
        </Button>
      </DialogFooter>
    </div>
  );
}

function DeleteForm({ tagId, onClose, onSwitch }: { tagId: string; onClose: () => void; onSwitch: (action: CatalogAction, ids: string[]) => void }) {
  const doc = useTagState();
  const { addToast } = useToast();
  const save = useSave();
  const tag = doc.tags.find((item) => item.id === tagId);
  if (!tag) return null;
  const { events } = tagUsage(doc, tag.id);
  const blocked = events > 0 && TAG_CFG.deleteInUseBehavior === 'block';
  const removeFirst = events > 0 && TAG_CFG.deleteInUseBehavior === 'remove';
  const submit = async () => {
    let removedFrom = 0;
    const ok = await save.run(async () => {
      ({ removedFrom } = await tagsApi.deleteTag(tag.id));
    });
    if (ok) {
      addToast('success', removedFrom ? `Removed ${tag.name} from ${plural(removedFrom, 'event')} and deleted it.` : `Deleted ${tag.name}.`);
      onClose();
    }
  };
  return (
    <div className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle>{blocked ? 'Tag in use' : 'Delete tag'}</DialogTitle>
        <DialogDescription className="text-xs text-foreground">
          {blocked ? (
            <>
              {inUseMessage(tag.name, events)}{' '}
              <button
                type="button"
                className="cursor-pointer rounded text-link underline hover:text-link-hover focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary"
                onClick={() => {
                  onClose();
                  openTagEvents(tag.id, () => document.getElementById(`tag-actions-${tag.id}`));
                }}
              >
                View events
              </button>
            </>
          ) : (
            `Delete ${tag.name}? This cannot be undone.`
          )}
        </DialogDescription>
      </DialogHeader>
      {removeFirst && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-status-warning-border bg-status-warning-tint px-3 py-2 text-status-warning">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>
            {tag.name} is used by {plural(events, 'event')}. Deleting it removes it from every one of them, and their history keeps a removal line.
          </p>
        </div>
      )}
      <SaveError state={save} />
      <DialogFooter>
        {blocked ? (
          <>
            <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose}>
              Close
            </Button>
            {tag.status === 'Active' && (
              <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={() => onSwitch('deactivate', [tag.id])}>
                Deactivate instead
              </Button>
            )}
            <Button type="button" className="h-9 px-4 text-xs font-semibold" onClick={() => onSwitch('merge', [tag.id])}>
              Merge instead
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={save.saving} className="h-9 px-4 text-xs font-semibold" onClick={submit}>
              {save.saving ? 'Saving' : save.retryable ? 'Retry' : removeFirst ? `Remove from ${plural(events, 'event')} and delete` : 'Delete tag'}
            </Button>
          </>
        )}
      </DialogFooter>
    </div>
  );
}

/** Every Tag Management dialog (section 4.5). One dialog is open at a time. */
export function TagManagementDialogs({
  action,
  onClose,
  onSwitch,
  onFocusTag,
  onViewHistory,
}: {
  action: { action: CatalogAction; ids: string[]; key: number } | null;
  onClose: () => void;
  onSwitch: (action: CatalogAction, ids: string[]) => void;
  onFocusTag: (name: string) => void;
  onViewHistory: () => void;
}) {
  const returnFocus = () => {
    const id = action?.ids[0];
    const row = id ? document.getElementById(`tag-actions-${id}`) : null;
    return row ?? document.getElementById('create-tag-button');
  };
  return (
    <Dialog open={action !== null} onOpenChange={(open) => !open && onClose()}>
      {action && (
        <TagDialogContent finalFocus={returnFocus}>
          {action.action === 'create' && <NameForm key={action.key} mode="create" onClose={onClose} onFocusTag={onFocusTag} />}
          {action.action === 'rename' && <NameForm key={action.key} mode="rename" tagId={action.ids[0]} onClose={onClose} onFocusTag={onFocusTag} />}
          {action.action === 'merge' && <MergeForm key={action.key} initialIds={action.ids} onClose={onClose} onViewHistory={onViewHistory} />}
          {action.action === 'deactivate' && <DeactivateForm key={action.key} tagId={action.ids[0]} onClose={onClose} />}
          {action.action === 'delete' && <DeleteForm key={action.key} tagId={action.ids[0]} onClose={onClose} onSwitch={onSwitch} />}
        </TagDialogContent>
      )}
    </Dialog>
  );
}
