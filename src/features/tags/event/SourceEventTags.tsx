import { useEventTags } from '../hooks';
import { EventTagSummary } from './EventTagSummary';

/** Tags of a case source event, with a quiet line when there are none (C19). */
export function SourceEventTags({ eventId }: { eventId: string }) {
  const { count } = useEventTags(eventId);
  return count ? <EventTagSummary eventId={eventId} max={6} /> : <span className="text-muted-foreground">No tags</span>;
}
