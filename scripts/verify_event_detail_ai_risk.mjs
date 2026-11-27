import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DEV_PORT = 4198;
const PROD_PORT = 4199;
const CDP_PORT = 9238;
const DEV_URL = `http://127.0.0.1:${DEV_PORT}`;
const PROD_URL = `http://127.0.0.1:${PROD_PORT}`;
const OUT_DIR =
  '/Users/uxazrul/.gemini/antigravity/brain/8147fae6-d6b2-4566-81fa-29ce71037743/screenshots/event_detail_v2';

fs.mkdirSync(OUT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHttp(url, timeoutMs = 20000) {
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

  async navigate(url, waitMs = 1500) {
    await this.send('Page.navigate', { url });
    await sleep(waitMs);
  }

  async screenshot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(OUT_DIR, `${name}.png`);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    return outPath;
  }

  async setTheme(mode) {
    await this.eval(`(() => {
      localStorage.setItem('ds_theme', '${mode}');
      const r = document.documentElement;
      r.classList.remove('theme_light', 'theme_dark', 'dark');
      if ('${mode}' === 'light') {
        r.classList.add('theme_light');
        r.setAttribute('data-theme', 'light');
      } else {
        r.classList.add('theme_dark', 'dark');
        r.setAttribute('data-theme', 'dark');
      }
    })()`);
    await sleep(300);
  }
}

