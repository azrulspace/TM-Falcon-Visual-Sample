// Shared helpers of the asset walks. Run them all with scripts/assets_qa/run.mjs.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
export const base = process.env.ASSETS_URL || 'http://localhost:5173';
export const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
export const errors = []; export let fails = 0;
const blankTile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
export const check = (n, ok, note = '') => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : String(note).slice(0, 600)); };
export async function session(a = 'Admin (sample)', vp = { width: 1440, height: 950 }) {
  const c = await browser.newContext({ viewport: vp });
  // The web font comes from another host and can stall the first load, so walks skip it.
  await c.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  // Satellite tiles come from another host too. A blank tile keeps map checks independent of the network.
  await c.route(/arcgisonline\.com\/.*\/tile\//, (route) => route.fulfill({ contentType: 'image/png', body: blankTile }));
  await c.addInitScript((a) => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('ds_account', a); sessionStorage.setItem('i', '1'); } }, a);
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|tile|WebGL|AJAXError|ReportSwitcherCombobox/i.test(m.text()) && errors.push(m.text().slice(0, 300)));
  return p;
}
export const open = async (p, path, ms = 1600) => { await p.goto(base + path); await p.waitForTimeout(ms); };
export const go = async (p, path, ms = 1200) => { await p.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, path); await p.waitForTimeout(ms); };
export const main = (p) => p.locator('main').first().innerText();
export const dialog = (p) => p.locator('[data-slot=dialog-content], [data-slot=sheet-content]').last();
export async function done() { check('no console errors', !errors.length, errors.slice(0, 3).join(' | ')); console.log('fails', fails); await browser.close(); if (fails) process.exitCode = 1; }
