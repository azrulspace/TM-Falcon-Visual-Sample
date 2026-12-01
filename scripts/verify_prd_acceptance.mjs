// Walks every acceptance criterion of the three PRD stories (docs/US 01 and US 02) in the browser.
// Start the dev server first, then run (asset criteria use the Asset tab and asset detail):
//   TAGS_URL=http://localhost:5173 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/verify_prd_acceptance.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const base = process.env.TAGS_URL || 'http://localhost:5173';
const out = 'qa/prd';
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
const errors = [];
const record = (story, id, scenario, pass, note) => results.push({ story, id, scenario, status: pass ? 'PASS' : 'FAIL', note });
const settle = (page, ms = 800) => page.waitForTimeout(ms);
const open = async (page, path, ms = 1500) => {
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(ms);
};
async function session(account) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  // The web font comes from another host and can stall the first load, so walks skip it.
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  await context.addInitScript((name) => {
    if (!sessionStorage.getItem('verify_init')) {
      localStorage.clear();
      localStorage.setItem('ds_account', name);
      sessionStorage.setItem('verify_init', '1');
    }
  }, account);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    // The nativeButton warning comes from the older report switcher, which this work does not change.
    if (message.type() === 'error' && !/Failed to load resource|AJAXError|tile|WebGL|ReportSwitcherCombobox/i.test(message.text())) errors.push(message.text());
  });
  return { context, page };
}
const dialogOf = (page) => page.locator('[data-slot=dialog-content]');
const assetCard = (page) => page.locator('section[aria-labelledby^=tags-heading]');
const riskCard = (page) => page.locator('section[aria-labelledby^=risk-heading]');
const assetHistory = (page) => page.locator('section[aria-label="Timeline"]');
// Asset codes of the ids that carry the seeded tags
const { generateAssets } = await import('../src/features/assets/mockData.ts');
const codeOf = new Map(generateAssets().map((asset) => [asset.id, asset.code]));
const codes = (...ids) => ids.map((id) => codeOf.get(id)).sort();
// Expected rows come from the seed, so the sample rows are counted too
const { buildSeed, SEED_EVENTS } = await import('../src/features/tags/seed.ts');
const seed = buildSeed();
const assetsWith = (tagId) => seed.assetLinks.filter((link) => link.tagId === tagId).map((link) => link.assetId);
const eventsWith = (tagId) => seed.eventLinks.filter((link) => link.tagId === tagId).map((link) => link.eventId);
const eventHistory = async (page) => {
  await eventCard(page).getByRole('button', { name: /^History \(\d+\)$/ }).click();
  await settle(page, 500);
  const text = await page.locator('[data-testid=risk-history-sheet]').innerText();
  await page.keyboard.press('Escape');
  await settle(page, 300);
  return text;
};
const ASSET = /\b(?:TPG|BRA)_[A-Z0-9_]+/;
async function historyOf(page, id) {
  await open(page, `/assets/${id}?tab=timeline`);
  return assetHistory(page).innerText();
}
const eventCard = (page) => page.locator('section[aria-labelledby^=event-tags]');
const rowIds = async (page, pattern) => (await page.locator('tbody tr').allInnerTexts()).map((text) => text.match(pattern)?.[0]).filter(Boolean);
async function addAssetTags(page, names) {
  await assetCard(page).getByRole('button', { name: 'Add tags' }).click();
  const input = dialogOf(page).getByRole('combobox');
  for (const name of names) {
    await input.fill(name);
    await input.press('Enter');
  }
  await dialogOf(page).getByRole('button', { name: /^Add \d+ tags?$/ }).click();
  await settle(page);
}
async function chipPopover(page, scope, name) {
  await scope.getByRole('button', { name: new RegExp(`^${name}.*Show tag details`) }).first().click();
  const text = await page.locator('[data-slot=popover-content]').innerText();
  await page.keyboard.press('Escape');
  await settle(page, 200);
  return text.replace(/\s+/g, ' ');
}

