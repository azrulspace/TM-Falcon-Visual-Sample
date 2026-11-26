/**
 * Automated Browser Verification for FALCON Asset Maps V2 (W1, W2, W3, W4, W5).
 * Launches headless Chrome via CDP against a local Vite preview server and asserts:
 *  1. Zero console errors (MapLibre v6 Web Worker loads cleanly).
 *  2. Zero false tile-failure alert banners.
 *  3. Rendered asset features in viewport > 0 after initial load.
 *  4. Rendered asset features in viewport > 0 after Satellite -> Street -> Satellite switch.
 *  5. Selecting TPG_F001 flies the camera near [101.4567, 2.91955] with rendered markers > 0.
 *  6. Zero duplicate group headers in the Features list (W4).
 *
 * Usage: node scripts/verify_asset_maps_browser.mjs
 */
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const PORT = 4181;
const DEBUG_PORT = 9235;
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  const srv = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
    stdio: 'pipe',
  });
  await sleep(1600);

  const chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      `--remote-debugging-port=${DEBUG_PORT}`,
      '--no-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      'about:blank',
    ],
    { stdio: 'pipe' }
  );

  let ws;
  try {
    let targets;
    for (let i = 0; i < 15; i++) {
      await sleep(500);
      try {
        const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`);
        targets = await res.json();
        if (targets?.length) break;
      } catch {
        // retry
      }
    }

    const target = targets?.find((t) => t.type === 'page');
    assert.ok(target, 'Could not connect to headless Chrome CDP target');

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => {
      ws.onopen = r;
    });

    let msgId = 1;
    const consoleErrors = [];
    const pageExceptions = [];

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        pageExceptions.push(
          msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text
        );
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolve) => {
        const cid = msgId++;
        const handler = (ev) => {
          const data = JSON.parse(ev.data);
          if (data.id === cid) {
            ws.removeEventListener('message', handler);
            resolve(data.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id: cid, method, params }));
      });

    const evalJs = async (expression) => {
      const res = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      return res?.result?.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // 1. Load Asset Maps
    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps` });
    await sleep(4000);

    const initial = await evalJs(`(() => {
      const canvasEl = document.querySelector('[data-testid="asset-map-canvas"] > div');
      const map = canvasEl && canvasEl.__falconMap;
      if (!map) return { ok: false, reason: 'no map instance' };
      const layers = ['asset-clusters-symbol', 'asset-unclustered-icons', 'asset-devices-icons']
        .filter((id) => Boolean(map.getLayer(id)));
      const rendered = layers.length ? map.queryRenderedFeatures(undefined, { layers }) : [];
      const tileAlert = Boolean(document.querySelector('[data-testid="tile-failure-alert"]'));
      const center = map.getCenter();
      const rtHeaders = Array.from(
        document.querySelectorAll('[data-testid="asset-map-features-panel"] button')
      ).filter((b) => /^RT\\s*\\d+$/.test((b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim())).length;
      const scopeLine = document.querySelector('[data-testid="features-scope-line"]')?.textContent?.trim() || '';
      const withoutLocDisabled = Boolean(
        document.querySelector('[data-testid="filter-without-location-chip"]')?.hasAttribute('disabled')
      );
      const ctrlRect = document.querySelector('[data-testid="asset-map-controls-stack"]')?.getBoundingClientRect();
      const attribRect = document.querySelector('.maplibregl-ctrl-attrib')?.getBoundingClientRect();
      const controlsOverlapAttrib = Boolean(
        ctrlRect &&
        attribRect &&
        !(
          ctrlRect.right <= attribRect.left ||
          ctrlRect.left >= attribRect.right ||
          ctrlRect.bottom <= attribRect.top ||
          ctrlRect.top >= attribRect.bottom
        )
      );
      return {
        ok: true,
        layers,
        renderedCount: rendered.length,
        tileAlert,
        rtHeaders,
        scopeLine,
        withoutLocDisabled,
        controlsOverlapAttrib,
        center: { lng: center.lng, lat: center.lat },
        zoom: map.getZoom(),
      };
    })()`);

    console.log('1. Initial load:', JSON.stringify(initial));
    if (!initial.ok) {
      console.error('Console errors:', consoleErrors);
      console.error('Page exceptions:', pageExceptions);
    }
    assert.strictEqual(initial.ok, true, 'Map instance did not initialize');
    assert.strictEqual(initial.tileAlert, false, 'False tile failure alert appeared on load (W3)');
    assert.strictEqual(initial.rtHeaders, 1, `Expected strictly 1 RT group header (W4), got ${initial.rtHeaders}`);
    assert.strictEqual(
      initial.scopeLine,
      'Scope: Teluk Panglima Garang',
      `Expected Scope line to match shell (W8), got "${initial.scopeLine}"`
    );
    assert.strictEqual(initial.withoutLocDisabled, true, 'Expected Without location (0) chip disabled (W9)');
    assert.strictEqual(initial.controlsOverlapAttrib, false, 'Map controls overlap attribution (W12)');
    assert.ok(
      initial.renderedCount > 0,
      `Expected rendered asset features > 0 after load (W1), got ${initial.renderedCount}`
    );

    // 2. Switch Basemap: Satellite -> Street -> Satellite
    await evalJs(`(() => {
      const btn = document.querySelector('button[aria-label="Basemap"]');
      if (btn) btn.click();
    })()`);
    await sleep(300);
    await evalJs(`(() => {
      const btns = Array.from(document.querySelectorAll('[data-testid="asset-map-basemap-popover"] button'));
      const streetBtn = btns.find((b) => b.textContent?.trim() === 'Street');
      if (streetBtn) streetBtn.click();
    })()`);
    await sleep(3000);

    const afterStreet = await evalJs(`(() => {
      const map = document.querySelector('[data-testid="asset-map-canvas"] > div')?.__falconMap;
      const layers = ['asset-clusters-symbol', 'asset-unclustered-icons', 'asset-devices-icons']
        .filter((id) => Boolean(map.getLayer(id)));
      const rendered = layers.length ? map.queryRenderedFeatures(undefined, { layers }) : [];
      const tileAlert = Boolean(document.querySelector('[data-testid="tile-failure-alert"]'));
      return { layersCount: layers.length, renderedCount: rendered.length, tileAlert };
    })()`);

    console.log('2. After Street switch:', JSON.stringify(afterStreet));
    assert.strictEqual(afterStreet.tileAlert, false, 'False tile alert after switching to Street');
    assert.ok(
      afterStreet.renderedCount > 0,
      `Expected rendered features > 0 after Street switch, got ${afterStreet.renderedCount}`
    );

    // Switch back to Satellite
    await evalJs(`(() => {
      const btns = Array.from(document.querySelectorAll('[data-testid="asset-map-basemap-popover"] button'));
      const satBtn = btns.find((b) => b.textContent?.trim() === 'Satellite');
      if (satBtn) satBtn.click();
    })()`);
    await sleep(3000);

    const afterSatellite = await evalJs(`(() => {
      const map = document.querySelector('[data-testid="asset-map-canvas"] > div')?.__falconMap;
      const layers = ['asset-clusters-symbol', 'asset-unclustered-icons', 'asset-devices-icons']
        .filter((id) => Boolean(map.getLayer(id)));
      const rendered = layers.length ? map.queryRenderedFeatures(undefined, { layers }) : [];
      return { renderedCount: rendered.length };
    })()`);

    console.log('3. After Satellite restore:', JSON.stringify(afterSatellite));
    assert.ok(
      afterSatellite.renderedCount > 0,
      `Expected rendered features > 0 after Satellite restore, got ${afterSatellite.renderedCount}`
    );

    // 3. Select TPG_F001 from Features list -> verify camera flies close to [101.4567, 2.91955] & features visible
    await evalJs(`(() => {
      const rows = Array.from(document.querySelectorAll('[data-testid="asset-map-features-panel"] button'));
      const tpgBtn = rows.find((b) => b.textContent?.includes('TPG_F001'));
      if (tpgBtn) tpgBtn.click();
    })()`);
    await sleep(1600);

    const afterSelect = await evalJs(`(() => {
      const map = document.querySelector('[data-testid="asset-map-canvas"] > div')?.__falconMap;
      const center = map.getCenter();
      const zoom = map.getZoom();
      const layers = ['asset-clusters-symbol', 'asset-unclustered-icons', 'asset-devices-icons']
        .filter((id) => Boolean(map.getLayer(id)));
      const rendered = layers.length ? map.queryRenderedFeatures(undefined, { layers }) : [];
      const hasTpg = rendered.some((f) => f.properties?.code === 'TPG_F001');
      const dLat = Math.abs(center.lat - 2.91955);
      const dLng = Math.abs(center.lng - 101.4567);
      const inspectorEl = document.querySelector('[data-testid="asset-map-inspector"]');
      const inspectorRect = inspectorEl ? inspectorEl.getBoundingClientRect() : null;
      const featuresOpen = Boolean(document.querySelector('aside[aria-label="Features"]'));
      const mapWidth = document.querySelector('[data-testid="asset-map-canvas"]')?.getBoundingClientRect().width || 1384;
      const freeWidthRatio = inspectorRect
        ? (mapWidth - inspectorRect.width - 32 - (featuresOpen ? 376 : 0)) / mapWidth
        : 1;
      return {
        center: { lng: center.lng, lat: center.lat },
        zoom,
        dLat,
        dLng,
        renderedCount: rendered.length,
        hasTpg,
        inspectorOpen: Boolean(inspectorEl),
        inspectorHeight: inspectorRect ? Math.round(inspectorRect.height) : 0,
        featuresOpen,
        freeWidthRatio: Number(freeWidthRatio.toFixed(3)),
      };
    })()`);

    console.log('4. After selecting TPG_F001:', JSON.stringify(afterSelect));
    assert.strictEqual(afterSelect.inspectorOpen, true, 'Inspector did not open on TPG_F001 click');
    assert.strictEqual(
      afterSelect.featuresOpen,
      false,
      'Expected Features panel to auto-collapse at 1440px when Inspector opens (W5)'
    );
    assert.ok(
      afterSelect.freeWidthRatio >= 0.55,
      `Expected >= 55% free map width at 1440px (W5), got ${(afterSelect.freeWidthRatio * 100).toFixed(1)}%`
    );
    assert.ok(
      afterSelect.inspectorHeight > 0 && afterSelect.inspectorHeight < 480,
      `Expected compact content-sized Inspector (< 480px tall for point asset, W11), got ${afterSelect.inspectorHeight}px`
    );
    assert.ok(
      afterSelect.renderedCount > 0,
      `Expected rendered features > 0 after selection, got ${afterSelect.renderedCount}`
    );
    assert.ok(afterSelect.hasTpg, 'Expected TPG_F001 symbol to be rendered in viewport after flyTo');
    assert.ok(
      afterSelect.dLat < 0.005 && afterSelect.dLng < 0.005,
      `Expected map center near TPG_F001 (2.91955, 101.4567), got (${afterSelect.center.lat}, ${afterSelect.center.lng})`
    );

    assert.strictEqual(
      consoleErrors.length,
      0,
      `Expected 0 console errors, got:\n${consoleErrors.join('\n')}`
    );
    assert.strictEqual(
      pageExceptions.length,
      0,
      `Expected 0 uncaught exceptions, got:\n${pageExceptions.join('\n')}`
    );

    console.log('✅ All Asset Maps Browser Verifications PASSED (W1, W2, W3)!');
  } finally {
    if (ws) ws.close();
    chrome.kill();
    srv.kill();
  }
}

run().catch((err) => {
  console.error('❌ Browser verification failed:', err);
  process.exit(1);
});
