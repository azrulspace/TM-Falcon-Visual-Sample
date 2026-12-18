/** The events that site grouping and related events look at: every event of the inbox. */
import { events } from '../../data/events.ts';
import type { LocatedEvent } from './rules.ts';

export interface SiteEvent extends LocatedEvent {
  title: string;
}

export function buildSiteEvents(): SiteEvent[] {
  return events.map((event) => ({ id: event.id, siteId: event.siteId, at: event.captured, location: event.location, title: event.type }));
}
