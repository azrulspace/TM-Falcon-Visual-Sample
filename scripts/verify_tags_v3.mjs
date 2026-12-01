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

const highTile = async (page) => Number((await page.getByTitle('Filter by High & Critical priority').innerText()).match(/(\d+)\s*$/)?.[1]);
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
const picker = (page) => page.getByRole('combobox', { name: 'Add a tag to this event' });
const card = (page) => page.getByTestId('event-tags-card');
const chipCount = (page, name) => card(page).getByRole('button', { name: new RegExp(`^${name}(, inactive)?\\. Show tag details`) }).count();

async function tfv333() {
  const S = 'TFV 333';
  const { page } = await session('Operator (sample)');
  await open(page, '/events/EVT-0254', 2500);
  await picker(page).fill('mon');
  await page.waitForTimeout(300);
  record(S, 'AC 1', (await page.getByRole('option', { name: /^monkey(?!s)/ }).count()) === 1, 'monkey suggested for mon.');
  await page.getByRole('option', { name: /^monkey\b/ }).first().click();
  await page.waitForTimeout(600);
  record(S, 'AC 2', (await chipCount(page, 'monkey')) === 1, 'monkey shows on the event.');
  const before = (await stored(page, 'falcon.tags.v1')).tags.length;
  await picker(page).fill('ladder');
  await page.waitForTimeout(300);
  const createLabel = (await page.getByRole('option', { name: 'Create "ladder"' }).count()) === 1;
  await picker(page).press('Enter');
  await page.waitForTimeout(600);
  const created = (await stored(page, 'falcon.tags.v1')).tags.find((tag) => tag.name === 'ladder');
  const other = await session('Admin (sample)');
  await other.context.addInitScript(() => sessionStorage.setItem('walk', '1'));
  await open(other.page, '/events/EVT-0233', 2500);
  await other.page.evaluate((doc) => localStorage.setItem('falcon.tags.v1', doc), JSON.stringify(await stored(page, 'falcon.tags.v1')));
  await other.page.reload();
  await other.page.waitForTimeout(2500);
  await picker(other.page).fill('ladd');
  await other.page.waitForTimeout(300);
  const nextUser = (await other.page.getByRole('option', { name: /^ladder/ }).count()) === 1;
  await other.context.close();
  record(S, 'AC 3', createLabel && created?.source === 'User created' && (await chipCount(page, 'ladder')) === 1 && nextUser && (await stored(page, 'falcon.tags.v1')).tags.length === before + 1, `option ${createLabel}, next user ${nextUser}`);
  await page.screenshot({ path: `${out}/tfv333_event_tags.png` });
  await picker(page).fill('MONKEY');
  await picker(page).press('Enter');
  await page.waitForTimeout(400);
  const notice = await card(page).innerText();
  record(S, 'AC 5', notice.includes('monkey is already on this event.') && (await chipCount(page, 'monkey')) === 1, 'Each tag shows once.');
  await open(page, '/events/EVT-0233', 2500);
  const tagsBefore = (await stored(page, 'falcon.tags.v1')).tags.length;
  await picker(page).fill('MONKEY');
  await picker(page).press('Enter');
  await page.waitForTimeout(600);
  record(S, 'AC 4', (await chipCount(page, 'monkey')) === 1 && (await stored(page, 'falcon.tags.v1')).tags.length === tagsBefore, 'Existing monkey added, no new tag.');
  await card(page).getByRole('button', { name: 'Remove tag monkey' }).click();
  await page.waitForTimeout(600);
  record(S, 'AC 6', (await chipCount(page, 'monkey')) === 0 && (await stored(page, 'falcon.tags.v1')).tags.some((tag) => tag.name === 'monkey' && tag.status === 'Active'), 'Gone from the event, kept in the tag list.');
  await open(page, '/events/EVT-0254', 2500);
  for (const name of ['theft', 'drone']) {
    await picker(page).fill(name);
    await picker(page).press('Enter');
    await page.waitForTimeout(500);
  }
  const header = await page.locator('main h1').first().locator('xpath=..').innerText();
  record(S, 'AC 7', /High/.test(header) && (await card(page).getByRole('button', { name: /Show tag details/ }).count()) >= 3, 'Three tags added, risk level still High.');
  await card(page).getByRole('button', { name: /^History \(\d+\)/ }).click();
  await page.waitForTimeout(600);
  const history = await page.getByTestId('risk-history-sheet').innerText();
  await page.screenshot({ path: `${out}/tfv333_history.png` });
  record(S, 'AC 11', history.includes('Tag added: drone') && history.includes('Operator (sample)') && /MYT/.test(history), history.replace(/\s+/g, ' ').slice(0, 160));
  await page.keyboard.press('Escape');
  await open(page, '/events/EVT-0249', 2500);
  await picker(page).fill('ladder');
  await picker(page).press('Enter');
  await page.waitForTimeout(400);
  record(S, 'AC 9', (await card(page).innerText()).includes('An event can have up to 20 tags.') && (await card(page).getByRole('button', { name: /Show tag details/ }).count()) === 20, '21st tag blocked.');
  await picker(page).fill('');
  await open(page, '/events/EVT-0233', 2500);
  await picker(page).fill('cctv present');
  await picker(page).press('Enter');
  await page.waitForTimeout(400);
  record(S, 'AC 10', (await card(page).innerText()).includes('This tag is deactivated') && (await chipCount(page, 'CCTV present')) === 0, 'Deactivated name adds nothing.');
  // Inbox
  const doc = await stored(page, 'falcon.tags.v1');
  const usage = (ids) => new Set(doc.eventLinks.filter((link) => ids.includes(link.tagId)).map((link) => link.eventId)).size;
  await open(page, '/events?tags=tag_monkey', 2500);
  record(S, 'AC 12', (await inboxCount(page)) === usage(['tag_monkey']), `${await inboxCount(page)} rows, ${usage(['tag_monkey'])} expected.`);
  await page.screenshot({ path: `${out}/tfv333_inbox_filter.png` });
  await open(page, '/events?tags=tag_monkey,tag_theft', 2500);
  record(S, 'AC 13', (await inboxCount(page)) === usage(['tag_monkey', 'tag_theft']), `${await inboxCount(page)} rows, union ${usage(['tag_monkey', 'tag_theft'])}.`);
  await open(page, '/events?tags=tag_monkey&priority=High', 2500);
  const levels = await page.locator('tbody tr').evaluateAll((rows) => rows.map((row) => row.innerText));
  record(S, 'AC 14', levels.length > 0 && levels.length < usage(['tag_monkey']) && levels.every((text) => /High/.test(text)), `${levels.length} High rows tagged monkey.`);
  await open(page, '/events?tags=tag_cctv_present', 2500);
  record(S, 'AC 15', (await inboxCount(page)) === usage(['tag_cctv_present']) && usage(['tag_cctv_present']) > 0, `${await inboxCount(page)} events keep CCTV present.`);
  const ladder = doc.tags.find((tag) => tag.name === 'ladder');
  await open(page, `/events?tags=${ladder.id}&priority=Low`, 2500);
  record(S, 'AC 16', (await page.getByText('No events have the selected tags.').count()) === 1, 'Empty state shown.');
  await open(page, '/events', 2500);
  const row0 = page.locator('tbody tr').first();
  record(S, 'Inbox column', (await row0.innerText()).includes('No tags') && (await page.getByRole('button', { name: /^Add tags to EVT/ }).count()) > 0 && (await page.getByRole('button', { name: /CCTV present inactive/ }).count()) > 0, 'No tags, Add tags action and the inactive chip.');
  const viewer = await session('Viewer (sample)');
  await open(viewer.page, '/events/EVT-0238', 2500);
  record(S, 'AC 8', (await chipCount(viewer.page, 'monkey')) === 1 && (await picker(viewer.page).count()) === 0 && (await card(viewer.page).getByRole('button', { name: /^Remove tag/ }).count()) === 0, 'Viewer sees chips only.');
  await viewer.context.close();
}

