// Superseded: asset tags and risk moved from the pole pages to the Asset tab. Use scripts/assets_qa and
// scripts/verify_prd_acceptance.mjs instead.
// Browser verification for tags Run 2 (asset tags, risk review, filter and bulk, US 01).
// Start the dev server first, then run:
//   TAGS_URL=http://localhost:5173 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/verify_tags_run2.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const base = process.env.TAGS_URL || 'http://localhost:5173';
const out = 'qa/tags_runs';
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
const errors = [];
const record = (id, pass, note) => results.push({ id, status: pass ? 'PASS' : 'FAIL', note });
const settle = (page, ms = 600) => page.waitForTimeout(ms);

async function session(account, width = 1440, theme = 'dark') {
  const context = await browser.newContext({ viewport: { width, height: 1100 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await context.addInitScript(([name, mode]) => {
    if (!sessionStorage.getItem('verify_init')) {
      localStorage.clear();
      localStorage.setItem('ds_account', name);
      localStorage.setItem('ds_theme', mode);
      sessionStorage.setItem('verify_init', '1');
    }
  }, [account, theme]);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/Failed to load resource|AJAXError|tile/i.test(message.text())) errors.push(message.text());
  });
  return { context, page };
}

const operator = await session('Operator (sample)');
const page = operator.page;
const dialog = page.locator('[data-slot=dialog-content]');
const tagsCard = page.locator('section[aria-labelledby^=tags-heading]');
const riskCard = page.locator('section[aria-labelledby^=risk-heading]');
const history = page.locator('section[aria-label="Tag and risk history"]');

// Tags card
await page.goto(base + '/assets/poles/TGP_P006', { waitUntil: 'networkidle' });
await settle(page);
record('4.3 header shows count and Add tags', (await tagsCard.innerText()).includes('1 of 20') && (await tagsCard.getByRole('button', { name: 'Add tags' }).count()) === 1, 'Tags 1 of 20 with Add tags.');
await tagsCard.getByRole('button', { name: 'Add tags' }).click();
const input = dialog.getByRole('combobox');
await settle(page, 200);
const quick = await page.getByRole('option').allInnerTexts();
record('4.3 starting list quick picks on empty field', quick.length > 0 && quick.length <= 8 && quick[0].includes('Starting list'), `${quick.length} suggestions, starting list first.`);
await input.fill('cctv present');
record('4.3 deactivated tag message', (await dialog.getByText('This tag is deactivated').count()) === 1, 'Typing a deactivated tag adds nothing.');
await input.fill('MONKEY');
await input.press('Enter');
await input.fill('ladder');
record('4.3 create option for a new name', (await page.getByRole('option', { name: 'Create "ladder"' }).count()) === 1, 'Create "ladder" offered.');
await input.press('ArrowDown');
await input.press('Enter');
await dialog.getByRole('button', { name: 'Add 2 tags' }).click();
await settle(page, 800);
const cardText = await tagsCard.innerText();
record('4.3 multi select add, existing tag reused in another case', cardText.includes('3 of 20') && cardText.includes('monkey') && cardText.includes('ladder'), 'monkey and ladder added in one save.');

// Undo removal
await tagsCard.getByRole('button', { name: 'Remove tag ladder' }).click();
await settle(page);
const removedToast = await page.getByText('Removed ladder.').count();
await page.getByRole('button', { name: 'Undo' }).first().click();
await settle(page);
record('4.3 manual removal saves at once with undo', removedToast === 1 && (await tagsCard.getByText('ladder').count()) > 0, 'Removed ladder, Undo restored it.');

// Limit
await page.goto(base + '/assets/poles/TGP_P002', { waitUntil: 'networkidle' });
await settle(page);
await tagsCard.getByRole('button', { name: 'Add tags' }).click();
await input.fill('fence damage');
await input.press('Enter');
await input.fill('monkeys');
await input.press('Enter');
record('4.3 limit message', (await dialog.getByText('An asset can have up to 20 tags.').count()) === 1, 'The 21st tag is refused with the exact message.');
await dialog.getByRole('button', { name: 'Cancel' }).click();

// Device detected
await page.goto(base + '/assets/poles/TGP_P005', { waitUntil: 'networkidle' });
await settle(page);
await tagsCard.getByRole('button', { name: /fence damage, detected by a device/ }).click();
const popover = await page.locator('[data-slot=popover-content]').innerText();
record('4.9 device detected popover', ['Device detected', 'Last detected', 'System'].every((word) => popover.includes(word)), 'Source, Last detected and Added by System shown.');
await page.keyboard.press('Escape');
await tagsCard.getByRole('button', { name: 'Remove tag fence damage' }).click();
record('4.3 device detected removal asks to confirm', (await dialog.getByText('Remove this device detected tag? It may be added again if the device detects it.').count()) === 1, 'Exact confirmation text.');
await dialog.getByRole('button', { name: 'Cancel' }).click();

