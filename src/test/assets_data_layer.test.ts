import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSETS_STORAGE_KEY, ASSET_MESSAGES, NO_STATE } from '../features/assets/config.ts';
import { cableLine, lineLengthM } from '../features/assets/geometry.ts';
import { runAssetChecks } from '../features/assets/assetChecks.ts';
import { parseZipName, reviewFile, validateZips } from '../features/assets/importRules.ts';
import { baseData, createLocalAssetsAdapter, createMemoryAssetsAdapter, parseAssetsDocument } from '../features/assets/localAdapter.ts';
import { generateAssets } from '../features/assets/mockData.ts';
import { AssetsError, DEFAULT_LIST_QUERY, buildListParams, countRecords, getAssetRegisterPermissions, parseListQuery, queryRecords, stateLabel, validateAsset } from '../features/assets/rules.ts';
import { BUKIT_RAJA_SITE_ID, buildSitesSeed } from '../features/sites/seed.ts';
import { DEFAULT_SITE_ID } from '../features/sites/config.ts';
import { createLinkedTextStorages } from '../lib/jsonStorage.ts';
import type { AssetInput, AssetsApi } from '../features/assets/types.ts';

const code = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 'ok';
  } catch (error) {
    return error instanceof AssetsError ? error.code : 'unexpected';
  }
};
const byCode = (api: AssetsApi, value: string) => api.getSnapshot().assets.find((asset) => asset.code === value)!;
const input = (patch: Partial<AssetInput> = {}): AssetInput => ({ code: 'BRA_NEW1', name: 'BRA_NEW1', categoryCode: 'FDP', siteId: BUKIT_RAJA_SITE_ID, parentId: null, featureStateCode: null, lat: 3.06, lng: 101.45, note: '', ...patch });

test('generated totals match staging', () => {
  const snapshot = createMemoryAssetsAdapter().getSnapshot();
  const counts = countRecords(snapshot);
  assert.deepEqual([counts.assetsBySite[BUKIT_RAJA_SITE_ID], counts.assetsBySite[DEFAULT_SITE_ID]], [7052, 2597]);
  assert.deepEqual([counts.cablesBySite[BUKIT_RAJA_SITE_ID], counts.cablesBySite[DEFAULT_SITE_ID]], [15658, 5542]);
  const states = ['ASB', 'UC', 'MOD', 'PAD', 'PPF', 'PAB', 'T11', 'T1111'];
  assert.deepEqual(states.map((state) => counts.assetsByState[state] ?? 0), [5399, 0, 39, 61, 4148, 2, 0, 0]);
  assert.deepEqual(states.map((state) => counts.cablesByState[state] ?? 0), [10965, 49, 21, 272, 9841, 0, 0, 0]);
  assert.equal(counts.cablesByState[NO_STATE], 52);
  assert.equal(new Set(snapshot.assets.map((asset) => asset.code)).size, snapshot.assets.length);
  const share = (category: string) => Math.round((counts.byCategory[category] / snapshot.assets.length) * 100);
  assert.deepEqual([share('RT'), share('FDC'), share('FDP')], [2, 8, 90]);
});

test('the generator gives the same data on every load', () => {
  assert.deepEqual(generateAssets().slice(0, 50), baseData().assets.slice(0, 50));
});

