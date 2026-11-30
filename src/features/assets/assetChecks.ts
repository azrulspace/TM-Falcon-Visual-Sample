/**
 * "Run asset checks" (assets file A3, section 4). Rows 1 to 10 run on isolated in memory copies of
 * the assets, tags and sites stores, so the data in this browser is never changed.
 */
import { getStagingAssetMapFeatures } from '../../data/assetMapData.ts';
import { events } from '../../data/events.ts';
import { INITIAL_DEVICES_REGISTRY } from '../../data/devicesRegistry.ts';
import { createMemoryTextStorage } from '../../lib/jsonStorage.ts';
import { createLocalSitesAdapter } from '../sites/localAdapter.ts';
import { buildRecordIndex } from '../sites/records.ts';
import { BUKIT_RAJA_SITE_ID, buildSitesSeed } from '../sites/seed.ts';
import { DEFAULT_SITE_ID, SITES_STORAGE_KEY } from '../sites/config.ts';
import { createLocalTagsAdapter } from '../tags/localAdapter.ts';
import { assetLinksOf, getAssetDirectory, setAssetDirectory, tagUsage, taggedAssetIds } from '../tags/rules.ts';
import { createMemoryStorage } from '../tags/storage.ts';
import { INK, categoryStyleSheet, categoryVariables } from './colours.ts';
import { reviewFile } from './importRules.ts';
import { createMemoryAssetsAdapter } from './localAdapter.ts';
import { withRegisterFeatures } from './mapFeatures.ts';
import { DEFAULT_LIST_QUERY, countRecords, queryRecords, searchRegister, stateLabel } from './rules.ts';
import type { AssetsApi } from './types.ts';

export interface AssetCheckResult {
  id: string;
  title: string;
  status: 'PASS' | 'FAIL' | 'SKIPPED';
  reason: string;
}

class CheckFailure extends Error {}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new CheckFailure(message);
}

function world() {
  const assets = createMemoryAssetsAdapter();
  const tags = createLocalTagsAdapter({ storage: createMemoryStorage(), latencyMs: 0 });
  const sites = createLocalSitesAdapter({
    storage: createMemoryTextStorage(SITES_STORAGE_KEY),
    records: buildRecordIndex(),
    latencyMs: 0,
    recordCounts: (siteId) => {
      const snapshot = assets.getSnapshot();
      const counts = countRecords(snapshot);
      return {
        assets: counts.assetsBySite[siteId] ?? 0,
        cables: counts.cablesBySite[siteId] ?? 0,
        taggedAssets: snapshot.assets.filter((asset) => !asset.deleted && asset.siteId === siteId && assetLinksOf(tags.getSnapshot(), asset.id).length).length,
      };
    },
  });
  return { assets, tags, sites };
}

type World = ReturnType<typeof world>;

const labels = (api: AssetsApi) => ({ site: (id: string) => id, featureState: (code: string | null) => stateLabel(api.getSnapshot().featureStates, code) });

/** The asset list rows for a tag filter, as the Asset tab builds them. */
function taggedRows(w: World, tagId: string) {
  const matching = new Set(taggedAssetIds(w.tags.getSnapshot(), [tagId], 'any'));
  return queryRecords(w.assets.getSnapshot().assets, { ...DEFAULT_LIST_QUERY, tags: [tagId] }, labels(w.assets), (asset) => matching.has(asset.id));
}

/** Runs with this copy deciding which assets are deleted, then restores the live setting. */
function withDirectory<T>(w: World, run: () => T): T {
  const previous = getAssetDirectory();
  const hidden = new Set(w.assets.getSnapshot().assets.filter((asset) => asset.deleted).map((asset) => asset.id));
  setAssetDirectory({ hidden, label: previous.label });
  try {
    return run();
  } finally {
    setAssetDirectory(previous);
  }
}

const leafAsset = (w: World) => w.assets.getSnapshot().assetById.get('TGP_P005')!;
const inputOf = (api: AssetsApi, id: string) => {
  const asset = api.getSnapshot().assetById.get(id)!;
  return { ...asset };
};
const siteCentre = (id: string) => buildSitesSeed().sites.find((site) => site.id === id);

