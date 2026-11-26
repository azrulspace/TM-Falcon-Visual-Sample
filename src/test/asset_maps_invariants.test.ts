import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getStagingAssetMapFeatures,
  getPreviewBenchmarkAssetMapFeatures,
} from '../data/assetMapData.ts';
import {
  DEFAULT_ASSET_MAP_LAYERS,
  buildAssetMapUrlParams,
  computePinnedStickyHeaderIndex,
  getAvailableAssetMapSites,
  isFeatureEnabledByLayers,
  matchesFeatureSearch,
  parseAssetMapUrlParams,
  selectAssetMapData,
} from '../data/assetMapSelectors.ts';
import {
  ASSET_MAP_CLUSTER_CONFIG,
  ASSET_MAP_SEARCH_DEBOUNCE_MS,
  CABLE_TYPE_META,
  POINT_ASSET_META,
  computeCameraOverlayPadding,
  shouldAutoCollapseFeatures,
} from '../components/map/mapConfig.ts';
import { formatId } from '../lib/utils.ts';

test('Asset Maps: Default layers, filtering, and simulated event guard', async (t) => {
  await t.test('default layer state matches staging expectations', () => {
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.passiveProtection, true);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.devices, true);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.events, false);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.RT, true);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.FDC, true);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.FDP, false);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.ROL, true);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.FCBL, false);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.FDCBL, false);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.JNT, false);
    assert.strictEqual(DEFAULT_ASSET_MAP_LAYERS.TRUNK, false);
  });

  await t.test('turning Passive protection OFF hides assets and cables while keeping Devices', () => {
    const features = getStagingAssetMapFeatures();
    const layers = {
      ...DEFAULT_ASSET_MAP_LAYERS,
      passiveProtection: false,
      FDCBL: true,
    };
    const res = selectAssetMapData(features, {
      siteScope: 'All sites',
      layers,
      search: '',
      withoutLocationOnly: false,
    });
    assert.strictEqual(res.counts.groupCounts.RT, 0);
    assert.strictEqual(res.counts.groupCounts.FDC, 0);
    assert.strictEqual(res.counts.groupCounts.ROL, 0);
    assert.strictEqual(res.counts.groupCounts.CABLES, 0);
    assert.ok(res.counts.groupCounts.DEVICES >= 2);
  });

  await t.test('Events layer is OFF by default and guards simulated events', () => {
    const features = getStagingAssetMapFeatures();
    const defaultRes = selectAssetMapData(features, {
      siteScope: 'All sites',
      layers: DEFAULT_ASSET_MAP_LAYERS,
      search: '',
      withoutLocationOnly: false,
    });
    assert.strictEqual(defaultRes.visibleEvents.length, 0);

    const enabledRes = selectAssetMapData(features, {
      siteScope: 'All sites',
      layers: { ...DEFAULT_ASSET_MAP_LAYERS, events: true },
      search: '',
      withoutLocationOnly: false,
    });
    assert.strictEqual(enabledRes.visibleEvents.length, 1);
    assert.strictEqual(enabledRes.visibleEvents[0].code, 'EVT-0394');

    const simulatedEvt = { ...enabledRes.visibleEvents[0], isSimulated: true };
    assert.strictEqual(
      isFeatureEnabledByLayers(simulatedEvt, { ...DEFAULT_ASSET_MAP_LAYERS, events: true }, false),
      false
    );
    assert.strictEqual(
      isFeatureEnabledByLayers(simulatedEvt, { ...DEFAULT_ASSET_MAP_LAYERS, events: true }, true),
      true
    );
  });
});