test('first rows match staging', () => {
  const api = createMemoryAssetsAdapter();
  const { assets, cables, featureStates } = api.getSnapshot();
  const rows = assets.slice(0, 13).map((asset) => `${asset.code} ${asset.categoryCode} ${stateLabel(featureStates, asset.featureStateCode)}`);
  assert.equal(rows[0], 'BRA_C001 FDC As Designed');
  assert.equal(rows[1], 'BRA_C001A FDC Modification');
  assert.deepEqual(
    assets.slice(2, 13).map((asset) => asset.code.slice(-6)),
    ['DP0001', 'DP0002', 'DP0004', 'DP0005', 'DP0006', 'DP0007', 'DP0008', 'DP0009', 'DP0010', 'DP0011', 'DP0012'],
  );
  assert.ok(rows.slice(2, 12).every((row) => row.endsWith('FDP Proposed / Planned')));
  assert.equal(assets[13].code, 'BRA_C001A_DP0013');
  assert.ok([assets[12], assets[13]].every((asset) => asset.featureStateCode === 'ASB'));
  assert.ok(!assets.some((asset) => asset.code === 'BRA_C001A_DP0003'));
  assert.deepEqual([assets[0].lat, assets[0].lng, assets[0].parentId], [3.064709, 101.452064, null]);
  const first = cables[0];
  assert.deepEqual([first.categoryCode, first.className, first.featureStateCode, first.sourceId, first.siteId], ['JNT', null, null, '796423616', BUKIT_RAJA_SITE_ID]);
  assert.deepEqual(
    [0, 1, 7, 12].map((index) => cables[index].code.slice(4)),
    ['KLG 144C_J_A', 'SAL 192C_A', 'SAL 96C_J_A', 'SKU 192C_A'],
  );
});

test('rollers sit on their distribution spans', () => {
  const snapshot = createMemoryAssetsAdapter().getSnapshot();
  assert.deepEqual(snapshot.protections.filter((item) => !item.deleted).map((item) => [item.code.slice(4), item.spanLabel, item.installedAt]), [
    ['0004', 'FD1', '2026-11-30'],
    ['0005', 'FD4', '2026-12-08'],
    ['0006', 'FD4', '2026-12-14'],
    ['0007', 'FD4', '2026-12-15'],
    ['0008', 'FD4', '2026-12-15'],
  ]);
  const cable = snapshot.cableById.get(snapshot.protections[0].cableId)!;
  const home = buildSitesSeed().sites.find((site) => site.id === cable.homeSiteId)!;
  assert.equal(lineLengthM(cableLine(cable, home)).toFixed(1), '135.5');
});

test('search and filters combine, and the address keeps them', () => {
  const snapshot = createMemoryAssetsAdapter().getSnapshot();
  const labels = { site: (id: string) => id, featureState: (state: string | null) => state ?? '' };
  const rows = queryRecords(snapshot.assets, { ...DEFAULT_LIST_QUERY, search: 'bra_c001a_dp', categories: ['FDP'], siteId: BUKIT_RAJA_SITE_ID, featureState: 'ASB' }, labels);
  assert.ok(rows.length > 0 && rows.every((asset) => asset.code.startsWith('BRA_C001A_DP') && asset.featureStateCode === 'ASB'));
  const query = { ...DEFAULT_LIST_QUERY, search: 'x', categories: ['RT'], siteId: 'gone', page: 3, status: 'deleted' as const };
  const parsed = parseListQuery(buildListParams(query), { categories: ['RT'], siteIds: [BUKIT_RAJA_SITE_ID], featureStates: [] });
  assert.equal(parsed.unknownSite, true);
  assert.deepEqual([parsed.query.search, parsed.query.categories, parsed.query.siteId, parsed.query.page, parsed.query.status], ['x', ['RT'], '', 3, 'deleted']);
});

test('create and edit validate and write audit entries', async () => {
  const api = createMemoryAssetsAdapter();
  assert.equal(await code(api.createAsset(input({ code: 'bra_c001' }))), 'duplicate');
  assert.equal(await code(api.createAsset(input({ lat: null }))), 'validation');
  const created = await api.createAsset(input());
  assert.equal(api.getSnapshot().assetById.get(created.id)?.code, 'BRA_NEW1');
  await api.updateAsset(created.id, input({ featureStateCode: 'ASB' }));
  const [change, creation] = api.getSnapshot().audit;
  assert.deepEqual([change.action, change.before, change.after, creation.action], ['state_changed', { 'Feature state': 'Not set' }, { 'Feature state': stateLabel(api.getSnapshot().featureStates, 'ASB') }, 'created']);
  await api.updateAsset(created.id, input({ featureStateCode: 'ASB' }));
  assert.equal(api.getSnapshot().audit.length, 2, 'saving without a change writes nothing');
  const parent = byCode(api, 'BRA_C001');
  const child = byCode(api, 'BRA_C001A');
  assert.equal(validateAsset(api.getSnapshot(), { ...input(), code: parent.code, parentId: child.id }, parent.id).parentId, ASSET_MESSAGES.ownParent);
});

