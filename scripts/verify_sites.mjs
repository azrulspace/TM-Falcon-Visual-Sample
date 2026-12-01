// Browser verification for the Sites run (section 8) and the connection rows S1 to S14.
// Start the dev server first, then run:
//   TAGS_URL=http://localhost:5173 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/verify_sites.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const base = process.env.TAGS_URL || 'http://localhost:5173';
const out = 'qa/sites';
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
const errors = [];
const record = (id, pass, note) => results.push({ id, status: pass ? 'PASS' : 'FAIL', note });
const settle = (page, ms = 700) => page.waitForTimeout(ms);
const watch = (page) => {
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    // The nativeButton warning comes from the older report switcher, which this work does not change.
    if (message.type() === 'error' && !/Failed to load resource|AJAXError|tile|WebGL|ERR_FAILED|ReportSwitcherCombobox/i.test(message.text())) errors.push(message.text());
  });
};
const open = async (page, path, ms = 1400) => {
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(ms);
};
async function session(account, width = 1440, theme = 'dark') {
  const context = await browser.newContext({ viewport: { width, height: 1100 } });
  // The web font comes from another host and can stall the first load, so walks skip it.
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  await context.addInitScript(([name, mode]) => {
    if (!sessionStorage.getItem('verify_init')) {
      localStorage.clear();
      localStorage.setItem('ds_account', name);
      localStorage.setItem('ds_theme', mode);
      sessionStorage.setItem('verify_init', '1');
    }
  }, [account, theme]);
  const page = await context.newPage();
  watch(page);
  return { context, page };
}
const unnamedControls = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main button, main input, main select, main textarea, main a')]
      .filter((el) => el.offsetParent && !(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.textContent.trim() || el.labels?.length || el.getAttribute('title')))
      .map((el) => el.outerHTML.slice(0, 80)),
  );

const admin = await session('Admin (sample)');
const page = admin.page;
const dialog = page.locator('[data-slot=dialog-content]');
const alerts = async () => (await page.getByRole('alert').allInnerTexts()).join(' / ').replace(/\n/g, ' ');

// List
await open(page, '/settings/sites');
const table = (await page.locator('tbody').innerText()).replace(/\s+/g, ' ');
record(
  '5.1 seed rows',
  ['Unassigned System 2.92239, 101.45717 1 0 0 100', 'Bukit Raja 3.08740, 101.43330 0 7,052 15,658 100', 'Teluk Panglima Garang 2.92239, 101.45717 2 2,597 5,542 100'].every((row) => table.includes(row)) && (await page.getByText('3 sites').count()) === 1,
  table,
);
record('5.1 default order', table.indexOf('Unassigned') < table.indexOf('Bukit Raja') && table.indexOf('Bukit Raja') < table.indexOf('Teluk'), 'System site first, then by name.');
await page.getByRole('button', { name: 'Assets', exact: true }).click();
await settle(page, 300);
const sorted = (await page.locator('tbody tr').allInnerTexts()).map((text) => text.split('\n')[0]);
record('5.1 sorting', sorted[0].startsWith('Unassigned') && sorted[2].startsWith('Bukit'), `By assets: ${sorted.join(', ')}.`);
record('5.1 system actions disabled', (await page.locator('#site-delete-site-unassigned').isDisabled()) && (await page.locator('#site-edit-site-unassigned').isDisabled()), 'Edit and delete disabled.');

// S7 sidebar order
await page.getByRole('button', { name: /Expand|Collapse|Toggle sidebar/i }).first().click().catch(() => {});
await open(page, '/settings/sites');
const navText = await page.locator('aside').first().innerText().catch(() => '');
await page.keyboard.press('Meta+k');
await settle(page, 400);
const paletteSettings = (await page.getByRole('option', { name: /Settings/ }).allInnerTexts()).map((text) => text.replace(/\n/g, ' '));
await page.keyboard.press('Escape');
const order = paletteSettings.findIndex((text) => text.startsWith('Sites'));
record('S7 Sites first, Tag Management directly below', order >= 0 && paletteSettings[order + 1]?.startsWith('Tag Management'), paletteSettings.join(' ; ') || navText.slice(0, 80));
await settle(page, 300);

