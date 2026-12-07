/**
 * Manual event checks M1 to M16 (TFV 358). Pure: each check builds its own stores in memory.
 * Run from Prototype tools ("Run manual event checks") and from src/test/manual_events.test.ts.
 * The map, upload and save button behaviour is covered by the browser walk.
 */
import type { EventCheck } from '../../data/eventChecks.ts';
import { buildEvents } from '../../data/events.ts';
import { effectiveRiskKey, filterEvents, getInboxCounts } from '../../data/eventSelectors.ts';
import { createMemoryTextStorage } from '../../lib/jsonStorage.ts';
import { EVENT_RISK_STORAGE_KEY } from '../eventRisk/config.ts';
import { createEventRiskStore } from '../eventRisk/localAdapter.ts';
import { historyLine, levelText } from '../eventRisk/rules.ts';
import { createLocalTagsAdapter } from '../tags/localAdapter.ts';
import { createMemoryStorage } from '../tags/storage.ts';
import { eventsOfThreat } from '../threats/analytics.ts';
import { THREAT_TAG_IDS } from '../threats/config.ts';
import { MANUAL_EVENT_CFG, MANUAL_EVENT_MESSAGES } from './config.ts';
import { createManualEventsStore, ManualEventError } from './localAdapter.ts';
import { buildManualEvent, canCreateManualEvent, evidenceError, findPossibleDuplicates, nextEventSeq, validateManualEvent } from './rules.ts';
import type { ManualEventInput } from './types.ts';

const NOW = new Date('2026-12-02T09:35:00+08:00');
const OPERATOR = { name: 'Operator (sample)', role: 'Operator' as const };
const MB = 1024 * 1024;