async function run() {
  const devServer = spawn('npx', ['vite', '--port', String(DEV_PORT), '--host', '127.0.0.1'], {
    stdio: 'ignore',
  });
  const prodServer = spawn(
    'npx',
    ['vite', 'preview', '--port', String(PROD_PORT), '--host', '127.0.0.1'],
    { stdio: 'ignore' }
  );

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

  const report = { assertions: [], screenshots: [], consoleErrors: [], metrics: {} };

  function assertCheck(name, ok, detail = '') {
    report.assertions.push({ name, ok: Boolean(ok), detail });
    if (!ok) console.error(`FAIL: ${name} — ${detail}`);
    else console.log(`PASS: ${name}${detail ? ` (${detail})` : ''}`);
  }

  try {
    await waitForHttp(DEV_URL);
    await waitForHttp(PROD_URL);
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

    // =========================================================================
    // PART A: PRODUCTION BUILD EXCLUSION + DEFAULT ACTIVE ADJUST FLOW (vite preview -> dist/)
    // =========================================================================
    await cdp.navigate(`${PROD_URL}/events/EVT-0440?preview=1`, 1800);
    await cdp.eval(`sessionStorage.clear(); localStorage.clear();`);
    await cdp.setTheme('dark');
    await cdp.navigate(`${PROD_URL}/events/EVT-0440?preview=1`, 1800);
    const prodAudit = await cdp.eval(`(() => {
      const labBtn = document.querySelector('[data-testid="event-risk-preview-lab-trigger"]');
      const previewChip = document.querySelector('[data-testid="risk-preview-chip"]');
      const adjustBtn = document.querySelector('[data-testid="risk-adjust-btn"]');
      const historyBtn = document.querySelector('[data-testid="risk-history-btn"]');
      return {
        hasLabBtn: Boolean(labBtn),
        hasPreviewChip: Boolean(previewChip),
        adjustEnabled: Boolean(adjustBtn && !adjustBtn.disabled),
        historyBtnText: historyBtn?.textContent?.trim() || '',
      };
    })()`);
    report.metrics.prodExclusion = prodAudit;
    assertCheck(
      'Prod Build: Preview Lab & preview chip strictly absent even with ?preview=1',
      !prodAudit.hasLabBtn && !prodAudit.hasPreviewChip
    );
    assertCheck(
      'Prod Build: Adjust button is ACTIVE by default alongside History (1)',
      prodAudit.adjustEnabled && prodAudit.historyBtnText === 'History (1)',
      prodAudit.historyBtnText
    );

    // Direct default-mode Adjust flow in prod build (Quick reason chip -> Confirm -> History (2) with 2 logs)
    await cdp.eval(`document.querySelector('[data-testid="risk-adjust-btn"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="risk-level-option-high"]')?.click()`);
    await sleep(150);
    await cdp.eval(`document.querySelector('[data-testid="risk-reason-preset-verified_on_site"]')?.click()`);
    await sleep(150);
    await cdp.eval(`document.querySelector('[data-testid="risk-review-save-btn"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-save-btn"]')?.click()`);
    await sleep(450);

    const afterDefaultAdjust = await cdp.eval(`(() => {
      const stateChip = document.querySelector('[data-testid="risk-state-chip"]')?.textContent?.trim() || '';
      const historyBtnText = document.querySelector('[data-testid="risk-history-btn"]')?.textContent?.trim() || '';
      return { stateChip, historyBtnText };
    })()`);
    assertCheck(
      'Default Mode Adjust: Saves cleanly with "Adjusted by user" & History (2)',
      afterDefaultAdjust.stateChip === 'Adjusted by user' &&
        afterDefaultAdjust.historyBtnText === 'History (2)',
      `${afterDefaultAdjust.stateChip} / ${afterDefaultAdjust.historyBtnText}`
    );

    await cdp.eval(`document.querySelector('[data-testid="risk-history-btn"]')?.click()`);
    await sleep(350);
    const twoLogsAudit = await cdp.eval(`(() => {
      const sheet = document.querySelector('[data-testid="risk-history-sheet"]');
      const entries = Array.from(sheet?.querySelectorAll('[data-testid^="risk-history-entry-"]') || []);
      const kinds = entries.map((e) => e.getAttribute('data-testid'));
      const currentCount = sheet?.querySelectorAll('[data-testid="risk-history-current-chip"]').length || 0;
      const hasPreviewTag = Boolean(sheet?.textContent?.includes('Preview data'));
      return { kinds, currentCount, hasPreviewTag };
    })()`);
    assertCheck(
      'Default Mode History Sheet: 2 logs (user_adjusted Current + ai_generated) with zero preview tags',
      twoLogsAudit.kinds.length === 2 &&
        twoLogsAudit.kinds[0] === 'risk-history-entry-user_adjusted' &&
        twoLogsAudit.kinds[1] === 'risk-history-entry-ai_generated' &&
        twoLogsAudit.currentCount === 1 &&
        !twoLogsAudit.hasPreviewTag,
      JSON.stringify(twoLogsAudit)
    );
    report.screenshots.push(await cdp.screenshot('00_prod_active_adjust_history_2_logs'));
    await cdp.eval(`localStorage.clear(); sessionStorage.clear();`);

    // Screen 1 & Screen 2 (AC-2 & AC-17): No AI assessment event (/events/EVT-0258) -> Add assessment flow
    await cdp.navigate(`${PROD_URL}/events/EVT-0258`, 1800);
    await cdp.setTheme('dark');
    const noAiAudit = await cdp.eval(`(() => {
      const chip = document.querySelector('[data-testid="risk-state-chip"]')?.textContent?.trim() || '';
      const noneState = document.querySelector('[data-testid="risk-none-state"]')?.textContent || '';
      const hasAddBtn = Boolean(document.querySelector('[data-testid="risk-add-btn"]'));
      const historyText = document.querySelector('[data-testid="risk-history-btn"]')?.textContent?.trim() || '';
      return { chip, noneState, hasAddBtn, historyText };
    })()`);
    assertCheck(
      'Screen 1 / AC-2: Event with no AI shows "No AI assessment", Add assessment, and History (0)',
      noAiAudit.chip === 'No AI assessment' &&
        noAiAudit.noneState.includes('No AI assessment for this event') &&
        noAiAudit.hasAddBtn &&
        noAiAudit.historyText === 'History (0)',
      JSON.stringify(noAiAudit)
    );
    await cdp.eval(`document.querySelector('[data-testid="risk-assessment-card"]')?.scrollIntoView({ block: 'start' })`);
    await sleep(200);
    report.screenshots.push(await cdp.screenshot('17_screen1_no_ai_risk'));

    await cdp.eval(`document.querySelector('[data-testid="risk-add-btn"]')?.click()`);
    await sleep(250);
    const addFormAudit = await cdp.eval(`(() => {
      const hasAiRef = Boolean(document.querySelector('[data-testid="risk-editor-ai-reference"]'));
      const noteVal = document.querySelector('[data-testid="risk-note-textarea"]')?.value ?? 'x';
      const saveDisabled = Boolean(document.querySelector('[data-testid="risk-review-save-btn"]')?.disabled);
      return { hasAiRef, noteVal, saveDisabled };
    })()`);
    assertCheck(
      'Screen 2 / FR-6: Add form has no AI panel, empty note, and Review & save disabled initially',
      !addFormAudit.hasAiRef && addFormAudit.noteVal === '' && addFormAudit.saveDisabled,
      JSON.stringify(addFormAudit)
    );
    report.screenshots.push(await cdp.screenshot('18_screen2_no_ai_add_form'));

    await cdp.eval(`document.querySelector('[data-testid="risk-level-option-high"]')?.click()`);
    await cdp.eval(`(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      const noteEl = document.querySelector('[data-testid="risk-note-textarea"]');
      setter.call(noteEl, 'Confirmed monkeys climbing on energized pole hardware.');
      noteEl.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-review-save-btn"]')?.click()`);
    await sleep(250);
    const addConfirmText = await cdp.eval(`document.querySelector('[data-testid="risk-confirm-dialog"]')?.textContent || ''`);
    assertCheck(
      'Add Confirm Dialog: Shows clean level without (unchanged) and omits AI-kept line',
      addConfirmText.includes('Save this risk assessment?') &&
        !addConfirmText.includes('(unchanged)') &&
        !addConfirmText.includes('The AI assessment is kept.'),
      ''
    );
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-save-btn"]')?.click()`);
    await sleep(400);
    const afterNoAiAdd = await cdp.eval(`(() => {
      const chip = document.querySelector('[data-testid="risk-state-chip"]')?.textContent?.trim() || '';
      const historyText = document.querySelector('[data-testid="risk-history-btn"]')?.textContent?.trim() || '';
      const hasOriginalAi = Boolean(document.querySelector('[data-testid="risk-original-ai-block"]'));
      return { chip, historyText, hasOriginalAi };
    })()`);
    assertCheck(
      'AC-17: Added assessment saves with "Adjusted by user", History (1), and no fake AI block',
      afterNoAiAdd.chip === 'Adjusted by user' &&
        afterNoAiAdd.historyText === 'History (1)' &&
        !afterNoAiAdd.hasOriginalAi,
      JSON.stringify(afterNoAiAdd)
    );

    // AC-16: Unauthorised Viewer role sees assessment + History, but Add/Adjust/Restore are hidden
    await cdp.navigate(`${PROD_URL}/events/EVT-0440?role=Viewer`, 1500);
    const viewerAudit = await cdp.eval(`(() => {
      const hasCard = Boolean(document.querySelector('[data-testid="risk-assessment-card"]'));
      const hasHistory = Boolean(document.querySelector('[data-testid="risk-history-btn"]'));
      const hasAdjust = Boolean(document.querySelector('[data-testid="risk-adjust-btn"]'));
      const hasAdd = Boolean(document.querySelector('[data-testid="risk-add-btn"]'));
      return { hasCard, hasHistory, hasAdjust, hasAdd };
    })()`);
    assertCheck(
      'AC-16 / FR-19: Viewer sees assessment & History; Add/Adjust are hidden',
      viewerAudit.hasCard && viewerAudit.hasHistory && !viewerAudit.hasAdjust && !viewerAudit.hasAdd,
      JSON.stringify(viewerAudit)
    );
    await cdp.eval(`localStorage.clear(); sessionStorage.clear();`);

    // =========================================================================
    // PART B: DEV SERVER FULL V2 AUDIT (R1-R12 + PREVIEW LAB + ALL SCENARIOS)
    // =========================================================================
    await cdp.navigate(`${DEV_URL}/events/EVT-0440`, 2000);
    await cdp.eval(`sessionStorage.clear(); localStorage.clear();`);
    await cdp.setTheme('dark');
    await cdp.navigate(`${DEV_URL}/events/EVT-0440`, 2000);

    // 1. Verify R1 + R5-R11 on default dark view
    const rAudit = await cdp.eval(`(() => {
      const sourceChipText = Array.from(document.querySelectorAll('h1 + div span'))
        .map(s => s.textContent?.trim())
        .find(t => t?.toLowerCase().includes('edge')) || '';
      const bar = document.querySelector('[data-testid="risk-prob-bar"]');
      const segLow = document.querySelector('[data-testid="prob-seg-low"]');
      const segMed = document.querySelector('[data-testid="prob-seg-medium"]');
      const segHigh = document.querySelector('[data-testid="prob-seg-high"]');
      const barRect = bar?.getBoundingClientRect();
      const highRect = segHigh?.getBoundingClientRect();
      const modelOpen = Boolean(document.querySelector('[data-testid="risk-model-details-content"]'));
      const disclaimer = document.querySelector('[data-testid="risk-disclaimer-note"]');
      const detectedEl = document.querySelector('[data-testid="detector-detected-value"]');
      const detectedHasGreenDot = Boolean(detectedEl?.innerHTML.includes('bg-emerald'));
      const locCard = document.querySelector('[data-testid="location-card"]');
      const hasFabricatedStreetChip = Boolean(locCard?.textContent?.includes('Jalan Manggis'));
      const img = document.querySelector('[data-testid="evidence-viewer-full"] img');
      const imgRect = img?.getBoundingClientRect();
      return {
        sourceChipText,
        barHeight: Math.round(barRect?.height || 0),
        lowBg: segLow ? getComputedStyle(segLow).backgroundColor : '',
        medBg: segMed ? getComputedStyle(segMed).backgroundColor : '',
        highBg: segHigh ? getComputedStyle(segHigh).backgroundColor : '',
        highWidthPx: Math.round(highRect?.width || 0),
        barAria: bar?.getAttribute('aria-label') || '',
        modelOpenByDefault: modelOpen,
        hasSharedDisclaimerNote: Boolean(disclaimer),
        detectedHasGreenDot,
        hasFabricatedStreetChip,
        imgRenderedW: Math.round(imgRect?.width || 0),
        imgNaturalW: img?.naturalWidth || 0,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
    })()`);
    report.metrics.rAudit = rAudit;

    assertCheck('R1: Stacked 8px probability bar with Low blue, Medium amber, High orange',
      rAudit.barHeight === 8 &&
        rAudit.lowBg === 'rgb(56, 189, 248)' &&
        rAudit.medBg === 'rgb(245, 158, 11)' &&
        rAudit.highBg === 'rgb(249, 115, 22)',
      `h=${rAudit.barHeight}, low=${rAudit.lowBg}, med=${rAudit.medBg}, high=${rAudit.highBg}`
    );
    assertCheck('R1: Tiny 1% High segment gets >= 6px minimum visible width', rAudit.highWidthPx >= 6, `${rAudit.highWidthPx}px`);
    assertCheck('R1: Accessible text alternative present', rAudit.barAria.includes('Probability by risk level: Low 94 percent'));
    assertCheck('R5: Model details collapsed by default', rAudit.modelOpenByDefault === false);
    assertCheck('R6: Shared InlineNote used for AI disclaimer footer', rAudit.hasSharedDisclaimerNote === true);
    assertCheck('R7: Detector Detected: Yes uses neutral icon (zero green dot)', rAudit.detectedHasGreenDot === false);
    assertCheck('R9: Header source chip normalized to "Edge service"', rAudit.sourceChipText === 'Edge service', rAudit.sourceChipText);
    assertCheck('R10: Evidence snapshot is not upscaled beyond natural resolution', rAudit.imgRenderedW <= rAudit.imgNaturalW, `${rAudit.imgRenderedW} <= ${rAudit.imgNaturalW}`);
    assertCheck('R11: No fabricated street label chip on Location map', rAudit.hasFabricatedStreetChip === false);
    assertCheck('Zero horizontal overflow at 1440x900', rAudit.overflowX === false);

    report.screenshots.push(await cdp.screenshot('01_1440_dark_top_view'));
    await cdp.eval(`document.querySelector('[data-testid="risk-assessment-card"]')?.scrollIntoView({ block: 'start' })`);
    await sleep(300);
    report.screenshots.push(await cdp.screenshot('02_1440_dark_stacked_bar_and_detection'));

    // 2. Open Preview Lab & activate Preview Mode
    await cdp.eval(`document.querySelector('[data-testid="event-risk-preview-lab-trigger"]')?.click()`);
    await sleep(350);
    const labOpen = await cdp.eval(`Boolean(document.querySelector('[data-testid="event-risk-preview-lab-sheet"]'))`);
    assertCheck('Preview Lab: Floating button opens Preview Lab Sheet', labOpen);
    report.screenshots.push(await cdp.screenshot('03_1440_dark_preview_lab'));

    // Select "AI result only" -> enables preview adapter
    await cdp.eval(`document.querySelector('[data-testid="preview-scenario-ai_only"]')?.click()`);
    await sleep(250);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await sleep(300);

    const previewChipText = await cdp.eval(`document.querySelector('[data-testid="risk-preview-chip"]')?.textContent?.trim() || ''`);
    assertCheck('Preview Mode: Shows exact chip "Preview: not saved to the server"', previewChipText === 'Preview: not saved to the server', previewChipText);

    // 3. Full Adjust Flow (invalid inputs -> valid -> confirm -> cancel preserves -> confirm & save -> reload persistence)
    await cdp.eval(`document.querySelector('[data-testid="risk-adjust-btn"]')?.click()`);
    await sleep(300);
    await cdp.eval(`document.querySelector('[data-testid="risk-level-option-medium"]')?.click()`);
    await sleep(200);
    const diffHint = await cdp.eval(`document.querySelector('[data-testid="risk-differs-from-ai-hint"]')?.textContent?.trim() || ''`);
    assertCheck('Edit Form: Shows "Different from the AI assessment (Low)" hint', diffHint === 'Different from the AI assessment (Low)', diffHint);

    // AC-6 & FR-10: Level changed with missing or <10 char reason -> Review and save stays DISABLED
    const disabledWhenMissingReason = await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-review-save-btn"]')?.disabled)`);
    assertCheck('AC-6 / FR-10: Review and save stays disabled when reason is empty after level change', disabledWhenMissingReason === true);

    await cdp.eval(`(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      const reasonEl = document.querySelector('[data-testid="risk-reason-textarea"]');
      setter.call(reasonEl, 'Too short');
      reasonEl.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(150);
    const shortReasonCheck = await cdp.eval(`({
      disabled: Boolean(document.querySelector('[data-testid="risk-review-save-btn"]')?.disabled),
      err: document.querySelector('[data-testid="risk-reason-error"]')?.textContent?.trim() || ''
    })`);
    assertCheck('AC-6: Reason under 10 chars keeps Review and save disabled with inline error', shortReasonCheck.disabled && shortReasonCheck.err.includes('10'));
    report.screenshots.push(await cdp.screenshot('04_1440_dark_edit_form'));

    // AC-8: Note limited to 500 chars & Reason limited to 300 chars with live counters
    await cdp.eval(`(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      const noteEl = document.querySelector('[data-testid="risk-note-textarea"]');
      const reasonEl = document.querySelector('[data-testid="risk-reason-textarea"]');
      setter.call(noteEl, 'A'.repeat(550));
      noteEl.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(reasonEl, 'B'.repeat(350));
      reasonEl.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(200);
    const maxLenAudit = await cdp.eval(`({
      noteLen: document.querySelector('[data-testid="risk-note-textarea"]')?.value?.length || 0,
      reasonLen: document.querySelector('[data-testid="risk-reason-textarea"]')?.value?.length || 0,
      formText: document.querySelector('[data-testid="risk-adjustment-form"]')?.textContent || ''
    })`);
    assertCheck(
      'AC-8: Note capped at 500 chars & Reason capped at 300 chars with counters',
      maxLenAudit.noteLen === 500 &&
        maxLenAudit.reasonLen === 300 &&
        maxLenAudit.formText.includes('500/500') &&
        maxLenAudit.formText.includes('300/300'),
      `note=${maxLenAudit.noteLen}, reason=${maxLenAudit.reasonLen}`
    );

    // Enter valid note + valid reason -> open Confirm -> show Before/After -> Cancel preserves input
    await cdp.eval(`(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      const noteEl = document.querySelector('[data-testid="risk-note-textarea"]');
      const reasonEl = document.querySelector('[data-testid="risk-reason-textarea"]');
      setter.call(noteEl, 'Sample reviewer verification note entered during E2E test.');
      noteEl.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(reasonEl, 'Sample reviewer reason verifying elevated site risk.');
      reasonEl.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-review-save-btn"]')?.click()`);
    await sleep(300);
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-show-changes-btn"]')?.click()`);
    await sleep(200);
    const confirmText = await cdp.eval(`document.querySelector('[data-testid="risk-confirm-dialog"]')?.textContent || ''`);
    assertCheck('Confirm Dialog: Before/After diff & exact true consequences',
      confirmText.includes('Before') &&
        confirmText.includes('After') &&
        confirmText.includes('Recorded in the audit log with your name and the time.') &&
        confirmText.includes('The AI assessment is kept.')
    );
    report.screenshots.push(await cdp.screenshot('05_1440_dark_confirm_dialog'));

    // Cancel returns to form with input kept -> then Confirm & save
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-cancel-btn"]')?.click()`);
    await sleep(200);
    const keptAfterCancel = await cdp.eval(`document.querySelector('[data-testid="risk-reason-textarea"]')?.value?.includes('Sample reviewer reason')`);
    assertCheck('Confirm Cancel: Preserves form input', keptAfterCancel === true);

    await cdp.eval(`document.querySelector('[data-testid="risk-review-save-btn"]')?.click()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-confirm-save-btn"]')?.click()`);
    await sleep(450);

    // Reload -> persists in sessionStorage!
    await cdp.send('Page.reload');
    await sleep(1600);
    const persisted = await cdp.eval(`({
      chip: document.querySelector('[data-testid="risk-state-chip"]')?.textContent?.trim(),
      hasCompactBar: Boolean(document.querySelector('[data-testid="risk-probabilities-compact"]')),
    })`);
    assertCheck('Adjusted State: Persists across reload in sessionStorage with compact stacked bar',
      persisted.chip === 'Adjusted by user' && persisted.hasCompactBar
    );
    await cdp.eval(`document.querySelector('[data-testid="risk-assessment-card"]')?.scrollIntoView({ block: 'start' })`);
    await sleep(250);
    report.screenshots.push(await cdp.screenshot('06_1440_dark_adjusted_state'));

    // 4. Test Preview Lab Scenarios: Adjusted + Newer AI Reassessed, Linked Case Open/Closed, Restored (4 entry types), Empty History
    const selectScenario = async (id) => {
      await cdp.eval(`document.querySelector('[data-testid="event-risk-preview-lab-trigger"]')?.click()`);
      await sleep(250);
      await cdp.eval(`document.querySelector('[data-testid="preview-scenario-${id}"]')?.click()`);
      await sleep(250);
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
      await sleep(300);
    };

    await selectScenario('adjusted_reassessed');
    const newerAiText = await cdp.eval(`document.querySelector('[data-testid="risk-newer-ai-notice"]')?.textContent?.trim() || ''`);
    assertCheck('Scenario: Adjusted then AI reassessed shows newer High 70% unapplied notice',
      newerAiText.includes('A newer AI assessment is available: High 70%')
    );
    report.screenshots.push(await cdp.screenshot('07_1440_dark_adjusted_newer_ai'));

    await selectScenario('linked_case_open');
    const linkedOpenText = await cdp.eval(`document.querySelector('[data-testid="risk-linked-case-notice"]')?.textContent?.trim() || ''`);
    assertCheck('Scenario: Linked case present shows CAS-0007 info row', linkedOpenText.includes('CAS-0007'));
    report.screenshots.push(await cdp.screenshot('08_1440_dark_linked_case_open'));

    await selectScenario('linked_case_closed');
    const linkedClosedText = await cdp.eval(`document.querySelector('[data-testid="risk-linked-case-notice"]')?.textContent?.trim() || ''`);
    assertCheck('Scenario: Linked case closed shows CAS-0004 (Closed) info row', linkedClosedText.includes('CAS-0004') && linkedClosedText.includes('Closed'));

    // Restored scenario -> has ALL 4 entry types in History Sheet + filter chips + single Current chip + zero blur scrim (R12)!
    await selectScenario('restored');
    await cdp.eval(`document.querySelector('[data-testid="risk-overflow-btn"]')?.click()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-view-history-item"]')?.click()`);
    await sleep(350);

    const historyAudit = await cdp.eval(`(() => {
      const sheet = document.querySelector('[data-testid="risk-history-sheet"]');
      const overlay = document.querySelector('[data-slot="sheet-overlay"]');
      const backdropFilter = overlay ? getComputedStyle(overlay).backdropFilter : '';
      const kinds = Array.from(document.querySelectorAll('[data-testid^="risk-history-entry-"]')).map(el => el.getAttribute('data-testid'));
      const currentCount = document.querySelectorAll('[data-testid="risk-history-current-chip"]').length;
      const hasFilters = Boolean(document.querySelector('[data-testid="risk-history-filters"]'));
      const footerOk = Boolean(sheet?.textContent?.includes('History is kept and cannot be edited.'));
      return { kinds, currentCount, hasFilters, footerOk, backdropFilter };
    })()`);
    report.metrics.historyAudit = historyAudit;
    assertCheck('History Sheet: Displays all 4 entry types newest-first with filter chips & footer',
      historyAudit.kinds.includes('risk-history-entry-restored_ai') &&
        historyAudit.kinds.includes('risk-history-entry-ai_reassessed') &&
        historyAudit.kinds.includes('risk-history-entry-user_adjusted') &&
        historyAudit.kinds.includes('risk-history-entry-ai_generated') &&
        historyAudit.hasFilters &&
        historyAudit.footerOk
    );
    assertCheck('History Sheet: Strictly ONE Current chip', historyAudit.currentCount === 1);
    assertCheck('R12: Shared Sheet scrim has zero backdrop blur', !historyAudit.backdropFilter || historyAudit.backdropFilter === 'none', historyAudit.backdropFilter);
    report.screenshots.push(await cdp.screenshot('09_1440_dark_history_all_4_types'));

    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await sleep(250);

    // Empty history state via Preview Lab
    await cdp.eval(`document.querySelector('[data-testid="event-risk-preview-lab-trigger"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="preview-history-empty"]')?.click()`);
    await sleep(200);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="risk-overflow-btn"]')?.click()`);
    await sleep(200);
    await cdp.eval(`document.querySelector('[data-testid="risk-view-history-item"]')?.click()`);
    await sleep(300);
    const hasEmptyHist = await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-history-empty"]'))`);
    assertCheck('History Sheet: Empty history renders "No history yet"', hasEmptyHist);
    report.screenshots.push(await cdp.screenshot('10_1440_dark_history_empty'));
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await sleep(250);

    // Pending, Failed, None scenarios
    await selectScenario('ai_pending');
    assertCheck('Scenario: AI pending renders', await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-pending-state"]'))`));
    report.screenshots.push(await cdp.screenshot('11_1440_dark_ai_pending'));

    await selectScenario('ai_failed');
    assertCheck('Scenario: AI failed renders', await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-failed-state"]'))`));
    report.screenshots.push(await cdp.screenshot('12_1440_dark_ai_failed'));

    await selectScenario('no_ai');
    assertCheck('Scenario: No AI result renders', await cdp.eval(`Boolean(document.querySelector('[data-testid="risk-none-state"]'))`));

    // Read-only role via Preview Lab -> hides Adjust
    await selectScenario('ai_only');
    await cdp.eval(`document.querySelector('[data-testid="event-risk-preview-lab-trigger"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="preview-no-permission-switch"]')?.click()`);
    await sleep(200);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await sleep(250);
    const adjustHiddenForReadOnly = await cdp.eval(`!document.querySelector('[data-testid="risk-adjust-btn"]')`);
    assertCheck('Preview Lab: No permission toggle hides Adjust button', adjustHiddenForReadOnly);

    // Reset preview back to clean baseline
    await cdp.eval(`document.querySelector('[data-testid="event-risk-preview-lab-trigger"]')?.click()`);
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-testid="preview-lab-reset-btn"]')?.click()`);
    await sleep(250);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await sleep(300);

    // 5. LIGHT THEME (1440x900)
    await cdp.setTheme('light');
    await cdp.eval(`document.querySelector('h1')?.scrollIntoView({ block: 'start' })`);
    await sleep(350);
    report.screenshots.push(await cdp.screenshot('13_1440_light_top_view'));
    await cdp.eval(`document.querySelector('[data-testid="risk-assessment-card"]')?.scrollIntoView({ block: 'start' })`);
    await sleep(300);
    report.screenshots.push(await cdp.screenshot('14_1440_light_stacked_bar_and_detection'));

    // 6. TABLET LANDSCAPE (1180x820 dark) & PORTRAIT (820x1180 dark)
    await cdp.setTheme('dark');
    await cdp.setViewport(1180, 820, false);
    await sleep(500);
    assertCheck('Tablet Landscape (1180x820): Zero horizontal overflow',
      await cdp.eval(`document.documentElement.scrollWidth <= window.innerWidth`)
    );
    report.screenshots.push(await cdp.screenshot('15_1180_dark_tablet_landscape'));

    await cdp.setViewport(820, 1180, true);
    await sleep(500);
    assertCheck('Tablet Portrait (820x1180): Zero horizontal overflow',
      await cdp.eval(`document.documentElement.scrollWidth <= window.innerWidth`)
    );
    report.screenshots.push(await cdp.screenshot('16_820_dark_tablet_portrait'));

    report.consoleErrors = cdp.consoleErrors;
    assertCheck('Zero runtime console errors', cdp.consoleErrors.length === 0, cdp.consoleErrors.join('; '));

    fs.writeFileSync(path.join(OUT_DIR, 'audit_metrics.json'), JSON.stringify(report, null, 2));
    const failed = report.assertions.filter((a) => !a.ok);
    console.log(`\nSummary: ${report.assertions.length - failed.length}/${report.assertions.length} checks passed.`);
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    chrome.kill('SIGKILL');
    devServer.kill('SIGKILL');
    prodServer.kill('SIGKILL');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
