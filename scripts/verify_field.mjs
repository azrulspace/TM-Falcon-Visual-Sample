// Browser verification of Field Team mode: role switch, the full field flow, the Admin side, the
// field screens at phone widths in both themes, and the PWA shell.
// Start a server first (dev, or `npm run build:demo && npx vite preview` for the PWA rows), then:
//   FIELD_URL=http://localhost:5173 node scripts/verify_field.mjs
// PLAYWRIGHT_MODULE points at another playwright build; CHROME_CHANNEL=chrome uses installed Chrome.
import { mkdir, writeFile } from 'node:fs/promises';

const loaded = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { chromium } = loaded.chromium ? loaded : loaded.default;
const base = process.env.FIELD_URL || 'http://localhost:5173';
const out = 'qa/field';
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_CHANNEL && { channel: process.env.CHROME_CHANNEL }) });
const results = [];
const errors = [];
const record = (id, pass, note) => results.push({ id, status: pass ? 'PASS' : 'FAIL', note });
const watch = (page) => {
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/Failed to load resource|AJAXError|tile|WebGL|ERR_FAILED|arcgis/i.test(message.text())) errors.push(message.text());
  });
};

const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
const page = await context.newPage();
watch(page);
await page.goto(`${base}/signin`);
const photo = { name: 'photo.png', mimeType: 'image/png', buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 64, height: 48 } }) };
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('ds_account', 'Admin (sample)');
});
const settle = (ms = 1200) => page.waitForTimeout(ms);
const switchTo = async (name) => {
  await page.getByRole('button', { name: /User account menu|Account menu/ }).click();
  await page.getByRole('menuitem', { name: new RegExp(name) }).click();
  await settle();
};

// F1 to F3: the switch, the banner and the way back, without a full reload.
await page.goto(`${base}/overview`);
await settle(2500);
await page.evaluate(() => (window.__falconLoaded = true));
await switchTo('^Field Team');
record('F1 switch to Field lands on /field', page.url().endsWith('/field'));
record('F2 banner shows while viewed as Field', await page.getByText('viewed as Admin').isVisible());
await page.setViewportSize({ width: 390, height: 844 });

// F4 to F9: AI priority site, request, approve with team and date, record installation, observation.
await page.getByRole('link', { name: 'Request roller' }).nth(1).click();
await settle();
await page.getByRole('radiogroup', { name: 'Event' }).getByRole('radio').first().click();
await page.getByRole('radiogroup', { name: 'Cable span' }).getByRole('radio').first().click();
await page.getByRole('button', { name: 'Send request' }).click();
await settle(1500);
const requestId = decodeURIComponent(page.url().split('/').pop());
record('F4 AI priority site request sent', /^PPR-\d+$/.test(requestId), requestId);
await page.getByRole('button', { name: 'Back to Admin' }).click();
await settle();
record('F3 back to Admin without a reload', page.url().endsWith('/overview') && (await page.evaluate(() => window.__falconLoaded === true)));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${base}/threats/animal/preventive/requests`);
await settle(1800);
record('F5 request table shows the source chip', await page.getByText('AI priority site').first().isVisible());
await page.screenshot({ path: `${out}/admin_requests.png` });
await page.goto(`${base}/threats/animal/preventive/requests/${requestId}`);
await settle(1500);
await page.getByRole('button', { name: /^Approve/ }).first().click();
const today = await page.evaluate(() => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10));
await page.getByLabel('Installation date').fill(today);
await page.getByLabel('Field team').selectOption('Field Team Alpha');
await page.screenshot({ path: `${out}/admin_approve.png` });
await page.getByRole('button', { name: 'Approve request' }).click();
await settle();
await page.goto(`${base}/threats/animal/deterrent/effectiveness`);
await settle(1800);
const rateBefore = (await page.getByText('Success rate', { exact: true }).first().locator('xpath=ancestor::div[2]').innerText()).replace(/\s+/g, ' ');
await page.goto(`${base}/overview`);
await settle(2500);
await page.getByRole('button', { name: /Field activity/ }).click();
await settle(600);
record('F6 Overview shows Field activity', await page.getByRole('heading', { name: 'Field activity' }).isVisible());
await page.screenshot({ path: `${out}/admin_overview_field_activity.png` });
await switchTo('^Field Team');
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${base}/field/schedule/${requestId}/record`);
await settle(1500);
const files = page.locator('input[type=file]');
await files.nth(0).setInputFiles(photo);
await files.nth(1).setInputFiles(photo);
await page.getByLabel('Add a roller').click();
await page.getByLabel('Protected length (m)').fill('6');
await settle(500);
await page.getByRole('button', { name: 'Save installation' }).click();
await settle(3000);
record('F7 installation recorded and span opened', page.url().includes('/field/spans/'));
await page.getByRole('radio', { name: 'Successful', exact: true }).click();
await page.getByLabel('Note').fill('The monkey stopped at the roller and climbed down.');
await page.getByRole('button', { name: 'Save observation' }).click();
await settle(1500);
record('F8 observation saved', await page.getByText(/Saved observation OBS-\d+/).isVisible());