async function tfv342() {
  const S = 'TFV 342';
  const { page } = await session('Operator (sample)');
  await open(page, '/events', 2500);
  const highBefore = await highTile(page);
  await open(page, '/events/EVT-0258', 2500);
  await page.getByTestId('header-acknowledge-btn').click();
  await page.waitForTimeout(400);
  const dlg = dialog(page);
  const checked = await dlg.locator('input[type=radio]:checked').locator('xpath=..').innerText();
  record(S, 'AC 1', (await dlg.getByTestId('ack-ai-level').innerText()).includes('AI: High') && checked.trim() === 'High', `checked ${checked}`);
  await page.screenshot({ path: `${out}/tfv342_dialog.png` });
  await dlg.getByRole('button', { name: 'Acknowledge' }).click();
  await page.waitForTimeout(700);
  const header258 = await page.locator('main').first().innerText();
  record(S, 'AC 2', header258.includes('Acknowledged') && (await page.getByTestId('header-acknowledge-btn').isDisabled()), 'Acknowledged and stays High.');
  await open(page, '/events/EVT-0256', 2500);
  await page.getByTestId('header-acknowledge-btn').click();
  await page.waitForTimeout(300);
  await dialog(page).getByLabel('Low').check();
  await dialog(page).getByRole('button', { name: 'Acknowledge' }).click();
  await page.waitForTimeout(300);
  record(S, 'AC 3', (await dialog(page).innerText()).includes('Write a reason for the new risk level.'), 'Blocked.');
  await dialog(page).getByLabel(/Reason/).fill('The animal left and the cable is intact.');
  await dialog(page).getByRole('button', { name: 'Acknowledge' }).click();
  await page.waitForTimeout(700);
  const header = await page.locator('main h1').first().locator('xpath=..').innerText();
  record(S, 'AC 4', header.includes('Low') && header.includes('(AI: High)'), header.replace(/\s+/g, ' ').slice(0, 120));
  await page.screenshot({ path: `${out}/tfv342_acknowledged.png` });
  await page.getByTestId('risk-history-btn').click();
  await page.waitForTimeout(500);
  const history = await page.getByTestId('risk-history-sheet').innerText();
  record(S, 'AC 5', history.includes('AI: High, changed to Low by Operator. Reason: The animal left and the cable is intact.') && /MYT/.test(history), history.replace(/\s+/g, ' ').slice(0, 200));
  await page.keyboard.press('Escape');
  await open(page, '/events?priority=Low', 2500);
  record(S, 'AC 6', (await page.locator('tbody tr', { hasText: 'EVT-0256' }).count()) >= 1, 'EVT 0256 listed under Low.');
  await open(page, '/events?priority=High', 2500);
  const highRow = await page.locator('tbody tr', { hasText: 'EVT-0256' }).count();
  await open(page, '/events', 2500);
  const highAfter = await highTile(page);
  record(S, 'AC 7', highRow === 0 && highAfter === highBefore - 1, `High tile ${highBefore} then ${highAfter}.`);
  await open(page, '/events/EVT-0113', 2500);
  await page.getByTestId('header-acknowledge-btn').click();
  await page.waitForTimeout(300);
  const ai = await dialog(page).getByTestId('ack-ai-level').innerText();
  await dialog(page).getByLabel('Medium').check();
  await dialog(page).getByLabel(/Reason/).fill('Manual report checked on site.');
  await dialog(page).getByRole('button', { name: 'Acknowledge' }).click();
  await page.waitForTimeout(700);
  const header113 = await page.locator('main h1').first().locator('xpath=..').innerText();
  record(S, 'AC 8', ai.includes('AI: not rated') && header113.includes('Medium') && header113.includes('(AI: not rated)'), header113.replace(/\s+/g, ' ').slice(0, 120));
  await open(page, '/events/EVT-0215', 2500);
  const card215 = await page.getByTestId('risk-assessment-card').innerText();
  record(S, 'AC 9', (await page.getByTestId('header-acknowledge-btn').isDisabled()) && card215.includes('Your assessment') && card215.includes('Daniel Tan') && (await page.getByTestId('risk-adjust-btn').count()) === 0, 'Read only after acknowledge.');
  await page.screenshot({ path: `${out}/tfv342_read_only.png` });
  const viewer = await session('Viewer (sample)');
  await open(viewer.page, '/events/EVT-0255', 2500);
  const noHeader = (await viewer.page.getByTestId('header-acknowledge-btn').count()) === 0;
  await open(viewer.page, '/events/EVT-0215', 2500);
  const sees = (await viewer.page.locator('main h1').first().locator('xpath=..').innerText()).includes('(AI: High)');
  record(S, 'AC 10', noHeader && sees, `no control ${noHeader}, sees levels ${sees}`);
  await viewer.context.close();
}

if (!only || only === 'tfv334') await tfv334();
if (!only || only === 'tfv333') await tfv333();
if (!only || only === 'tfv342') await tfv342();

record('All', 'No console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await writeFile(`${out}/results${only ? `_${only}` : ''}.json`, JSON.stringify(results, null, 2));
await browser.close();
if (results.some((row) => row.status === 'FAIL')) process.exitCode = 1;
