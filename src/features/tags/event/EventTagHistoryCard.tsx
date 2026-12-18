import { useMemo } from 'react';
import { formatEventDate } from '@/lib/dateTime';
import { useEventTags, useTagAudit } from '../hooks';

/** Who added or removed the tags of one event, newest first. Hidden when there is nothing to show. */
export function EventTagHistoryCard({ eventId }: { eventId: string }) {
  const { items } = useEventTags(eventId);
  const audit = useTagAudit({ eventId, scope: 'event' });
  const lines = useMemo(() => {
    const changes = audit.map((entry) => ({ id: entry.id, actor: entry.actor, verb: entry.action === 'event.tag.removed' ? 'removed' : 'added', tag: entry.tagName ?? 'a tag', tagId: entry.tagId, at: entry.at }));
    // Tags set when the event came in have a link but no change entry.
    const first = items
      .filter(({ tag }) => !changes.some((change) => change.tagId === tag.id && change.verb === 'added'))
      .map(({ link, tag }) => ({ id: tag.id, actor: link.addedBy, verb: 'added', tag: tag.name, tagId: tag.id, at: link.addedAt }));
    return [...changes, ...first].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }, [items, audit]);
  if (!lines.length) return null;
  return (
    <section aria-label="Tag history" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-xs shadow-xs">
      <h3 className="text-sm font-semibold text-foreground">Tag history</h3>
      <ul className="flex flex-col gap-2">
        {lines.map((line) => (
          <li key={line.id} className="text-foreground">
            {line.actor} {line.verb} {line.tag}, <span className="text-muted-foreground">{formatEventDate(line.at)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
