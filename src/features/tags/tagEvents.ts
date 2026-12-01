/**
 * The events of one tag, as listed by the Events dialog of Tag Management (TFV 334).
 * The ids come from the tag links, so the list always equals the Events count.
 */
import { sortEvents } from '../../data/eventSelectors.ts';
import type { FalconEvent } from '../../data/events.ts';
import { getCapturedInstant, getServerNow } from '../../lib/dateTime.ts';
import { isTombstone } from './rules.ts';
import type { Tag } from './types.ts';

/** Rows shown first and added by "Show 10 more". Search appears above this number of events. */
export const TAG_EVENTS_STEP = 10;

/** Merged and deleted tags cannot open the dialog. */
export function canViewTagEvents(tag: Pick<Tag, 'status'> | undefined): boolean {
  return Boolean(tag) && !isTombstone(tag!);
}

/** Tagged events, newest captured time first. Equal times keep the newest id first. */
export function listTagEvents(taggedIds: string[], events: FalconEvent[], now: Date = getServerNow()): FalconEvent[] {
  const wanted = new Set(taggedIds);
  const time = (event: FalconEvent) => getCapturedInstant(event.captured, now)?.date.getTime() ?? 0;
  return sortEvents(events.filter((event) => wanted.has(event.id)), 'captured', 'desc').sort((a, b) => time(b) - time(a));
}

const searchKey = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Search by id, type or activity text. Spacing and punctuation are ignored, so "evt 0258" finds the id. */
export function searchTagEvents(events: FalconEvent[], query: string): FalconEvent[] {
  const key = searchKey(query);
  if (!key) return events;
  return events.filter((event) => [event.id, event.type, event.detection].some((value) => searchKey(value).includes(key)));
}

/** Where "View" of one row leads. */
export function tagEventHref(eventId: string): string {
  return `/events/${encodeURIComponent(eventId)}`;
}
