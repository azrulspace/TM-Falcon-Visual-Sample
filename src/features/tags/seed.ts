/**
 * Seed data (events only). Event ids come from src/data/events.ts, so the seed never becomes a second
 * source of truth for events. Every event of the staging snapshot carries the tag of its threat; the
 * hand picked samples sit on the older events.
 */
import { SEED_EVENTS_LIST, STAGING_EVENTS } from '../../data/events.ts';
import { THREAT_TAG_IDS } from '../threats/config.ts';
import { TAGS_SCHEMA_VERSION } from './config.ts';
import { tagNameKey } from './rules.ts';
import type { AuditEntry, EventTagLink, Tag, TagSource, TagStatus, TagsDocument } from './types.ts';

const ADMIN = 'Admin (sample)';
const AISHA = 'Aisha Rahman';
const DANIEL = 'Daniel Tan';
const PRIYA = 'Priya Nair';

/** Events used by the seed. Acknowledged and dismissed (Resolved in the inbox) events show that any state can be tagged. */
const ROWS = SEED_EVENTS_LIST.map((event) => event.id);
const firstWithState = (state: string, fallback: number) => SEED_EVENTS_LIST.find((event, index) => index >= 19 && event.state === state)?.id ?? ROWS[fallback];
export const SEED_EVENTS = {
  threeTags: ROWS[12],
  monkey: ROWS[13],
  theft: ROWS[14],
  mergeCandidate: ROWS[15],
  withInactive: ROWS[16],
  person: ROWS[17],
  nearLimit: ROWS[18],
  acknowledged: firstWithState('Acknowledged', 20),
  dismissed: firstWithState('Resolved', 21),
} as const;

/**
 * The starting list (TFV 334): the three fixed event tags, one per threat (TFV 333, TFV 357, TFV 358).
 * Ids stay stable; the names follow the threat names.
 */
const STARTING_LIST = [
  { id: 'tag_monkey', name: 'Animal & rodent' },
  { id: 'tag_theft', name: 'Theft & vandalism' },
  { id: 'tag_construction', name: 'Construction' },
];

/** Tags users typed on events. Together with the starting list they give 22 active tags. */
const USER_CREATED = [
  'person',
  'drone',
  'bird nest',
  'cable sag',
  'fire risk',
  'flooding',
  'graffiti',
  'illegal connection',
  'kite string',
  'vandalism',
  'lightning',
  'rust',
  'tree growth',
  'road works',
  'pole lean',
  'water ingress',
  'storm damage',
  'animal nest',
  'loose cover',
];

/** The twelve newest older events with 0 to 20 tags, so the Tags column can be checked at every size. */
export const SAMPLE_EVENTS: ReadonlyArray<{ id: string; tags: number }> = [0, 1, 2, 3, 5, 0, 8, 10, 14, 17, 20, 2].map((tags, row) => ({ id: ROWS[row], tags }));

const idOf = (name: string) => `tag_${name.toLowerCase().replace(/\s+/g, '_')}`;