// Create by clicking the map, keyboard start
await open(page, '/settings/sites');
await page.focus('#new-site-button');
await page.keyboard.press('Enter');
await settle(page, 1200);
const name = page.getByLabel('Name', { exact: true });
record('5.2 keyboard opens New site with Name focused', page.url().endsWith('/settings/sites/new') && (await name.evaluate((el) => el === document.activeElement)), page.url());
await name.press('Enter');
record('5.2 empty messages', (await alerts()).includes('Enter a site name.') && (await alerts()).includes('Pick a location on the map or enter coordinates.'), await alerts());
await name.fill('BUKIT raja');
await name.blur();
await page.getByLabel('Latitude').fill('91');
await page.getByLabel('Longitude').fill('-181');
await page.getByLabel('Longitude').blur();
const invalid = await alerts();
record('5.2 duplicate and range messages', ['A site with this name already exists.', 'Enter a latitude between negative 90 and 90.', 'Enter a longitude between negative 180 and 180.'].every((text) => invalid.includes(text)), invalid);
await name.fill('x'.repeat(81));
record('5.2 long name', (await alerts()).includes('Site names can have up to 80 characters.'), await alerts());
await name.fill('Klang Port');
await page.getByLabel('Latitude').fill('');
await page.getByLabel('Longitude').fill('');
const map = await page.getByRole('img', { name: 'Site map' }).boundingBox();
await page.mouse.click(map.x + map.width / 2 + 40, map.y + map.height / 2 + 20);
await settle(page, 300);
const clicked = [await page.getByLabel('Latitude').inputValue(), await page.getByLabel('Longitude').inputValue()];
const pin = await page.locator('svg g.cursor-grab circle').last().boundingBox();
await page.mouse.move(pin.x + pin.width / 2, pin.y + pin.height / 2);
await page.mouse.down();
await page.mouse.move(pin.x + 90, pin.y - 30, { steps: 5 });
await page.mouse.up();
await settle(page, 300);
const dragged = [await page.getByLabel('Latitude').inputValue(), await page.getByLabel('Longitude').inputValue()];
record('5.2 click places and drag moves the marker', Boolean(clicked[0] && clicked[1]) && dragged.join() !== clicked.join(), `clicked ${clicked.join(', ')}, dragged ${dragged.join(', ')}`);
await page.getByRole('button', { name: 'Cancel' }).click();
record('5.2 discard prompt', (await dialog.getByText('Discard changes?').count()) === 1, 'Keep editing and Discard offered.');
await dialog.getByRole('button', { name: 'Keep editing' }).click();
await settle(page, 300);
await page.screenshot({ path: `${out}/sites_new.png` });
await page.getByRole('button', { name: 'Create site' }).click();
await settle(page, 700);
record('5.2 create', (await page.getByText('Site created.').count()) === 1 && (await page.locator('tr.bg-primary\\/15', { hasText: 'Klang Port' }).count()) === 1, 'Toast and highlighted row.');