// US 02 Tag Management
const US2 = 'US 02';
{
  const { context, page } = await session('Admin (sample)');
  await open(page, '/overview');
  await page.getByRole('button', { name: 'Toggle sidebar navigation' }).click();
  await settle(page, 500);
  const nav = page.locator('aside').first();
  if (!(await nav.getByText('Tag Management').count())) await nav.getByText('Settings', { exact: true }).click();
  await settle(page, 300);
  const navText = await nav.innerText();
  record(US2, 'AC 1', 'Admin expands the sidebar group', /Sites\s*\n\s*Tag Management/.test(navText), 'Settings group (renamed from Administration) lists Sites, then Tag Management.');
  await nav.getByText('Tag Management').click();
  await settle(page, 1200);
  const current = await nav.locator('[aria-current=page]').allInnerTexts();
  record(US2, 'AC 2', 'Admin clicks Tag Management', page.url().includes('/settings/tags') && current.some((text) => text.includes('Tag Management')), `Active item: ${current.join(', ')}.`);
  await page.screenshot({ path: `${out}/us02_sidebar.png` });
  await open(page, '/settings/tags');
  const counts = await page.locator('[data-tag-row=tag_monkey] a').count();
  record(US2, 'AC 5', 'Admin opens Tag Management', counts === 2 && (await page.getByLabel('Source').count()) === 1 && (await page.getByText(/^\d+ tags$/).count()) === 1 && (await page.getByText('Rows per page').count()) === 1, 'Asset and event counts, filters, record count and pagination.');
  await page.fill('input[aria-label="Search tags"]', 'drone');
  await settle(page, 600);
  const found = await page.locator('[data-tag-row]').count();
  await page.fill('input[aria-label="Search tags"]', 'nothing here');
  await settle(page, 600);
  record(US2, 'AC 6', 'Admin searches for a tag', found === 1 && (await page.getByText('No tags match your search.').count()) === 1, 'One match, then the empty state.');
  await open(page, '/settings/tags');
  await page.click('#create-tag-button');
  await dialogOf(page).getByRole('textbox', { name: 'Tag name' }).fill('MONKEY');
  record(US2, 'AC 8', 'Admin creates a tag that exists in any letter case', (await dialogOf(page).getByText('A tag with this name already exists.').count()) === 1, 'Rejected with a clear message.');
  await dialogOf(page).getByRole('textbox', { name: 'Tag name' }).fill('ladder');
  await dialogOf(page).getByRole('button', { name: 'Create tag' }).click();
  await settle(page);
  const listed = (await page.locator('[data-tag-row]', { hasText: 'ladder' }).count()) === 1;
  await open(page, '/assets/TGP_P006');
  await assetCard(page).getByRole('button', { name: 'Add tags' }).click();
  await dialogOf(page).getByRole('combobox').fill('ladd');
  await settle(page, 300);
  record(US2, 'AC 7', 'Admin creates a tag', listed && (await page.getByRole('option', { name: /ladder/ }).count()) === 1, 'In the list and in the asset tag picker.');
  await open(page, '/settings/tags?q=person');
  await page.click('#tag-actions-tag_person');
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await dialogOf(page).getByRole('textbox', { name: 'Tag name' }).fill('pedestrian');
  await dialogOf(page).getByRole('button', { name: 'Rename' }).click();
  await settle(page);
  const seen = [];
  for (const asset of ['TGP_P007', 'TGP_P002']) {
    await open(page, `/assets/${asset}`);
    const text = await assetCard(page).innerText();
    seen.push(text.includes('pedestrian') && !/\bperson\b/.test(text));
  }
  record(US2, 'AC 9', 'Admin renames a tag', seen.every(Boolean), 'Both assets that used person show pedestrian.');
  await open(page, '/settings/tags?q=monkeys');
  await page.click('#tag-actions-tag_monkeys');
  await page.getByRole('menuitem', { name: 'Merge into another tag' }).click();
  await dialogOf(page).locator('select').selectOption({ label: 'monkey' });
  await dialogOf(page).getByRole('button', { name: 'Merge tags' }).click();
  await settle(page);
  const once = [];
  for (const asset of ['TGP_P004', 'AST-001']) {
    await open(page, `/assets/${asset}`);
    const chips = await assetCard(page).getByRole('button', { name: /^monkey, ?|^monkey\. / }).count();
    const stale = await assetCard(page).getByText('monkeys', { exact: true }).count();
    once.push({ asset, chips, stale });
  }
  record(US2, 'AC 10', 'Admin merges two tags', once.every((item) => item.chips === 1 && item.stale === 0), once.map((item) => `${item.asset} shows monkey ${item.chips} time`).join(', '));
  record(US2, 'AC 11', 'Admin merges tags where one asset has both', once[0].chips === 1, 'TGP_P004 had both and ends with one tag.');
  await open(page, '/settings/tags?q=theft');
  await page.click('#tag-actions-tag_theft');
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  await dialogOf(page).getByRole('button', { name: 'Deactivate', exact: true }).click();
  await settle(page);
  await open(page, '/assets/TGP_P006');
  await assetCard(page).getByRole('button', { name: 'Add tags' }).click();
  await dialogOf(page).getByRole('combobox').fill('theft');
  await settle(page, 300);
  const offered = await page.getByRole('option', { name: /^theft/ }).count();
  await open(page, '/assets/TGP_P001');
  record(US2, 'AC 12', 'Admin deactivates a tag', offered === 0 && (await assetCard(page).innerText()).includes('theft'), 'Not offered, existing assets keep it.');
  await open(page, '/settings/tags');
  await page.click('#tag-actions-tag_construction');
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const blocked = await dialogOf(page).locator('[data-slot=dialog-description]').innerText();
  record(US2, 'AC 13', 'Admin deletes a tag in use', /cannot be deleted/.test(blocked), `Agreed prototype rule: blocked. "${blocked}"`);
  await page.keyboard.press('Escape');
  const mergedHistory = await historyOf(page, 'TGP_P004');
  const renamedHistory = await historyOf(page, 'TGP_P007');
  record(US2, 'FR history', 'Merges and renames reflected in asset history', mergedHistory.includes('monkeys') && renamedHistory.includes('person'), 'The asset history still names the earlier tag.');
  await open(page, '/settings/tags?tab=history');
  const rows = await page.locator('tbody tr').allInnerTexts();
  const complete = ['Renamed', 'Merged', 'Deactivated', 'Created'].every((action) => rows.some((row) => row.includes(action) && row.includes('Admin (sample)') && /\d{4}, \d\d:\d\d/.test(row)));
  record(US2, 'AC 14', 'Any change is made', complete && rows.some((row) => row.includes('person') && row.includes('pedestrian')), 'Who, when, before and after in History.');
  await page.screenshot({ path: `${out}/us02_history.png` });
  await context.close();
}
for (const role of ['Operator', 'Viewer']) {
  const { context, page } = await session(`${role} (sample)`);
  await open(page, '/overview');
  await page.keyboard.press('Meta+k');
  await settle(page, 400);
  const hidden = (await page.getByRole('option', { name: /^Tag Management/ }).count()) === 0;
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Toggle sidebar navigation' }).click();
  await settle(page, 400);
  const sidebar = await page.locator('aside').first().innerText();
  record(US2, `AC 3 ${role}`, 'Non Admin user views the sidebar', hidden && !sidebar.includes('Tag Management'), 'Item not shown.');
  await open(page, '/settings/tags');
  record(US2, `AC 4 ${role}`, 'Non Admin user enters the URL directly', (await page.getByText('You do not have access to this page.').count()) === 1, 'Access denied.');
  await context.close();
}

