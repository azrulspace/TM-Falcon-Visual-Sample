import { useState } from 'react';
import { Tags } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/contexts/ToastContext';
import { TAG_MESSAGES } from '../config';
import { useCan, useEventTags, useTagsLoad } from '../hooks';
import { tagErrorMessage, toSaveError, type SaveError } from '../rules';
import { PreviewNotice } from '../PreviewNotice';
import { SaveErrorNotice } from '../SaveErrorNotice';
import { tagsApi } from '../store';
import { TagChip } from '../TagChip';
import { TagPicker, type TagPick } from '../TagPicker';
import type { EventTagLink } from '../types';

/** Tags field on the event detail (Run 3, section 4.3). Information only: it never touches risk. */
export function EventTagsCard({ eventId }: { eventId: string }) {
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
        {load.status === 'loading' ? (
          <div className="flex gap-2" role="status" aria-label="Loading tags">
            <Skeleton className="h-6 w-20" />
            <Skeleton className="h-6 w-16" />
          </div>
        ) : load.status === 'error' ? (
          <SaveErrorNotice error={{ message: load.message ?? 'Unable to load tags. Try again.', conflict: false }} onRetry={load.retry} />
        ) : (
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
                <TagPicker mode="event" assignedIds={items.map(({ tag }) => tag.id)} atLimit={count >= limit} onPick={add} />
              </div>
            )}
            <SaveErrorNotice error={error} onRetry={error?.retry} />
            {canTag && <p className="text-muted-foreground">{TAG_MESSAGES.eventRiskSafety}</p>}
          </>
        )}
      </div>
      <div className="border-t border-border px-4 py-2.5">
        <PreviewNotice />
      </div>
    </section>
  );
}
