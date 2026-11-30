// Run against the flag-enabled local development server, in an isolated Chrome profile.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || 'playwright-core'
);
const base = process.env.TAGS_URL || 'http://127.0.0.1:4187';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
const checks = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (entry) => {
  if (entry.type() === 'error') errors.push(entry.text());
});
await page.addInitScript(() => {
  window.loadTagsModule = (name) => {
    const path = '/src/features/tags/' + name + '.ts';
    const loaded = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .find((url) => new URL(url).pathname === path);
    return import(loaded || path);
  };
});
page.setDefaultTimeout(6000);
const dialog = () => page.getByRole('dialog').last();
const button = (name) => page.getByRole('button', { name, exact: true });
const catalog = base + '/administration/tags';
try {
  await page.goto(catalog);
  await page.evaluate(() =>
    localStorage.setItem('falcon_sidebar_minimized', 'false'),
  );
  await page.reload();
  const nav = page.getByRole('link', { name: 'Tag Management', exact: true });
  await nav.waitFor();
  assert.equal(await nav.getAttribute('aria-current'), 'page');
  assert.equal(
    await nav.evaluate((el) =>
      el.parentElement.previousElementSibling.innerText.trim(),
    ),
    'Sites',
  );
  await page.keyboard.press('/');
  const input = page.getByPlaceholder(/Search navigation/);
  await input.fill('Tag Management');
  await page
    .getByRole('option', { name: /Tag Management/ })
    .first()
    .click();
  assert.match(await page.title(), /Tag Management/);
  checks.push(
    'Administration navigation, active item, Sites order and command palette',
  );
  await button('Create tag').click();
  await dialog().getByLabel('Name', { exact: true }).fill('Retry sample');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'falcon-tags-preview-v1') {
        Storage.prototype.setItem = original;
        throw Error('Storage temporarily unavailable');
      }
      return original.call(this, key, value);
    };
  });
  await dialog()
    .getByRole('button', { name: 'Create tag', exact: true })
    .click();
  await dialog().getByRole('alert').waitFor();
  assert.equal(
    await dialog().getByLabel('Name', { exact: true }).inputValue(),
    'Retry sample',
  );
  await dialog().getByRole('button', { name: 'Retry', exact: true }).click();
  await page.getByRole('cell', { name: 'Retry sample', exact: true }).waitFor();
  checks.push('Transient write failure preserves the name and Retry succeeds');
  await page.evaluate(async () => {
    const { tagStore } = await window.loadTagsModule('store');
    for (let n = 0; n < 9; n++) tagStore.create('Page sample ' + n, 'Admin');
  });
  await button('Next').click();
  await page.getByText('Page 2 of 2').waitFor();
  assert.match(page.url(), /page=2/);
  await page
    .getByLabel('Source', { exact: true })
    .selectOption('Starting list');
  await page.getByText('3 tags', { exact: true }).waitFor();
  checks.push('Source filter, paging, record count and URL');
  await page.goto(base + '/assets/poles?site=ALL');
  const row = page.getByLabel(/^Select pole /);
  await row.first().waitFor();
  const assets = await row.evaluateAll((els) =>
    els.map((el) => el.getAttribute('aria-label').slice('Select pole '.length)),
  );
  const fixture = await page.evaluate(async (visible) => {
    const { tagStore: s } = await window.loadTagsModule('store');
    const ids = visible.filter((id) => !s.getAssetTags(id).length).slice(0, 3);
    if (ids.length !== 3)
      throw Error('Need three visible poles without assignments');
    const anchor = s.create('Selection filter', 'Admin');
    for (const id of ids) s.add(id, [anchor.id], 'Admin');
    s.add(ids[0], ['starting-0'], 'Admin');
    s.add(ids[1], ['starting-1'], 'Admin');
    return { ids, anchor: anchor.id };
  }, assets);
  await page.goto(base + '/assets/poles?site=ALL&tag=' + fixture.anchor);
  await row.first().waitFor();
  assert.equal(await row.count(), 3);
  await button('Tags (1)').click();
  await page.getByRole('option', { name: /^monkey/ }).click();
  await page.keyboard.press('Escape');
  await button('Match all').click();
  assert.equal(await row.count(), 1);
  assert.match(page.url(), /tagMatch=all/);
  await button('Match any').click();
  assert.ok((await row.count()) >= 3);
  await button('Remove monkey filter').click();
  await row.first().click();
  await button('Select all 3 matching').click();
  await page.evaluate(async () => {
    const { TAG_CONFIG: c } = await window.loadTagsModule('model');
    c.maxBulkAssets = 2;
  });
  await button('Add tags').click();
  await dialog().getByText('3 assets selected').waitFor();
  await dialog().getByText('Select no more than 2 assets.').waitFor();
  assert.ok(
    await dialog()
      .getByRole('button', { name: 'Add to 3 assets' })
      .isDisabled(),
  );
  await dialog().getByRole('button', { name: 'Cancel' }).click();
  checks.push(
    'Match any/all; select all matching; correct confirmation count; maximum blocks before saving',
  );
  await page.evaluate(async () => {
    const { TAG_CONFIG: c } = await window.loadTagsModule('model');
    c.maxBulkAssets = null;
    c.maxTagsPerAsset = 2;
  });
  await button('Add tags').click();
  await dialog()
    .getByRole('option', { name: /^monkey/ })
    .click();
  await dialog().getByRole('button', { name: 'Add to 3 assets' }).click();
  for (const label of [
    'Added: 1',
    'Already tagged: 1',
    'Skipped: 1',
    'Failed: 0',
  ])
    await dialog().getByText(label, { exact: true }).waitFor();
  await dialog().getByText('View details').click();
  await dialog()
    .getByText(fixture.ids[1] + ': Tag limit reached')
    .waitFor();
  await dialog().getByRole('button', { name: 'Done' }).click();
  checks.push('Mixed bulk result counts and per-asset reasons');
  await page.evaluate(() => localStorage.setItem('ds_account', 'Operator'));
  await page.goto(catalog);
  await page.getByRole('heading', { name: 'Access denied' }).waitFor();
  assert.equal(await nav.count(), 0);
  await page.keyboard.press('/');
  await input.fill('Tag Management');
  assert.equal(
    await page.getByRole('option', { name: /Tag Management/ }).count(),
    0,
  );
  checks.push('Operator sidebar, command palette and direct URL restrictions');
  assert.deepEqual(errors, []);
  await writeFile(
    'qa/tags/selection-checks.json',
    JSON.stringify({ checks, errors }, null, 2),
  );
} finally {
  await browser.close();
}