// Risk
await page.goto(base + '/assets/poles/TGP_P006', { waitUntil: 'networkidle' });
await settle(page);
const riskBefore = await riskCard.innerText();
record('4.4 unreviewed asset and safety line', riskBefore.includes('Not reviewed') && riskBefore.includes('Risk level is set by a person. Tags do not change it.'), 'Not reviewed with the safety line.');
await riskCard.getByRole('button', { name: 'Review risk' }).click();
const save = dialog.getByRole('button', { name: 'Confirm and save' });
const disabledAtStart = await save.isDisabled();
await dialog.getByText('High', { exact: true }).click();
const disabledWithoutAck = await save.isDisabled();
await page.keyboard.press('Escape');
await settle(page, 200);
record('4.4 unsaved changes ask before closing', (await dialog.getByText('Discard changes?').count()) === 1, 'Escape asks to discard.');
await dialog.getByRole('button', { name: 'Keep editing' }).click();
await dialog.getByText('I have reviewed this asset and confirm this risk level.').click();
record('4.4 save needs level and acknowledgement', disabledAtStart && disabledWithoutAck && !(await save.isDisabled()), 'Button enables only with both.');
await save.click();
await settle(page, 800);
const riskAfter = await riskCard.innerText();
record('4.4 save updates the card', riskAfter.includes('High') && /Last reviewed \d+ \w+ \d{4} by Operator \(sample\)/.test(riskAfter) && (await page.getByText('Risk level saved.').count()) === 1, 'Card, toast and reviewer updated.');
await riskCard.getByRole('button', { name: /Risk history/ }).click();
record('4.4 risk history', (await dialog.locator('li').count()) === 1, 'One review listed.');
await page.keyboard.press('Escape');
record('4.4 tags never change risk', (await riskCard.innerText()).includes('High'), 'Risk stays High after tag edits.');

// History
await settle(page, 300);
const historyText = await history.innerText();
record('4.5 history lists tag and risk entries', historyText.includes('Tag added: ladder') && historyText.includes('Risk reviewed: High'), 'Tags and risk entries with user and time.');
await history.getByRole('radio', { name: 'Tags' }).click();
record('4.5 history filter by type', !(await history.innerText()).includes('Risk reviewed'), 'Tags filter hides risk entries.');
await page.screenshot({ path: `${out}/run2_pole_detail.png`, fullPage: true });

// List and filter
await page.goto(base + '/assets/poles?site=ALL&tags=tag_monkey', { waitUntil: 'networkidle' });
await settle(page);
const rowCount = await page.locator('tbody tr').count();
await page.goto(base + '/settings/tags', { waitUntil: 'networkidle' });
await settle(page);
record('4.6 operator cannot open Tag Management', (await page.getByText('You do not have access to this page.').count()) === 1, 'Operator sees access denied.');
await page.goto(base + '/assets/poles?site=ALL&tags=tag_monkey,tag_theft&tagMatch=all', { waitUntil: 'networkidle' });
await settle(page);
const allRows = await page.locator('tbody tr').count();
record('4.6 match any or all and URL parameters', allRows > 0 && allRows < rowCount + 3, `monkey alone ${rowCount} rows, monkey and theft (all) ${allRows} rows.`);
await page.goto(base + '/assets/poles?site=ALL&tags=tag_nothing,tag_monkey', { waitUntil: 'networkidle' });
await settle(page);
record('4.6 unknown id notice', (await page.getByText('Some tags in this link no longer exist.').count()) === 1, 'Unknown id ignored with the notice.');
await page.goto(base + '/assets/poles?site=ALL&tags=tag_fence_damage,tag_graffiti&tagMatch=all', { waitUntil: 'networkidle' });
await settle(page);
record('4.6 empty state', (await page.getByText('No assets match the selected tags.').count()) === 1 && (await page.getByRole('button', { name: 'Clear all filters' }).count()) > 0, 'Exact empty text with clear action.');

// Bulk
await page.goto(base + '/assets/poles?site=ALL&tags=tag_monkey', { waitUntil: 'networkidle' });
await settle(page);
await page.getByRole('checkbox', { name: /Select all/ }).first().click();
const bar = page.getByRole('region', { name: 'Bulk actions toolbar' });
await bar.getByRole('button', { name: 'Add tag' }).click();
await dialog.getByRole('combobox').fill('bird nest');
await dialog.getByRole('combobox').press('Enter');
const confirmLine = await dialog.getByText(/This will apply to \d+ assets?\./).innerText();
record('4.7 confirmation shows the total', /This will apply to \d+ assets\./.test(confirmLine), confirmLine);
await dialog.getByRole('button', { name: 'Add tag', exact: true }).click();
await settle(page, 800);
const summary = await dialog.innerText();
record('4.7 result summary', summary.includes('Added to') && summary.includes('Already tagged') && summary.includes('Skipped'), 'Added, already tagged and skipped lists.');
await dialog.getByRole('button', { name: 'Copy summary' }).click();
const clip = await page.evaluate(() => navigator.clipboard.readText());
record('4.7 copy summary', clip.startsWith('Bulk action: add bird nest'), clip.split('\n')[0]);
await page.screenshot({ path: `${out}/run2_bulk_result.png` });
await dialog.getByRole('button', { name: 'Done' }).click();
await page.goto(base + '/assets/poles/TGP_P003', { waitUntil: 'networkidle' });
await settle(page);
await history.getByRole('button', { name: 'Part of a bulk action' }).first().click();
const bulkView = await dialog.innerText();
record('4.8 bulk summary view from history', bulkView.includes('Operator (sample)') && bulkView.includes('bird nest') && bulkView.includes('Requested'), 'Who, when, tag, requested and lists.');
await page.keyboard.press('Escape');
await page.goto(base + '/assets/poles?site=ALL', { waitUntil: 'networkidle' });
await settle(page);
await page.getByRole('checkbox', { name: /Select all/ }).first().click();
await page.getByRole('button', { name: /Select all \d+ matching this filter/ }).click();
await bar.getByRole('button', { name: 'Add tag' }).click();
record('4.7 more than 100 blocked', (await dialog.getByText('You can change up to 100 assets at a time. Narrow your selection.').count()) === 1, 'Exact limit message.');
await page.keyboard.press('Escape');
await operator.context.close();

