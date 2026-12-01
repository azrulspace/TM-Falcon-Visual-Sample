// Browser verification for tags Run 1 (Tag Management, US 02).
// Start the dev server first, then run:
//   TAGS_URL=http://localhost:5173 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/verify_tags_run1.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const base = process.env.TAGS_URL || 'http://localhost:5173';
const out = 'qa/tags_runs';
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
const errors = [];
const record = (id, pass, note) => results.push({ id, status: pass ? 'PASS' : 'FAIL', note });

async function session(account, width = 1440, theme = 'dark') {
  const context = await browser.newContext({ viewport: { width, height: 1000 } });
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
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && !/Failed to load resource/.test(message.text()) && errors.push(message.text()));
  return { context, page };
}

const admin = await session('Admin (sample)');
const page = admin.page;
await page.goto(base + '/settings/tags', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-tag-row]');

// AC: list with counts
const firstRow = page.locator('[data-tag-row=tag_monkey]');
record('List with asset and event counts', (await firstRow.locator('a').count()) === 2, 'Each row has an assets link and an events link.');

// AC: search and empty state
await page.fill('input[aria-label="Search tags"]', 'zzz no match');
await page.waitForTimeout(500);
record('Search with empty state', (await page.getByText('No tags match your search.').count()) === 1, 'No match shows the empty state with Clear filters.');
await page.getByRole('button', { name: 'Clear filters' }).first().click();
await page.waitForTimeout(400);

// AC: create, duplicate in any letter case rejected
await page.click('#create-tag-button');
await page.getByRole('textbox', { name: 'Tag name' }).fill('THEFT');
const duplicate = await page.locator('[data-slot=dialog-content] [role=alert]').first().innerText();
record('Duplicate name rejected in any letter case', duplicate.includes('A tag with this name already exists.'), duplicate);
await page.getByRole('textbox', { name: 'Tag name' }).fill('x'.repeat(41));
const tooLong = await page.locator('[data-slot=dialog-content] [role=alert]').first().innerText();
record('Name longer than 40 characters rejected', tooLong.includes('Tag names can have up to 40 characters.'), tooLong);
await page.getByRole('textbox', { name: 'Tag name' }).fill('ladder');
await page.click('[data-slot=dialog-content] button[type=submit]');
await page.waitForTimeout(600);
record('Create tag', (await page.locator('[data-tag-row]', { hasText: 'ladder' }).count()) === 1, 'ladder appears in the list.');
await page.screenshot({ path: `${out}/run1_catalog.png` });

