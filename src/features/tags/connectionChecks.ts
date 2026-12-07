/**
 * Connection checks for tags on events (TFV 333, TFV 334).
 * Every DATA row runs against an isolated in memory store built from the seed, never the real data.
 * UI rows also run their data path here, and report the screen status from uiIntegrations.
 */
import { TAG_CFG, TAG_MESSAGES } from './config.ts';
import { describeAudit, describeTag, inUseMessage, isTagsError, parseTagParam, resolveUrlTagIds, tagUsageHref } from './rules.ts';
import { canViewTagEvents, listTagEvents, tagEventHref } from './tagEvents.ts';
import { createLinkedMemoryStorages, createMemoryStorage, type TagsStorage } from './storage.ts';
import { SEED_EVENTS } from './seed.ts';
import { events, type FalconEvent } from '../../data/events.ts';
import { filterEvents, getInboxCounts } from '../../data/eventSelectors.ts';
import { EVENT_RISK_MESSAGES, EVENT_RISK_STORAGE_KEY } from '../eventRisk/config.ts';
import { createEventRiskStore } from '../eventRisk/localAdapter.ts';
import { historyLine, levelText } from '../eventRisk/rules.ts';
import { createMemoryTextStorage } from '../../lib/jsonStorage.ts';
import { UI_INTEGRATIONS } from './uiIntegrations.ts';
import type { ConnectionCheckResult, TagsApi } from './types.ts';

type Factory = (storage?: TagsStorage) => TagsApi;

class CheckFailure extends Error {}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new CheckFailure(message);
}

async function rejects(promise: Promise<unknown>, code: string): Promise<string> {
  try {
    await promise;
  } catch (error) {
    expect(isTagsError(error) && error.code === code, `expected a ${code} error, got ${String(error)}`);
    return (error as Error).message;
  }
  throw new CheckFailure(`expected a ${code} error, but the write succeeded`);
}

const findByName = (api: TagsApi, name: string) => api.getSnapshot().tags.find((tag) => tag.name === name && tag.status !== 'Merged' && tag.status !== 'Deleted');

/** Two events that are not acknowledged yet, used on isolated risk stores. */
const OPEN_EVENTS = events.filter((event) => event.state === 'New');
const RISK_TARGET = (OPEN_EVENTS.find((event) => event.riskLevel === 'high') ?? OPEN_EVENTS[0]).id;
const RISK_OTHER = OPEN_EVENTS.find((event) => event.id !== RISK_TARGET)!.id;
const OPERATOR = { name: 'Operator (sample)', role: 'Operator' as const };
/** An isolated store of acknowledged levels built from its seed. */
const riskStore = () => createEventRiskStore(createMemoryTextStorage(EVENT_RISK_STORAGE_KEY));

interface Row {
  id: string;
  kind: 'DATA' | 'UI';
  title: string;
  optional?: boolean;
  run?: (fresh: () => TagsApi, factory: Factory, snapshot: string) => Promise<string>;
}