function check(id: string, label: string, run: () => string | true): EventCheck {
  try {
    const result = run();
    return { id, label, pass: result === true, detail: result === true ? 'Pass' : result };
  } catch (error) {
    return { id, label, pass: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

/** A complete form: a theft report near the first seed event, 30 minutes before NOW. */
export function sampleManualInput(now: Date = NOW): ManualEventInput {
  return {
    siteId: 'site-tpg',
    lat: 2.9301,
    lng: 101.4801,
    tagIds: [THREAT_TAG_IDS.theft],
    happenedAt: new Date(now.getTime() - 40 * 60_000).toISOString(),
    reportedAt: new Date(now.getTime() - 30 * 60_000).toISOString(),
    description: 'A pedestrian saw two people cutting a cable near the pole. They left on a motorcycle.',
    level: 'High',
    acknowledge: false,
    photo: null,
    video: null,
  };
}

export function runManualEventChecks(now: Date = NOW): EventCheck[] {
  const seed = buildEvents('demo', now).events;
  const make = () => createManualEventsStore(createMemoryTextStorage(MANUAL_EVENT_CFG.storageKey), () => now);
  const create = (input: ManualEventInput = sampleManualInput(now)) => make().create(input, OPERATOR, { seq: nextEventSeq(seed), uuid: 'manual-check' }, Object.values(THREAT_TAG_IDS));

  return [
    check('M1', 'AC 1 and AC 2: Admin and Operator can create events; Field, Viewer and System cannot', () =>
      canCreateManualEvent('Admin') && canCreateManualEvent('Operator') && !canCreateManualEvent('Field') && !canCreateManualEvent('Viewer') && !canCreateManualEvent('System') ? true : 'Role rule differs'),
    check('M2', 'AC 3: a complete form saves an event with a new id, the source Manual, unacknowledged', () => {
      const event = buildManualEvent(create());
      return event.id === `EVT-${String(nextEventSeq(seed)).padStart(4, '0')}` && event.source === 'Manual' && event.origin === 'manual' && event.state === 'New' ? true : `${event.id} ${event.source} ${event.state}`;
    }),
    check('M3', 'AC 4: saving without site, location, tag, both times or risk level is blocked and names each field', () => {
      const errors = validateManualEvent({ ...sampleManualInput(now), siteId: '', lat: null, lng: null, tagIds: [], happenedAt: '', reportedAt: '', level: null }, now);
      const want = ['siteId', 'location', 'tagIds', 'happenedAt', 'reportedAt', 'level'];
      return want.every((field) => field in errors) ? true : Object.keys(errors).join(',');
    }),
    check('M4', 'AC 6: the event is saved at the pin', () => {
      const record = create({ ...sampleManualInput(now), lat: 2.91234, lng: 101.47654 });
      return record.lat === 2.91234 && record.lng === 101.47654 && buildManualEvent(record).location?.lat === 2.91234 ? true : `${record.lat},${record.lng}`;
    }),
    check('M5', 'AC 7: a reported time before the time it happened, or a time in the future, blocks save', () => {
      const before = validateManualEvent({ ...sampleManualInput(now), reportedAt: new Date(now.getTime() - 60 * 60_000).toISOString() }, now);
      const future = validateManualEvent({ ...sampleManualInput(now), happenedAt: new Date(now.getTime() + 60_000).toISOString() }, now);
      return before.reportedAt === MANUAL_EVENT_MESSAGES.reportedBeforeHappened && future.happenedAt === MANUAL_EVENT_MESSAGES.timeInFuture ? true : `${before.reportedAt} / ${future.happenedAt}`;
    }),
    check('M6', 'AC 9: the event shows its creator and creation time, no device and no AI assessment', () => {
      const event = buildManualEvent(create());
      return event.createdBy === OPERATOR.name && event.createdAt === now.toISOString() && event.device === null && event.ai === null ? true : 'A field differs';
    }),
    check('M7', 'AC 10: the chosen level is the current level and counts in High risk', () => {
      const event = buildManualEvent(create());
      const list = [event, ...seed];
      return effectiveRiskKey(event) === 'high' && getInboxCounts(list, now).highRisk === getInboxCounts(seed, now).highRisk + 1 ? true : effectiveRiskKey(event);
    }),
    check('M8', 'AC 11: the Manual source filter lists only manual events; Camera lists the rest', () => {
      const list = [buildManualEvent(create()), ...seed];
      const manual = filterEvents(list, { origin: 'manual', now });
      const camera = filterEvents(list, { origin: 'camera', now });
      return manual.length === 1 && manual[0].origin === 'manual' && camera.length === seed.length ? true : `${manual.length} / ${camera.length}`;
    }),
    check('M9', 'AC 14: an event near the point and time gives a duplicate warning; a far one does not', () => {
      const near = seed.find((event) => event.location && event.captured)!;
      const at = new Date(near.captured);
      const input = { ...sampleManualInput(now), lat: near.location!.lat, lng: near.location!.lng, happenedAt: new Date(at.getTime() + 5 * 60_000).toISOString() };
      const site = { groupingDistanceM: 200, relatedWindowMin: 60 };
      const found = findPossibleDuplicates(seed, input, site, now).some((item) => item.id === near.id);
      const far = findPossibleDuplicates(seed, { ...input, lat: 3.5, lng: 102 }, site, now).length === 0;
      return found && far ? true : `${found} / ${far}`;
    }),
    check('M10', 'AC 16: a create request from a role without the permission is rejected', () => {
      try {
        make().create(sampleManualInput(now), { name: 'Viewer (sample)', role: 'Viewer' }, { seq: 900, uuid: 'x' });
      } catch (error) {
        return error instanceof ManualEventError && error.code === 'forbidden' ? true : String(error);
      }
      return 'The request was accepted';
    }),
    check('M11', 'AC 17: Acknowledge on create saves the acknowledgement by the creator and its history line', () => {
      const record = create();
      const store = createEventRiskStore(createMemoryTextStorage(EVENT_RISK_STORAGE_KEY), () => now);
      const ack = store.acknowledge({ eventId: record.id, aiLevel: record.level, level: record.level, reason: '', source: 'manual' }, OPERATOR);
      return ack.by === OPERATOR.name && historyLine(ack) === `Set at create: High, kept at High by ${OPERATOR.name}.` && levelText('High', { level: 'Low' }, 'manual') === 'Low (Set at create: High)' ? true : historyLine(ack);
    }),
    check('M12', 'AC 18: two tags on create show on the event and write two Tag history additions', () => 'Runs asynchronously, see runAllManualEventChecks'),
    check('M13', 'AC 19: a saved manual event has no edit action: the store has no update or delete', () => {
      const store = make() as unknown as Record<string, unknown>;
      return !('update' in store) && !('delete' in store) ? true : 'An edit path exists';
    }),
    check('M14', 'AC 21 to AC 23: no evidence saves with an empty evidence area; wrong type or size is blocked', () => {
      const event = buildManualEvent(create());
      const ok = event.snapshots.length === 0 && event.manualEvidence?.photo === null && event.manualEvidence?.video === null;
      const errors = [
        evidenceError('photo', { type: 'image/gif', size: MB }) === MANUAL_EVENT_MESSAGES.photoType,
        evidenceError('photo', { type: 'image/png', size: 11 * MB }) === MANUAL_EVENT_MESSAGES.photoSize,
        evidenceError('video', { type: 'video/quicktime', size: MB }) === MANUAL_EVENT_MESSAGES.videoType,
        evidenceError('video', { type: 'video/mp4', size: 101 * MB }) === MANUAL_EVENT_MESSAGES.videoSize,
        evidenceError('photo', { type: 'image/jpeg', size: 10 * MB }) === undefined,
      ];
      return ok && errors.every(Boolean) ? true : `${ok} ${errors.join(',')}`;
    }),
    check('M15', 'TFV 357 link: the first tag sets the threat page, so the event lists under that threat', () => {
      const event = buildManualEvent(create({ ...sampleManualInput(now), tagIds: [THREAT_TAG_IDS.animal, THREAT_TAG_IDS.theft] }));
      return event.threatId === 'animal' && eventsOfThreat([event, ...seed], 'animal').some((item) => item.id === event.id) ? true : `${event.threatId}`;
    }),
    check('M16', 'Ids never clash: a new event takes the number after the highest loaded id', () => {
      const seq = nextEventSeq(seed);
      return seq === 555 && !seed.some((event) => event.id === `EVT-0${seq}`) ? true : String(seq);
    }),
  ];
}

/** AC 18 needs the tag adapter, which writes asynchronously. */
export async function runManualEventTagCheck(now: Date = NOW): Promise<EventCheck> {
  const store = createManualEventsStore(createMemoryTextStorage(MANUAL_EVENT_CFG.storageKey), () => now);
  const record = store.create({ ...sampleManualInput(now), tagIds: [THREAT_TAG_IDS.theft, THREAT_TAG_IDS.construction] }, OPERATOR, { seq: 555, uuid: 'tag-check' });
  const tags = createLocalTagsAdapter({ storage: createMemoryStorage(), latencyMs: 0 });
  tags.setRole('Operator', OPERATOR.name);
  for (const tagId of record.tagIds) await tags.addEventTag(record.id, tagId);
  const added = tags.listAudit({ eventId: record.id }).filter((entry) => entry.action === 'event.tag.added').length;
  const shown = tags.listEventTags(record.id).length;
  return {
    id: 'M12',
    label: 'AC 18: two tags on create show on the event and write two Tag history additions',
    pass: added === 2 && shown === 2,
    detail: added === 2 && shown === 2 ? 'Pass' : `${shown} tags, ${added} additions`,
  };
}

/** All checks, with the asynchronous tag check in place of its placeholder. */
export async function runAllManualEventChecks(now: Date = NOW): Promise<EventCheck[]> {
  const tagCheck = await runManualEventTagCheck(now);
  return runManualEventChecks(now).map((row) => (row.id === 'M12' ? tagCheck : row));
}