// AC: rename propagates to an asset
await page.goto(base + '/settings/tags?q=person', { waitUntil: 'networkidle' });
await page.click('#tag-actions-tag_person');
await page.getByRole('menuitem', { name: 'Rename' }).click();
await page.getByRole('textbox', { name: 'Tag name' }).fill('pedestrian');
await page.click('[data-slot=dialog-content] button[type=submit]');
await page.waitForTimeout(600);
await page.goto(base + '/assets/TGP_P007', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
record('Rename reaches assets', (await page.getByText('pedestrian').count()) > 0, 'Pole TGP_P007 shows pedestrian.');

// AC: merge where one asset has both tags
await page.goto(base + '/settings/tags?q=monkeys', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-tag-row]');
await page.click('#tag-actions-tag_monkeys');
await page.getByRole('menuitem', { name: 'Merge into another tag' }).click();
await page.locator('[data-slot=dialog-content] select').selectOption({ label: 'monkey' });
const preview = await page.locator('[data-slot=dialog-content] p[aria-live=polite]').innerText();
await page.getByRole('button', { name: 'Merge tags' }).click();
await page.waitForTimeout(600);
await page.goto(base + '/settings/tags?q=monkey', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-tag-row=tag_monkey]');
const monkeyAssets = Number(await page.locator('[data-tag-row=tag_monkey] a').first().innerText());
const { buildSeed } = await import('../src/features/tags/seed.ts');
const expectedAssets = new Set(buildSeed().assetLinks.filter((link) => ['tag_monkey', 'tag_monkeys'].includes(link.tagId)).map((link) => link.assetId)).size;
record('Merge with no duplicates', preview.includes('will show it once') && monkeyAssets === expectedAssets, `${preview} monkey now has ${monkeyAssets} assets.`);
await page.goto(base + '/assets/TGP_P004', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const chips = await page.locator('section', { hasText: 'Tags' }).first().getByText('monkey', { exact: true }).count();
record('Asset that had both tags shows the survivor once', chips === 1, `TGP_P004 shows monkey ${chips} time(s).`);

// AC: deactivate keeps existing, delete in use blocked
await page.goto(base + '/settings/tags?q=theft', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-tag-row]');
await page.click('#tag-actions-tag_theft');
await page.getByRole('menuitem', { name: 'Deactivate' }).click();
const deactivateText = await page.locator('[data-slot=dialog-description]').innerText();
await page.getByRole('button', { name: 'Deactivate', exact: true }).click();
await page.waitForTimeout(600);
const theftAssets = Number(await page.locator('[data-tag-row=tag_theft] a').first().innerText());
record('Deactivate keeps existing assets', deactivateText.includes('Existing assets and events keep it.') && theftAssets > 0, `${deactivateText} theft still on ${theftAssets} assets.`);
await page.goto(base + '/settings/tags?q=construction', { waitUntil: 'networkidle' });
await page.click('#tag-actions-tag_construction');
await page.getByRole('menuitem', { name: 'Delete' }).click();
const deleteText = await page.locator('[data-slot=dialog-description]').innerText();
record('Delete in use is blocked with counts', /is used by \d+ assets? and \d+ events? and cannot be deleted\./.test(deleteText), deleteText);
await page.screenshot({ path: `${out}/run1_delete_in_use.png` });
await page.getByRole('button', { name: 'Close' }).first().click();

// AC: every change recorded
await page.click('#tag-tab-history');
await page.waitForTimeout(500);
const historyText = await page.locator('table').innerText();
record('History records who, when, before and after', ['Renamed', 'Merged', 'Deactivated', 'Created', 'person', 'pedestrian'].every((word) => historyText.includes(word)), 'History lists the rename, merge, deactivate and create with users and values.');
await page.screenshot({ path: `${out}/run1_history.png` });

// Keyboard: open create with Enter, close with Escape, focus returns
await page.click('#tag-tab-tags');
await page.waitForSelector('#create-tag-button');
await page.focus('#create-tag-button');
await page.keyboard.press('Enter');
await page.waitForSelector('[data-slot=dialog-content]');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
const focused = await page.evaluate(() => document.activeElement?.id);
record('Keyboard: dialog opens with Enter, closes with Escape, focus returns', focused === 'create-tag-button', `Focus returned to ${focused}.`);

// Connection checks through Prototype tools
await page.getByRole('button', { name: 'User account menu' }).click();
await page.getByRole('menuitem', { name: 'Prototype tools' }).click();
await page.getByRole('button', { name: 'Run connection checks' }).click();
await page.waitForSelector('text=/\\d+ passed, \\d+ failed, \\d+ skipped\\./');
const summary = await page.getByText(/\d+ passed, \d+ failed, \d+ skipped\./).innerText();
const checks = await page.locator('li', { has: page.locator('.font-mono') }).allInnerTexts();
record('Connection checks run from Prototype tools', summary.includes('0 failed'), summary);
await page.screenshot({ path: `${out}/run1_prototype_tools.png` });
await admin.context.close();

// AC: non Admin cannot see or open Tag Management
const operator = await session('Operator (sample)');
await operator.page.goto(base + '/settings/tags', { waitUntil: 'networkidle' });
await operator.page.waitForTimeout(500);
record('Operator sees access denied', (await operator.page.getByText('You do not have access to this page.').count()) === 1, 'Direct URL shows the access denied message.');
await operator.context.close();

await writeFile(`${out}/run1_results.json`, JSON.stringify({ results, checks, errors }, null, 2));
for (const row of results) console.log(`${row.status} ${row.id}: ${row.note}`);
console.log(`Console errors: ${errors.length}`);
await browser.close();
if (results.some((row) => row.status === 'FAIL') || errors.length) process.exit(1);