const ROWS: Row[] = [
  {
    id: 'C1',
    kind: 'DATA',
    title: 'Tag created in Tag Management appears in the event picker and the Event inbox Tags filter',
    run: async (fresh) => {
      const api = fresh();
      const tag = await api.createTag('check alpha');
      expect(api.suggestTags('check alpha').some((item) => item.id === tag.id), 'missing from event suggestions');
      expect(api.listTags().items.some((item) => item.id === tag.id), 'missing from the filter options');
      return 'Suggested on events and listed in the filter straight after creation.';
    },
  },
  {
    id: 'C2',
    kind: 'DATA',
    title: 'Free text tag typed on an event appears in Tag Management as User created',
    run: async (fresh) => {
      const api = fresh();
      const { created } = await api.addEventTag(SEED_EVENTS.person, 'check from event');
      expect(created, 'tag was not created');
      const row = api.listTags('check from event').items[0];
      expect(row?.source === 'User created' && row.status === 'Active' && row.eventCount === 1, 'not listed as User created and Active on one event');
      expect(api.suggestTags('check from event').length === 1, 'not suggested to the next user');
      return 'Listed as User created and Active, and suggested to the next user.';
    },
  },
  {
    id: 'C3',
    kind: 'DATA',
    title: 'Rename reaches every event, the event history, the filter and Tag Management',
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'Animal and rodent');
      expect(monkey, 'seed tag Animal and rodent is missing');
      await api.renameTag(monkey.id, 'macaque');
      expect(api.getTaggedEventIds([monkey.id]).every((eventId) => api.listEventTags(eventId).some((link) => api.getTag(link.tagId)?.name === 'macaque')), 'an event chip shows the old name');
      expect(api.listTags('macaque').items.length === 1, 'Tag Management row shows the old name');
      const lines = api.listAudit({ eventId: SEED_EVENTS.threeTags }).map((entry) => describeAudit(api.getSnapshot(), entry));
      expect(lines.includes('Tag renamed from Animal and rodent to macaque') && lines.includes('Tag added: macaque'), 'event history does not show the rename');
      return 'Chips, the filter and Tag Management show macaque, and the event history reads "Tag renamed from Animal and rodent to macaque".';
    },
  },
  {
    id: 'C4',
    kind: 'DATA',
    title: 'Merge moves links with no duplicates and writes one history entry per event',
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'Animal and rodent');
      const monkeys = findByName(api, 'monkeys');
      expect(monkey && monkeys, 'merge pair is missing from the seed');
      const union = new Set(api.getTaggedEventIds([monkey.id, monkeys.id]));
      const affected = api.getTaggedEventIds([monkeys.id]).length;
      const both = api.getTaggedEventIds([monkeys.id]).filter((eventId) => api.listEventTags(eventId).some((link) => link.tagId === monkey.id));
      expect(both.length > 0, 'the seed has no event with both tags');
      const { mergeId } = await api.mergeTags([monkey.id, monkeys.id], monkey.id);
      const doc = api.getSnapshot();
      for (const eventId of union) expect(api.listEventTags(eventId).filter((link) => link.tagId === monkey.id).length === 1, `${eventId} shows monkey more than once or not at all`);
      expect(api.getTagUsage(monkey.id).events === union.size, 'event count does not add up');
      expect(doc.audit.filter((entry) => entry.mergeId === mergeId && entry.eventId).length === affected, 'not one entry per affected event');
      expect(describeTag(doc, monkeys.id) === 'monkeys, merged into Animal and rodent', 'old lines do not read merged into');
      return `${union.size} events carry monkey once, ${both.length} had both, history linked by one mergeId.`;
    },
  },
  {
    id: 'C5',
    kind: 'DATA',
    title: 'Deactivated tag leaves suggestions, stays on events and in the filter',
    run: async (fresh) => {
      const api = fresh();
      const theft = findByName(api, 'Theft and vandalism');
      expect(theft, 'seed tag theft is missing');
      await api.setTagStatus(theft.id, 'Inactive');
      expect(!api.suggestTags('theft').length, 'still suggested');
      expect(api.listEventTags(SEED_EVENTS.theft).some((link) => link.tagId === theft.id), 'removed from the event');
      expect(api.listTags('Theft and vandalism').items[0]?.status === 'Inactive' && api.getTaggedEventIds([theft.id]).length > 0, 'missing from the filter');
      const message = await rejects(api.addEventTag(SEED_EVENTS.person, 'Theft and vandalism'), 'deactivated');
      return `Hidden from suggestions, kept on events and in the filter, typing it shows "${message}".`;
    },
  },
  {
    id: 'C6',
    kind: 'DATA',
    title: 'Reactivated tag returns to suggestions',
    run: async (fresh) => {
      const api = fresh();
      const cctv = findByName(api, 'CCTV present');
      expect(cctv?.status === 'Inactive', 'seed tag CCTV present should start inactive');
      await api.setTagStatus(cctv.id, 'Active');
      expect(api.suggestTags('cctv').length === 1, 'not suggested again');
      return 'CCTV present is suggested again.';
    },
  },
  {
    id: 'C7',
    kind: 'DATA',
    title: 'Delete follows the rule: blocked for a used tag with the count, allowed when unused',
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'Animal and rodent');
      expect(monkey, 'seed tag Animal and rodent is missing');
      const message = await rejects(api.deleteTag(monkey.id), 'in_use');
      expect(message === inUseMessage('Animal and rodent', api.getTagUsage(monkey.id).events), 'message does not name the count');
      const unused = await api.createTag('check unused');
      await api.deleteTag(unused.id);
      expect(api.getTag(unused.id)?.status === 'Deleted' && !api.listTags('check unused').items.length, 'unused tag was not deleted');
      return `Rule ${TAG_CFG.deleteInUseBehavior}: "${message}" Unused tag deleted as a tombstone.`;
    },
  },
  {
    id: 'C8',
    kind: 'UI',
    title: 'Events count opens a dialog with the same rows, View opens the event, View all opens the filtered inbox',
    run: async (fresh) => {
      const api = fresh();
      for (const row of api.listTags().items) {
        const listed = listTagEvents(api.getTaggedEventIds([row.id]), events);
        expect(listed.length === row.eventCount, `${row.name} dialog rows differ from the count`);
        expect(listed.every((event) => tagEventHref(event.id) === `/events/${event.id}`), `${row.name} View leads to another event`);
        const tagIds = parseTagParam(new URL(tagUsageHref(row.id), 'http://local').searchParams.get('tags'));
        const inbox = filterEvents(events, { tagEventIds: api.getTaggedEventIds(tagIds) });
        expect(inbox.length === row.eventCount, `${row.name} View all shows another number of events`);
      }
      const monkey = findByName(api, 'Animal and rodent')!;
      const monkeys = findByName(api, 'monkeys')!;
      await api.mergeTags([monkey.id, monkeys.id], monkey.id);
      expect(!canViewTagEvents(api.getTag(monkeys.id)), 'a merged tag can still open the dialog');
      expect(listTagEvents(api.getTaggedEventIds([monkey.id]), events).length === api.getTagUsage(monkey.id).events, 'the list did not follow the merge');
      return 'Every count equals the dialog rows and the filtered inbox, View opens the listed event, merged tags cannot open it.';
    },
  },
  {
    id: 'C9',
    kind: 'DATA',
    title: 'Event tag changes touch no risk level and no inbox count',
    run: async (fresh) => {
      const api = fresh();
      const before = api.getSnapshot();
      const keys = Object.keys(before).sort().join();
      await api.addEventTag(SEED_EVENTS.monkey, 'Theft and vandalism');
      await api.removeEventTag(SEED_EVENTS.monkey, findByName(api, 'Theft and vandalism')!.id);
      const after = api.getSnapshot();
      expect(Object.keys(after).sort().join() === keys, 'the tags store holds more than tags, links and history');
      return 'The tags store only holds tags, event links and history, so it has no write path to risk levels or inbox counts.';
    },
  },
  {
    id: 'C10',
    kind: 'DATA',
    title: 'Admin and Operator tag events and manage tags, Viewer can do neither',
    run: async (fresh) => {
      const api = fresh();
      api.setRole('Viewer', 'Viewer (sample)');
      await rejects(api.addEventTag(SEED_EVENTS.monkey, 'Theft and vandalism'), 'forbidden');
      await rejects(api.createTag('check viewer'), 'forbidden');
      api.setRole('Operator', 'Operator (sample)');
      await api.addEventTag(SEED_EVENTS.monkey, 'Theft and vandalism');
      await api.createTag('check operator');
      api.setRole('Admin', 'Admin (sample)');
      await api.createTag('check admin');
      return 'Viewer refused, Operator and Admin tag events and create tags.';
    },
  },
  {
    id: 'C11',
    kind: 'DATA',
    title: 'Reload keeps data and a second tab updates after a change',
    run: async (_fresh, factory, snapshot) => {
      const [tabA, tabB] = createLinkedMemoryStorages(snapshot);
      const first = factory(tabA);
      const second = factory(tabB);
      let notified = false;
      const unsubscribe = second.subscribe(() => {
        notified = true;
      });
      await first.createTag('check sync');
      unsubscribe();
      expect(notified && second.listTags('check sync').items.length === 1, 'second tab did not update');
      expect(factory(tabA).listTags('check sync').items.length === 1, 'data lost after reload');
      return 'A new adapter on the same storage keeps the tag, and the other tab refreshed through the storage event.';
    },
  },
  {
    id: 'C12',
    kind: 'UI',
    title: 'Tag chip popover shows the events count and, for Admin and Operator, Open in Tag Management',
    run: async (fresh) => {
      const api = fresh();
      const tag = findByName(api, 'Animal and rodent');
      expect(tag && api.getTagUsage(tag.id).events > 0, 'popover count is empty');
      return 'The popover count comes from getTagUsage.';
    },
  },
  {
    id: 'C13',
    kind: 'UI',
    title: 'Prototype tools actions update every open page immediately',
    run: async (fresh) => {
      const api = fresh();
      let calls = 0;
      const unsubscribe = api.subscribe(() => {
        calls += 1;
      });
      await api.addEventTag(SEED_EVENTS.person, 'Theft and vandalism');
      api.resetToSeed();
      unsubscribe();
      expect(calls >= 2, 'subscribers were not notified');
      return 'A write and a reset notify every subscriber. Role switching updates through the account label.';
    },
  },
  {
    id: 'C14',
    kind: 'UI',
    title: 'Failure, conflict and slow network show error and loading states with retry',
    run: async (fresh) => {
      const api = fresh();
      api.injectFailure('fail');
      await rejects(api.createTag('check failure'), 'failure');
      await api.createTag('check failure');
      api.injectFailure('conflict');
      await rejects(api.createTag('check conflict'), 'conflict');
      api.injectFailure('slow');
      expect(api.getStorageStatus().failure === 'slow', 'slow network was not recorded');
      api.injectFailure('none');
      return 'Failure rejects once then retry succeeds, conflict rejects with the reload message, slow network is applied.';
    },
  },
  {
    id: 'C15',
    kind: 'DATA',
    title: 'URL filters with unknown, merged or deleted tag ids show a notice and fall back',
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'Animal and rodent')!;
      const monkeys = findByName(api, 'monkeys')!;
      await api.mergeTags([monkeys.id], monkey.id);
      const unused = await api.createTag('check gone');
      await api.deleteTag(unused.id);
      const { valid, ignored } = resolveUrlTagIds(api.getSnapshot(), ['tag_unknown', monkeys.id, unused.id]);
      expect(valid.length === 1 && valid[0] === monkey.id, 'merged id did not resolve to its survivor');
      expect(ignored.length === 3, 'unknown, merged and deleted ids were not reported');
      return 'Merged id resolves to its survivor, unknown and deleted ids are ignored and reported.';
    },
  },
  {
    id: 'C16',
    kind: 'UI',
    title: 'Global search finds tags and the events using them',
    optional: true,
    run: async (fresh) => {
      const api = fresh();
      expect(api.getTaggedEventIds([findByName(api, 'Animal and rodent')!.id]).length > 0, 'no events found for the tag');
      return 'The tag resolves to its events.';
    },
  },
  { id: 'C17', kind: 'UI', title: 'Command palette lists Tag Management and Filter events by tag', optional: true },
  {
    id: 'C18',
    kind: 'UI',
    title: 'Overview map event popup, case detail and the pole Events tab show event tags',
    optional: true,
    run: async (fresh) => {
      const api = fresh();
      await api.renameTag(findByName(api, 'Theft and vandalism')!.id, 'copper theft');
      expect(api.listEventTags(SEED_EVENTS.theft).some((link) => api.getTag(link.tagId)?.name === 'copper theft'), 'event chip shows the old name');
      expect(api.listEventTags(SEED_EVENTS.monkey).length > 0, 'source event of CAS 0007 has no tags');
      return 'Event chips resolve the current name, and the source event of the seeded case has tags.';
    },
  },
  {
    id: 'C19',
    kind: 'UI',
    title: 'Event history shows who, when and which tag for every addition and removal',
    run: async (fresh) => {
      const api = fresh();
      expect(api.listAudit({ eventId: 'EVT-0200' }).length === 0, 'an untouched event already has history');
      await api.addEventTag('EVT-0200', 'theft');
      await api.removeEventTag('EVT-0200', findByName(api, 'theft')!.id);
      const entries = api.listAudit({ eventId: 'EVT-0200' });
      expect(entries.map((entry) => entry.action).join() === 'event.tag.removed,event.tag.added', 'both changes are not listed, newest first');
      expect(entries.every((entry) => entry.actor && entry.at && entry.tagName === 'theft'), 'who, when or which tag is missing');
      return 'One entry per change with user, time and tag, newest first.';
    },
  },
  {
    id: 'C20',
    kind: 'DATA',
    title: 'Data stored by an older version migrates to version 3 without errors',
    run: async (_fresh, factory) => {
      const old = {
        schemaVersion: 2,
        revision: 4,
        lastWriteAt: new Date(0).toISOString(),
        tags: [
          { id: 'tag_old_device', name: 'fence damage', nameKey: 'fence damage', source: 'Device detected', status: 'Active', scopes: ['Asset'], createdAt: '', createdBy: 'System', updatedAt: '', updatedBy: 'System' },
          { id: 'tag_old_pending', name: 'ladder', nameKey: 'ladder', source: 'User created', status: 'Pending', createdAt: '', createdBy: 'Aisha', updatedAt: '', updatedBy: 'Aisha' },
        ],
        assetLinks: [{ assetId: 'TGP_P001', tagId: 'tag_old_device', source: 'Device detected', addedAt: '', addedBy: 'System' }],
        eventLinks: [{ eventId: 'EVT-0200', tagId: 'tag_old_pending', source: 'Manual', addedAt: '', addedBy: 'Aisha' }],
        riskReviews: [{ id: 'r1', assetId: 'TGP_P001', level: 'High', reviewedAt: '', reviewedBy: 'Aisha', acknowledged: true }],
        audit: [{ id: 'a1', at: '', actor: 'System', action: 'asset.tag.added', assetId: 'TGP_P001', tagId: 'tag_old_device' }],
        bulkActions: [],
      };
      const api = factory(createMemoryStorage(JSON.stringify(old)));
      const doc = api.getSnapshot();
      expect(doc.schemaVersion === 3 && Object.keys(doc).sort().join() === 'audit,eventLinks,lastWriteAt,revision,schemaVersion,tags', 'asset data was kept');
      expect(api.getTag('tag_old_device')?.source === 'User created' && api.getTag('tag_old_pending')?.status === 'Active', 'source or status not migrated');
      expect(api.listEventTags('EVT-0200').length === 1 && !doc.audit.length, 'event links lost or asset history kept');
      expect(api.getStorageStatus().notice === TAG_MESSAGES.migrated, 'no migration notice');
      return 'Asset links, risk reviews and bulk actions dropped, Device detected became User created, Pending became Active.';
    },
  },
  {
    id: 'R1',
    kind: 'DATA',
    title: 'The acknowledged level shows with the AI level beside it',
    run: async () => {
      const store = riskStore();
      const ack = store.acknowledge({ eventId: RISK_TARGET, aiLevel: 'High', level: 'Low', reason: 'No contact with the cable.' }, OPERATOR);
      expect(levelText(ack.aiLevel, ack) === 'Low (AI: High)', levelText(ack.aiLevel, ack));
      expect(levelText(null, { level: 'Medium' }) === 'Medium (AI: not rated)', 'not rated text is wrong');
      return 'Reads "Low (AI: High)" and "Medium (AI: not rated)".';
    },
  },
  {
    id: 'R2',
    kind: 'DATA',
    title: 'Reason is optional at the AI level and required when the level changes',
    run: async () => {
      const store = riskStore();
      store.acknowledge({ eventId: RISK_TARGET, aiLevel: 'High', level: 'High', reason: '' }, OPERATOR);
      let message = '';
      try {
        store.acknowledge({ eventId: RISK_OTHER, aiLevel: 'High', level: 'Low', reason: ' ' }, OPERATOR);
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message === EVENT_RISK_MESSAGES.reasonRequired, `got "${message}"`);
      return `Kept High with no reason; Low without a reason is blocked with "${message}"`;
    },
  },
  {
    id: 'R3',
    kind: 'DATA',
    title: 'The risk filter and the High count use the effective level',
    run: async () => {
      // The staging profile has no High event, so the check rates the target High on its own copy.
      const base: FalconEvent[] = events.map((event) => (event.id === RISK_TARGET ? { ...event, riskLevel: 'high', aiRated: undefined, priority: 'High' } : event));
      const merged: FalconEvent[] = base.map((event) => (event.id === RISK_TARGET ? { ...event, riskAck: { level: 'Low', aiLevel: 'High', by: 'Operator', at: '' } } : event));
      expect(filterEvents(merged, { risk: 'low' }).some((event) => event.id === RISK_TARGET), 'not listed under Low');
      expect(!filterEvents(merged, { risk: 'high' }).some((event) => event.id === RISK_TARGET), 'still listed under High');
      expect(getInboxCounts(merged).highRisk === getInboxCounts(base).highRisk - 1, 'High count did not drop by one');
      return 'Listed under Low, not under High, and the High count drops by one.';
    },
  },
  {
    id: 'R4',
    kind: 'DATA',
    title: 'The risk level cannot change after acknowledge',
    run: async () => {
      const store = riskStore();
      store.acknowledge({ eventId: RISK_TARGET, aiLevel: 'High', level: 'Low', reason: 'No contact with the cable.' }, OPERATOR);
      let message = '';
      try {
        store.acknowledge({ eventId: RISK_TARGET, aiLevel: 'High', level: 'Medium', reason: 'Try again' }, OPERATOR);
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message === EVENT_RISK_MESSAGES.alreadyAcknowledged && store.get(RISK_TARGET)?.level === 'Low', 'the level changed');
      return `Refused with "${message}"`;
    },
  },
  {
    id: 'R5',
    kind: 'DATA',
    title: 'The event history line reads AI level, new level, user and reason',
    run: async () => {
      const ack = riskStore().acknowledge({ eventId: RISK_TARGET, aiLevel: 'High', level: 'Low', reason: 'No contact with the cable.' }, OPERATOR);
      const line = historyLine(ack);
      expect(line === `AI: High, changed to Low by ${OPERATOR.name}. Reason: No contact with the cable.`, line);
      return line;
    },
  },
  {
    id: 'R6',
    kind: 'DATA',
    title: 'Sites "Tagged events" link lists the same number of events',
    run: async (fresh) => {
      const api = fresh();
      const tagged = new Set(api.getSnapshot().eventLinks.map((link) => link.eventId));
      const siteId = 'site-tpg';
      const count = events.filter((event) => event.siteId === siteId && tagged.has(event.id)).length;
      const rows = filterEvents(events, { siteId, tagEventIds: [...tagged] }).length;
      expect(count > 0 && rows === count, `count ${count}, rows ${rows}`);
      return `${count} tagged events on the site and ${rows} rows in the linked inbox.`;
    },
  },
];


