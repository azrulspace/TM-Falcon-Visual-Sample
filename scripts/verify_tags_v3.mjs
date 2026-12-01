// Browser walk for tags on events (TFV 333, TFV 334, TFV 342). Start the dev server, then:
//   TAGS_URL=http://localhost:5173 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/verify_tags_v3.mjs [tfv334|tfv333|tfv342]
// Writes qa/tags_v3/results.json and screenshots. Every row prints PASS or FAIL with a note.
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const base = process.env.TAGS_URL || 'http://localhost:5173';
const only = process.argv[2];
const out = 'qa/tags_v3';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results = [];
const errors = [];
const record = (story, id, ok, note = '') => {
  results.push({ story, id, status: ok ? 'PASS' : 'FAIL', note: String(note).slice(0, 300) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${story} ${id} ${ok ? '' : String(note).slice(0, 400)}`);
};

async function session(account = 'Admin (sample)', width = 1440) {
  const context = await browser.newContext({ viewport: { width, height: 950 } });
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  await context.addInitScript((label) => {
    if (!sessionStorage.getItem('walk')) {
      localStorage.clear();
      localStorage.setItem('ds_account', label);
      sessionStorage.setItem('walk', '1');
    }
  }, account);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && !/Failed to load resource|tile|WebGL|AJAXError/i.test(message.text()) && errors.push(message.text().slice(0, 300)));
  return { context, page };
}
const open = async (page, path, ms = 1800) => {
  await page.goto(base + path);
  await page.waitForTimeout(ms);
};
const dialog = (page) => page.locator('[data-slot=dialog-content], [data-slot=sheet-content]').last();
const rowsOf = (page) => page.locator('[data-tag-row]');
const inboxCount = async (page) => Number(((await page.locator('main').first().innerText()).match(/Showing \d+ to \d+ of (\d+)/) ?? [])[1] ?? (await page.locator('tbody tr').count()));

async function tfv334() {
  const S = 'TFV 334';
  const { page } = await session('Admin (sample)');
  await open(page, '/settings/tags');
  await page.getByRole('button', { name: 'Toggle sidebar navigation' }).click();
  await page.waitForTimeout(600);
  const links = await page.locator('a[href^="/settings/"]').evaluateAll((items) => items.map((item) => `${item.getAttribute('href')}|${item.getAttribute('aria-current') ?? ''}`));
  const sitesAt = links.findIndex((link) => link.startsWith('/settings/sites|'));
  record(S, 'AC 1', sitesAt >= 0 && links[sitesAt + 1]?.startsWith('/settings/tags|'), links.join(' '));
  record(S, 'AC 2', links.includes('/settings/tags|page') && (await page.getByRole('heading', { name: 'Tag Management' }).count()) === 1, 'Active item and page title.');
  await page.getByRole('button', { name: 'Toggle sidebar navigation' }).click();
  const main = await page.locator('main').first().innerText();
  const header = await page.locator('thead').first().innerText();
  const count = Number((main.match(/(\d+) tags/) ?? [])[1]);
  const parts = {
    header: main.includes('Keep tags consistent across events.'),
    columns: /NAME[\s\S]*SOURCE[\s\S]*EVENTS[\s\S]*STATUS[\s\S]*LAST CHANGED/.test(header) && !/ASSETS|USED ON/.test(header),
    count: count === 24,
    filters: (await page.getByRole('searchbox', { name: 'Search tags' }).count()) === 1 && (await page.getByRole('combobox', { name: 'Source' }).count()) === 1 && (await page.getByRole('combobox', { name: 'Status' }).count()) === 1 && (await page.getByRole('combobox', { name: /Site/ }).count()) >= 1,
    pagination: /Showing 1 to 24 of 24 tags/.test(main.replace(/\s+/g, ' ')),
  };
  record(S, 'AC 5', Object.values(parts).every(Boolean), JSON.stringify(parts));
  await page.screenshot({ path: `${out}/tfv334_list.png` });
  // Events count link equals the inbox rows
  const monkeyRow = page.locator('[data-tag-row=tag_monkey]');
  const monkeyCount = Number(await monkeyRow.getByRole('link').first().innerText());
  await monkeyRow.getByRole('link').first().click();
  await page.waitForTimeout(1800);
  const inboxRows = await inboxCount(page);
  record(S, 'Events link', page.url().includes('/events?tags=tag_monkey') && inboxRows === monkeyCount, `${monkeyCount} in Tag Management, ${inboxRows} in the inbox.`);
  await open(page, '/settings/tags');
  await page.getByLabel('Search tags').fill('zzz');
  await page.waitForTimeout(600);
  const empty = (await page.getByText('No tags match your search.').count()) === 1 && (await page.getByRole('button', { name: 'Clear filters' }).count()) > 0;
  await page.getByLabel('Search tags').fill('mon');
  await page.waitForTimeout(600);
  record(S, 'AC 6', empty && (await rowsOf(page).count()) === 2, 'Empty state, then monkey and monkeys.');
  // AC 7 create
  await page.getByLabel('Search tags').fill('');
  await page.getByRole('button', { name: 'Create tag' }).first().click();
  await page.waitForTimeout(400);
  const createText = await dialog(page).innerText();
  await dialog(page).getByLabel('Tag name').fill('nest box');
  await dialog(page).getByRole('button', { name: 'Create tag' }).click();
  await page.waitForTimeout(800);
  const created = (await page.locator('[data-tag-row]', { hasText: 'nest box' }).count()) === 1;
  await page.screenshot({ path: `${out}/tfv334_created.png` });
  await open(page, '/events/EVT-0254', 2500);
  const picker = page.getByRole('combobox', { name: 'Add a tag to this event' });
  await picker.fill('nest');
  await page.waitForTimeout(400);
  const suggested = (await page.getByRole('option', { name: /nest box/ }).count()) === 1;
  record(S, 'AC 7', createText.includes('New tags are active at once and can be used on events.') && createText.includes('0 of 40') && created && suggested, `Listed ${created}, suggested ${suggested}.`);
  // AC 8 duplicate any case
  await open(page, '/settings/tags');
  await page.getByRole('button', { name: 'Create tag' }).first().click();
  await dialog(page).getByLabel('Tag name').fill('MONKEY');
  await page.waitForTimeout(300);
  const dupe = await dialog(page).innerText();
  await dialog(page).getByLabel('Tag name').fill('x'.repeat(41));
  await page.waitForTimeout(200);
  const tooLong = (await dialog(page).innerText()).includes('Tag names can have up to 40 characters.');
  await dialog(page).getByLabel('Tag name').fill('');
  await dialog(page).getByRole('button', { name: 'Create tag' }).click();
  await page.waitForTimeout(200);
  const emptyName = (await dialog(page).innerText()).includes('Enter a tag name.');
  record(S, 'AC 8', dupe.includes('A tag with this name already exists.') && dupe.includes('View monkey') && tooLong && emptyName, dupe.replace(/\s+/g, ' ').slice(0, 200));
  await page.keyboard.press('Escape');
  // AC 9 rename
  await page.click('#tag-actions-tag_person');
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await page.waitForTimeout(300);
  const renameText = await dialog(page).innerText();
  await dialog(page).getByLabel('Tag name').fill('pedestrian');
  await dialog(page).getByRole('button', { name: 'Rename' }).click();
  await page.waitForTimeout(800);
  await open(page, '/events/EVT-0238', 2500);
  const renamedChip = (await page.getByRole('button', { name: /^pedestrian\. Show tag details/ }).count()) > 0;
  record(S, 'AC 9', /This changes the name on \d+ events?\./.test(renameText) && renamedChip, renameText.split('\n')[1]);
  // AC 10 and AC 11 merge, where one event has both
  await open(page, '/settings/tags');
  await rowsOf(page).filter({ hasText: /^monkeys/ }).first().getByRole('checkbox').click();
  await page.locator('[data-tag-row=tag_monkey]').getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Merge selected' }).click();
  await page.waitForTimeout(400);
  await dialog(page).getByLabel(/monkey\b/).first().check().catch(() => {});
  const preview = await dialog(page).innerText();
  await page.screenshot({ path: `${out}/tfv334_merge.png` });
  await dialog(page).getByRole('button', { name: 'Merge tags' }).click();
  await page.waitForTimeout(900);
  const toast = await page.locator('body').innerText();
  await open(page, '/events/EVT-0235', 2500);
  const chips = await page.getByRole('button', { name: /^monkey\. Show tag details/ }).count();
  record(S, 'AC 10', /\d+ events? will use monkey\. Events that have more than one of these tags will show it once\./.test(preview) && toast.includes('Merged 2 tags into monkey.'), preview.replace(/\s+/g, ' ').slice(-160));
  record(S, 'AC 11', chips === 1, `EVT 0235 had monkey and monkeys, now shows monkey ${chips} time.`);
  // AC 12 deactivate
  await open(page, '/settings/tags');
  await page.click('#tag-actions-tag_theft');
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  await page.waitForTimeout(300);
  const deactivateText = await dialog(page).innerText();
  await dialog(page).getByRole('button', { name: 'Deactivate' }).click();
  await page.waitForTimeout(800);
  await open(page, '/events/EVT-0236', 2500);
  const kept = (await page.getByRole('button', { name: /^theft, inactive\. Show tag details/ }).count()) > 0;
  await page.getByRole('combobox', { name: 'Add a tag to this event' }).fill('theft');
  await page.waitForTimeout(300);
  const notOffered = (await page.getByRole('option', { name: /^theft/ }).count()) === 0 && (await page.locator('main').first().innerText()).includes('This tag is deactivated');
  record(S, 'AC 12', deactivateText.includes('theft will no longer be suggested. Existing events keep it.') && kept && notOffered, `kept ${kept}, not offered ${notOffered}`);
  // AC 13 delete in use
  await open(page, '/settings/tags');
  await page.click('#tag-actions-tag_construction');
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.waitForTimeout(300);
  const deleteText = await dialog(page).innerText();
  await page.screenshot({ path: `${out}/tfv334_delete_blocked.png` });
  record(S, 'AC 13', /construction is used by \d+ events? and cannot be deleted\./.test(deleteText) && ['Close', 'Deactivate instead', 'Merge instead'].every((label) => deleteText.includes(label)), deleteText.replace(/\s+/g, ' ').slice(0, 200));
  await page.keyboard.press('Escape');
  // AC 14 history
  await page.getByRole('tab', { name: 'History' }).click();
  await page.waitForTimeout(800);
  const history = await page.locator('main').first().innerText();
  await page.screenshot({ path: `${out}/tfv334_history.png` });
  record(
    S,
    'AC 14',
    history.includes('Renamed') && history.includes('person') && history.includes('pedestrian') && /monkey \(\d+ events?\)/.test(history) && history.includes('Deactivated') && history.includes('Inactive') && history.includes('Admin (sample)') && /\d{1,2} \w{3} \d{4}/.test(history),
    history.replace(/\s+/g, ' ').slice(0, 300),
  );
  // AC 3 and AC 4 roles, Operator edits
  const viewer = await session('Viewer (sample)');
  await open(viewer.page, '/events');
  await viewer.page.getByRole('button', { name: 'Toggle sidebar navigation' }).click();
  await viewer.page.waitForTimeout(600);
  const viewerLinks = await viewer.page.locator('a[href="/settings/tags"]').count();
  await open(viewer.page, '/settings/tags');
  record(S, 'AC 3', viewerLinks === 0, 'Viewer sidebar has no Tag Management.');
  record(S, 'AC 4', (await viewer.page.getByText('You do not have access to this page.').count()) === 1, 'Access denied on the URL.');
  await viewer.context.close();
  const operator = await session('Operator (sample)');
  await open(operator.page, '/settings/tags');
  const operatorOk = (await operator.page.getByRole('button', { name: 'Create tag' }).count()) > 0 && (await operator.page.locator('#tag-actions-tag_monkey').count()) === 1;
  record(S, 'Operator edits', operatorOk, 'Operator sees Create tag and row actions.');
  await operator.context.close();
}

if (!only || only === 'tfv334') await tfv334();

record('All', 'No console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await writeFile(`${out}/results${only ? `_${only}` : ''}.json`, JSON.stringify(results, null, 2));
await browser.close();
if (results.some((row) => row.status === 'FAIL')) process.exitCode = 1;
