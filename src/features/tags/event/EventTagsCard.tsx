import { useState } from 'react';
import { Tags } from 'lucide-react';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/contexts/ToastContext';
import { useUiMode } from '@/hooks/useUiMode';
import { cn } from '@/lib/utils';
import { TAG_MESSAGES } from '../config';
import { useCan, useEventTags, useTagAudit, useTagsLoad } from '../hooks';
import { tagErrorMessage, toSaveError, type SaveError } from '../rules';
import { SaveErrorNotice } from '../SaveErrorNotice';
import { tagsApi } from '../store';
import { TagChip } from '../TagChip';
import { pickName, pickReference } from '../TagCombobox';
import { TagPicker, type TagPick } from '../TagPicker';
import type { EventTagLink } from '../types';

/**
 * The editable tag field of one event: chips, picker, saving and error states. The event detail card
 * and the row dialog both render it, so a row follows exactly the same rules as the detail page.
 * Information only: it never touches risk, counts or the event state.
 */
export function EventTagsField({ eventId, autoFocus }: { eventId: string; autoFocus?: boolean }) {
  const { items, count, limit } = useEventTags(eventId);
  const canTag = useCan('events.tag') && tagsApi.available;
  const load = useTagsLoad();
  const { addToast } = useToast();
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<(SaveError & { retry: () => void }) | null>(null);

  const add = async (pick: TagPick): Promise<boolean> => {
    setPendingName(pickName(pick));
    setError(null);
    try {
      await tagsApi.addEventTag(eventId, pickReference(pick));
      return true;
    } catch (caught) {
      setError({ ...toSaveError(caught), retry: () => void add(pick) });
      return false;
    } finally {
      setPendingName(null);
    }
  };

  const remove = async (link: EventTagLink, name: string) => {
    setRemoving(link.tagId);
    setError(null);
    try {
      const removed = await tagsApi.removeEventTag(eventId, link.tagId);
      addToast('success', `Removed ${name}.`, undefined, {
        action: { label: 'Undo', onClick: () => void tagsApi.restoreEventTag(removed).catch((caught: unknown) => addToast('error', tagErrorMessage(caught))) },
      });
    } catch (caught) {
      setError({ ...toSaveError(caught), retry: () => void remove(link, name) });
    } finally {
      setRemoving(null);
    }
  };

  if (load.status === 'loading') {
    return (
      <div className="flex gap-2" role="status" aria-label="Loading tags">
        <Skeleton className="h-6 w-20" />
        <Skeleton className="h-6 w-16" />
      </div>
    );
  }
  if (load.status === 'error') {
    return <SaveErrorNotice error={{ message: load.message ?? 'Unable to load tags. Try again.', conflict: false }} onRetry={load.retry} />;
  }
  return (
    <>
      {count === 0 && !pendingName ? (
        <p className="text-muted-foreground">No tags yet.</p>
      ) : (
        <ul aria-label="Tags on this event" className="flex flex-wrap gap-1.5">
          {items.map(({ link, tag }) => (
            <li key={tag.id}>
              <TagChip tagId={tag.id} link={link} saving={removing === tag.id} onRemove={canTag ? () => void remove(link, tag.name) : undefined} />
            </li>
          ))}
          {pendingName && (
            <li role="status" className="inline-flex h-6 items-center rounded-full border border-border px-2.5 text-muted-foreground">
              Saving {pendingName}
            </li>
          )}
        </ul>
      )}
      {canTag && (
        <div className="max-w-sm">
          <TagPicker mode="event" autoFocus={autoFocus} assignedIds={items.map(({ tag }) => tag.id)} atLimit={count >= limit} onPick={add} />
        </div>
      )}
      <SaveErrorNotice error={error} onRetry={error?.retry} />
      {canTag && <p className="text-muted-foreground">{TAG_MESSAGES.eventRiskSafety}</p>}
    </>
  );
}

/**
 * Tags card of the event detail, below the key facts. Information only. Tag changes live in the
 * event history, so the header only links there once there is something to read.
 */
export function EventTagsCard({ eventId, onOpenHistory }: { eventId: string; onOpenHistory: (trigger: HTMLButtonElement) => void }) {
  const { count, limit } = useEventTags(eventId);
  const canTag = useCan('events.tag') && tagsApi.available;
  const changes = useTagAudit({ eventId }).length;
  const { isTablet } = useUiMode();
  return (
    <section
      aria-labelledby={`event-tags-${eventId}`}
      data-testid="event-tags-card"
      className="shrink-0 rounded-xl border border-border bg-card shadow-xs"
      // Buttons keep the focus in the field. Closing the open suggestion list would move the
      // column under the pointer and the click would be lost.
      onMouseDown={(event) => {
        if ((event.target as HTMLElement).closest('button')) event.preventDefault();
      }}
    >
      <div className="flex min-h-12 items-center gap-1.5 border-b border-border px-4 py-2">
        <Tags className="size-4 text-primary" />
        <h3 id={`event-tags-${eventId}`} className="text-sm font-semibold text-foreground">
          Tags
        </h3>
        {(canTag || count >= 10) && (
          <span className="font-mono text-xs text-muted-foreground">
            {count} of {limit}
          </span>
        )}
        {changes > 0 && (
          <button
            type="button"
            onClick={(event) => onOpenHistory(event.currentTarget)}
            className={cn('ml-auto cursor-pointer rounded text-xs text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary', isTablet ? 'min-h-11 px-2' : 'min-h-7 px-1')}
          >
            History ({changes})
          </button>
        )}
      </div>
      <div className="space-y-3 p-4 text-xs">
        <EventTagsField key={eventId} eventId={eventId} />
      </div>
    </section>
  );
}

/** "Add tags" from an event row: the same field as the event detail, in a dialog. */
export function EventTagsDialog({ eventId, onClose }: { eventId: string | null; onClose: () => void }) {
  const [shownId, setShownId] = useState(eventId ?? '');
  if (eventId && eventId !== shownId) setShownId(eventId);
  return (
    <Dialog open={eventId !== null} onOpenChange={(open) => !open && onClose()}>
      <ResponsiveDialogContent>
        <DialogHeader>
          <DialogTitle>Add tags to {shownId}</DialogTitle>
          <DialogDescription>Each tag is saved as soon as you pick it.</DialogDescription>
        </DialogHeader>
        <div className="min-h-80 space-y-3 text-xs">
          <EventTagsField key={shownId} eventId={shownId} autoFocus />
        </div>
        <DialogFooter>
          <Button className="h-9 px-4 text-xs font-semibold" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