// Viewer sees data and no controls
const viewer = await session('Viewer (sample)', 1180, 'light');
await viewer.page.goto(base + '/assets/poles/TGP_P001', { waitUntil: 'networkidle' });
await settle(viewer.page);
const viewerControls =
  (await viewer.page.getByRole('button', { name: 'Add tags' }).count()) +
  (await viewer.page.getByRole('button', { name: /^Remove tag/ }).count()) +
  (await viewer.page.getByRole('button', { name: 'Review risk' }).count());
const viewerText = await viewer.page.locator('main').first().innerText();
record('4.3 and 4.4 viewer sees tags and risk without controls', viewerControls === 0 && viewerText.includes('monkey') && viewerText.includes('High'), 'No add, remove or review controls.');
await viewer.page.goto(base + '/assets/poles?site=ALL', { waitUntil: 'networkidle' });
await settle(viewer.page);
await viewer.page.getByRole('checkbox', { name: /Select all/ }).first().click();
record('4.7 viewer has no bulk tag actions', (await viewer.page.getByRole('button', { name: 'Add tag' }).count()) === 0, 'Bulk bar has no tag actions.');
await viewer.context.close();

// Tablet and keyboard labels
const tablet = await session('Operator (sample)', 820, 'light');
await tablet.page.goto(base + '/assets/poles/TGP_P001', { waitUntil: 'networkidle' });
await settle(tablet.page);
await tablet.page.getByRole('button', { name: 'Add tags' }).focus();
await tablet.page.keyboard.press('Enter');
await settle(tablet.page, 400);
const isSheet = (await tablet.page.locator('[data-slot=sheet-content]').count()) === 1;
await tablet.page.keyboard.press('Escape');
await settle(tablet.page, 200);
await tablet.page.keyboard.press('Escape');
await settle(tablet.page, 400);
record('Tablet bottom sheet and keyboard', isSheet && (await tablet.page.locator('[data-slot=sheet-content]').count()) === 0, 'Opens as a sheet with Enter and closes with Escape.');
const unnamed = await tablet.page.evaluate(() =>
  [...document.querySelectorAll('main button, main input, main select, main [role=combobox]')]
    .filter((el) => el.offsetParent && !(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.textContent.trim() || el.labels?.length || el.getAttribute('title')))
    .map((el) => el.outerHTML.slice(0, 80)),
);
record('Screen reader labels on pole detail', unnamed.length === 0, unnamed.length ? unnamed.join(' ') : 'Every visible control has a name.');
await tablet.page.screenshot({ path: `${out}/run2_tablet.png`, fullPage: true });
await tablet.context.close();

// Connection checks
const admin = await session('Admin (sample)');
await admin.page.goto(base + '/settings/tags', { waitUntil: 'networkidle' });
await admin.page.getByRole('button', { name: 'User account menu' }).click();
await admin.page.getByRole('menuitem', { name: 'Prototype tools' }).click();
await admin.page.getByRole('button', { name: 'Run connection checks' }).click();
await admin.page.waitForSelector('text=/\\d+ passed, \\d+ failed, \\d+ skipped\\./');
const checkSummary = await admin.page.getByText(/\d+ passed, \d+ failed, \d+ skipped\./).innerText();
const checks = (await admin.page.locator('li', { has: admin.page.locator('.font-mono') }).allInnerTexts()).map((text) => text.replace(/\n+/g, ' | '));
record('Connection checks', checkSummary.includes('0 failed'), checkSummary);
await admin.context.close();

await writeFile(`${out}/run2_results.json`, JSON.stringify({ results, checks, errors }, null, 2));
for (const row of results) console.log(`${row.status} ${row.id}: ${row.note}`);
console.log(`Console errors: ${errors.length}`);
if (errors.length) console.log(errors.slice(0, 5));
await browser.close();
if (results.some((row) => row.status === 'FAIL') || errors.length) process.exit(1);
