/**
 * Seed data (shared contract, section 3.9).
 * Asset ids are poles from src/data/poles.ts and event ids come from src/data/events.ts,
 * so the seed never becomes a second source of truth for assets or events.
 */
import { TAGS_SCHEMA_VERSION } from './config.ts';
import { tagNameKey } from './rules.ts';
import type { AssetTagLink, AuditEntry, EventTagLink, RiskReview, Tag, TagSource, TagStatus, TagsDocument } from './types.ts';

const ADMIN = 'Admin (sample)';
const AISHA = 'Aisha Rahman';
const DANIEL = 'Daniel Tan';
const PRIYA = 'Priya Nair';

/** Poles used by the seed. All are active poles on Teluk Panglima Garang. */
export const SEED_ASSETS = {
  threeTags: 'TGP_P001',
  nearLimit: 'TGP_P002',
  withInactive: 'TGP_P003',
  mergeCandidate: 'TGP_P004',
  deviceDetected: 'TGP_P005',
  drone: 'TGP_P006',
  person: 'TGP_P007',
  extraA: 'AST-001',
  extraB: 'AST-002',
} as const;

/** Events used by the seed. */
export const SEED_EVENTS = {
  threeTags: 'EVT-0258',
  monkey: 'EVT-0257',
  theft: 'EVT-0256',
  mergeCandidate: 'EVT-0255',
  withInactive: 'EVT-0254',
  person: 'EVT-0253',
  nearLimit: 'EVT-0250',
} as const;

/** Extra user created tags, so one asset and one event can sit at 19 tags (limit minus 1). */
const FILLER_NAMES = [
  'bird nest',
  'vandalism',
  'flooding',
  'tree contact',
  'vehicle',
  'graffiti',
  'cable sag',
  'rust',
  'loose bolt',
  'illegal connection',
  'fire risk',
  'rodents',
  'kite string',
  'scaffolding',
];