test('delete is soft, restore works and parents are protected', async () => {
  const api = createMemoryAssetsAdapter();
  const parent = byCode(api, 'BRA_C001');
  await assert.rejects(api.deleteAsset(parent.id), { message: 'This asset is the parent of 1 asset. Change its parent first.' });
  const leaf = byCode(api, 'BRA_C001A_DP0001');
  await api.deleteAsset(leaf.id);
  assert.equal(countRecords(api.getSnapshot()).assetsBySite[BUKIT_RAJA_SITE_ID], 7051);
  await api.restoreAsset(leaf.id);
  assert.equal(countRecords(api.getSnapshot()).assetsBySite[BUKIT_RAJA_SITE_ID], 7052);
  assert.deepEqual(api.getSnapshot().audit.map((entry) => entry.action), ['restored', 'deleted']);
});

test('cables keep their shape and only metadata changes', async () => {
  const api = createMemoryAssetsAdapter();
  const cable = api.getSnapshot().cables[0];
  const saved = await api.updateCable(cable.id, { className: 'Aerial', siteId: DEFAULT_SITE_ID, featureStateCode: 'MOD', note: 'Moved' });
  assert.deepEqual([saved.code, saved.homeSiteId, saved.siteId, saved.className], [cable.code, cable.homeSiteId, DEFAULT_SITE_ID, 'Aerial']);
  assert.equal(api.getSnapshot().audit[0].action, 'moved');
});

test('roles and failures', async () => {
  assert.deepEqual(['Admin', 'Operator', 'Viewer'].map((role) => getAssetRegisterPermissions(role as 'Admin')), [
    { canEdit: true, canAdmin: true },
    { canEdit: true, canAdmin: false },
    { canEdit: false, canAdmin: false },
  ]);
  const api = createMemoryAssetsAdapter();
  const leaf = byCode(api, 'BRA_C001A_DP0001');
  api.setRole('Viewer', 'Viewer (sample)');
  assert.equal(await code(api.deleteAsset(leaf.id)), 'forbidden');
  api.setRole('Operator', 'Operator (sample)');
  api.injectFailure('fail');
  assert.equal(await code(api.deleteAsset(leaf.id)), 'failure');
  api.injectFailure('conflict');
  assert.equal(await code(api.deleteAsset(leaf.id)), 'conflict');
  assert.equal(api.getSnapshot().assetById.get(leaf.id)?.deleted, false);
});

test('only changes are stored, they survive a reload and reach a second tab', async () => {
  const [first, second] = createLinkedTextStorages(ASSETS_STORAGE_KEY, null);
  const one = createLocalAssetsAdapter({ storage: first, latencyMs: 0 });
  const two = createLocalAssetsAdapter({ storage: second, latencyMs: 0 });
  two.getSnapshot();
  let seen = 0;
  two.subscribe(() => (seen += 1));
  const leaf = byCode(one, 'BRA_C001A_DP0001');
  await one.deleteAsset(leaf.id);
  assert.equal(seen, 1);
  assert.equal(two.getSnapshot().assetById.get(leaf.id)?.deleted, true);
  const stored = parseAssetsDocument(first.read())!;
  assert.equal(Object.keys(stored.assets).length, 1);
  assert.ok(first.read()!.length < 40_000, `document is ${first.read()!.length} characters`);
  assert.equal(createLocalAssetsAdapter({ storage: first, latencyMs: 0 }).getSnapshot().assetById.get(leaf.id)?.deleted, true);
});

