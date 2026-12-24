// Browser verification of the Field Team view: Admin picks a team from the account menu, the field home
// shows that user's own content, an inspection given to that team, team switch in Profile, and the tablet layout (side rail,
// two columns) at phone, tablet portrait and tablet landscape widths in both themes.
// Start the dev server first (npm run dev), then:
//   FIELD_URL=http://localhost:5173 node scripts/verify_field_team_view.mjs
// PLAYWRIGHT_MODULE points at another playwright build.
const loaded = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { chromium } = loaded.chromium ? loaded : loaded.default;
import { mkdirSync } from 'node:fs';
const base = process.env.FIELD_URL || 'http://localhost:5173';
const out = 'qa/field/team-view';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const results = [];
const ok = (id, pass, note = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${id} ${note}`);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|AJAXError|tile|WebGL|ERR_FAILED|arcgis|mapbox/i.test(m.text())) errors.push(m.text()); });
await page.goto(`${base}/signin`);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('ds_account', 'Admin (sample)'); localStorage.setItem('ds_theme', 'dark'); });
const wait = (ms = 1200) => page.waitForTimeout(ms);

// Inspection: Admin edits the checklist, requests an inspection and schedules it for Field Team Beta.
await page.goto(`${base}/threats/animal/protection/inventory`); await wait(2000);
await page.getByRole('button', { name: 'Inspection checklist' }).click(); await wait(400);
await page.getByRole('button', { name: 'Add item' }).click();
await page.getByRole('textbox', { name: 'Item 5' }).fill('Warning sign installed');
await page.getByRole('button', { name: 'Save checklist' }).click(); await wait(800);
const rowBtn = page.getByRole('button', { name: /^Request inspection of / }).first();
const rollerName = (await rowBtn.getAttribute('aria-label')).replace('Request inspection of ', '');
await rowBtn.click(); await wait(500);
await page.getByLabel('Why does it need an inspection?').fill('Routine check by the field team.');
await page.getByRole('dialog').getByRole('button', { name: 'Request inspection' }).click(); await wait(1200);
const reqToast = await page.getByText(/^Requested INS/).first().textContent().catch(() => '');
const inspId = (reqToast.match(/INS-?\w+/) || [''])[0].replace(/\.$/, '');
ok('inspection requested', Boolean(inspId), `${rollerName} ${inspId}`);
await page.getByRole('link', { name: rollerName }).first().click(); await wait(1800);
await page.getByRole('button', { name: inspId }).first().click(); await wait(600);
await page.getByRole('dialog').getByLabel('Field team').selectOption('Field Team Beta');
await page.getByRole('dialog').getByRole('button', { name: 'Schedule', exact: true }).click(); await wait(1200);
ok('inspection scheduled', !(await page.getByRole('dialog').isVisible().catch(() => false)));

// Switch from the profile menu straight to Field Team Beta.
await page.getByRole('button', { name: /User account menu|Account menu/ }).click(); await wait(300);
await page.screenshot({ path: `${out}/admin_profile_menu.png` });
await page.getByRole('menuitem', { name: 'As Field Team Beta' }).click(); await wait(1500);
ok('switch lands on /field', page.url().endsWith('/field'));
ok('header shows Beta', await page.getByText('Teluk Panglima Garang · Field Team Beta').first().isVisible().catch(() => false));
ok('greeting', await page.getByText(/Hello, Admin/).isVisible());

for (const [name, w, h] of [['tablet_landscape', 1180, 820], ['tablet_portrait', 820, 1180], ['phone', 390, 844]]) {
  await page.setViewportSize({ width: w, height: h });
  for (const theme of ['dark', 'light']) {
    await page.goto(`${base}/field?theme=${theme}`); await wait(1500);
    const rail = await page.locator('nav[aria-label="Field Team navigation"]').first().isVisible();
    const bottom = await page.locator('nav[aria-label="Field Team navigation"]').last().isVisible();
    ok(`${name} ${theme} nav`, name === 'phone' ? !rail && bottom : rail && !bottom);
    await page.screenshot({ path: `${out}/${name}_${theme}_home.png`, fullPage: false });
  }
  await page.goto(`${base}/field/map?theme=light`); await wait(3000);
  await page.screenshot({ path: `${out}/${name}_light_map.png` });
  await page.goto(`${base}/field/activity?theme=dark`); await wait(1200);
  await page.screenshot({ path: `${out}/${name}_dark_activity.png` });
}

// No screen may be wider than its scroll area: the right side would be cut off.
for (const width of [360, 390, 430, 820, 1180]) {
  await page.setViewportSize({ width, height: 844 });
  for (const path of ['', '/tasks', '/map', '/activity', '/create', '/create/event', '/create/roller', '/create/inspection', '/create/observation', '/create/work', '/areas/Jalan%20Balam', '/profile']) {
    await page.goto(`${base}/field${path}?theme=dark`);
    await page.locator('main').waitFor();
    await wait(400);
    const extra = await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth);
    ok(`no cut off ${width} /field${path}`, extra <= 0, extra > 0 ? `${extra}px too wide` : '');
  }
}

// Field inspection uses the new template, on the inspection given to team Beta.
await page.setViewportSize({ width: 820, height: 1180 });
await page.goto(`${base}/field/tasks?theme=dark`); await wait(1500);
const task = page.getByRole('link', { name: /Inspect/ }).first();
if (await task.count()) {
  await task.click(); await wait(1200);
  await page.getByRole('link', { name: 'Start inspection' }).click(); await wait(1200);
  ok('inspect shows template item', await page.getByText('Warning sign installed').isVisible());
  await page.screenshot({ path: `${out}/tablet_portrait_dark_inspect.png`, fullPage: true });
} else ok('inspect shows template item', false, 'no inspection task');

await page.goto(`${base}/field/profile?theme=dark`); await wait(1000);
await page.getByRole('radio', { name: 'Field Team Alpha' }).click(); await wait(500);
ok('profile team switch', await page.getByText('Teluk Panglima Garang · Field Team Alpha').first().isVisible());
await page.screenshot({ path: `${out}/tablet_portrait_dark_profile.png` });
await page.getByRole('button', { name: 'Back to Admin' }).first().click(); await wait(1200);
ok('back to admin', page.url().endsWith('/overview'));
await browser.close();
console.log(results.join('\n'));
console.log('errors:', errors.length ? errors.join('\n') : 'none');
