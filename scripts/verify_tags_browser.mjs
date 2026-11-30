// Run against a development server with VITE_TAGS_PREVIEW=true.
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || 'playwright-core'
);
const base = process.env.TAGS_URL || 'http://127.0.0.1:4187';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const out = 'qa/tags';
const errors = [];
const styles = [];
const captures = [];
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
  hasTouch: true,
});
const page = await context.newPage();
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
page.setDefaultTimeout(4000);
page.on('pageerror', (e) => errors.push(e.message));
const consoleErrors = [];
page.on('console', (entry) => {
  if (entry.type() === 'error') consoleErrors.push(entry.text());
});
const button = (name) => page.getByRole('button', { name, exact: true });
const dialog = () => page.getByRole('dialog').last();
const save = (label) =>
  dialog().getByRole('button', { name: label, exact: true }).click();
async function snap(name) {
  if (process.env.TAGS_QUICK === 'true') return;
  for (const [width, height] of [
    [1440, 900],
    [1180, 820],
    [820, 1180],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    for (const theme of ['light', 'dark']) {
      await page.evaluate((theme) => {
        document.documentElement.classList.remove(
          'dark',
          'theme_dark',
          'theme_light',
        );
        document.documentElement.classList.add('theme_' + theme);
        if (theme === 'dark') document.documentElement.classList.add('dark');
        document.documentElement.setAttribute('data-theme', theme);
      }, theme);
      await page.waitForTimeout(350);
      const sample = await page.evaluate(() => {
        const panel =
          document.querySelector('[role="dialog"]') ||
          Array.from(document.querySelectorAll('section')).find((section) =>
            section.querySelector('h2')?.textContent?.trim().startsWith('Tags'),
          ) ||
          document.querySelector('main table') ||
          document.querySelector('main h1') ||
          document.querySelector('main');
        const content =
          panel?.querySelector('[data-slot="dialog-title"],th,h2,p') || panel;
        const style = getComputedStyle(content);
        const bordered =
          panel?.closest('.border-border') ||
          panel?.querySelector('.border-border');
        return {
          uiMode: document.documentElement.dataset.uiMode,
          element: content.tagName.toLowerCase(),
          font: style.fontFamily,
          size: style.fontSize,
          border: bordered ? getComputedStyle(bordered).borderColor : null,
          background: getComputedStyle(panel).backgroundColor,
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      styles.push({ name, theme, width, ...sample });
      await page.screenshot({
        timeout: 25000,
        path: out + '/' + name + '-' + width + '-' + theme + '.jpg',
        type: 'jpeg',
        quality: 58,
        animations: 'disabled',
      });
      captures.push({ name, width, height, theme });
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
async function menu(name, action) {
  await button('Actions for ' + name).click();
  await page.getByRole('menuitem', { name: action, exact: true }).click();
}
const catalog = base + '/administration/tags';
try {
  await mkdir(out, { recursive: true });
  await page.addInitScript(() =>
    localStorage.setItem('falcon_sidebar_minimized', 'false'),
  );
  await page.goto(catalog);
  await page.getByRole('cell', { name: 'monkey', exact: true }).waitFor();
  await snap('catalog');
  const asset = await page.evaluate(
    () =>
      Object.keys(
        JSON.parse(sessionStorage.getItem('falcon-tags-preview-v1'))
          .assignments,
      )[0],
  );
  const assetUrl = base + '/assets/poles/' + encodeURIComponent(asset);
  await button('Create tag').click();
  await snap('create');
  await dialog().getByLabel('Name', { exact: true }).fill('Monkey');
  await save('Create tag');
  await dialog().getByRole('alert').waitFor();
  assert.match(await dialog().innerText(), /already exists/);
  await snap('duplicate');
  await dialog().getByLabel('Name', { exact: true }).fill('Inspection');
  await save('Create tag');
  await page.getByLabel('Search tags', { exact: true }).fill('inspect');
  await page.getByText('1 tags', { exact: true }).waitFor();
  await snap('filtered');
  await page
    .getByLabel('Search tags', { exact: true })
    .fill('no matching name');
  await page.getByText('No tags match your filters').waitFor();
  await snap('no-results');
  await button('Clear filters').click();
  await menu('Inspection', 'Rename');
  await snap('rename');
  await dialog().getByLabel('Name', { exact: true }).fill('Inspection zone');
  await save('Rename tag');
  await menu('monkey', 'Delete');
  await snap('delete-in-use');
  await save('Cancel');
  await menu('theft', 'Deactivate');
  await snap('deactivate');
  await save('Cancel');
  await page.getByLabel('Select theft', { exact: true }).check();
  await page.getByLabel('Select monkey', { exact: true }).check();
  await button('Merge').click();
  await snap('merge');
  await save('Cancel');
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  await snap('history');
  await page.goto(assetUrl);
  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: /^Tags/ }) })
    .first();
  await card.scrollIntoViewIfNeeded();
  await snap('detected-and-unreviewed');
  await button('Add tags').click();
  await snap('picker');
  await dialog()
    .getByRole('option', { name: /^Inspection zone/ })
    .click();
  await dialog().getByLabel('Search tags').fill('Field marker');
  await snap('free-text');
  await dialog()
    .getByText(/as a new tag/)
    .click();
  await save('Add 2 tags');
  await button('Remove tag Field marker').click();
  await button('Undo').click();
  await button('Remove tag Field marker').waitFor();
  await button('Review risk').click();
  await save('Save review');
  await dialog().getByRole('alert').waitFor();
  await dialog().getByText('High', { exact: true }).click();
  await save('Save review');
  await dialog().getByText('Confirm that you reviewed this asset.').waitFor();
  await dialog().getByRole('checkbox').check();
  await snap('review-dialog');
  await save('Save review');
  await button('Review again').waitFor();
  await card.scrollIntoViewIfNeeded();
  await snap('reviewed');
  await button('Remove tag monkey').click();
  await snap('detected-removal');
  await save('Remove tag');
  assert.match(await card.locator('..').innerText(), /High/);
  await page.goto(base + '/assets/poles?site=ALL');
  await page
    .getByLabel(/^Select pole /)
    .first()
    .click();
  await snap('selection');
  await button('Add tags').click();
  await snap('bulk-add');
  await dialog().getByText('construction', { exact: true }).click();
  await dialog()
    .getByRole('button', { name: /Add to .* assets/ })
    .click();
  await dialog().getByText('Bulk action results').waitFor();
  await snap('bulk-results');
  await save('Done');
  await button('Remove tags').click();
  await snap('bulk-remove');
  await dialog().getByText('construction', { exact: false }).first().click();
  await dialog()
    .getByRole('button', { name: /Remove from .* assets/ })
    .click();
  await save('Done');
  const changedAsset = await page.evaluate(
    () =>
      JSON.parse(sessionStorage.getItem('falcon-tags-preview-v1')).audit.find(
        (e) => e.target === 'bulk',
      ).bulkAssets[0],
  );
  await page.goto(base + '/assets/poles/' + encodeURIComponent(changedAsset));
  const bulkEntry = page
    .locator('summary')
    .filter({ hasText: 'Part of a bulk action' })
    .first();
  await bulkEntry.click();
  await snap('bulk-history');
  await page.goto(catalog);
  await menu('Field marker', 'Rename');
  await dialog()
    .getByLabel('Name', { exact: true })
    .fill('Field marker updated');
  await save('Rename tag');
  await page.goto(assetUrl);
  await page
    .getByText(/now Field marker updated/)
    .first()
    .scrollIntoViewIfNeeded();
  await snap('renamed-history');
  await page.goto(catalog);
  await menu('Field marker updated', 'Deactivate');
  await save('Deactivate');
  await page.goto(assetUrl);
  await card.scrollIntoViewIfNeeded();
  await snap('inactive');
  await button('Add tags').click();
  assert.equal(
    await dialog()
      .getByRole('option', { name: /Field marker updated/ })
      .count(),
    0,
  );
  await dialog().getByLabel('Search tags').fill('theft');
  await snap('picker-existing');
  await save('Cancel');
  await page.goto(base + '/assets/poles?site=ALL&tag=starting-1');
  await page.getByLabel('Remove theft filter').waitFor();
  await snap('tag-filter');
  await page.goto(catalog);
  await menu('monkey', 'View history');
  await page.goto(assetUrl);
  await page.evaluate(async (asset) => {
    const { TAG_CONFIG } = await window.loadTagsModule('model');
    const store = (await window.loadTagsModule('store')).tagStore;
    TAG_CONFIG.maxTagsPerAsset = store.getAssetTags(asset).length;
    store.review(asset, 'High', 'Admin', true);
  }, asset);
  await card.scrollIntoViewIfNeeded();
  assert.ok(await button('Add tags').isDisabled());
  await snap('limit');
  await page.evaluate(() => localStorage.setItem('ds_account', 'Viewer'));
  await page.reload();
  await card.scrollIntoViewIfNeeded();
  assert.equal(await button('Review again').count(), 0);
  await snap('view-only');
  await page.goto(catalog);
  await page.getByRole('heading', { name: 'Access denied' }).waitFor();
  await snap('access-denied');
  await page.evaluate(() => {
    localStorage.setItem('ds_account', 'Admin');
  });
  await page.goto(assetUrl);
  await page.evaluate(async (asset) => {
    const store = (await window.loadTagsModule('store')).tagStore;
    for (const assignment of store.getAssetTags(asset))
      store.remove(asset, assignment.tagId, 'Admin');
  }, asset);
  await card.scrollIntoViewIfNeeded();
  await snap('empty-asset');
  await button('Add tags').click();
  await dialog().getByText('construction', { exact: true }).click();
  await save('Add 1 tags');
  await card.scrollIntoViewIfNeeded();
  await snap('manual-only');
  await page.goto(catalog);
  await page.getByLabel('Select theft', { exact: true }).check();
  await page.getByLabel('Select monkey', { exact: true }).check();
  await button('Merge').click();
  await save('Merge tags');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(
    await page
      .getByRole('row')
      .filter({ hasText: /theft|monkey/ })
      .count(),
    1,
  );
  await page.evaluate(() =>
    sessionStorage.setItem(
      'falcon-tags-preview-v1',
      JSON.stringify({
        tags: [],
        assignments: {},
        audit: [],
        reviews: {},
        seededDetections: true,
      }),
    ),
  );
  await page.goto(catalog);
  await page.getByText('No tags yet', { exact: true }).waitFor();
  await snap('empty-catalog');
  assert.deepEqual(errors, []);
  assert.deepEqual(consoleErrors, []);
  assert.equal(
    styles.some((s) => s.overflow),
    false,
  );
} finally {
  await writeFile(
    out +
      (process.env.TAGS_QUICK === 'true'
        ? '/quick-results.json'
        : '/browser-results.json'),
    JSON.stringify({ captures, styles, errors, consoleErrors }, null, 2),
  );
  await browser.close();
}
