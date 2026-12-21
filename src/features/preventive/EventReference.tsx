import { Link } from 'react-router-dom';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { useEvents } from '@/contexts/EventsContext';
import { EventTagSummary } from '@/features/tags/event/EventTagSummary';
import { formatEventDate } from '@/lib/dateTime';
import type { RequestEvent } from './types';

/** The event behind a request or a protection: code, level, tags, type, camera and time. */
export function EventReference({ event }: { event: RequestEvent }) {
  const { events } = useEvents();
  const uuid = events.find((item) => item.id === event.id)?.uuid;
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border px-3 py-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <Link to={`/events/${uuid ?? event.id}`} className="rounded font-mono text-link hover:underline focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary">
          {event.id}
        </Link>
        {event.level && <PriorityBadge priority={event.level} />}
        <EventTagSummary eventId={event.id} max={3} className="flex-wrap" />
      </div>
      <p className="text-sm font-semibold text-foreground">{event.type}</p>
      <p className="text-muted-foreground">{[event.device, formatEventDate(event.capturedAt)].filter(Boolean).join(' · ')}</p>
    </div>
  );
}

/** A person with a second line, for example the time they approved a request. */
export function PersonLine({ name, detail }: { name: string; detail: string }) {
  return (
    <span className="flex flex-col">
      <span>{name}</span>
      <span className="text-muted-foreground">{detail}</span>
    </span>
  );
}