// US 01 Tags assets and record risk level
const US1 = 'US 01 assets';
{
  const { context, page } = await session('Operator (sample)');
  await open(page, '/assets/TGP_P006');
  await addAssetTags(page, ['construction']);
  const popover = await chipPopover(page, assetCard(page), 'construction');
  record(US1, 'AC 1', 'Adds a tag from the starting list', popover.includes('Tag source Starting list') && popover.includes('Source Manual'), 'Shown on the asset, source Manual.');
  await addAssetTags(page, ['owl decoy']);
  record(US1, 'AC 2', 'Enters a free text tag', (await assetCard(page).innerText()).includes('owl decoy'), 'Saved and shown.');
  await addAssetTags(page, ['monkey', 'theft']);
  const three = await assetCard(page).innerText();
  record(US1, 'AC 3', 'Adds several tags', ['monkey', 'theft'].every((name) => three.includes(name)), 'Both saved in one action.');
  const before = await riskCard(page).innerText();
  record(US1, 'AC 14', 'Asset not reviewed', before.includes('Not reviewed'), 'Shows Not reviewed.');
  await assetCard(page).getByRole('button', { name: 'Remove tag theft' }).click();
  await settle(page);
  record(US1, 'AC 4', 'Removes a tag', (await assetCard(page).getByRole('button', { name: /^theft/ }).count()) === 0, 'Gone from the asset.');
  record(US1, 'AC 12', 'Tags added or removed', (await riskCard(page).innerText()).includes('Not reviewed'), 'Still Not reviewed after adding and removing tags.');
  await riskCard(page).getByRole('button', { name: 'Review risk' }).click();
  await dialogOf(page).getByText('Medium', { exact: true }).click();
  await dialogOf(page).getByText('I have reviewed this asset and confirm this risk level.').click();
  await dialogOf(page).getByRole('button', { name: 'Confirm and save' }).click();
  await settle(page);
  const reviewed = await riskCard(page).innerText();
  record(US1, 'AC 11', 'Reviews, selects a level and acknowledges', reviewed.includes('Medium') && /Last reviewed \d+ \w+ \d{4} by Operator \(sample\)/.test(reviewed), 'Saved with date and user.');
  const historyText = await historyOf(page, 'TGP_P006');
  await open(page, '/assets/TGP_P006');
  record(US1, 'AC 13', 'A tag or risk level is changed', ['Tag added: owl decoy', 'Tag removed: theft', 'Risk reviewed: Medium', 'Operator (sample)'].every((text) => historyText.includes(text)), 'Who and when in the asset history.');
  // Detection
  const detect = async (asset, tag) => {
    await page.getByRole('button', { name: 'User account menu' }).click();
    await page.getByRole('menuitem', { name: 'Prototype tools' }).click();
    const selects = page.locator('section', { hasText: 'Simulate device detection' }).locator('select');
    await selects.nth(0).selectOption(asset);
    await selects.nth(1).selectOption({ label: tag });
    await page.getByRole('button', { name: 'Detect as System' }).click();
    await settle(page);
    await page.keyboard.press('Escape');
    await settle(page, 400);
  };
  await detect('TGP_P006', 'fence damage');
  const detected = await chipPopover(page, assetCard(page), 'fence damage');
  record(US1, 'AC 8', 'A device detects a deterrent', detected.includes('Source Device detected') && detected.includes('Added by System'), 'Added automatically, marked Device detected (simulated feed).');
  await detect('TGP_P006', 'fence damage');
  record(US1, 'AC 9', 'Detected again', (await assetCard(page).getByRole('button', { name: /^fence damage/ }).count()) === 1, 'No duplicate.');
  record(US1, 'AC 10', 'No longer detected', (await chipPopover(page, assetCard(page), 'fence damage')).includes('Last detected'), 'Agreed prototype rule: the tag stays with its last detected date.');
  record(US1, 'AC 12 detection', 'Device tags do not change risk', (await riskCard(page).innerText()).includes('Medium'), 'Still Medium.');
  record(US1, 'AC 13 System', 'Detection recorded', (await historyOf(page, 'TGP_P006')).includes('System'), 'System is the actor.');
  await open(page, '/assets/TGP_P006');
  await assetCard(page).getByRole('button', { name: 'Remove tag fence damage' }).click();
  await settle(page);
  record(US1, 'FR 9', 'Removes a device detected tag', (await assetCard(page).getByRole('button', { name: /^fence damage/ }).count()) === 0, 'Agreed prototype rule: Operator or Admin can remove it.');
  // Filters
  await open(page, '/assets?tags=tag_theft');
  const theft = await rowIds(page, ASSET);
  record(US1, 'AC 6', 'Filters by a tag', theft.sort().join() === codes(...assetsWith('tag_theft')).join(), `Rows: ${theft.join(', ')}.`);
  await open(page, '/assets?tags=tag_theft,tag_drone');
  const any = (await rowIds(page, ASSET)).sort();
  await open(page, '/assets?tags=tag_theft,tag_drone&tagMatch=all');
  const all = (await rowIds(page, ASSET)).sort();
  record(US1, 'AC 7', 'Filters by several tags', any.length > all.length && all.every((id) => any.includes(id)) && all.join() === codes(...assetsWith('tag_theft').filter((id) => assetsWith('tag_drone').includes(id))).join(), `Any: ${any.join(', ')}. All: ${all.join(', ')}.`);
  // Bulk
  const bar = page.getByRole('region', { name: 'Bulk actions toolbar' });
  const bulk = async (operation, tag) => {
    await bar.getByRole('button', { name: operation }).click();
    await dialogOf(page).getByRole('combobox').fill(tag);
    await dialogOf(page).getByRole('combobox').press('Enter');
    await settle(page, 300);
  };
  await open(page, '/assets?tags=tag_theft');
  await page.getByRole('checkbox', { name: 'Select all rows on this page' }).click();
  await bulk('Add tag', 'fence damage');
  await dialogOf(page).getByRole('button', { name: 'Add tag', exact: true }).click();
  await settle(page);
  await dialogOf(page).getByRole('button', { name: 'Done' }).click();
  await settle(page, 300);
  await bulk('Add tag', 'monkeys');
  const line = await dialogOf(page).locator('p[aria-live=polite]').last().innerText();
  await dialogOf(page).getByRole('button', { name: 'Add tag', exact: true }).click();
  await settle(page);
  const summary = (await dialogOf(page).innerText()).replace(/\s+/g, ' ');
  record(US1, 'AC 18', 'Some assets at the tag limit', /Skipped [1-9]\d* assets?/.test(summary) && summary.includes(`${codeOf.get('TGP_P002')} (At the tag limit)`) && /Added to [1-9]\d* assets?/.test(summary), `${line} Result: the rest added, ${codeOf.get('TGP_P002')} skipped with the reason.`);
  await page.screenshot({ path: `${out}/us01_bulk_limit.png` });
  await dialogOf(page).getByRole('button', { name: 'Done' }).click();
  await settle(page, 300);
  await bulk('Add tag', 'monkey');
  await dialogOf(page).getByRole('button', { name: 'Add tag', exact: true }).click();
  await settle(page);
  const already = (await dialogOf(page).innerText()).replace(/\s+/g, ' ');
  record(US1, 'AC 17', 'Some assets already have the tag', /Already tagged \d assets?/.test(already), already.match(/Added to.*?Skipped \d+ assets?\./)?.[0] ?? already.slice(0, 120));
  await dialogOf(page).getByRole('button', { name: 'Done' }).click();
  await open(page, '/assets/TGP_P007');
  const marked = await chipPopover(page, assetCard(page), 'monkey');
  record(US1, 'AC 15', 'Adds a tag to several assets', marked.includes('Source Manual'), 'Added to each, marked Manual.');
  await historyOf(page, 'TGP_P007');
  await assetHistory(page).getByRole('button', { name: 'Part of a bulk action' }).first().click();
  record(US1, 'AC 21', 'Bulk action is applied', (await dialogOf(page).innerText()).includes('Requested'), 'Each asset history links to one bulk record.');
  await page.keyboard.press('Escape');
  await open(page, '/assets?tags=tag_theft');
  await page.getByRole('checkbox', { name: 'Select all rows on this page' }).click();
  await bulk('Remove tag', 'drone');
  await dialogOf(page).getByRole('button', { name: 'Remove tag', exact: true }).click();
  await settle(page);
  const removal = (await dialogOf(page).innerText()).replace(/\s+/g, ' ');
  const both16 = assetsWith('tag_theft').filter((id) => assetsWith('tag_drone').includes(id)).length;
  const without16 = assetsWith('tag_theft').length - both16;
  record(US1, 'AC 16', 'Removes a tag from several assets', new RegExp(`Removed from ${both16} assets?`).test(removal) && new RegExp(`${without16} assets? did not have this tag and were not changed`).test(removal), 'Removed where present, others unaffected.');
  await dialogOf(page).getByRole('button', { name: 'Done' }).click();
  await open(page, '/assets');
  await page.getByRole('checkbox', { name: 'Select all rows on this page' }).click();
  await page.getByRole('button', { name: /Select all [\d,]+ matching this filter/ }).click();
  const selected = (await bar.innerText()).match(/([\d,]+) selected/)?.[1].replace(/,/g, '');
  await bar.getByRole('button', { name: 'Add tag' }).click();
  record(US1, 'AC 19', 'Selects all assets matching a filter', (await dialogOf(page).getByRole('heading', { name: `Add tag to ${selected} assets` }).count()) === 1, `The dialog names the total (${selected}) before applying.`);
  record(US1, 'AC 20', 'More than the maximum', (await dialogOf(page).getByText('You can change up to 100 assets at a time. Narrow your selection.').count()) === 1, 'Blocked with the message.');
  await context.close();
}
{
  const { context, page } = await session('Viewer (sample)');
  await open(page, '/assets/TGP_P001');
  const controls = (await page.getByRole('button', { name: 'Add tags' }).count()) + (await page.getByRole('button', { name: /^Remove tag/ }).count()) + (await page.getByRole('button', { name: 'Review risk' }).count());
  const text = await page.locator('main').first().innerText();
  record(US1, 'AC 5', 'Any other user opens an asset', controls === 0 && text.includes('monkey') && text.includes('High'), 'Sees tags and risk, no controls.');
  await context.close();
}

