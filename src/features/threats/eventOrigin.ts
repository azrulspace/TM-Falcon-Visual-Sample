import { movedThreatPath } from './moved.ts';
import { threatPage, threatPath, threatSection } from './rules.ts';
import { THREATS } from './config.ts';

export interface EventListOrigin {
  /** Name of the list, for "Back to ...". */
  label: string;
  /** The list with its filters, as it was left. */
  to: string;
  crumbs: Array<{ label: string; to: string }>;
}

const INBOX: EventListOrigin = { label: 'Event inbox', to: '/events', crumbs: [{ label: 'Event inbox', to: '/events' }] };

/**
 * The event list an event was opened from, out of the last list address of the session. An event
 * opened from a threat page goes back to that page, not to the Event inbox of all threats.
 */
export function eventListOrigin(saved: string | null): EventListOrigin {
  if (!saved) return INBOX;
  const [savedPath, query] = saved.split('?');
  // A session from before the pages moved still holds the old address.
  const stored = movedThreatPath(savedPath, query ?? '') ?? saved;
  const [path] = stored.split('?');
  if (path === '/events') return { ...INBOX, to: stored, crumbs: [{ label: INBOX.label, to: stored }] };
  const [, root, threatId, section, page] = path.split('/');
  const threat = root === 'threats' ? THREATS.find((item) => item.id === threatId) : undefined;
  const group = threat && threatSection(threat.id, section);
  const list = threat && threatPage(threat.id, section, page);
  if (!threat || !group || !list) return INBOX;
  return {
    label: list.label,
    to: stored,
    crumbs: [
      { label: threat.name, to: `/threats/${threat.id}` },
      { label: group.label, to: threatPath(threat.id, group.id) },
      { label: list.label, to: stored },
    ],
  };
}