test('Asset Maps: Count reconciliation (F5 fix) & 321-feature Preview benchmark', async (t) => {
  await t.test('staging dataset group counts always sum to visibleTotal', () => {
    const features = getStagingAssetMapFeatures();
    const res = selectAssetMapData(features, {
      siteScope: 'All sites',
      layers: DEFAULT_ASSET_MAP_LAYERS,
      search: '',
      withoutLocationOnly: false,
    });
    const sum = Object.values(res.counts.groupCounts).reduce((a, b) => a + b, 0);
    assert.strictEqual(sum, res.counts.visibleTotal);
    assert.strictEqual(res.counts.visibleTotal, res.visibleInventory.length);
    assert.strictEqual(res.counts.isFilteredSubset, true);
    assert.ok(res.counts.subsetReason?.includes('hidden by layers'));
  });

  await t.test('preview benchmark matches 47 RT + 269 FDC + 2 ROL + 3 Devices = 321 with reconciled counts', () => {
    const features = getPreviewBenchmarkAssetMapFeatures();
    const t0 = performance.now();
    const res = selectAssetMapData(features, {
      siteScope: 'All sites',
      layers: DEFAULT_ASSET_MAP_LAYERS,
      search: '',
      withoutLocationOnly: false,
    });
    const elapsedMs = performance.now() - t0;

    assert.strictEqual(res.counts.groupCounts.RT, 47);
    assert.strictEqual(res.counts.groupCounts.FDC, 269);
    assert.strictEqual(res.counts.groupCounts.ROL, 2);
    assert.strictEqual(res.counts.groupCounts.DEVICES, 3);
    assert.strictEqual(res.counts.visibleTotal, 321);
    const sum = Object.values(res.counts.groupCounts).reduce((a, b) => a + b, 0);
    assert.strictEqual(sum, 321);
    assert.ok(elapsedMs < 25, `Expected selector pass < 25ms, took ${elapsedMs.toFixed(2)}ms`);
  });

  await t.test('multi-site availability includes Bukit Raja and Teluk Panglima Garang', () => {
    const sites = getAvailableAssetMapSites(getStagingAssetMapFeatures());
    assert.deepStrictEqual(sites, ['Bukit Raja', 'Teluk Panglima Garang']);
  });

  await t.test('W4 sticky header helper returns null at scrollTop=0 and avoids duplicate headers', () => {
    const headerIndices = [0, 9, 60];
    const offsets = new Map<number, number>([
      [0, 0],
      [9, 392],
      [60, 2632],
    ]);
    assert.strictEqual(computePinnedStickyHeaderIndex(0, headerIndices, offsets), null);
    assert.strictEqual(computePinnedStickyHeaderIndex(2, headerIndices, offsets), null);
    assert.strictEqual(computePinnedStickyHeaderIndex(10, headerIndices, offsets), 0);
    assert.strictEqual(computePinnedStickyHeaderIndex(393, headerIndices, offsets), 0);
    assert.strictEqual(computePinnedStickyHeaderIndex(400, headerIndices, offsets), 9);
    assert.strictEqual(computePinnedStickyHeaderIndex(2700, headerIndices, offsets), 60);
  });

  await t.test('W10 hiddenByLayersCount & hiddenLayerKeys identify hidden cable layers accurately', () => {
    const features = getStagingAssetMapFeatures();
    const res = selectAssetMapData(features, {
      siteScope: 'All sites',
      layers: DEFAULT_ASSET_MAP_LAYERS,
      search: '',
      withoutLocationOnly: false,
    });
    assert.strictEqual(res.counts.hiddenByLayersCount, 1);
    assert.deepStrictEqual(res.counts.hiddenLayerKeys, ['FDCBL']);
    assert.strictEqual(res.counts.visibleTotal + res.counts.hiddenByLayersCount, res.counts.totalInScope);
  });
});

test('Asset Maps: Search, unlocated filter, and URL round-trip', async (t) => {
  await t.test('search matches code, category, site, roller parent cable, and device serial', () => {
    const features = getStagingAssetMapFeatures();
    const byCode = features.filter((f) => matchesFeatureSearch(f, 'BRA_F001'));
    assert.strictEqual(byCode.length, 1);

    const byParentCable = features.filter((f) => matchesFeatureSearch(f, 'FD6'));
    assert.ok(byParentCable.some((f) => f.code === 'ROL-0002'));
    assert.ok(byParentCable.some((f) => f.code === 'FD6'));

    const bySerial = features.filter((f) => matchesFeatureSearch(f, 'GS6306423'));
    assert.ok(bySerial.some((f) => f.kind === 'device'));
  });

  await t.test('Without location filter isolates only records lacking coordinates', () => {
    const features = getPreviewBenchmarkAssetMapFeatures();
    const res = selectAssetMapData(features, {
      siteScope: 'All sites',
      layers: DEFAULT_ASSET_MAP_LAYERS,
      search: '',
      withoutLocationOnly: true,
    });
    assert.ok(res.counts.unlocatedInScopeCount > 0);
    assert.strictEqual(res.visibleInventory.every((f) => !f.hasLocation), true);
    assert.strictEqual(res.counts.visibleLocatedCount, 0);
    assert.strictEqual(res.counts.visibleUnlocatedCount, res.counts.visibleTotal);
    assert.ok(res.counts.subsetReason?.includes('without location filter'));
  });

  await t.test('URL params round-trip cleanly and omit defaults', () => {
    const defaultParams = buildAssetMapUrlParams({
      layers: DEFAULT_ASSET_MAP_LAYERS,
      basemap: 'satellite',
      feature: null,
      site: 'All sites',
      unlocated: false,
      q: '',
    });
    assert.strictEqual(defaultParams.toString(), '');

    const customLayers = {
      ...DEFAULT_ASSET_MAP_LAYERS,
      FDCBL: true,
      events: true,
    };
    const encoded = buildAssetMapUrlParams({
      layers: customLayers,
      basemap: 'street',
      feature: 'BRA_F001',
      site: 'Bukit Raja',
      unlocated: true,
      q: 'BRA',
    });
    const decoded = parseAssetMapUrlParams(encoded.toString());
    assert.deepStrictEqual(decoded.layers, customLayers);
    assert.strictEqual(decoded.basemap, 'street');
    assert.strictEqual(decoded.feature, 'BRA_F001');
    assert.strictEqual(decoded.site, 'Bukit Raja');
    assert.strictEqual(decoded.unlocated, true);
    assert.strictEqual(decoded.q, 'BRA');
  });
});