// US 01 Tag events
const US3 = 'US 01 events';
{
  const { context, page } = await session('Operator (sample)');
  const box = () => eventCard(page).getByRole('combobox');
  const tags = () => eventCard(page).getByRole('list', { name: 'Tags on this event' });
  const add = async (name) => {
    await box().fill(name);
    await box().press('Enter');
    await settle(page);
  };
  await open(page, '/events/EVT-0001');
  await box().fill('mon');
  await settle(page, 300);
  const suggested = await page.getByRole('option').allInnerTexts();
  record(US3, 'AC 1', 'Types mon and monkey exists', suggested.some((text) => /^monkey(\s|Starting)/.test(text)), 'monkey is suggested.');
  await box().fill('e');
  await settle(page, 300);
  const many = (await page.getByRole('option').allInnerTexts()).filter((text) => !text.startsWith('Create "'));
  record(US3, 'FR 3', 'Suggestions while typing', many.length === 8 && many.every((text) => text.toLowerCase().includes('e')), `${many.length} suggestions for the letter e.`);
  await box().fill('x'.repeat(41));
  await settle(page, 300);
  const tooLong = (await page.getByRole('option', { name: /^Create "/ }).count()) === 0 || (await box().inputValue()).length <= 40;
  record(US3, 'FR 6', 'Name longer than 40 characters', tooLong, 'A name over 40 characters cannot be created.');
  await box().fill('mon');
  await settle(page, 300);
  await page.getByRole('option').filter({ hasText: 'Starting list' }).first().click();
  await settle(page);
  record(US3, 'AC 2', 'Picks monkey', (await tags().innerText()).includes('monkey'), 'Shown on the event.');
  await add('zipline');
  await open(page, '/events/EVT-0002');
  await box().fill('zip');
  await settle(page, 300);
  const next = (await page.getByRole('option', { name: /zipline/ }).count()) >= 1;
  await open(page, '/events/EVT-0001');
  record(US3, 'AC 3', 'Types a new name and saves', next && (await tags().innerText()).includes('zipline'), 'Created, shown, and suggested on another event.');
  await open(page, '/events/EVT-0002');
  await add('MONKEY');
  const added = await tags().innerText();
  await open(page, '/events/EVT-0001', 1200);
  record(US3, 'AC 4', 'Types MONKEY when monkey exists', added.trim() === 'monkey', 'Existing monkey added, nothing created.');
  await add('monkey');
  record(US3, 'AC 5', 'Adds a tag the event has', (await tags().getByText('monkey', { exact: true }).count()) === 1, 'Shown once.');
  await eventCard(page).getByRole('button', { name: 'Remove tag zipline' }).click();
  await settle(page);
  const gone = !(await tags().innerText()).includes('zipline');
  await box().fill('zip');
  await settle(page, 300);
  record(US3, 'AC 6', 'Removes a tag', gone && (await page.getByRole('option', { name: /zipline/ }).count()) >= 1, 'Gone from the event, still in the tag list.');
  await box().fill('');
  const history = await eventHistory(page);
  record(US3, 'AC 11', 'A tag is added or removed', history.includes('Tag removed: zipline') && history.includes('Operator (sample)') && /\d{4}, \d{1,2}:\d\d/.test(history), 'Who, when and which tag.');
  // AC 7: no mock event carries a High AI result, so a High assessment is recorded through the risk card first
  const riskCardOfEvent = () => page.locator('[data-testid=risk-assessment-card]');
  await open(page, '/events/EVT-0003', 2000);
  await page.locator('[data-testid=risk-add-btn]').click();
  await page.locator('[data-testid=risk-level-option-high]').click();
  await page.locator('[data-testid=risk-note-textarea]').fill('Monkey seen close to the cable span during review.');
  await page.locator('[data-testid=risk-reason-textarea]').fill('Active hazard observed near the cable span.');
  await page.locator('[data-testid=risk-review-save-btn]').click();
  await page.locator('[data-testid=risk-confirm-save-btn]').click();
  await settle(page, 2000);
  const highBefore = await riskCardOfEvent().innerText();
  for (const name of ['monkey', 'theft', 'construction']) await add(name);
  const highAfter = await riskCardOfEvent().innerText();
  const tagged = await tags().locator('li').count();
  record(US3, 'AC 7', 'High risk event gets three tags', /\bHigh\b/.test(highBefore) && highAfter === highBefore && tagged >= 3, 'A High assessment (set by the user, as no mock AI result is High) is unchanged after three tags.');
  await open(page, '/events/EVT-0440', 2000);
  const aiBefore = await riskCardOfEvent().innerText();
  for (const name of ['monkey', 'theft', 'construction']) await add(name);
  record(US3, 'AC 7 AI result', 'AI assessed event gets three tags', (await riskCardOfEvent().innerText()) === aiBefore && aiBefore.includes('AI generated'), 'The AI result (Low) is unchanged.');
  for (const status of ['Acknowledged', 'Resolved']) {
    await open(page, `/events?status=${status}`);
    const id = (await rowIds(page, /EVT-\d+/))[0];
    await open(page, `/events/${id}`);
    await add('drone');
    record(US3, `FR 9 ${status}`, 'Tag an event in any state', Boolean(id) && (await tags().innerText()).includes('drone'), `${id} (${status}) accepts a tag.`);
  }
  await open(page, `/events/${SEED_EVENTS.nearLimit}`);
  await add('crowd');
  await add('monkeys');
  record(US3, 'AC 9', 'Adds the 21st tag', (await eventCard(page).getByText('An event can have up to 20 tags.').count()) === 1 && (await tags().locator('li').count()) === 20, 'Blocked with the exact message.');
  await open(page, '/events/EVT-0001');
  await add('CCTV present');
  record(US3, 'AC 10', 'Types a deactivated tag', (await eventCard(page).getByText('This tag is deactivated').count()) === 1 && !(await tags().innerText()).includes('CCTV'), 'Message shown, not added.');
  await open(page, '/events?tags=tag_monkey');
  const monkey = await rowIds(page, /EVT-\d+/);
  const tagged12 = [...new Set([...eventsWith('tag_monkey'), 'EVT-0001', 'EVT-0002', 'EVT-0003', 'EVT-0440'])].sort();
  record(US3, 'AC 12', 'Filters by monkey', monkey.slice().sort().join() === tagged12.join(), `Rows: ${monkey.join(', ')}.`);
  await open(page, '/events?tags=tag_theft');
  const theft = await rowIds(page, /EVT-\d+/);
  await open(page, '/events?tags=tag_monkey,tag_theft');
  const both = await rowIds(page, /EVT-\d+/);
  const union = [...new Set([...monkey, ...theft])].sort();
  record(US3, 'AC 13', 'Filters by monkey and theft', both.slice().sort().join() === union.join() && new Set(both).size === both.length, `${both.length} events, each once.`);
  await open(page, '/events?priority=High&limit=100');
  const allHigh = await rowIds(page, /EVT-\d+/);
  await open(page, '/events?tags=tag_monkey&priority=High');
  const high = await rowIds(page, /EVT-\d+/);
  const expectedHigh = monkey.filter((id) => allHigh.includes(id)).sort();
  record(US3, 'AC 14', 'Filters by monkey and High', high.length > 0 && expectedHigh.every((id) => high.includes(id)) && high.every((id) => monkey.includes(id)), `High events with monkey: ${high.join(', ')}. The inbox filter for level is Priority.`);
  await open(page, '/events?tags=tag_cctv_present');
  record(US3, 'AC 15', 'Filters by a deactivated tag', (await rowIds(page, /EVT-\d+/)).sort().join() === eventsWith('tag_cctv_present').sort().join(), 'The event that keeps it is listed.');
  await open(page, '/events?tags=tag_fence_damage&priority=Low');
  record(US3, 'AC 16', 'No event has the picked tag', (await page.getByText('No events have the selected tags.').count()) === 1, 'Empty state.');
  await context.close();
}
{
  const { context, page } = await session('Viewer (sample)');
  await open(page, `/events/${SEED_EVENTS.threeTags}`);
  record(US3, 'AC 8', 'A user without events.tag', (await eventCard(page).getByRole('combobox').count()) === 0 && (await eventCard(page).getByRole('button', { name: /^Remove tag/ }).count()) === 0 && (await eventCard(page).innerText()).includes('monkey'), 'Sees tags, no controls.');
  await context.close();
}

await writeFile(`${out}/prd_results.json`, JSON.stringify({ results, errors }, null, 2));
for (const row of results) console.log(`${row.status} ${row.story} ${row.id}: ${row.note.slice(0, 150)}`);
console.log(`${results.filter((row) => row.status === 'PASS').length} of ${results.length} pass. Console errors: ${errors.length}`);
if (errors.length) console.log(errors.slice(0, 5));
await browser.close();
if (results.some((row) => row.status === 'FAIL') || errors.length) process.exit(1);