export function buildSeed(now: Date = new Date()): TagsDocument {
  const at = (daysAgo: number, hour = 9, minute = 0) => {
    const date = new Date(now.getTime() - daysAgo * 86_400_000);
    date.setHours(hour, minute, 0, 0);
    return date.toISOString();
  };
  const tags: Tag[] = [];
  const makeTag = (name: string, source: TagSource, status: TagStatus, createdBy: string, daysAgo: number, id = idOf(name)) => {
    const createdAt = at(daysAgo, 8, 30);
    tags.push({ id, name, nameKey: tagNameKey(name), source, status, createdAt, createdBy, updatedAt: createdAt, updatedBy: createdBy });
    return id;
  };

  STARTING_LIST.forEach((tag) => makeTag(tag.name, 'Starting list', 'Active', 'System', 60, tag.id));
  USER_CREATED.forEach((name, i) => makeTag(name, 'User created', 'Active', [AISHA, DANIEL, PRIYA, ADMIN][i % 4], 40 - i));
  // CCTV present was deactivated after it was put on events.
  const cctv = makeTag('CCTV present', 'Starting list', 'Active', 'System', 60);
  const cctvTag = tags.find((tag) => tag.id === cctv)!;
  cctvTag.status = 'Inactive';
  cctvTag.updatedAt = at(3, 15, 10);
  cctvTag.updatedBy = ADMIN;
  // Merge candidate: a free text duplicate of monkey.
  const monkeys = makeTag('monkeys', 'User created', 'Active', PRIYA, 5);
  const [monkey, theft, construction] = STARTING_LIST.map((tag) => tag.id);
  const [person, drone] = ['person', 'drone'].map(idOf);

  const eventLinks: EventTagLink[] = [];
  const linkEvent = (eventId: string, tagId: string, addedBy: string, daysAgo: number) => {
    if (!eventLinks.some((link) => link.eventId === eventId && link.tagId === tagId)) eventLinks.push({ eventId, tagId, addedBy, addedAt: at(daysAgo, 11, 40) });
  };
  linkEvent(SEED_EVENTS.threeTags, monkey, AISHA, 1);
  linkEvent(SEED_EVENTS.threeTags, person, AISHA, 1);
  linkEvent(SEED_EVENTS.threeTags, drone, DANIEL, 1);
  linkEvent(SEED_EVENTS.monkey, monkey, DANIEL, 1);
  linkEvent(SEED_EVENTS.theft, theft, PRIYA, 2);
  linkEvent(SEED_EVENTS.mergeCandidate, monkeys, PRIYA, 2);
  linkEvent(SEED_EVENTS.mergeCandidate, monkey, PRIYA, 2);
  linkEvent(SEED_EVENTS.withInactive, cctv, AISHA, 6);
  linkEvent(SEED_EVENTS.person, person, DANIEL, 1);
  linkEvent(SEED_EVENTS.acknowledged, theft, DANIEL, 4);
  linkEvent(SEED_EVENTS.acknowledged, construction, DANIEL, 4);
  linkEvent(SEED_EVENTS.dismissed, monkeys, AISHA, 9);
  linkEvent(SEED_EVENTS.dismissed, 'tag_kite_string', AISHA, 9);

  // 19 tags: limit minus 1.
  const pool = tags.filter((tag) => tag.status === 'Active' && tag.id !== monkeys).map((tag) => tag.id);
  pool.slice(0, 19).forEach((tagId) => linkEvent(SEED_EVENTS.nearLimit, tagId, ADMIN, 3));

  // Sample rows. Each takes its tags from the active pool, starting at a different point.
  const take = (from: number, count: number) => Array.from({ length: count }, (_, i) => pool[(from + i) % pool.length]);
  SAMPLE_EVENTS.forEach((sample, row) => {
    const ids =
      row === 2
        ? [monkey, idOf('bird nest')]
        : row === 3
          ? // Leads with the deactivated tag, to show how it looks.
            [cctv, theft, idOf('vandalism')]
          : take(row * 3, sample.tags);
    ids.forEach((tagId) => linkEvent(sample.id, tagId, PRIYA, 2));
  });

  // The staging snapshot: one tag per event, added by the rule that raised it.
  STAGING_EVENTS.forEach((event) => event.threatId && eventLinks.push({ eventId: event.id, tagId: THREAT_TAG_IDS[event.threatId], addedBy: 'Platform', addedAt: event.receivedAt ?? event.captured }));
  // Two more tags on the event of request PPR 0001, as staging shows it.
  for (const tagId of [construction, theft]) linkEvent('EVT-0677', tagId, ADMIN, 1);

  const audit: AuditEntry[] = [
    { id: 'audit_seed_8', at: at(1, 11, 40), actor: AISHA, action: 'event.tag.added', tagId: drone, eventId: SEED_EVENTS.threeTags, tagName: 'drone' },
    { id: 'audit_seed_7', at: at(1, 11, 40), actor: AISHA, action: 'event.tag.added', tagId: person, eventId: SEED_EVENTS.threeTags, tagName: 'person' },
    { id: 'audit_seed_6', at: at(1, 11, 40), actor: AISHA, action: 'event.tag.added', tagId: monkey, eventId: SEED_EVENTS.threeTags, tagName: 'monkey' },
    { id: 'audit_seed_5', at: at(3, 15, 10), actor: ADMIN, action: 'tag.deactivated', tagId: cctv, tagName: 'CCTV present', before: 'Active', after: 'Inactive' },
    { id: 'audit_seed_4', at: at(4, 11, 40), actor: DANIEL, action: 'event.tag.added', tagId: theft, eventId: SEED_EVENTS.acknowledged, tagName: 'theft' },
    { id: 'audit_seed_3', at: at(5, 8, 30), actor: PRIYA, action: 'tag.created', tagId: monkeys, tagName: 'monkeys', after: 'monkeys' },
    { id: 'audit_seed_2', at: at(39, 8, 30), actor: DANIEL, action: 'tag.created', tagId: drone, tagName: 'drone', after: 'drone' },
    { id: 'audit_seed_1', at: at(40, 8, 30), actor: AISHA, action: 'tag.created', tagId: person, tagName: 'person', after: 'person' },
  ];

  return { schemaVersion: TAGS_SCHEMA_VERSION, revision: 1, lastWriteAt: now.toISOString(), tags, eventLinks, audit };
}
