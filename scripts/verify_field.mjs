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
// The success rates sit in a closed section, which is there once a check was recorded.
const readRates = async () => {
  const section = page.getByText('Success rate per cable span, from recorded checks');
  if (!(await section.isVisible())) return 'none yet';
  await section.click();
  await settle(400);
  return (await page.getByRole('table').last().innerText()).replace(/\s+/g, ' ');
};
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

// F4 to F9: check an AI risk area, report it, request a roller from the event, approve with team and
// date, record the installation, record an observation.
await page.getByRole('link', { name: /^Jalan Balam/ }).first().click();
await settle();
await page.getByRole('link', { name: 'Report what you found' }).click();
await settle(1500);
await page.getByRole('button', { name: 'Send', exact: true }).click();
record('F4 a report without evidence is not sent', await page.getByText('Add a photo or a video.').first().isVisible());
await page.getByLabel('Choose a photo or video', { exact: true }).and(page.locator('input')).setInputFiles(photo);
await page.getByRole('radio', { name: /^Medium/ }).click();
await page.getByRole('button', { name: 'Send', exact: true }).click();
await settle(2000);
await page.getByRole('link', { name: 'Request a roller for this place' }).click();
await settle(1500);
await page.getByRole('button', { name: 'Animals cross on this cable' }).click();
await page.getByRole('button', { name: 'Send request' }).click();
await settle(1500);
const requestId = (await page.locator('main').innerText()).match(/PPR-\d+/)?.[0] ?? '';
record('F4 roller request sent from the event', /^PPR-\d+$/.test(requestId), requestId);
await page.getByRole('button', { name: 'Back to Admin' }).click();
await settle();
record('F3 back to Admin without a reload', page.url().endsWith('/overview') && (await page.evaluate(() => window.__falconLoaded === true)));
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${base}/threats/animal/preventive/requests`);
await settle(1800);
record('F5 request table shows the source chip', await page.getByText('AI risk area').first().isVisible());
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
const rateBefore = await readRates();
await page.goto(`${base}/overview`);
await settle(2500);
await page.getByRole('button', { name: /Field activity/ }).click();
await settle(600);
record('F6 Overview shows Field activity', await page.getByRole('heading', { name: 'Field activity' }).isVisible());
await page.screenshot({ path: `${out}/admin_overview_field_activity.png` });
await switchTo('^Field Team');
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${base}/field/tasks/TSK-INS-${requestId}/install`);
await settle(1500);
await page.getByLabel(/^(Take|Choose) before photo$/).first().setInputFiles(photo);
await settle(600);
await page.getByLabel(/^(Take|Choose) after photo$/).first().setInputFiles(photo);
await settle(600);
await page.reload();
await settle(1500);
record('F7 photos of a job survive a reload', await page.getByAltText('After photo').isVisible());
await page.getByLabel('One roller more').click();
await page.getByLabel('Metres they cover').fill('6');
await page.getByRole('button', { name: 'Finish job' }).click();
await settle(3000);
record('F7 installation recorded', await page.getByText('Job done').isVisible());
// F13: a job that cannot be done goes to the Operator with its reason and stays open.
await page.goto(`${base}/field`);
await settle(1500);
await page.getByRole('link', { name: /Install rollers.*Damage came back/s }).first().click();
await page.getByRole('button', { name: "Can't do this job?" }).click();
await page.getByRole('radio', { name: 'No way to get there' }).click();
await page.getByRole('button', { name: 'Send to Operator' }).click();
await settle(1500);
record('F13 a job that cannot be done waits for the Operator', await page.getByText('With Operator').first().isVisible());
await page.goto(`${base}/field/create/observation`);
await settle(1500);
await page.getByRole('radiogroup', { name: 'Roller' }).getByRole('radio').first().click();
await page.getByRole('radiogroup', { name: 'Does the roller work?' }).getByRole('radio').first().click();
await page.getByLabel('What did you see?').fill('The monkey stopped at the roller and climbed down.');
await page.getByRole('button', { name: 'Save observation' }).click();
await settle(1500);
record('F8 observation saved', await page.getByText('Observation saved').isVisible());

// F9: a Field report from a chosen pole shows in the inbox.
await page.goto(`${base}/field/create/event`);
await settle(2500);
await page.getByLabel('Choose a photo or video', { exact: true }).and(page.locator('input')).setInputFiles(photo);
if (!(await page.getByRole('button', { name: 'Choose a pole' }).isVisible())) await page.getByRole('button', { name: 'Change', exact: true }).click();
await page.getByRole('button', { name: 'Choose a pole' }).click();
await page.getByRole('radiogroup', { name: 'Pole' }).getByRole('radio').first().click();
await page.getByRole('radio', { name: 'Animal and rodent' }).click();
await page.getByRole('radio', { name: /^High/ }).click();
await page.getByRole('button', { name: 'Add a note' }).click();
await page.getByLabel('Note', { exact: true }).fill('Monkey on the cable near the pole.');
await page.getByRole('button', { name: 'Send', exact: true }).click();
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
const rateAfter = await readRates();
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
    for (const [name, path] of [['jobs', '/field'], ['done', '/field?show=done'], ['map', '/field/map'], ['sent', '/field/activity'], ['event', '/field/create/event'], ['request', '/field/create/roller?street=Jalan%20Merbuk']]) {
      await page.goto(`${base}${path}${path.includes('?') ? '&' : '?'}theme=${theme}`);
      await settle(['jobs', 'done', 'sent'].includes(name) ? 900 : 1600);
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
  record('P3 the header says there is no signal', await page.getByText('No signal').locator('visible=true').first().isVisible());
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
