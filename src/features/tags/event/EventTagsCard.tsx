import { useState } from 'react';
import { Tag as TagIcon, Tags } from 'lucide-react';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/contexts/ToastContext';
import { formatAbsoluteMYT } from '@/lib/dateTime';
import { TAG_MESSAGES } from '../config';
import { useCan, useEventTags, useTagAudit, useTagState, useTagsLoad } from '../hooks';
import { describeAudit, tagErrorMessage, toSaveError, type SaveError } from '../rules';
import { PreviewNotice } from '../PreviewNotice';
import { SaveErrorNotice } from '../SaveErrorNotice';
import { tagsApi } from '../store';
import { TagChip } from '../TagChip';
import { TagPicker, type TagPick } from '../TagPicker';
import type { EventTagLink } from '../types';

/** Event history projection of the audit trail, shown with the tag icon (Run 3, section 4.4). */
function EventTagHistory({ eventId }: { eventId: string }) {
  const doc = useTagState();
  const entries = useTagAudit({ eventId });
  const [all, setAll] = useState(false);
  return (
    <div className="border-t border-border px-4 py-3">
      <h4 className="mb-2 text-xs font-semibold text-foreground">Tag history</h4>
      {entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">No tag changes yet.</p>
      ) : (
        <ol aria-label="Tag history" className="space-y-2">
          {entries.slice(0, all ? entries.length : 4).map((entry) => (
            <li key={entry.id} className="flex items-start gap-2 text-xs">
              <TagIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div>
                <p className="text-foreground">{describeAudit(doc, entry)}</p>
                <p className="text-muted-foreground">
                  {entry.actor}, {formatAbsoluteMYT(entry.at)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
      {entries.length > 4 && (
        <button type="button" onClick={() => setAll((value) => !value)} className="mt-2 text-xs text-link hover:text-link-hover hover:underline">
          {all ? 'Show less' : `Show all ${entries.length}`}
        </button>
      )}
    </div>
  );
}

/**
 * The editable tag field of one event: chips, picker, saving and error states. The event detail card
 * and the row dialog both render it, so a row follows exactly the same rules as the detail page.
 * Information only: it never touches risk, counts or the event state.
 */
function EventTagsField({ eventId, autoFocus }: { eventId: string; autoFocus?: boolean }) {
  const { items, count, limit } = useEventTags(eventId);
  const canTag = useCan('events.tag') && tagsApi.available;
  const load = useTagsLoad();
  const { addToast } = useToast();
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<(SaveError & { retry: () => void }) | null>(null);

  const add = async (pick: TagPick): Promise<boolean> => {
    const reference = pick.kind === 'tag' ? pick.tag.id : pick.name;
    const name = pick.kind === 'tag' ? pick.tag.name : pick.name;
    setPendingName(name);
    setError(null);
    try {
      await tagsApi.addEventTag(eventId, reference);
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

/** Tags field on the event detail (Run 3, section 4.3). */
export function EventTagsCard({ eventId }: { eventId: string }) {
  const { count, limit } = useEventTags(eventId);
  const canTag = useCan('events.tag') && tagsApi.available;
  return (
    <section aria-labelledby={`event-tags-${eventId}`} className="rounded-xl border border-border bg-card shadow-xs">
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
      </div>
      <div className="space-y-3 p-4 text-xs">
        <EventTagsField key={eventId} eventId={eventId} />
      </div>
      <EventTagHistory eventId={eventId} />
      <div className="border-t border-border px-4 py-2.5">
        <PreviewNotice />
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
