/**
 * Asset Maps V2 — Comprehensive Screenshot Capture & Computed Style / Layout Audit.
 * Captures dark & light screenshots across 1920x1080, 1440x900, 1180x820, and 820x1180
 * covering every state required in Section 11, and outputs quantitative layout/style metrics.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR =
  '/Users/uxazrul/.gemini/antigravity/brain/8147fae6-d6b2-4566-81fa-29ce71037743/screenshots/asset_maps_v2';
const PORT = 4185;
const DEBUG_PORT = 9238;
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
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
  const consoleErrors = [];
  const auditMetrics = {};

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
    if (!target) throw new Error('Chrome CDP target not available');

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => {
      ws.onopen = r;
    });

    let msgId = 1;
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolve) => {
        const cid = msgId++;
        const h = (ev) => {
          const data = JSON.parse(ev.data);
          if (data.id === cid) {
            ws.removeEventListener('message', h);
            resolve(data.result);
          }
        };
        ws.addEventListener('message', h);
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

    const setViewport = async (width, height, mobile = false) => {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile,
      });
    };

    const setTheme = async (theme) => {
      await evalJs(`(() => {
        localStorage.setItem('ds_theme', '${theme}');
        const r = document.documentElement;
        r.classList.remove('theme_light', 'theme_dark', 'dark');
        r.classList.add('theme_${theme}');
        if ('${theme}' === 'dark') r.classList.add('dark');
        r.setAttribute('data-theme', '${theme}');
      })()`);
    };

    const snap = async (filename) => {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const filePath = path.join(OUT_DIR, filename);
      fs.writeFileSync(filePath, Buffer.from(shot.data, 'base64'));
      console.log('Saved:', filename);
    };

    await send('Page.enable');
    await send('Runtime.enable');

    // --- 1. 1440x900 Dark Default + Computed Style Audit ---
    await setViewport(1440, 900);
    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps` });
    await sleep(3800);
    await setTheme('dark');
    await sleep(400);
    await snap('1440_dark_default.png');

    auditMetrics.default1440 = await evalJs(`(() => {
      const map = document.querySelector('[data-testid="asset-map-canvas"] > div')?.__falconMap;
      const layers = ['asset-clusters-symbol', 'asset-unclustered-icons', 'asset-devices-icons']
        .filter((id) => Boolean(map?.getLayer(id)));
      const rendered = layers.length ? map.queryRenderedFeatures(undefined, { layers }) : [];
      const panel = document.querySelector('aside[aria-label="Features"]');
      const ctrl = document.querySelector('[data-testid="asset-map-controls-stack"]');
      const attrib = document.querySelector('.maplibregl-ctrl-attrib');
      const mapRect = document.querySelector('[data-testid="asset-map-canvas"]')?.getBoundingClientRect();
      const panelRect = panel?.getBoundingClientRect();
      const ctrlRect = ctrl?.getBoundingClientRect();
      const attribRect = attrib?.getBoundingClientRect();
      const headerBtn = document.querySelector('[data-testid="asset-map-features-panel"] [role="listbox"] button');
      const rowBtn = document.querySelector('[data-testid="asset-map-features-panel"] [role="option"] button');
      const badBlurs = Array.from(document.querySelectorAll('[data-testid="asset-maps-page"] *'))
        .filter((el) => {
          const bf = getComputedStyle(el).backdropFilter;
          return bf && bf !== 'none';
        }).length;
      return {
        renderedCount: rendered.length,
        mapWidth: mapRect ? Math.round(mapRect.width) : 0,
        panelWidth: panelRect ? Math.round(panelRect.width) : 0,
        groupHeaderHeight: headerBtn ? Math.round(headerBtn.getBoundingClientRect().height) : 0,
        rowHeight: rowBtn ? Math.round(rowBtn.getBoundingClientRect().height) : 0,
        controlsOverlapAttrib: Boolean(
          ctrlRect && attribRect && !(ctrlRect.bottom <= attribRect.top || ctrlRect.right <= attribRect.left)
        ),
        backdropBlurCount: badBlurs,
        tileAlertVisible: Boolean(document.querySelector('[data-testid="tile-failure-alert"]')),
      };
    })()`);

    // --- 2. 1440x900 Dark Popovers: Layers, Legend, About ---
    await evalJs(`document.querySelector('button[aria-label="Layers"]')?.click()`);
    await sleep(350);
    await snap('1440_dark_layers.png');

    await evalJs(`document.querySelector('button[aria-label="Legend"]')?.click()`);
    await sleep(350);
    await snap('1440_dark_legend.png');

    await evalJs(`document.querySelector('button[aria-label="About this map"]')?.click()`);
    await sleep(350);
    await snap('1440_dark_about.png');
    await evalJs(`document.querySelector('button[aria-label="About this map"]')?.click()`);
    await sleep(250);

    // --- 3. 1440x900 Dark Selected TPG_F001 (Auto-collapsed Features + Compact Inspector) ---
    await evalJs(`(() => {
      const btn = Array.from(document.querySelectorAll('[data-testid="asset-map-features-panel"] button'))
        .find((b) => b.textContent?.includes('TPG_F001'));
      if (btn) btn.click();
    })()`);
    await sleep(1400);
    await snap('1440_dark_selected_tpg_f001.png');

    auditMetrics.selected1440 = await evalJs(`(() => {
      const map = document.querySelector('[data-testid="asset-map-canvas"] > div')?.__falconMap;
      const layers = ['asset-clusters-symbol', 'asset-unclustered-icons', 'asset-devices-icons']
        .filter((id) => Boolean(map?.getLayer(id)));
      const rendered = layers.length ? map.queryRenderedFeatures(undefined, { layers }) : [];
      const insp = document.querySelector('[data-testid="asset-map-inspector"]')?.getBoundingClientRect();
      const mapRect = document.querySelector('[data-testid="asset-map-canvas"]')?.getBoundingClientRect();
      const featuresOpen = Boolean(document.querySelector('aside[aria-label="Features"]'));
      return {
        renderedCount: rendered.length,
        inspectorWidth: insp ? Math.round(insp.width) : 0,
        inspectorHeight: insp ? Math.round(insp.height) : 0,
        featuresAutoCollapsed: !featuresOpen,
        freeWidthPct: mapRect && insp ? Number((((mapRect.width - insp.width - 32) / mapRect.width) * 100).toFixed(1)) : 0,
      };
    })()`);

    // --- 4. 1440x900 Dark Both Overlays Manually Open ---
    await evalJs(`document.querySelector('[data-testid="expand-features-panel-btn"]')?.click()`);
    await sleep(450);
    await snap('1440_dark_both_overlays.png');

    // --- 5. 1440x900 Light Default & Selected ---
    await setTheme('light');
    await sleep(600);
    await snap('1440_light_selected.png');
    await evalJs(`document.querySelector('button[aria-label="Close inspector"]')?.click()`);
    await sleep(400);
    await snap('1440_light_default.png');
    await setTheme('dark');
    await sleep(300);

    // --- 6. 1920x1080 Dark (Both Overlays Open Simultaneously) ---
    await setViewport(1920, 1080);
    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps?feature=TPG_F001` });
    await sleep(3200);
    await setTheme('dark');
    await sleep(400);
    await snap('1920_dark_selected.png');

    auditMetrics.selected1920 = await evalJs(`(() => {
      const mapRect = document.querySelector('[data-testid="asset-map-canvas"]')?.getBoundingClientRect();
      const feat = document.querySelector('aside[aria-label="Features"]')?.getBoundingClientRect();
      const insp = document.querySelector('[data-testid="asset-map-inspector"]')?.getBoundingClientRect();
      const covered = (feat ? feat.width + 16 : 0) + (insp ? insp.width + 16 : 0) + 16;
      return {
        bothOpen: Boolean(feat && insp),
        freeWidthPct: mapRect ? Number((((mapRect.width - covered) / mapRect.width) * 100).toFixed(1)) : 0,
      };
    })()`);

    // --- 7. 1440x900 Cable (FD6), Device (DEV-001), Events Layer (EVT-0394), Clusters (Preview 321) ---
    await setViewport(1440, 900);
    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps?site=All%20sites&feature=FD6` });
    await sleep(3200);
    await setTheme('dark');
    await sleep(300);
    await snap('1440_dark_cable_fd6.png');

    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps?feature=DEV-001` });
    await sleep(2800);
    await setTheme('dark');
    await sleep(300);
    await snap('1440_dark_device_dev001.png');

    await send('Page.navigate', {
      url: `http://localhost:${PORT}/assets/maps?layers=passiveProtection,devices,events,RT,FDC,ROL&feature=EVT-0394`,
    });
    await sleep(2800);
    await setTheme('dark');
    await sleep(300);
    await snap('1440_dark_events_layer.png');

    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps?preview=1&site=All%20sites` });
    await sleep(3500);
    await setTheme('dark');
    await sleep(400);
    await snap('1440_dark_cluster_preview_321.png');

    // --- 8. States: Loading, Empty, Error ---
    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps?state=loading` });
    await sleep(2000);
    await setTheme('dark');
    await sleep(250);
    await snap('1440_dark_loading.png');

    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps?state=empty` });
    await sleep(2000);
    await setTheme('dark');
    await sleep(250);
    await snap('1440_dark_empty.png');

    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps?state=error` });
    await sleep(1600);
    await setTheme('dark');
    await sleep(250);
    await snap('1440_dark_error.png');

    // --- 9. Responsive Tablet Landscape (1180x820) & Portrait (820x1180) ---
    await setViewport(1180, 820, false);
    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps` });
    await sleep(2800);
    await setTheme('dark');
    await sleep(300);
    await snap('1180_dark_tablet_landscape.png');

    await setViewport(820, 1180, true);
    await send('Page.navigate', { url: `http://localhost:${PORT}/assets/maps` });
    await sleep(2800);
    await setTheme('dark');
    await sleep(300);
    await snap('820_dark_tablet_portrait.png');

    auditMetrics.consoleErrors = consoleErrors;
    fs.writeFileSync(path.join(OUT_DIR, 'audit_metrics.json'), JSON.stringify(auditMetrics, null, 2));
    console.log('=== AUDIT METRICS ===\n', JSON.stringify(auditMetrics, null, 2));
  } finally {
    if (ws) ws.close();
    chrome.kill();
    srv.kill();
  }
}

main().catch((err) => {
  console.error('❌ Audit script failed:', err);
  process.exit(1);
});
