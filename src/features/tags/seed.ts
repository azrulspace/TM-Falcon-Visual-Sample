/**
 * Seed data (events only). Event ids come from src/data/events.ts and the EVT 0440 fixture,
 * so the seed never becomes a second source of truth for events.
 */
import { TAGS_SCHEMA_VERSION } from './config.ts';
import { tagNameKey } from './rules.ts';
import type { AuditEntry, EventTagLink, Tag, TagSource, TagStatus, TagsDocument } from './types.ts';

const ADMIN = 'Admin (sample)';
const AISHA = 'Aisha Rahman';
const DANIEL = 'Daniel Tan';
const PRIYA = 'Priya Nair';

/** Events used by the seed. Acknowledged and dismissed (Resolved in the inbox) events show that any state can be tagged. */
export const SEED_EVENTS = {
  threeTags: 'EVT-0238',
  monkey: 'EVT-0237',
  theft: 'EVT-0236',
  mergeCandidate: 'EVT-0235',
  withInactive: 'EVT-0234',
  person: 'EVT-0233',
  nearLimit: 'EVT-0230',
  acknowledged: 'EVT-0216',
  dismissed: 'EVT-0151',
} as const;

/** The starting list (TFV 334). */
const STARTING_LIST = ['monkey', 'theft', 'construction'];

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

/** The first twelve rows of the Event inbox (newest first) with 0 to 20 tags, so the Tags column can be checked at every size. */
export const SAMPLE_EVENTS: ReadonlyArray<{ id: string; tags: number }> = [
  { id: 'EVT-0440', tags: 0 },
  { id: 'EVT-0258', tags: 1 },
  { id: 'EVT-0257', tags: 2 },
  { id: 'EVT-0256', tags: 3 },
  { id: 'EVT-0255', tags: 5 },
  { id: 'EVT-0254', tags: 0 },
  { id: 'EVT-0253', tags: 8 },
  { id: 'EVT-0252', tags: 10 },
  { id: 'EVT-0251', tags: 14 },
  { id: 'EVT-0250', tags: 17 },
  { id: 'EVT-0249', tags: 20 },
  { id: 'EVT-0248', tags: 2 },
];

const idOf = (name: string) => `tag_${name.toLowerCase().replace(/\s+/g, '_')}`;

export function buildSeed(now: Date = new Date()): TagsDocument {
  const at = (daysAgo: number, hour = 9, minute = 0) => {
    const date = new Date(now.getTime() - daysAgo * 86_400_000);
    date.setHours(hour, minute, 0, 0);
    return date.toISOString();
  };
  const tags: Tag[] = [];
  const makeTag = (name: string, source: TagSource, status: TagStatus, createdBy: string, daysAgo: number) => {
    const createdAt = at(daysAgo, 8, 30);
    tags.push({ id: idOf(name), name, nameKey: tagNameKey(name), source, status, createdAt, createdBy, updatedAt: createdAt, updatedBy: createdBy });
    return idOf(name);
  };

  STARTING_LIST.forEach((name) => makeTag(name, 'Starting list', 'Active', 'System', 60));
  USER_CREATED.forEach((name, i) => makeTag(name, 'User created', 'Active', [AISHA, DANIEL, PRIYA, ADMIN][i % 4], 40 - i));
  // CCTV present was deactivated after it was put on events.
  const cctv = makeTag('CCTV present', 'Starting list', 'Active', 'System', 60);
  const cctvTag = tags.find((tag) => tag.id === cctv)!;
  cctvTag.status = 'Inactive';
  cctvTag.updatedAt = at(3, 15, 10);
  cctvTag.updatedBy = ADMIN;
  // Merge candidate: a free text duplicate of monkey.
  const monkeys = makeTag('monkeys', 'User created', 'Active', PRIYA, 5);
  const [monkey, theft, construction] = STARTING_LIST.map(idOf);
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
      sample.id === 'EVT-0257'
        ? [monkey, idOf('bird nest')]
        : sample.id === 'EVT-0256'
          ? // Leads with the deactivated tag, to show how it looks.
            [cctv, theft, idOf('vandalism')]
          : take(row * 3, sample.tags);
    ids.forEach((tagId) => linkEvent(sample.id, tagId, PRIYA, 2));
  });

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
