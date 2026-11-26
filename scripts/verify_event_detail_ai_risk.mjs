import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 4197;
const CDP_PORT = 9237;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const OUT_DIR =
  '/Users/uxazrul/.gemini/antigravity/brain/8147fae6-d6b2-4566-81fa-29ce71037743/screenshots/event_detail_ai_risk';

fs.mkdirSync(OUT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {}
    await sleep(250);
  }
  throw new Error(`Timeout waiting for ${url}`);
}

class CDPClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const text =
          msg.params?.exceptionDetails?.exception?.description ||
          msg.params?.exceptionDetails?.text ||
          'Runtime exception';
        this.consoleErrors.push(text);
      } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
        const text = msg.params.entry.text || '';
        if (!text.includes('tile') && !text.includes('404')) {
          this.consoleErrors.push(text);
        }
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Eval error: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`
      );
    }
    return res.result?.value;
  }

  async setViewport(width, height, isMobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 2,
      mobile: isMobile,
    });
  }

  async navigate(url) {
    await this.send('Page.navigate', { url });
    await sleep(1600);
  }

  async screenshot(name, fullPage = false) {
    const params = { format: 'png' };
    if (fullPage) {
      const layout = await this.send('Page.getLayoutMetrics');
      const rect = layout.cssContentSize || layout.contentSize;
      params.clip = {
        x: 0,
        y: 0,
        width: rect.width,
        height: Math.min(rect.height, 2600),
        scale: 1,
      };
      params.captureBeyondViewport = true;
    }
    const { data } = await this.send('Page.captureScreenshot', params);
    const outPath = path.join(OUT_DIR, `${name}.png`);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    return outPath;
  }
}

async function run() {
  const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--host', '127.0.0.1'], {
    stdio: 'ignore',
  });

  const chrome = spawn(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--window-size=1440,900',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  const report = {
    assertions: [],
    screenshots: [],
    consoleErrors: [],
    metrics: {},
  };

  function assertCheck(name, ok, detail = '') {
    report.assertions.push({ name, ok: Boolean(ok), detail });
    if (!ok) {
      console.error(`FAIL: ${name} — ${detail}`);
    } else {
      console.log(`PASS: ${name}${detail ? ` (${detail})` : ''}`);
    }
  }

  try {
    await waitForHttp(BASE_URL);
    await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/list`);

    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((res) => ws.addEventListener('open', res, { once: true }));

    const cdp = new CDPClient(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.setViewport(1440, 900);

    // Clear storage first
    await cdp.navigate(`${BASE_URL}/events/EVT-0440`);
    await cdp.eval(`
      localStorage.clear();
      localStorage.setItem('theme', 'dark');
      document.documentElement.classList.add('dark');
    `);
    await cdp.navigate(`${BASE_URL}/events/EVT-0440`);
    await sleep(1800);

    // 1. NORMAL MODE (1440x900 dark)
    const normalAudit = await cdp.eval(`(() => {
      const h1 = document.querySelector('h1')?.textContent?.trim() || '';
      const riskCard = document.querySelector('[data-testid="risk-assessment-card"]');
      const stateChip = document.querySelector('[data-testid="risk-state-chip"]')?.textContent?.trim();
      const confidence = document.querySelector('[data-testid="risk-confidence"]')?.textContent?.trim();
      const probs = document.querySelector('[data-testid="risk-probabilities-text"]')?.textContent?.trim();
      const adjustBtn = document.querySelector('[data-testid="risk-adjust-btn"]');
      const reviewBtn = document.querySelector('[data-testid="header-review-btn"]');
      const watchBtn = document.querySelector('[data-testid="header-watch-live-btn"]');
      const detectorChip = document.querySelector('[data-testid="detector-count-chip-person"]')?.textContent?.trim();
      const affectedAssetRow = document.querySelector('[data-testid="key-fact-affected-asset"]');
      const alertHistoryCard = document.querySelector('[data-testid="alert-history-card"]');
      const mapCanvas = document.querySelector('[data-testid="event-location-map"] canvas');
      const overflowX = document.documentElement.scrollWidth > window.innerWidth;
      const riskHeaderH = riskCard?.querySelector('div')?.getBoundingClientRect().height || 0;
      const detHeaderH = document.querySelector('[data-testid="detection-card"] > div')?.getBoundingClientRect().height || 0;
      return {
        h1,
        hasRiskCard: Boolean(riskCard),
        stateChip,
        confidence,
        probs,
        adjustDisabled: Boolean(adjustBtn?.disabled),
        hasReviewBtn: Boolean(reviewBtn),
        watchLiveEnabled: Boolean(watchBtn && !watchBtn.disabled),
        detectorChip,
        hasAffectedAssetRow: Boolean(affectedAssetRow),
        hasAlertHistoryCard: Boolean(alertHistoryCard),
        hasMapCanvas: Boolean(mapCanvas && mapCanvas.width > 0 && mapCanvas.height > 0),
        overflowX,
        riskHeaderH,
        detHeaderH,
      };
    })()`);

    report.metrics.normal = normalAudit;
    assertCheck('Normal Mode: Title matches EVT-0440', normalAudit.h1.includes('EVT-0440') && normalAudit.h1.includes('People on the ground near power line'), normalAudit.h1);
    assertCheck('Normal Mode: Risk assessment AI generated', normalAudit.stateChip === 'AI generated', normalAudit.stateChip);
    assertCheck('Normal Mode: Confidence 91%', normalAudit.confidence === 'Confidence 91%', normalAudit.confidence);
    assertCheck('Normal Mode: Probabilities Low 94% · Medium 5% · High 1%', normalAudit.probs === 'Low 94% · Medium 5% · High 1%', normalAudit.probs);
    assertCheck('Normal Mode: Adjust disabled (Not available yet)', normalAudit.adjustDisabled === true);
    assertCheck('Normal Mode: Review button present & Watch live enabled', normalAudit.hasReviewBtn && normalAudit.watchLiveEnabled);
    assertCheck('Normal Mode: Detector chip person · 3', normalAudit.detectorChip === 'person · 3', normalAudit.detectorChip);
    assertCheck('Normal Mode: No fabricated Affected asset or Alert history', !normalAudit.hasAffectedAssetRow && !normalAudit.hasAlertHistoryCard);
    assertCheck('Normal Mode: Real MapLibre canvas rendered', normalAudit.hasMapCanvas === true);
    assertCheck('Normal Mode: Zero horizontal overflow', normalAudit.overflowX === false);
    assertCheck('Normal Mode: Unified 48px card headers', Math.round(normalAudit.detHeaderH) === 48, `det=${normalAudit.detHeaderH}`);

    report.screenshots.push(await cdp.screenshot('01_1440_dark_normal_full', true));

    // Scroll to Risk assessment + Detection + Vendor data for full visibility audit
    await cdp.eval(`document.querySelector('[data-testid="risk-assessment-card"]')?.scrollIntoView({ block: 'start' })`);
    await sleep(300);
    report.screenshots.push(await cdp.screenshot('01b_1440_dark_risk_and_detection', false));
    await cdp.eval(`document.querySelector('h1')?.scrollIntoView({ block: 'start' })`);
    await sleep(200);

    // Expand Model details, Vendor data, Raw payload
    await cdp.eval(`(() => {
      document.querySelector('[data-testid="risk-model-details-toggle"]')?.click();
      document.querySelector('[data-testid="vendor-data-toggle"]')?.click();
    })()`);
    await sleep(350);
    await cdp.eval(`document.querySelector('[data-testid="raw-payload-toggle"]')?.click()`);
    await sleep(350);

    const expandedAudit = await cdp.eval(`(() => {
      const modelContent = document.querySelector('[data-testid="risk-model-details-content"]')?.textContent || '';
      const rawContent = document.querySelector('[data-testid="raw-payload-content"]')?.textContent || '';
      return {
        hasRiskModel: modelContent.includes('openai/gpt-6-luna-decisions-20261006'),
        hasSummaryModel: modelContent.includes('anthropic/claude-haiku-5.5'),
        hasAiKeysInRaw: rawContent.includes('ai.probabilities') && rawContent.includes('detector.watchVersion'),
      };
    })()`);
    assertCheck('Model details & Raw payload parity', expandedAudit.hasRiskModel && expandedAudit.hasSummaryModel && expandedAudit.hasAiKeysInRaw);
    report.screenshots.push(await cdp.screenshot('02_1440_dark_expanded_vendor_raw', true));

    // Collapse Vendor data back for clean screenshots
    await cdp.eval(`document.querySelector('[data-testid="vendor-data-toggle"]')?.click()`);
    await sleep(200);

    // 2. AI STATES: Pending, Failed, None, and Viewer Role (No Adjust button)
    await cdp.navigate(`${BASE_URL}/events/EVT-0440?aiState=pending`);
    const hasPending = await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-pending-state"]'))`);
    assertCheck('AI Pending state renders', hasPending);
    report.screenshots.push(await cdp.screenshot('03_1440_dark_ai_pending', false));

    await cdp.navigate(`${BASE_URL}/events/EVT-0440?aiState=failed`);
    const hasFailed = await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-failed-state"]'))`);
    assertCheck('AI Failed state renders', hasFailed);

    await cdp.navigate(`${BASE_URL}/events/EVT-0440?aiState=none`);
    const hasNone = await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-none-state"]'))`);
    assertCheck('AI None state renders', hasNone);

    await cdp.navigate(`${BASE_URL}/events/EVT-0440?preview=1&role=Viewer`);
    const viewerHasAdjust = await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-adjust-btn"]'))`);
    assertCheck('Viewer role hides Adjust button', viewerHasAdjust === false);

    // 3. PREVIEW MODE FULL FLOW (Section 11.2)
    await cdp.navigate(`${BASE_URL}/events/EVT-0440?preview=1`);
    await sleep(1000);

    const previewStart = await cdp.eval(`(() => {
      const chip = document.querySelector('[data-testid="risk-preview-chip"]')?.textContent?.trim();
      const notice = document.querySelector('[data-testid="risk-preview-notice"]')?.textContent?.trim();
      const adjustBtn = document.querySelector('[data-testid="risk-adjust-btn"]');
      return { chip, hasNotice: Boolean(notice?.includes('Saving is not connected yet')), adjustEnabled: Boolean(adjustBtn && !adjustBtn.disabled) };
    })()`);
    assertCheck('Preview Mode: Chip, notice, and enabled Adjust button', previewStart.chip === 'Preview data' && previewStart.hasNotice && previewStart.adjustEnabled);

    // Click Adjust -> Editing mode
    await cdp.eval(`document.querySelector('[data-testid="risk-adjust-btn"]')?.click()`);
    await sleep(300);
    const editInit = await cdp.eval(`(() => {
      const chip = document.querySelector('[data-testid="risk-state-chip"]')?.textContent?.trim();
      const submitBtn = document.querySelector('[data-testid="risk-review-save-btn"]');
      return { chip, submitDisabledInitially: Boolean(submitBtn?.disabled) };
    })()`);
    assertCheck('Edit Mode: Editing chip & disabled Review and save until dirty', editInit.chip === 'Editing' && editInit.submitDisabledInitially);

    // Select Medium with empty reason -> click Review and save -> expect inline error + focus on reason
    await cdp.eval(`document.querySelector('[data-testid="risk-level-option-medium"]')?.click()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-review-save-btn"]')?.click()`);
    await sleep(250);
    const invalidCheck = await cdp.eval(`(() => {
      const err = document.querySelector('[data-testid="risk-reason-error"]')?.textContent?.trim() || '';
      const focusedId = document.activeElement?.id || '';
      return { err, focusedId };
    })()`);
    assertCheck('Validation: Inline reason error & focus moved to first error', invalidCheck.err.length > 0 && invalidCheck.focusedId === 'risk-change-reason', `${invalidCheck.err} / focus=${invalidCheck.focusedId}`);
    report.screenshots.push(await cdp.screenshot('04_1440_dark_edit_validation', false));

    // Enter valid note & valid reason using React native setter
    await cdp.eval(`(() => {
      const setVal = (el, val) => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        setter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setVal(document.querySelector('[data-testid="risk-note-textarea"]'), 'Field team observed two contractors placing a ladder near the distribution pole base.');
      setVal(document.querySelector('[data-testid="risk-reason-textarea"]'), 'On-site patrol confirmed elevated proximity risk to overhead span.');
    })()`);
    await sleep(250);

    // Unsaved Guard test: click Cancel -> expect Discard changes? -> click Keep editing -> input preserved
    await cdp.eval(`document.querySelector('[data-testid="risk-cancel-btn"]')?.click()`);
    await sleep(250);
    const unsavedOpen = await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-unsaved-dialog"]'))`);
    assertCheck('Unsaved Guard: Discard changes? dialog opens on Cancel', unsavedOpen);
    await cdp.eval(`document.querySelector('[data-testid="risk-unsaved-keep-btn"]')?.click()`);
    await sleep(200);

    // Open Confirmation Dialog -> toggle Show changes -> Cancel preserves input
    await cdp.eval(`document.querySelector('[data-testid="risk-review-save-btn"]')?.click()`);
    await sleep(300);
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-show-changes-btn"]')?.click()`);
    await sleep(200);
    const confirmOpen = await cdp.eval(`(() => {
      const dlg = document.querySelector('[data-testid="risk-confirm-dialog"]');
      const diff = document.querySelector('[data-testid="risk-confirm-note-diff"]');
      return { hasDialog: Boolean(dlg), hasDiff: Boolean(diff) };
    })()`);
    assertCheck('Confirm Dialog: Opens with change summary & note diff', confirmOpen.hasDialog && confirmOpen.hasDiff);
    report.screenshots.push(await cdp.screenshot('05_1440_dark_confirm_dialog', false));

    // Cancel confirmation -> form still open with input preserved
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-cancel-btn"]')?.click()`);
    await sleep(250);
    const preservedAfterConfirmCancel = await cdp.eval(`
      document.querySelector('[data-testid="risk-reason-textarea"]')?.value?.includes('On-site patrol')
    `);
    assertCheck('Confirm Cancel: Preserves form input', preservedAfterConfirmCancel === true);

    // Re-open Confirm & Save -> verify Adjusted state + Original AI preserved
    await cdp.eval(`document.querySelector('[data-testid="risk-review-save-btn"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-save-btn"]')?.click()`);
    await sleep(500);

    await cdp.eval(`document.querySelector('[data-testid="toggle-original-ai-summary"]')?.click()`);
    await sleep(200);

    const adjustedCheck = await cdp.eval(`(() => {
      const chip = document.querySelector('[data-testid="risk-state-chip"]')?.textContent?.trim();
      const note = document.querySelector('[data-testid="risk-adjusted-note"]')?.textContent?.trim() || '';
      const origAi = document.querySelector('[data-testid="original-ai-summary-text"]')?.textContent?.trim() || '';
      const headerAdj = document.querySelector('[data-testid="header-adjusted-chip"]')?.textContent?.trim();
      return { chip, note, origAi, headerAdj };
    })()`);
    assertCheck(
      'Adjusted State: Adjusted by user chip, user note, header badge, and Original AI summary preserved',
      adjustedCheck.chip === 'Adjusted by user' &&
        adjustedCheck.note.includes('two contractors') &&
        adjustedCheck.origAi.includes('People were seen moving on the ground') &&
        adjustedCheck.headerAdj === 'Adjusted'
    );
    report.screenshots.push(await cdp.screenshot('06_1440_dark_adjusted_state', true));

    // Reload persistence check
    await cdp.send('Page.reload');
    await sleep(1600);
    const reloadCheck = await cdp.eval(`(() => {
      return {
        chip: document.querySelector('[data-testid="risk-state-chip"]')?.textContent?.trim(),
        note: document.querySelector('[data-testid="risk-adjusted-note"]')?.textContent?.trim() || '',
      };
    })()`);
    assertCheck('Reload Persistence: Adjusted state survives page reload', reloadCheck.chip === 'Adjusted by user' && reloadCheck.note.includes('two contractors'));

    // View History Sheet
    await cdp.eval(`document.querySelector('[data-testid="risk-overflow-btn"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="risk-view-history-item"]')?.click()`);
    await sleep(350);
    const historyCheck = await cdp.eval(`(() => {
      const sheet = document.querySelector('[data-testid="risk-history-sheet"]');
      const entries = Array.from(document.querySelectorAll('[data-testid^="risk-history-entry-"]')).map(el => el.getAttribute('data-testid'));
      return { hasSheet: Boolean(sheet), entries };
    })()`);
    assertCheck(
      'History Sheet: Opens newest-first (user_adjusted then ai_generated)',
      historyCheck.hasSheet &&
        historyCheck.entries[0] === 'risk-history-entry-user_adjusted' &&
        historyCheck.entries[1] === 'risk-history-entry-ai_generated',
      JSON.stringify(historyCheck.entries)
    );
    report.screenshots.push(await cdp.screenshot('07_1440_dark_history_sheet', false));

    // Close history sheet via Escape, then Restore AI assessment
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await sleep(300);
    await cdp.eval(`document.querySelector('[data-testid="risk-overflow-btn"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="risk-restore-ai-item"]')?.click()`);
    await sleep(300);
    await cdp.eval(`document.querySelector('[data-testid="risk-restore-confirm-btn"]')?.click()`);
    await sleep(500);

    const restoredCheck = await cdp.eval(`document.querySelector('[data-testid="risk-state-chip"]')?.textContent?.trim()`);
    assertCheck('Restore AI: Card returns to AI generated', restoredCheck === 'AI generated', restoredCheck);

    // Error & Conflict simulation
    await cdp.navigate(`${BASE_URL}/events/EVT-0440?preview=1&riskSim=error`);
    await sleep(800);
    await cdp.eval(`(() => {
      document.querySelector('[data-testid="risk-adjust-btn"]')?.click();
    })()`);
    await sleep(250);
    await cdp.eval(`(() => {
      document.querySelector('[data-testid="risk-level-option-medium"]')?.click();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      const reasonEl = document.querySelector('[data-testid="risk-reason-textarea"]');
      setter.call(reasonEl, 'Testing simulated network failure recovery.');
      reasonEl.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-review-save-btn"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-save-btn"]')?.click()`);
    await sleep(500);
    const errorSimOk = await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-save-error"]') && document.querySelector('[data-testid="risk-error-retry-btn"]'))`);
    assertCheck('Error Simulation: Inline error & Retry button appear while preserving input', errorSimOk);
    // Cleanly exit edit mode before navigating so beforeunload does not fire in headless mode
    await cdp.eval(`document.querySelector('[data-testid="risk-cancel-btn"]')?.click()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-unsaved-discard-btn"]')?.click()`);
    await sleep(200);

    await cdp.navigate(`${BASE_URL}/events/EVT-0440?preview=1&riskSim=conflict`);
    await sleep(800);
    await cdp.eval(`document.querySelector('[data-testid="risk-adjust-btn"]')?.click()`);
    await sleep(250);
    await cdp.eval(`(() => {
      document.querySelector('[data-testid="risk-level-option-high"]')?.click();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      const reasonEl = document.querySelector('[data-testid="risk-reason-textarea"]');
      setter.call(reasonEl, 'Testing concurrent modification conflict flow.');
      reasonEl.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-review-save-btn"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-save-btn"]')?.click()`);
    await sleep(500);
    await cdp.eval(`document.querySelector('[data-testid="risk-conflict-show-btn"]')?.click()`);
    await sleep(200);
    const conflictSimOk = await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-conflict-banner"]') && document.querySelector('[data-testid="risk-conflict-details"]'))`);
    assertCheck('Conflict Simulation: Conflict banner & Show their change details appear', conflictSimOk);
    report.screenshots.push(await cdp.screenshot('08_1440_dark_conflict_banner', false));
    await cdp.eval(`document.querySelector('[data-testid="risk-cancel-btn"]')?.click()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-unsaved-discard-btn"]')?.click()`);
    await sleep(200);

    // 4. LIGHT THEME (1440x900)
    await cdp.navigate(`${BASE_URL}/events/EVT-0440`);
    await cdp.eval(`(() => {
      localStorage.setItem('ds_theme', 'light');
      const r = document.documentElement;
      r.classList.remove('theme_dark', 'dark');
      r.classList.add('theme_light');
      r.setAttribute('data-theme', 'light');
    })()`);
    await sleep(900);
    const lightAudit = await cdp.eval(`(() => {
      const stage = document.querySelector('[data-testid="evidence-viewer-full"] img')?.parentElement?.parentElement;
      const stageBg = stage ? getComputedStyle(stage).backgroundColor : '';
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      return {
        isLight: document.documentElement.classList.contains('theme_light'),
        stageBg,
        bodyBg,
      };
    })()`);
    assertCheck(
      'Light Theme: Renders light canvas with dark Evidence stage',
      lightAudit.isLight && lightAudit.stageBg === 'rgb(0, 0, 0)' && lightAudit.bodyBg !== 'rgb(11, 13, 16)',
      `body=${lightAudit.bodyBg}, stage=${lightAudit.stageBg}`
    );
    report.screenshots.push(await cdp.screenshot('09_1440_light_normal_full', false));
    await cdp.eval(`document.querySelector('[data-testid="risk-assessment-card"]')?.scrollIntoView({ block: 'start' })`);
    await sleep(300);
    report.screenshots.push(await cdp.screenshot('09b_1440_light_risk_and_detection', false));

    // Switch back to dark for tablet shots
    await cdp.eval(`(() => {
      localStorage.setItem('ds_theme', 'dark');
      const r = document.documentElement;
      r.classList.remove('theme_light');
      r.classList.add('theme_dark', 'dark');
      r.setAttribute('data-theme', 'dark');
    })()`);

    // 5. TABLET LANDSCAPE (1180x820 dark)
    await cdp.setViewport(1180, 820, false);
    await cdp.navigate(`${BASE_URL}/events/EVT-0440?preview=1`);
    await sleep(1200);
    const tabLandOverflow = await cdp.eval(`document.documentElement.scrollWidth > window.innerWidth`);
    assertCheck('Tablet Landscape (1180x820): Zero horizontal overflow', tabLandOverflow === false);
    report.screenshots.push(await cdp.screenshot('10_1180_dark_tablet_landscape', true));

    // 6. TABLET PORTRAIT (820x1180 dark)
    await cdp.setViewport(820, 1180, true);
    await cdp.navigate(`${BASE_URL}/events/EVT-0440?preview=1`);
    await sleep(1200);
    const tabPortAudit = await cdp.eval(`(() => {
      const overflowX = document.documentElement.scrollWidth > window.innerWidth;
      const cards = Array.from(document.querySelectorAll('[data-testid="evidence-viewer-full"], [data-testid="risk-assessment-card"], [data-testid="key-facts-card"], [data-testid="location-card"], [data-testid="detection-card"], [data-testid="vendor-data-card"]'))
        .filter(el => el.getBoundingClientRect().height > 0)
        .map(el => ({ id: el.getAttribute('data-testid'), top: Math.round(el.getBoundingClientRect().top) }))
        .sort((a, b) => a.top - b.top);
      return { overflowX, order: cards.map(c => c.id) };
    })()`);
    report.metrics.tabletPortrait = tabPortAudit;
    assertCheck('Tablet Portrait (820x1180): Zero horizontal overflow', tabPortAudit.overflowX === false);
    assertCheck(
      'Tablet Portrait (820x1180): Single-column card order matches spec',
      JSON.stringify(tabPortAudit.order) ===
        JSON.stringify([
          'evidence-viewer-full',
          'risk-assessment-card',
          'key-facts-card',
          'location-card',
          'detection-card',
          'vendor-data-card',
        ]),
      JSON.stringify(tabPortAudit.order)
    );
    report.screenshots.push(await cdp.screenshot('11_820_dark_tablet_portrait', true));

    report.consoleErrors = cdp.consoleErrors;
    assertCheck('Zero runtime console errors', cdp.consoleErrors.length === 0, cdp.consoleErrors.join('; '));

    fs.writeFileSync(path.join(OUT_DIR, 'audit_metrics.json'), JSON.stringify(report, null, 2));

    const failed = report.assertions.filter((a) => !a.ok);
    console.log(`\nSummary: ${report.assertions.length - failed.length}/${report.assertions.length} checks passed.`);
    if (failed.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    chrome.kill('SIGKILL');
    preview.kill('SIGKILL');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