// Edit
await page.getByRole('link', { name: 'Klang Port' }).focus();
await page.keyboard.press('Enter');
await settle(page, 1400);
const saveButton = page.getByRole('button', { name: 'Save changes' });
const groupSave = page.getByRole('button', { name: 'Save', exact: true });
record('5.3 save buttons disabled until changes', (await saveButton.isDisabled()) && (await groupSave.isDisabled()), 'Both disabled.');
await name.fill('Klang North');
await page.getByLabel('Latitude').fill('3.01');
record('5.3 moved point notice', (await page.getByText('Devices, assets and cables stay on this site.', { exact: true }).count()) === 1, 'Notice under the map.');
await page.getByLabel('Grouping distance (m)').fill('10001');
record('5.3 distance message', (await alerts()).includes('Enter a whole number from 1 to 10000.'), await alerts());
await page.getByLabel('Grouping distance (m)').fill('300');
await page.getByLabel('Related events time window (min)').fill('0');
record('5.3 window message', (await alerts()).includes('Enter a whole number from 1 to 1440.'), await alerts());
await page.getByLabel('Related events time window (min)').fill('30');
await groupSave.click();
await settle(page);
record('5.3 grouping saves alone', (await page.getByText('Event grouping saved.').count()) === 1 && (await name.inputValue()) === 'Klang North' && !(await saveButton.isDisabled()), 'Point edits kept.');
await saveButton.click();
await settle(page);
record('5.3 site saves', (await page.getByText('Site saved.').count()) === 1, 'Toast shown.');
await page.getByRole('button', { name: 'History' }).click();
await settle(page, 300);
const history = (await dialog.innerText()).replace(/\n/g, ' ');
record('5.3 history', ['Site created', 'Site changed', 'Event grouping changed', 'Admin (sample)', '100 m, 15 min', '300 m, 30 min'].every((text) => history.includes(text)), 'Who, when, before and after.');
await page.keyboard.press('Escape');
await settle(page, 300);
record('Keyboard: history closes with Escape and focus returns', (await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'History', 'Focus on History.');
const unnamedEdit = await unnamedControls(page);
record('Screen reader names on Edit site', unnamedEdit.length === 0, unnamedEdit.join(' ') || 'Every control has a name.');
await page.screenshot({ path: `${out}/sites_edit.png`, fullPage: true });

// Delete
await open(page, '/settings/sites');
await page.focus('#site-delete-site-bukit-raja');
await page.keyboard.press('Enter');
await settle(page, 400);
const blocked = (await dialog.innerText()).replace(/\n/g, ' ');
record('5.5 delete blocked in use', blocked.includes('This site cannot be deleted') && blocked.includes('Bukit Raja holds 7,052 assets and 15,658 cables. Move or remove them first.'), blocked);
await page.keyboard.press('Escape');
await settle(page, 300);
record('Keyboard: delete dialog focus returns', (await page.evaluate(() => document.activeElement?.id)) === 'site-delete-site-bukit-raja', 'Focus on the delete button.');
await page.getByRole('button', { name: 'Delete site Klang North' }).click();
record('5.5 confirm text', (await dialog.getByText('Delete Klang North? This cannot be undone.').count()) === 1, 'Confirm dialog.');
await dialog.getByRole('button', { name: 'Delete site' }).click();
await settle(page);
record('5.5 delete empty site', (await page.getByText('Site deleted.').count()) === 1 && (await page.locator('[data-site-row]').count()) === 3, 'Removed with toast.');
await page.getByRole('button', { name: 'History' }).click();
record('Deleted site stays in history', (await dialog.innerText()).includes('Site deleted'), 'Register history lists the delete.');
await page.keyboard.press('Escape');
await settle(page, 300);
const unnamedList = await unnamedControls(page);
record('Screen reader names on Sites list', unnamedList.length === 0, unnamedList.join(' ') || 'Every control has a name.');
await page.screenshot({ path: `${out}/sites_list.png` });

// Not found and system site
await open(page, '/settings/sites/site-missing/edit');
record('3 unknown id', (await page.getByRole('heading', { name: 'Site not found' }).count()) === 1 && (await page.getByRole('link', { name: 'Back to Sites' }).count()) === 1, 'Not found state with link.');
await open(page, '/settings/sites/site-unassigned/edit');
record('5.3 system site read only', (await page.getByText('System site. It cannot be changed.').count()) === 1 && (await page.locator('main input').evaluateAll((inputs) => inputs.every((input) => input.disabled))), 'Banner and disabled fields.');

// S4, S5, S6
await open(page, '/settings/sites/site-tpg/edit');
const taggedLink = page.getByRole('link', { name: /of 2,597/ });
const taggedText = await taggedLink.innerText();
await taggedLink.click();
await settle(page, 1200);
const taggedRows = await page.locator('tbody tr').count();
record('S4 tagged assets row', taggedRows === Number(taggedText.split(' ')[0]) && (await page.getByText('Has any tag').count()) === 1, `${taggedText}, ${taggedRows} rows.`);
await open(page, '/events/EVT-0257');
await page.getByRole('button', { name: /monkey.*Show tag details/ }).first().click();
const usedIn = (await page.locator('[data-slot=popover-content]').innerText()).split('\n').find((line) => line.startsWith('Used in'));
record('S5 popover sites', /^Used in: .*Teluk Panglima Garang \d+/.test(usedIn ?? ''), usedIn ?? 'missing');
// monkeys sits only on seeded Teluk Panglima Garang records
await open(page, '/settings/tags?siteId=site-bukit-raja&q=monkeys');
const none = await page.locator('[data-tag-row]').count();
await page.getByLabel('Site', { exact: true }).selectOption('site-tpg');
await settle(page, 400);
record('S6 Tag Management site filter', none === 0 && (await page.locator('[data-tag-row]').count()) > 0, `Bukit Raja ${none} rows for monkeys, Teluk Panglima Garang lists it.`);

// S1, S2, S9
await open(page, '/assets?siteId=site-tpg&tags=tag_monkeys');
const siteTagRows = await page.locator('tbody tr').count();
await open(page, '/assets?siteId=site-bukit-raja&tags=tag_monkeys');
record('S1 site and tag filter on Assets', siteTagRows > 0 && (await page.getByText('No assets match your filters.').count()) === 1, `Default site ${siteTagRows} rows, Bukit Raja none.`);
await open(page, '/events?siteId=site-tpg&tags=tag_monkey&priority=High&tab=new&q=monkey');
const eventRows = await page.locator('tbody tr').count();
await open(page, '/events?siteId=site-bukit-raja');
record('S2 site filter on Event inbox', eventRows > 0 && (await page.locator('tbody tr').count()) === 0, `Combined filter ${eventRows} rows, Bukit Raja none.`);
const links = [];
for (const path of ['/assets/poles', '/assets/inventory', '/assets/cable-spans', '/events', '/settings/tags']) {
  await open(page, `${path}?siteId=site-gone`);
  links.push(`${path} ${await page.getByText('This site no longer exists.').count()}`);
}
record('S9 deleted site id in a URL', links.every((text) => text.endsWith(' 1')), links.join(', '));
await open(page, '/settings/sites');
await page.locator('[data-site-row=site-unassigned] a[aria-label*="devices"]').click();
await settle(page, 1200);
record('5.1 count links filter the lists', page.url().includes('siteId=site-unassigned') && (await page.locator('tbody tr').count()) === 1, page.url());

// 5.4 and S13
await open(page, '/overview?type=event&id=EVT-0393', 3500);
const related = page.getByRole('region', { name: 'Related events' });
const before = (await related.innerText()).replace(/\n/g, ' ');
await open(page, '/settings/sites/site-tpg/edit');
await page.getByLabel('Grouping distance (m)').fill('250');
await page.getByLabel('Related events time window (min)').fill('5');
await groupSave.click();
await settle(page);
await open(page, '/overview?type=event&id=EVT-0393', 3500);
const after = (await related.innerText()).replace(/\n/g, ' ');
record('S13 grouping and window change the popup', before.includes('Related events (5)') && after.includes('Related events (1)') && before.includes('Grouping distance: 100 m') && after.includes('Grouping distance: 250 m'), `${before.match(/Event groups on this site: \d+/)?.[0]} then ${after.match(/Event groups on this site: \d+/)?.[0]}; related 5 then 1.`);
await page.screenshot({ path: `${out}/sites_popup.png` });

// S8 and S10
await open(page, '/settings/sites/site-tpg/edit');
const usageBefore = await page.getByRole('link', { name: /of 2,597/ }).innerText();
await name.fill('Panglima Hub');
await page.getByLabel('Latitude').fill('2.93');
await saveButton.click();
await settle(page, 900);
record('S10 moving the point keeps counts', (await page.getByRole('link', { name: /of 2,597/ }).innerText()) === usageBefore, usageBefore);
const header = (await page.locator('header').first().innerText()).includes('Panglima Hub');
await open(page, '/assets?q=TPG_C001');
const poles = (await page.locator('tbody').innerText()).includes('Panglima Hub');
await open(page, '/assets/inventory');
const devices = (await page.locator('main').first().innerText()).includes('Panglima Hub');
await open(page, '/assets/maps', 2500);
const maps = (await page.locator('main').first().innerText()).includes('Scope: Panglima Hub') && (await page.getByText('TPG_RT001', { exact: true }).count()) > 0;
await open(page, '/reports/executive-summary');
const report = /Based on 1 events, 0 cases and 15 devices\./.test(await page.locator('main').first().innerText());
record('S8 rename shows everywhere', header && poles && devices && maps && report, `header ${header}, assets ${poles}, devices ${devices}, Asset Maps ${maps}, report counts kept ${report}`);

// S11 second tab, S12 failure states
await open(page, '/settings/sites');
const second = await admin.context.newPage();
watch(second);
await open(second, '/settings/sites');
await page.getByRole('button', { name: 'User account menu' }).click();
await page.getByRole('menuitem', { name: 'Prototype tools' }).click();
await page.getByRole('button', { name: 'Add empty demo site' }).click();
await settle(page, 700);
record('S11 second tab updates', (await second.locator('[data-site-row]').count()) === 4, 'The other tab lists the new site.');
await page.getByRole('radiogroup', { name: 'Site failure injection' }).getByText('Next save fails').click();
await page.keyboard.press('Escape');
await settle(page, 400);
await page.getByRole('button', { name: 'Delete site Empty demo site' }).click();
await dialog.getByRole('button', { name: 'Delete site' }).click();
await settle(page);
const failed = (await dialog.getByText('Unable to save. Try again.').count()) === 1;
await dialog.getByRole('button', { name: 'Retry' }).first().click();
await settle(page);
record('S12 failure then retry', failed && (await page.locator('[data-site-row]').count()) === 3, 'Inline error, Retry deletes.');
await open(page, '/settings/sites/new');
await page.getByRole('button', { name: 'User account menu' }).click();
await page.getByRole('menuitem', { name: 'Prototype tools' }).click();
await page.getByRole('radiogroup', { name: 'Site failure injection' }).getByText('Next save conflicts').click();
await page.keyboard.press('Escape');
await settle(page, 400);
await name.fill('Conflict check');
await page.getByLabel('Latitude').fill('3');
await page.getByLabel('Longitude').fill('101');
await page.getByRole('button', { name: 'Create site' }).click();
await settle(page);
record('S12 create conflict', (await page.getByText('A site with this name was just created by someone else.').count()) === 1 && (await name.inputValue()) === 'Conflict check', 'Message shown, values kept.');

// S14 reset and checks
await open(page, '/settings/sites');
await page.getByRole('button', { name: 'User account menu' }).click();
await page.getByRole('menuitem', { name: 'Prototype tools' }).click();
await page.getByRole('button', { name: 'Reset data to seed' }).click();
await settle(page, 500);
await page.getByRole('button', { name: 'Run site checks' }).click();
await page.waitForSelector('text=/Site checks: \\d+ passed/');
const summary = await page.getByText(/Site checks: \d+ passed/).innerText();
const checks = (await page.getByRole('list', { name: 'Site check results' }).locator('li').allInnerTexts()).map((text) => text.replace(/\n+/g, ' | '));
record('Run site checks', summary.includes('0 failed') && checks.length === 14, summary);
await page.screenshot({ path: `${out}/sites_checks.png` });
await page.keyboard.press('Escape');
await settle(page, 300);
record('S11 reset updates the open page', (await page.locator('tbody').innerText()).includes('Teluk Panglima Garang'), 'Seed names are back.');
await admin.context.close();

// Roles
for (const role of ['Operator', 'Viewer']) {
  const other = await session(`${role} (sample)`);
  await open(other.page, '/settings/sites');
  const denied = (await other.page.getByText('You do not have access to this page.').count()) === 1;
  await open(other.page, '/settings/sites/new');
  const deniedNew = (await other.page.getByText('You do not have access to this page.').count()) === 1;
  await other.page.keyboard.press('Meta+k');
  await settle(other.page, 400);
  const listed = (await other.page.getByRole('option', { name: /^Sites/ }).count()) + (await other.page.getByRole('option', { name: /^Tag Management/ }).count());
  record(`S14 ${role} has no access`, denied && deniedNew && listed === 0, `access denied ${denied}, menu entries ${listed}`);
  await other.context.close();
}

// Map fallback: tiles blocked, fields stay usable (decision 9)
const offline = await session('Admin (sample)', 820, 'light');
await offline.context.route(/arcgisonline|openstreetmap/, (route) => route.abort());
await open(offline.page, '/settings/sites/new', 1800);
const fallback = (await offline.page.getByText('The map is not available right now. Enter the coordinates in the fields.').count()) === 1;
await offline.page.getByLabel('Name', { exact: true }).fill('No map site');
await offline.page.getByLabel('Latitude').fill('3.2');
await offline.page.getByLabel('Longitude').fill('101.2');
record('Map fallback keeps the fields usable', fallback && !(await offline.page.getByRole('button', { name: 'Create site' }).isDisabled()), 'Fallback shown, Create enabled.');
await offline.page.screenshot({ path: `${out}/sites_map_fallback_tablet.png`, fullPage: true });
await offline.context.close();

await writeFile(`${out}/sites_results.json`, JSON.stringify({ results, checks, errors }, null, 2));
for (const row of results) console.log(`${row.status} ${row.id}: ${row.note.slice(0, 160)}`);
console.log(`Console errors: ${errors.length}`);
if (errors.length) console.log(errors.slice(0, 5));
await browser.close();
if (results.some((row) => row.status === 'FAIL') || errors.length) process.exit(1);
