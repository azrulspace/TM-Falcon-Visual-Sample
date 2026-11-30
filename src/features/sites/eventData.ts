/**
 * The events that site grouping and related events look at: the inbox events plus the
 * Overview map events (which carry exact capture times), one entry per id.
 */
import { events } from '../../data/events.ts';
import { allOverviewEvents } from '../../data/overviewStagingFixtures.ts';
import { formatId } from '../../lib/utils.ts';
import { DEFAULT_SITE_ID } from './config.ts';
import type { LocatedEvent } from './rules.ts';

export interface SiteEvent extends LocatedEvent {
  title: string;
}

export function buildSiteEvents(): SiteEvent[] {
  const byId = new Map<string, SiteEvent>();
  for (const event of events) {
    byId.set(event.id, { id: event.id, siteId: event.siteId, at: event.captured, location: event.location, title: event.type });
  }
  for (const event of allOverviewEvents) {
    const id = formatId(event.id);
    // Overview events are all captured in Teluk Panglima Garang.
    byId.set(id, { id, siteId: byId.get(id)?.siteId ?? DEFAULT_SITE_ID, at: event.capturedAt, location: event.location, title: event.title });
  }
  return [...byId.values()];
}