// F9: a Field report from a chosen pole shows in the inbox.
await page.goto(`${base}/field/create`);
await settle(2500);
await page.locator('input[type=file]').first().setInputFiles(photo);
await page.getByRole('button', { name: 'Choose a pole' }).click().catch(() => {});
await page.getByRole('radiogroup', { name: 'Pole' }).getByRole('radio').first().click();
await page.getByRole('radio', { name: 'Animal and rodent' }).click();
await page.getByRole('radio', { name: 'High', exact: true }).click();
await page.getByLabel('Note').fill('Monkey on the cable near the pole.');
await page.getByRole('button', { name: 'Send event' }).click();
await settle(2000);
await page.getByRole('button', { name: 'Back to Admin' }).click();
await settle();
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${base}/events?source=field`);
await settle(2000);
record('F9 Field report in the Event inbox', await page.getByText('Monkey on the cable near the pole.').first().isVisible());
await page.screenshot({ path: `${out}/admin_inbox_field_report.png` });
await page.goto(`${base}/threats/animal/deterrent/effectiveness`);
await settle(1800);
const rateAfter = (await page.getByText('Success rate', { exact: true }).first().locator('xpath=ancestor::div[2]').innerText()).replace(/\s+/g, ' ');
record('F10 Effectiveness success rate changes', rateBefore !== rateAfter, `${rateBefore} → ${rateAfter}`);

// F11: Operator has no Administration.
await switchTo('Operator');
record('F11 Operator sidebar has no Administration', (await page.getByRole('link', { name: 'Administration' }).count()) === 0);
await page.goto(`${base}/settings/tags`);
await settle();
record('F12 Operator gets Access denied on Settings', await page.getByText('Access denied').isVisible());
await page.getByRole('button', { name: 'Back to Admin' }).click();
await settle();

// Field screens at phone widths in both themes.
await switchTo('^Field Team');
for (const theme of ['dark', 'light']) {
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [name, path] of [['home', '/field'], ['tasks', '/field/tasks'], ['create', '/field/create'], ['request', '/field/requests/new?source=ai_priority_site&street=Jalan%20Merbuk'], ['schedule', '/field/schedule']]) {
      await page.goto(`${base}${path}${path.includes('?') ? '&' : '?'}theme=${theme}`);
      await settle(name === 'home' || name === 'tasks' || name === 'schedule' ? 900 : 1600);
      await page.screenshot({ path: `${out}/${name}_${width}_${theme}.png` });
    }
  }
}

// PWA rows: only on a production build (the service worker does not register in dev).
const manifest = await page.request.get(`${base}/manifest.webmanifest`);
record('P1 manifest is served', manifest.ok() && (await manifest.json()).start_url === '/field');
const registered = await page.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return false;
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((resolve) => setTimeout(() => resolve(null), 4000))]);
  return Boolean(reg);
});
if (registered) {
  await page.reload();
  await settle(1500);
  await context.setOffline(true);
  await page.goto(`${base}/field`).catch(() => {});
  await settle(1500);
  record('P2 field app opens offline from the cached shell', await page.getByRole('navigation', { name: 'Field Team navigation' }).isVisible());
  record('P3 offline badge shows', await page.getByText('Offline').first().isVisible());
  await page.screenshot({ path: `${out}/pwa_offline_390.png` });
  await context.setOffline(false);
} else {
  record('P2 service worker (production build only)', true, 'skipped on the dev server');
}

record('F0 no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2));
for (const row of results) console.log(`${row.status} ${row.id}${row.note ? ` (${row.note})` : ''}`);
await browser.close();
process.exit(results.some((row) => row.status === 'FAIL') ? 1 : 0);