test('passive protection sits on distribution spans only', async () => {
  const api = createMemoryAssetsAdapter({ now: () => new Date('2026-11-30T10:00:00+08:00') });
  const roller = api.getSnapshot().protections[0];
  const base = { typeCode: 'ROL', siteId: roller.siteId, cableId: roller.cableId, lat: roller.lat, lng: roller.lng, lengthM: 2, installedAt: '2026-11-30', note: '' };
  const feeder = api.getSnapshot().cables.find((cable) => cable.categoryCode === 'FCBL' && cable.siteId === roller.siteId)!;
  await assert.rejects(api.createProtection({ ...base, cableId: feeder.id }), { message: ASSET_MESSAGES.wrongSpan });
  await assert.rejects(api.createProtection({ ...base, cableId: '' }), { message: ASSET_MESSAGES.noSpan });
  await assert.rejects(api.createProtection({ ...base, lengthM: 0 }), { message: ASSET_MESSAGES.noLength });
  await assert.rejects(api.createProtection({ ...base, lengthM: 137 }), { message: ASSET_MESSAGES.longLength });
  await assert.rejects(api.createProtection({ ...base, installedAt: '2026-12-01' }), { message: ASSET_MESSAGES.badDate });
  await assert.rejects(api.createProtection({ ...base, installedAt: '2026-02-30' }), { message: ASSET_MESSAGES.badDate });
  const created = await api.createProtection({ ...base, lengthM: 135 });
  assert.equal(created.code.slice(4), '0009');
  await api.deleteProtection(created.id);
  await api.restoreProtection(created.id);
  assert.deepEqual(api.getSnapshot().audit.map((entry) => entry.action), ['restored', 'deleted', 'created']);
});

test('category names are unique within a kind', async () => {
  const api = createMemoryAssetsAdapter();
  await assert.rejects(api.saveCategory('RT', { name: 'fiber distribution point', colour: 'purple', icon: 'server' }), { message: ASSET_MESSAGES.nameUsed });
  await assert.rejects(api.saveCategory('RT', { name: ' ', colour: 'purple', icon: 'server' }), { message: ASSET_MESSAGES.categoryName });
  await assert.rejects(api.saveCategory('RT', { name: 'Terminal', colour: 'pink', icon: 'server' }), { message: ASSET_MESSAGES.badColour });
  const saved = await api.saveCategory('RT', { name: 'Feeder Cable', colour: 'red', icon: 'box' });
  assert.deepEqual([saved.code, saved.kind, saved.name], ['RT', 'Asset', 'Feeder Cable']);
  api.setRole('Operator', 'Operator (sample)');
  assert.equal(await code(api.saveCategory('RT', saved)), 'forbidden');
});

test('feature state rules', async () => {
  const api = createMemoryAssetsAdapter();
  await assert.rejects(api.saveFeatureState({ code: 'asb', name: 'New', order: 1 }), { message: ASSET_MESSAGES.codeDuplicate });
  await assert.rejects(api.saveFeatureState({ code: 'NEW', name: 'test', order: 1 }), { message: ASSET_MESSAGES.nameUsed });
  await assert.rejects(api.saveFeatureState({ code: 'NEW', name: 'New', order: 1.5 }), { message: ASSET_MESSAGES.stateOrder });
  await api.saveFeatureState({ code: 'new', name: 'New', order: 1 });
  await api.saveFeatureState({ code: 'ignored', name: 'Renamed', order: 1000 }, 'NEW');
  assert.equal(api.getSnapshot().featureStates.at(-1)?.code, 'NEW');
  await assert.rejects(api.deleteFeatureState('ASB'), { message: ASSET_MESSAGES.nepsState });
  await assert.rejects(api.deleteFeatureState('PAB'), { message: `${api.getSnapshot().featureStates.find((state) => state.code === 'PAB')!.name} is used by 2 assets and cannot be deleted.` });
  await api.deleteFeatureState('NEW');
  assert.ok(!api.getSnapshot().featureStates.some((state) => state.code === 'NEW'));
});