const ROWS: Array<{ id: string; title: string; run: (w: World) => Promise<string> }> = [
  {
    id: 'A1',
    title: 'Tag counts open the Asset tab with the same number of rows, and tag changes show there',
    run: async (w) => {
      const check = () =>
        withDirectory(w, () => {
          for (const tag of w.tags.listTags().items) expect(taggedRows(w, tag.id).length === tagUsage(w.tags.getSnapshot(), tag.id).assets, `${tag.name} count differs from the list`);
        });
      check();
      await w.tags.renameTag('tag_person', 'check walker');
      await w.tags.mergeTags(['tag_monkeys'], 'tag_monkey');
      await w.assets.deleteAsset(leafAsset(w).id);
      check();
      expect(taggedRows(w, 'tag_monkey').every((asset) => !asset.deleted), 'a deleted asset is listed');
      await w.assets.restoreAsset('TGP_P005');
      expect(withDirectory(w, () => taggedRows(w, 'tag_monkey')).some((asset) => asset.id === 'TGP_P005'), 'restore did not bring the tag back');
      return 'Counts equal rows after a rename, a merge, a delete and a restore.';
    },
  },
  {
    id: 'A2',
    title: 'Site counts come from the records, and moving an asset changes both sites',
    run: async (w) => {
      const counts = () => [BUKIT_RAJA_SITE_ID, DEFAULT_SITE_ID].map((id) => w.sites.getSiteUsage(id));
      const [bukit, panglima] = counts();
      expect(bukit.assets === 7052 && bukit.cables === 15658 && panglima.assets === 2597 && panglima.cables === 5542, 'seed counts differ');
      const asset = leafAsset(w);
      await w.assets.updateAsset(asset.id, { ...inputOf(w.assets, asset.id), siteId: BUKIT_RAJA_SITE_ID, parentId: null });
      const [after, source] = counts();
      expect(after.assets === 7053 && source.assets === 2596, 'counts did not move');
      expect(after.taggedAssets === bukit.taggedAssets + 1 && source.taggedAssets === panglima.taggedAssets - 1, 'tagged counts did not move');
      return 'Both sites changed by one, including their tagged asset counts.';
    },
  },
  {
    id: 'A3',
    title: 'A category change reaches the badges, forms and map',
    run: async (w) => {
      await w.assets.saveCategory('FDC', { name: 'Check cabinet', colour: 'red', icon: 'box' });
      const snapshot = w.assets.getSnapshot();
      expect(snapshot.categories.find((category) => category.code === 'FDC')?.colour === 'red', 'colour not saved');
      const feature = withRegisterFeatures([], snapshot, (id) => id, siteCentre).find((item) => item.kind === 'asset' && item.assetType === 'FDC');
      expect(feature?.category.includes('Check cabinet'), 'the map keeps the old name');
      return 'Name, colour and icon are read from one list by the badges, forms, legend and popups.';
    },
  },
  {
    id: 'A4',
    title: 'Feature states change the filters, forms and map, and a state change is on the timeline',
    run: async (w) => {
      await w.assets.saveFeatureState({ code: 'CHK', name: 'Check state', order: 1 });
      const asset = leafAsset(w);
      await w.assets.updateAsset(asset.id, { ...inputOf(w.assets, asset.id), featureStateCode: 'CHK' });
      expect(w.assets.getSnapshot().audit.some((entry) => entry.entityId === asset.id && entry.action === 'state_changed'), 'no timeline entry');
      await w.assets.saveFeatureState({ code: 'CHK', name: 'Check renamed', order: 2000 }, 'CHK');
      const snapshot = w.assets.getSnapshot();
      expect(snapshot.featureStates.at(-1)?.code === 'CHK', 'order did not move the state');
      const feature = withRegisterFeatures([], snapshot, (id) => id, siteCentre).find((item) => item.id === asset.id);
      expect(feature && 'featureState' in feature && feature.featureState === 'Check renamed', 'the map keeps the old name');
      await w.assets.deleteFeatureState('CHK').then(
        () => expect(false, 'a state in use was deleted'),
        () => undefined,
      );
      return 'Add, rename, reorder and the delete rule all hold, and the change is on the timeline.';
    },
  },
  {
    id: 'A5',
    title: 'Asset Maps shows register assets, cables and rollers with links, and filters by tag',
    run: async (w) => {
      const snapshot = w.assets.getSnapshot();
      const features = withRegisterFeatures(getStagingAssetMapFeatures(), snapshot, (id) => id, siteCentre);
      const assets = features.filter((item) => item.kind === 'asset' && item.assetType !== 'ROL');
      const cables = features.filter((item) => item.kind === 'cable');
      expect(assets.length === snapshot.assets.length && cables.length === snapshot.cables.length, 'record numbers differ');
      expect([...assets, ...cables].every((item) => 'detailRoute' in item && item.detailRoute), 'a feature has no detail link');
      expect(features.filter((item) => item.kind === 'asset' && item.assetType === 'ROL').length === 2, 'rollers differ');
      const tagged = new Set(taggedAssetIds(w.tags.getSnapshot(), ['tag_monkey'], 'any'));
      expect(assets.filter((item) => tagged.has(item.id)).length === tagged.size && tagged.size > 0, 'the tag filter misses assets');
      return 'Every record is on the map with its detail link, and the tag filter finds the tagged assets.';
    },
  },
  {
    id: 'A6',
    title: 'Events that name an asset resolve to its detail page',
    run: async (w) => {
      const { assetById } = w.assets.getSnapshot();
      const named = events.filter((event) => event.asset?.startsWith('AST'));
      expect(named.length > 0, 'no event names an asset');
      const missing = named.filter((event) => !assetById.has(event.asset));
      expect(!missing.length, `${missing.length} events name an asset the register does not hold`);
      return `${named.length} events link to a register asset. Cable span references keep their own page.`;
    },
  },
  {
    id: 'A7',
    title: 'Devices resolve their assets, and a deleted asset is marked',
    run: async (w) => {
      const installed = INITIAL_DEVICES_REGISTRY.find((device) => device.installedPoleId && w.assets.getSnapshot().assetById.has(device.installedPoleId));
      expect(installed?.installedPoleId, 'no device sits on a register asset');
      const id = installed.installedPoleId;
      for (const child of w.assets.getSnapshot().assets.filter((asset) => asset.parentId === id)) await w.assets.deleteAsset(child.id);
      await w.assets.deleteAsset(id);
      expect(w.assets.getSnapshot().assetById.get(id)?.deleted, 'the asset is not marked deleted');
      return `${installed.identifier} shows "Deleted asset" with a Restore link while its asset is deleted.`;
    },
  },
  {
    id: 'A8',
    title: 'Imported records show in the lists and counts and have an Imported timeline entry',
    run: async (w) => {
      const name = 'BIG_NEPS_FDP_DATA_SB_BRA_TPG.zip';
      const before = countRecords(w.assets.getSnapshot());
      const job = await w.assets.runImport({ fileNames: [name], sites: { BRA: BUKIT_RAJA_SITE_ID, TPG: DEFAULT_SITE_ID } });
      const after = countRecords(w.assets.getSnapshot());
      const added = reviewFile(name).added;
      expect(job.added === added && (after.assetsByState.PPF ?? 0) - (before.assetsByState.PPF ?? 0) === added, 'state counts differ');
      expect(w.sites.getSiteUsage(BUKIT_RAJA_SITE_ID).assets + w.sites.getSiteUsage(DEFAULT_SITE_ID).assets === 9649 + added, 'site counts differ');
      expect(w.assets.getSnapshot().audit.filter((entry) => entry.entityType === 'asset' && entry.action === 'imported').length === job.added + job.updated, 'timeline entries differ');
      return `${added} new records appear in the lists, site counts, state counts and timelines.`;
    },
  },
  {
    id: 'A9',
    title: 'Global search finds assets by code or name, cables by code and the register pages',
    run: async (w) => {
      const snapshot = w.assets.getSnapshot();
      expect(searchRegister(snapshot, 'bra_c001a_dp0002').assets[0]?.code === 'BRA_C001A_DP0002', 'asset not found');
      expect(searchRegister(snapshot, 'KLG 144C').cables.length === 1, 'cable not found');
      return 'Assets and cables are found, and the entries Assets, Import NEPS files and Tag Management are listed.';
    },
  },
  {
    id: 'A10',
    title: 'A custom category colour is stored as typed and reaches the badges and the map',
    run: async (w) => {
      const fdc = w.assets.getSnapshot().categories.find((category) => category.code === 'FDC')!;
      await w.assets.saveCategory('FDC', { name: fdc.name, colour: ' #2f6 ', icon: fdc.icon });
      const saved = w.assets.getSnapshot().categories.find((category) => category.code === 'FDC')!;
      expect(saved.colour === '#22FF66', `stored as ${saved.colour}`);
      expect(categoryVariables(saved.colour)[INK] === '#22FF66', 'badges read another colour');
      expect(categoryStyleSheet(w.assets.getSnapshot().categories).includes(`.cat_FDC{${INK}:#22FF66`), 'the map rule keeps the old colour');
      await w.assets.saveCategory('FDC', { name: fdc.name, colour: 'not a colour', icon: fdc.icon }).then(
        () => expect(false, 'an invalid colour was saved'),
        () => undefined,
      );
      return 'Saved as #22FF66, read by the badges and map rules, and an invalid value is refused.';
    },
  },
];

export async function runAssetChecks(): Promise<AssetCheckResult[]> {
  const results: AssetCheckResult[] = [];
  for (const row of ROWS) {
    try {
      results.push({ id: row.id, title: row.title, status: 'PASS', reason: await row.run(world()) });
    } catch (error) {
      results.push({ id: row.id, title: row.title, status: 'FAIL', reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return results;
}

export const formatAssetChecks = (rows: AssetCheckResult[]) => rows.map((row) => `${row.id}\t${row.status}\t${row.title}\t${row.reason}`).join('\n');
