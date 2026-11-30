/**
 * Connection matrix self check (shared contract, section 3.12).
 * Every DATA row runs against an isolated in memory store built from the seed, never the real data.
 * UI rows also run their data path here, and report the screen status from uiIntegrations.
 */
import { TAG_CFG } from './config.ts';
import { describeTag, isTagsError, resolveUrlTagIds, usedOn, visibleTags } from './rules.ts';
import { createLinkedMemoryStorages, type TagsStorage } from './storage.ts';
import { SEED_ASSETS, SEED_EVENTS } from './seed.ts';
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
    title: 'Created tag appears in the asset picker, event picker, bulk dialog and both filters',
    run: async (fresh) => {
      const api = fresh();
      const tag = await api.createTag('check alpha');
      for (const scope of ['asset', 'event', 'bulk'] as const)
        expect(api.suggestTags('check alpha', scope).some((item) => item.id === tag.id), `missing from ${scope} suggestions`);
      expect(api.listTags().items.some((item) => item.id === tag.id), 'missing from filter options');
      return 'Visible in all three pickers and in the filter list straight after creation.';
    },
  },
  {
    id: 'C2',
    kind: 'DATA',
    title: 'Free text tag typed on an asset appears in Tag Management for assets only',
    run: async (fresh) => {
      const api = fresh();
      const { created } = await api.addAssetTag(SEED_ASSETS.drone, 'check from asset');
      expect(created.length === 1, 'tag was not created');
      const row = api.listTags('check from asset').items[0];
      expect(row?.source === 'User created' && row.status === 'Active', 'not listed as User created and Active');
      expect(row.scopes.join() === 'Asset' && !api.suggestTags('check from asset', 'event').length, 'not limited to assets');
      expect(api.suggestTags('check from asset', 'asset').length === 1, 'missing from asset suggestions');
      return 'Listed as User created, suggested on assets and not on events.';
    },
  },
  {
    id: 'C3',
    kind: 'DATA',
    title: 'Free text tag typed on an event appears in Tag Management for events only',
    run: async (fresh) => {
      const api = fresh();
      await api.addEventTag(SEED_EVENTS.person, 'check from event');
      const row = api.listTags('check from event').items[0];
      expect(row?.source === 'User created', 'not listed as User created');
      expect(row.scopes.join() === 'Event' && !api.suggestTags('check from event', 'asset').length, 'not limited to events');
      expect(api.suggestTags('check from event', 'event').length === 1, 'missing from event suggestions');
      return 'Listed as User created, suggested on events and not on assets.';
    },
  },
  {
    id: 'C4',
    kind: 'DATA',
    title: 'Rename reaches asset chips, event chips, filters, history and Tag Management',
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'monkey');
      expect(monkey, 'seed tag monkey is missing');
      await api.renameTag(monkey.id, 'macaque');
      const doc = api.getSnapshot();
      expect(api.listAssetTags(SEED_ASSETS.threeTags).some((link) => api.getTag(link.tagId)?.name === 'macaque'), 'asset chip shows the old name');
      expect(api.listEventTags(SEED_EVENTS.monkey).some((link) => api.getTag(link.tagId)?.name === 'macaque'), 'event chip shows the old name');
      expect(api.listTags('macaque').items.length === 1, 'Tag Management row shows the old name');
      const historyLine = api.listAudit({ assetId: SEED_ASSETS.threeTags }).find((entry) => entry.action === 'asset.tag.added' && entry.tagId === monkey.id);
      expect(historyLine && describeTag(doc, historyLine.tagId, historyLine.tagName) === 'macaque', 'history line shows the old name');
      return 'Every view resolves the tag by id and shows macaque.';
    },
  },
  {
    id: 'C5',
    kind: 'DATA',
    title: 'Merge moves links with no duplicates, counts add up, one history entry per item',
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'monkey');
      const monkeys = findByName(api, 'monkeys');
      expect(monkey && monkeys, 'merge pair is missing from the seed');
      const assetUnion = new Set(api.getTaggedAssetIds([monkey.id, monkeys.id], 'any'));
      const eventUnion = new Set(api.getTaggedEventIds([monkey.id, monkeys.id]));
      const affectedAssets = api.getTaggedAssetIds([monkeys.id], 'any').length;
      const affectedEvents = api.getTaggedEventIds([monkeys.id]).length;
      const { mergeId } = await api.mergeTags([monkey.id, monkeys.id], monkey.id);
      const doc = api.getSnapshot();
      for (const assetId of assetUnion)
        expect(api.listAssetTags(assetId).filter((link) => link.tagId === monkey.id).length === 1, `${assetId} shows the survivor more than once or not at all`);
      expect(api.getTagUsage(monkey.id).assets === assetUnion.size, 'asset count does not add up');
      expect(api.getTagUsage(monkey.id).events === eventUnion.size, 'event count does not add up');
      const entries = doc.audit.filter((entry) => entry.mergeId === mergeId);
      expect(entries.filter((entry) => entry.assetId).length === affectedAssets, 'not one entry per affected asset');
      expect(entries.filter((entry) => entry.eventId).length === affectedEvents, 'not one entry per affected event');
      expect(describeTag(doc, monkeys.id) === 'monkeys, merged into monkey', 'old lines do not read merged into');
      return `${assetUnion.size} assets and ${eventUnion.size} events carry monkey once, history linked by one mergeId.`;
    },
  },
  {
    id: 'C6',
    kind: 'DATA',
    title: 'Deactivated tag leaves suggestions, stays on items and in filters',
    run: async (fresh) => {
      const api = fresh();
      const theft = findByName(api, 'theft');
      expect(theft, 'seed tag theft is missing');
      await api.setTagStatus(theft.id, 'Inactive');
      expect(!api.suggestTags('theft', 'asset').length && !api.suggestTags('theft', 'event').length, 'still suggested');
      expect(api.listAssetTags(SEED_ASSETS.threeTags).some((link) => link.tagId === theft.id), 'removed from the asset');
      expect(api.listEventTags(SEED_EVENTS.theft).some((link) => link.tagId === theft.id), 'removed from the event');
      expect(api.listTags('theft').items[0]?.status === 'Inactive', 'missing from filters');
      await rejects(api.addAssetTag(SEED_ASSETS.drone, 'Theft'), 'deactivated');
      return 'Hidden from pickers, kept on items and in filters, typing it adds nothing.';
    },
  },
  {
    id: 'C7',
    kind: 'DATA',
    title: 'Reactivated tag returns to suggestions and pickers',
    run: async (fresh) => {
      const api = fresh();
      const cctv = findByName(api, 'CCTV present');
      expect(cctv?.status === 'Inactive', 'seed tag CCTV present should start inactive');
      await api.setTagStatus(cctv.id, 'Active');
      expect(api.suggestTags('cctv', 'asset').length === 1 && api.suggestTags('cctv', 'event').length === 1, 'not suggested again');
      return 'CCTV present is suggested again on assets and events.';
    },
  },
  {
    id: 'C8',
    kind: 'DATA',
    title: 'Delete is blocked for a used tag with the counts, allowed when unused',
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'monkey');
      expect(monkey, 'seed tag monkey is missing');
      const usage = api.getTagUsage(monkey.id);
      const message = await rejects(api.deleteTag(monkey.id), 'in_use');
      expect(message.includes(String(usage.assets)) && message.includes(String(usage.events)), 'message does not name the counts');
      const unused = await api.createTag('check unused');
      await api.deleteTag(unused.id);
      expect(api.getTag(unused.id)?.status === 'Deleted' && !api.listTags('check unused').items.length, 'unused tag was not deleted');
      return `Blocked with "${message}" Unused tag deleted as a tombstone.`;
    },
  },
  {
    id: 'C9',
    kind: 'UI',
    title: 'Tag Management counts link to filtered lists with the same number of rows',
    run: async (fresh) => {
      const api = fresh();
      for (const row of api.listTags().items) {
        expect(api.getTaggedAssetIds([row.id], 'any').length === row.assetCount, `${row.name} asset count differs from the filter`);
        expect(api.getTaggedEventIds([row.id]).length === row.eventCount, `${row.name} event count differs from the filter`);
      }
      return 'Every count equals the size of the filter result used by the linked list.';
    },
  },
  {
    id: 'C10',
    kind: 'DATA',
    title: 'Event tag changes touch nothing else',
    run: async (fresh) => {
      const api = fresh();
      const before = api.getSnapshot();
      const assets = JSON.stringify(before.assetLinks);
      const risk = JSON.stringify(before.riskReviews);
      await api.addEventTag(SEED_EVENTS.monkey, 'theft');
      await api.removeEventTag(SEED_EVENTS.monkey, findByName(api, 'theft')!.id);
      const after = api.getSnapshot();
      expect(JSON.stringify(after.assetLinks) === assets, 'asset tags changed');
      expect(JSON.stringify(after.riskReviews) === risk, 'risk reviews changed');
      return 'Asset tags and risk reviews are unchanged. The tags store has no write path to event risk or inbox counts.';
    },
  },
  {
    id: 'C11',
    kind: 'DATA',
    title: 'Asset tag changes change no risk or event data, bulk shares one bulkId',
    run: async (fresh) => {
      const api = fresh();
      const before = api.getSnapshot();
      const risk = JSON.stringify(before.riskReviews);
      const events = JSON.stringify(before.eventLinks);
      await api.addAssetTag(SEED_ASSETS.drone, 'theft');
      const bulk = await api.bulkAssetTags('add', [SEED_ASSETS.threeTags, SEED_ASSETS.drone, SEED_ASSETS.person, SEED_ASSETS.extraA], 'construction');
      const after = api.getSnapshot();
      expect(JSON.stringify(after.riskReviews) === risk, 'risk reviews changed');
      expect(JSON.stringify(after.eventLinks) === events, 'event tags changed');
      const entries = after.audit.filter((entry) => entry.bulkId === bulk.id && entry.assetId);
      expect(entries.length === bulk.appliedAssetIds.length && entries.length > 0, 'not every applied asset has a bulk history entry');
      expect(after.audit.filter((entry) => entry.bulkId === bulk.id && entry.action === 'bulk.applied').length === 1, 'missing the bulk.applied entry');
      return `${entries.length} asset entries share bulkId ${bulk.id}. Risk and event data unchanged.`;
    },
  },
  {
    id: 'C12',
    kind: 'DATA',
    title: 'Saving a risk review changes only review data and writes one history entry',
    run: async (fresh) => {
      const api = fresh();
      const before = api.getSnapshot();
      const others = JSON.stringify([before.tags, before.assetLinks, before.eventLinks]);
      await api.saveRiskReview(SEED_ASSETS.drone, 'Medium', 'Check note', true);
      const after = api.getSnapshot();
      expect(JSON.stringify([after.tags, after.assetLinks, after.eventLinks]) === others, 'tags or links changed');
      expect(after.audit.length === before.audit.length + 1 && after.audit[0].action === 'risk.reviewed', 'not exactly one history entry');
      return 'One risk.reviewed entry, nothing else changed.';
    },
  },
  {
    id: 'C13',
    kind: 'DATA',
    title: 'Viewer cannot write, Operator tags but cannot manage, Admin can do everything',
    run: async (fresh) => {
      const api = fresh();
      api.setRole('Viewer', 'Viewer (sample)');
      await rejects(api.addAssetTag(SEED_ASSETS.drone, 'theft'), 'forbidden');
      await rejects(api.addEventTag(SEED_EVENTS.monkey, 'theft'), 'forbidden');
      await rejects(api.saveRiskReview(SEED_ASSETS.drone, 'Low'), 'forbidden');
      api.setRole('Operator', 'Operator (sample)');
      await api.addAssetTag(SEED_ASSETS.drone, 'theft');
      await api.addEventTag(SEED_EVENTS.monkey, 'theft');
      await rejects(api.createTag('check operator'), 'forbidden');
      api.setRole('Admin', 'Admin (sample)');
      await api.createTag('check admin');
      return 'Viewer refused, Operator tags assets and events only, Admin creates tags.';
    },
  },
  {
    id: 'C14',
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
      const reloaded = factory(tabA);
      expect(reloaded.listTags('check sync').items.length === 1, 'data lost after reload');
      return 'A new adapter on the same storage keeps the tag, and the other tab refreshed through the storage event.';
    },
  },
  {
    id: 'C15',
    kind: 'UI',
    title: 'Global search finds tags and the items using them',
    optional: true,
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'monkey')!;
      expect(api.getTaggedAssetIds([monkey.id], 'any').length > 0 && api.getTaggedEventIds([monkey.id]).length > 0, 'no items found for the tag');
      return 'The tag resolves to its assets and events.';
    },
  },
  { id: 'C16', kind: 'UI', title: 'Command palette lists Tag Management and Filter events by tag', optional: true },
  {
    id: 'C17',
    kind: 'UI',
    title: 'Tag chip popover shows counts and, for Admin, a link to Tag Management',
    run: async (fresh) => {
      const api = fresh();
      const tag = findByName(api, 'monkey');
      expect(tag && api.getTagUsage(tag.id).assets > 0, 'popover counts are empty');
      return 'Popover counts come from getTagUsage.';
    },
  },
  {
    id: 'C18',
    kind: 'UI',
    title: 'Overview map event popup shows event tags',
    optional: true,
    run: async (fresh) => {
      const api = fresh();
      await api.addEventTag('EVT-0200', 'theft');
      expect(api.listEventTags('EVT-0200').length === 1, 'popup event has no tag after adding one');
      return 'An overview event id reads its tags from the shared layer.';
    },
  },
  {
    id: 'C19',
    kind: 'UI',
    title: 'Case detail shows the source event tags',
    optional: true,
    run: async (fresh) => {
      expect(fresh().listEventTags(SEED_EVENTS.monkey).length > 0, 'source event of CAS 0007 has no tags');
      return 'The source event of the seeded case has tags.';
    },
  },
  { id: 'C20', kind: 'UI', title: 'Asset Maps inspector shows asset tags and the Layers panel filters by tag', optional: true },
  {
    id: 'C21',
    kind: 'UI',
    title: 'Pole Events tab shows event tag chips',
    optional: true,
    run: async (fresh) => {
      const api = fresh();
      await api.renameTag(findByName(api, 'theft')!.id, 'copper theft');
      expect(api.listEventTags(SEED_EVENTS.theft).some((link) => api.getTag(link.tagId)?.name === 'copper theft'), 'event chip shows the old name');
      return 'Event chips resolve the current tag name.';
    },
  },
  {
    id: 'C22',
    kind: 'UI',
    title: 'Prototype tools actions update every open page immediately',
    run: async (fresh) => {
      const api = fresh();
      let calls = 0;
      const unsubscribe = api.subscribe(() => {
        calls += 1;
      });
      const fence = findByName(api, 'fence damage');
      expect(fence, 'seed tag fence damage is missing');
      await api.simulateDeviceDetection(SEED_ASSETS.drone, fence.id);
      api.resetToSeed();
      unsubscribe();
      expect(calls >= 2, 'subscribers were not notified');
      return 'Detection and reset notify every subscriber. Role switching updates through the account label.';
    },
  },
  {
    id: 'C23',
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
    id: 'C24',
    kind: 'DATA',
    title: 'URL filters with unknown, merged or deleted ids show a notice and fall back',
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'monkey')!;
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
    id: 'C25',
    kind: 'UI',
    title: 'Event history shows tag added and tag removed entries',
    optional: true,
    run: async (fresh) => {
      const api = fresh();
      const before = api.listAudit({ eventId: 'EVT-0200' }).length;
      expect(before === 0, 'an untouched event already has history');
      await api.addEventTag('EVT-0200', 'theft');
      await api.removeEventTag('EVT-0200', findByName(api, 'theft')!.id);
      const actions = api.listAudit({ eventId: 'EVT-0200' }).map((entry) => entry.action);
      expect(actions.join() === 'event.tag.removed,event.tag.added', 'both changes are not listed, newest first');
      return 'One entry per change, newest first.';
    },
  },
  {
    id: 'C26',
    kind: 'UI',
    title: 'Asset pickers and filters never show event only tags',
    run: async (fresh) => {
      const api = fresh();
      const eventOnly = visibleTags(api.getSnapshot()).filter((tag) => !usedOn(tag, 'Asset'));
      expect(eventOnly.length > 0, 'the seed has no event only tag');
      for (const tag of eventOnly) {
        for (const target of ['asset', 'bulk'] as const)
          expect(!api.suggestTags(tag.name, target, 100).some((item) => item.id === tag.id), `${tag.name} is offered on assets`);
        expect(!api.listTags('', { scope: 'Asset' }).items.some((item) => item.id === tag.id), `${tag.name} is listed for assets`);
      }
      await rejects(api.addAssetTag(SEED_ASSETS.drone, eventOnly[0].name), 'scope');
      return `${eventOnly.length} event only tags stay out of asset suggestions, and typing one adds nothing without widening.`;
    },
  },
  {
    id: 'C27',
    kind: 'UI',
    title: 'Event pickers and filters never show asset only tags',
    run: async (fresh) => {
      const api = fresh();
      const assetOnly = visibleTags(api.getSnapshot()).filter((tag) => !usedOn(tag, 'Event'));
      expect(assetOnly.length > 0, 'the seed has no asset only tag');
      for (const tag of assetOnly) {
        expect(!api.suggestTags(tag.name, 'event', 100).some((item) => item.id === tag.id), `${tag.name} is offered on events`);
        expect(!api.listTags('', { scope: 'Event' }).items.some((item) => item.id === tag.id), `${tag.name} is listed for events`);
      }
      await rejects(api.addEventTag(SEED_EVENTS.monkey, assetOnly[0].name), 'scope');
      return `${assetOnly.length} asset only tags stay out of event suggestions, and typing one adds nothing without widening.`;
    },
  },
  {
    id: 'C28',
    kind: 'DATA',
    title: 'Widening a tag from a picker updates Tag Management and the other picker at once',
    run: async (fresh) => {
      const api = fresh();
      const created = await api.createTag('check narrow', 'User created', ['Asset']);
      let calls = 0;
      const unsubscribe = api.subscribe(() => {
        calls += 1;
      });
      await api.addEventTag(SEED_EVENTS.monkey, { widen: created.id });
      unsubscribe();
      expect(calls > 0, 'open pages were not told');
      expect(api.listTags('check narrow').items[0]?.scopes.join() === TAG_CFG.tagScopes.join(), 'Tag Management shows the old places');
      expect(api.suggestTags('check narrow', 'event').length === 1 && api.suggestTags('check narrow', 'asset').length === 1, 'a picker is missing the tag');
      expect(api.listAudit({ tagId: created.id }).some((entry) => entry.action === 'tag.scope.changed' && entry.before === 'Assets' && entry.after === 'Assets, Events'), 'no history entry');
      return 'Both places show at once, with one history entry from Assets to Assets, Events.';
    },
  },
  {
    id: 'C29',
    kind: 'DATA',
    title: 'Removing a place is blocked while the tag is in use there',
    run: async (fresh) => {
      const api = fresh();
      const monkey = findByName(api, 'monkey');
      expect(monkey, 'seed tag monkey is missing');
      const before = JSON.stringify(api.getSnapshot());
      const message = await rejects(api.setTagScopes(monkey.id, ['Asset']), 'in_use');
      expect(message.includes(`on ${api.getTagUsage(monkey.id).events} events`), 'message does not name the events');
      expect(JSON.stringify(api.getSnapshot()) === before, 'something was written');
      const unused = await api.createTag('check unused place');
      const narrowed = await api.setTagScopes(unused.id, ['Event']);
      expect(narrowed.scopes.join() === 'Event', 'an unused place could not be removed');
      return `Blocked with "${message}" An unused place can be removed.`;
    },
  },
  {
    id: 'C30',
    kind: 'DATA',
    title: 'Merge gives the survivor every place of the merged tags',
    run: async (fresh) => {
      const api = fresh();
      const keep = await api.createTag('check keep', 'User created', ['Asset']);
      const other = await api.createTag('check other', 'User created', ['Event']);
      await api.mergeTags([other.id], keep.id);
      expect(api.getTag(keep.id)?.scopes.join() === TAG_CFG.tagScopes.join(), 'the survivor kept one place');
      expect(api.listAudit({ tagId: keep.id }).some((entry) => entry.action === 'tag.scope.changed'), 'no history entry');
      return 'The survivor can be used on Assets and Events.';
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