export function buildSeed(now: Date = new Date()): TagsDocument {
  const at = (daysAgo: number, hour = 9, minute = 0) => {
    const date = new Date(now.getTime() - daysAgo * 86_400_000);
    date.setHours(hour, minute, 0, 0);
    return date.toISOString();
  };
  const tags: Tag[] = [];
  const makeTag = (id: string, name: string, source: TagSource, status: TagStatus, createdBy: string, daysAgo: number) => {
    const createdAt = at(daysAgo, 8, 30);
    tags.push({ id, name, nameKey: tagNameKey(name), source, status, createdAt, createdBy, updatedAt: createdAt, updatedBy: createdBy });
    return id;
  };

  const monkey = makeTag('tag_monkey', 'monkey', 'Starting list', 'Active', 'System', 60);
  const theft = makeTag('tag_theft', 'theft', 'Starting list', 'Active', 'System', 60);
  const construction = makeTag('tag_construction', 'construction', 'Starting list', 'Active', 'System', 60);
  const cctv = makeTag('tag_cctv_present', 'CCTV present', 'Starting list', 'Active', 'System', 60);
  const drone = makeTag('tag_drone', 'drone', 'User created', 'Active', AISHA, 21);
  const person = makeTag('tag_person', 'person', 'User created', 'Active', DANIEL, 14);
  const fence = makeTag('tag_fence_damage', 'fence damage', 'Device detected', 'Active', 'System', 10);
  const monkeys = makeTag('tag_monkeys', 'monkeys', 'User created', 'Active', PRIYA, 5);
  const fillers = FILLER_NAMES.map((name, i) => makeTag(`tag_${name.replace(/\s+/g, '_')}`, name, 'User created', 'Active', ADMIN, 30 - i));

  // CCTV present was deactivated after it was put on assets and events.
  const cctvTag = tags.find((tag) => tag.id === cctv)!;
  cctvTag.status = 'Inactive';
  cctvTag.updatedAt = at(3, 15, 10);
  cctvTag.updatedBy = ADMIN;

  const assetLinks: AssetTagLink[] = [];
  const linkAsset = (assetId: string, tagId: string, addedBy: string, daysAgo: number, source: AssetTagLink['source'] = 'Manual') => {
    const addedAt = at(daysAgo, 10, 15);
    assetLinks.push({ assetId, tagId, source, addedBy, addedAt, ...(source === 'Device detected' ? { lastDetectedAt: at(1, 9, 14) } : {}) });
  };
  linkAsset(SEED_ASSETS.threeTags, monkey, AISHA, 12);
  linkAsset(SEED_ASSETS.threeTags, theft, AISHA, 12);
  linkAsset(SEED_ASSETS.threeTags, construction, DANIEL, 9);
  // 19 tags: limit minus 1.
  [monkey, theft, construction, drone, person, ...fillers].forEach((tagId) => linkAsset(SEED_ASSETS.nearLimit, tagId, ADMIN, 8));
  linkAsset(SEED_ASSETS.withInactive, cctv, PRIYA, 20);
  linkAsset(SEED_ASSETS.withInactive, monkey, PRIYA, 20);
  linkAsset(SEED_ASSETS.mergeCandidate, monkeys, PRIYA, 5);
  linkAsset(SEED_ASSETS.mergeCandidate, monkey, PRIYA, 6);
  linkAsset(SEED_ASSETS.deviceDetected, monkey, DANIEL, 7);
  linkAsset(SEED_ASSETS.deviceDetected, fence, 'System', 4, 'Device detected');
  linkAsset(SEED_ASSETS.drone, drone, AISHA, 3);
  linkAsset(SEED_ASSETS.person, person, DANIEL, 2);
  linkAsset(SEED_ASSETS.person, theft, DANIEL, 2);
  linkAsset(SEED_ASSETS.extraA, monkeys, PRIYA, 4);
  linkAsset(SEED_ASSETS.extraB, construction, AISHA, 11);

  const eventLinks: EventTagLink[] = [];
  const linkEvent = (eventId: string, tagId: string, addedBy: string, daysAgo: number) => {
    eventLinks.push({ eventId, tagId, source: 'Manual', addedBy, addedAt: at(daysAgo, 11, 40) });
  };
  linkEvent(SEED_EVENTS.threeTags, monkey, AISHA, 1);
  linkEvent(SEED_EVENTS.threeTags, person, AISHA, 1);
  linkEvent(SEED_EVENTS.threeTags, drone, DANIEL, 1);
  linkEvent(SEED_EVENTS.monkey, monkey, DANIEL, 1);
  linkEvent(SEED_EVENTS.theft, theft, PRIYA, 2);
  linkEvent(SEED_EVENTS.mergeCandidate, monkeys, PRIYA, 2);
  linkEvent(SEED_EVENTS.withInactive, cctv, AISHA, 6);
  linkEvent(SEED_EVENTS.person, person, DANIEL, 1);
  [monkey, theft, construction, drone, person, ...fillers].forEach((tagId) => linkEvent(SEED_EVENTS.nearLimit, tagId, ADMIN, 3));

  const riskReviews: RiskReview[] = [
    { id: 'risk_seed_1', assetId: SEED_ASSETS.threeTags, level: 'High', reviewedAt: at(9, 14, 5), reviewedBy: AISHA, acknowledged: true, note: 'Repeated monkey activity near the cable.' },
    { id: 'risk_seed_2', assetId: SEED_ASSETS.deviceDetected, level: 'Medium', reviewedAt: at(4, 16, 20), reviewedBy: DANIEL, acknowledged: true },
    { id: 'risk_seed_3', assetId: SEED_ASSETS.person, level: 'Low', reviewedAt: at(2, 10, 45), reviewedBy: AISHA, acknowledged: true },
  ];

  const audit: AuditEntry[] = [
    { id: 'audit_seed_12', at: at(1, 11, 40), actor: AISHA, action: 'event.tag.added', tagId: drone, eventId: SEED_EVENTS.threeTags, tagName: 'drone' },
    { id: 'audit_seed_11', at: at(1, 9, 14), actor: 'System', action: 'asset.tag.added', tagId: fence, assetId: SEED_ASSETS.deviceDetected, tagName: 'fence damage' },
    { id: 'audit_seed_10', at: at(2, 10, 45), actor: AISHA, action: 'risk.reviewed', assetId: SEED_ASSETS.person, after: 'Low' },
    { id: 'audit_seed_9', at: at(2, 10, 15), actor: DANIEL, action: 'asset.tag.added', tagId: person, assetId: SEED_ASSETS.person, tagName: 'person' },
    { id: 'audit_seed_8', at: at(3, 15, 10), actor: ADMIN, action: 'tag.deactivated', tagId: cctv, tagName: 'CCTV present', before: 'Active', after: 'Inactive' },
    { id: 'audit_seed_7', at: at(4, 16, 20), actor: DANIEL, action: 'risk.reviewed', assetId: SEED_ASSETS.deviceDetected, after: 'Medium' },
    { id: 'audit_seed_6', at: at(5, 8, 30), actor: PRIYA, action: 'tag.created', tagId: monkeys, tagName: 'monkeys', after: 'monkeys' },
    { id: 'audit_seed_5', at: at(9, 14, 5), actor: AISHA, action: 'risk.reviewed', assetId: SEED_ASSETS.threeTags, after: 'High' },
    { id: 'audit_seed_4', at: at(9, 10, 15), actor: DANIEL, action: 'asset.tag.added', tagId: construction, assetId: SEED_ASSETS.threeTags, tagName: 'construction' },
    { id: 'audit_seed_3', at: at(12, 10, 15), actor: AISHA, action: 'asset.tag.added', tagId: monkey, assetId: SEED_ASSETS.threeTags, tagName: 'monkey' },
    { id: 'audit_seed_2', at: at(14, 8, 30), actor: DANIEL, action: 'tag.created', tagId: person, tagName: 'person', after: 'person' },
    { id: 'audit_seed_1', at: at(21, 8, 30), actor: AISHA, action: 'tag.created', tagId: drone, tagName: 'drone', after: 'drone' },
  ];

  return {
    schemaVersion: TAGS_SCHEMA_VERSION,
    revision: 1,
    lastWriteAt: now.toISOString(),
    tags,
    assetLinks,
    eventLinks,
    riskReviews,
    audit,
    bulkActions: [],
  };
}
