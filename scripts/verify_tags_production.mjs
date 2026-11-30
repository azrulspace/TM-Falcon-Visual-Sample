// Run against the static output of npm run build, served by vite preview.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || 'playwright-core'
);
const base = process.env.TAGS_PRODUCTION_URL || 'http://127.0.0.1:4188';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
async function checkDisabled(name) {
  const button = page.getByRole('button', { name, exact: true });
  await button.waitFor();
  assert.ok(await button.isDisabled(), name);
  assert.equal(
    await button.evaluate((el) => el.closest('[title]')?.title),
    'Not available yet',
  );
}
try {
  await page.goto(base + '/administration/tags');
  await checkDisabled('Create tag');
  assert.equal(
    await page.getByText('Preview data', { exact: true }).count(),
    0,
  );
  await page
    .getByText('Tag data is not available yet.', { exact: false })
    .waitFor();
  await page.goto(base + '/assets/poles?site=ALL');
  const row = page.getByLabel(/^Select pole /).first();
  await row.waitFor();
  const asset = (await row.getAttribute('aria-label')).slice(
    'Select pole '.length,
  );
  await row.click();
  await checkDisabled('Add tags');
  await checkDisabled('Remove tags');
  await page.goto(base + '/assets/poles/' + encodeURIComponent(asset));
  await checkDisabled('Add tags');
  await checkDisabled('Review risk');
  assert.equal(
    await page.getByText('Preview data', { exact: true }).count(),
    0,
  );
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem('falcon-tags-preview-v1')),
    null,
  );
  assert.deepEqual(errors, []);
  await writeFile(
    'qa/tags/production-checks.json',
    JSON.stringify(
      {
        disabled: [
          'catalog create',
          'bulk assign',
          'bulk remove',
          'asset assign',
          'risk review',
        ],
        previewStoragePresent: false,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