test('Asset Maps: Collision-free symbology (F9), config constants, and ID preservation', async (t) => {
  await t.test('config constants match specification', () => {
    assert.strictEqual(ASSET_MAP_CLUSTER_CONFIG.clusterMaxZoom, 15);
    assert.strictEqual(ASSET_MAP_CLUSTER_CONFIG.clusterRadius, 48);
    assert.strictEqual(ASSET_MAP_SEARCH_DEBOUNCE_MS, 200);
    // W5 auto-collapse rule: 1384px map (at 1440px viewport) > 45% covered -> auto-collapse true; 1864px (at 1920px) -> false
    assert.strictEqual(shouldAutoCollapseFeatures(1384), true);
    assert.strictEqual(shouldAutoCollapseFeatures(1864), false);
    const padBoth = computeCameraOverlayPadding({ leftPanelOpen: true, rightInspectorOpen: true });
    assert.strictEqual(padBoth.left, 392);
    assert.strictEqual(padBoth.right, 392);
  });

  await t.test('asset & cable symbols avoid status green and severity orange/amber', () => {
    // ROL must not use green (Online collision)
    assert.ok(!POINT_ASSET_META.ROL.dotClass.includes('green'));
    assert.ok(!POINT_ASSET_META.ROL.dotClass.includes('emerald'));
    // FDCBL must not use orange (High severity collision)
    assert.ok(!CABLE_TYPE_META.FDCBL.swatchClass.includes('orange'));
    // JNT must not use amber/yellow (Medium severity collision)
    assert.ok(!CABLE_TYPE_META.JNT.swatchClass.includes('amber'));
    assert.ok(!CABLE_TYPE_META.JNT.swatchClass.includes('yellow'));
  });

  await t.test('formatId preserves site asset underscore codes verbatim', () => {
    assert.strictEqual(formatId('BRA_F001'), 'BRA_F001');
    assert.strictEqual(formatId('TPG_C001'), 'TPG_C001');
    assert.strictEqual(formatId('ROL-0002'), 'ROL-0002');
    assert.strictEqual(formatId('DEV-001'), 'DEV-001');
  });
});

test('Asset Maps: Automated Style Contract Token Audit across all TSX files', () => {
  const dir = path.resolve('src/components/asset-maps');
  const files = [
    path.resolve('src/pages/AssetMaps.tsx'),
    ...fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => path.join(dir, f)),
  ];

  assert.ok(files.length >= 7, `Expected >= 7 Asset Maps TSX files, found ${files.length}`);

  const rules: Array<{ name: string; regex: RegExp }> = [
    { name: 'Forbidden Color Literal (#hex)', regex: /#[0-9a-fA-F]{3,8}\b/ },
    { name: 'Forbidden Glass / Blur Class', regex: /\bbackdrop-blur(?:-[a-z0-9]+)?\b/ },
    { name: 'Forbidden ExternalLink Icon', regex: /\bExternalLink\b/ },
    {
      name: 'Forbidden Inline Shadow Class',
      regex: /\bshadow-(?:sm|md|lg|xl|2xl|primary|emerald|red|amber|blue)\b/,
    },
    {
      name: 'Forbidden Slash-Opacity on Hex CSS Variable Token',
      regex: /\b(?:bg-(?:popover|card|background|muted)|border-border)\/\d+\b/,
    },
    {
      name: 'Forbidden Font Size Outside Scale',
      regex: /\btext-(?:base|lg|xl|3xl|4xl|5xl|\[(?:9|10|11|13|15|16|18|20|28|32)px\])\b/,
    },
  ];

  const violations: string[] = [];
  for (const file of files) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      for (const rule of rules) {
        if (rule.regex.test(line)) {
          violations.push(`${path.basename(file)}:${idx + 1} [${rule.name}] ${line.trim()}`);
        }
      }
    });
  }

  assert.strictEqual(
    violations.length,
    0,
    `Style Contract violations found:\n${violations.join('\n')}`
  );
});