test('zip rules and the deterministic review', () => {
  const name = 'BIG_NEPS_FDCBL_DATA_SB_BRA_TPG_line.zip';
  assert.deepEqual(parseZipName(name), { layer: 'FDCBL', siteCodes: ['BRA', 'TPG'] });
  assert.equal(validateZips([{ name: 'a.txt', size: 1 }]), ASSET_MESSAGES.zipOnly);
  assert.equal(validateZips(Array.from({ length: 11 }, () => ({ name, size: 1 }))), ASSET_MESSAGES.tooManyZips);
  assert.equal(validateZips([{ name, size: 201 * 1024 * 1024 }]), ASSET_MESSAGES.zipsTooLarge);
  assert.equal(validateZips([{ name: 'Meeting Notes.zip', size: 1 }]), ASSET_MESSAGES.oneShapefile);
  assert.equal(validateZips([{ name, size: 1 }]), undefined);
  const review = reviewFile(name);
  assert.deepEqual(review, reviewFile(name));
  assert.ok(review.added <= 6 && review.updated <= 4 && review.unchanged >= 5 && review.unchanged <= 30 && review.rejected <= 8);
  assert.equal(review.rejectedRows.length, review.rejected);
});

test('an import writes records once confirmed, and a failed one writes nothing', async () => {
  const api = createMemoryAssetsAdapter();
  const names = ['BIG_NEPS_FDP_DATA_SB_BRA_TPG.zip', 'BIG_NEPS_JNT_DATA_SB_BRA_TPG.zip'];
  const sites = { BRA: BUKIT_RAJA_SITE_ID, TPG: DEFAULT_SITE_ID };
  const before = countRecords(api.getSnapshot());
  await assert.rejects(api.runImport({ fileNames: names, sites: { BRA: BUKIT_RAJA_SITE_ID } }), { message: ASSET_MESSAGES.noImportSite });
  api.injectFailure('fail');
  await assert.rejects(api.runImport({ fileNames: names, sites }), { message: ASSET_MESSAGES.importFailed });
  assert.equal(api.getSnapshot().imports[0].status, 'Failed');
  assert.deepEqual(countRecords(api.getSnapshot()), before);
  await api.cancelImport(names);
  assert.equal(api.getSnapshot().imports[0].status, 'Cancelled');
  const job = await api.runImport({ fileNames: names, sites });
  const after = countRecords(api.getSnapshot());
  const total = (counts: Record<string, number>) => Object.values(counts).reduce((sum, value) => sum + value, 0);
  assert.equal(total(after.assetsBySite) - total(before.assetsBySite), reviewFile(names[0]).added);
  assert.equal(total(after.cablesBySite) - total(before.cablesBySite), reviewFile(names[1]).added);
  assert.equal((after.assetsByState.PPF ?? 0) - (before.assetsByState.PPF ?? 0), reviewFile(names[0]).added);
  assert.equal(job.added, reviewFile(names[0]).added + reviewFile(names[1]).added);
  assert.equal(api.getSnapshot().audit.filter((entry) => entry.entityType !== 'import' && entry.action === 'imported').length, job.added + job.updated);
});

test('seeded tag ids belong to assets, so tags and risk stay attached', () => {
  const { assetById } = createMemoryAssetsAdapter().getSnapshot();
  assert.deepEqual(
    ['TGP_P001', 'TGP_P002', 'TGP_P003'].map((id) => assetById.get(id)?.code),
    ['TPG_C001', 'TPG_C001A', 'TPG_C001A_DP0001'],
  );
  for (const id of ['AST-001', 'AST-002', 'TGP_P007']) assert.equal(assetById.get(id)?.siteId, DEFAULT_SITE_ID, id);
});

test('every asset check passes on isolated copies', async () => {
  const rows = await runAssetChecks();
  assert.equal(rows.length, 9);
  assert.deepEqual(rows.filter((row) => row.status !== 'PASS').map((row) => `${row.id} ${row.reason}`), []);
});