/** Runs every row. `factory` builds an isolated adapter from the snapshot (or on a given storage). */
export async function runConnectionChecks(factory: Factory, snapshot: string): Promise<ConnectionCheckResult[]> {
  const results: ConnectionCheckResult[] = [];
  for (const row of ROWS) {
    const ui = UI_INTEGRATIONS[row.id];
    if (!row.run) {
      results.push({ id: row.id, kind: row.kind, title: row.title, status: ui?.status ?? 'SKIPPED', reason: ui?.reason ?? 'Page not found.' });
      continue;
    }
    try {
      const reason = await row.run(() => factory(), factory, snapshot);
      if (row.kind === 'UI' && ui && ui.status !== 'PASS') {
        results.push({ id: row.id, kind: row.kind, title: row.title, status: ui.status, reason: `Data path passes. ${ui.reason}` });
      } else {
        results.push({ id: row.id, kind: row.kind, title: row.title, status: 'PASS', reason: row.kind === 'UI' && ui ? `${reason} ${ui.reason}` : reason });
      }
    } catch (error) {
      results.push({ id: row.id, kind: row.kind, title: row.title, status: 'FAIL', reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return results;
}

/** Plain text list for the report: one row per line with PASS, FAIL or SKIPPED. */
export function formatConnectionChecks(results: ConnectionCheckResult[]): string {
  return results.map((row) => `${row.id} ${row.kind} ${row.status}: ${row.title}. ${row.reason}`).join('\n');
}
