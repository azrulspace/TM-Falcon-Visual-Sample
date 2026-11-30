import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || 'playwright-core'
);
const axe =
  process.env.AXE_SCRIPT ||
  createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const browser = await chromium.launch({ channel: 'chrome' });
const base = process.env.TAGS_URL || 'http://127.0.0.1:4187';
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
});
const measurements = [];
async function audit(screen, selector) {
  await page.addScriptTag({ path: axe });
  for (const theme of ['light', 'dark']) {
    const result = await page.evaluate(
      async ({ theme, selector }) => {
        const root = document.documentElement;
        root.classList.remove('theme_light', 'theme_dark', 'dark');
        root.classList.add('theme_' + theme);
        root.classList.toggle('dark', theme === 'dark');
        root.setAttribute('data-theme', theme);
        await new Promise((resolve) => setTimeout(resolve, 350));
        const results = await window.axe.run(selector, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
          },
          resultTypes: ['violations', 'incomplete'],
        });
        return {
          violations: results.violations.map((v) => ({
            rule: v.id,
            nodes: v.nodes.map((n) => ({
              target: n.target,
              summary: n.failureSummary,
            })),
          })),
          cardButtons:
            selector === '[data-qa-tag-cards]'
              ? [
                  ...document
                    .querySelector(selector)
                    .querySelectorAll('header button'),
                ].map((button) => {
                  const rect = button.getBoundingClientRect();
                  const foreground = getComputedStyle(button).color,
                    background = getComputedStyle(button).backgroundColor;
                  const singleChannel = (x) => {
                    const q = x / 255;
                    return q <= 0.04045
                      ? q / 12.92
                      : ((q + 0.055) / 1.055) ** 2.4;
                  };
                  const luminance = (color) => {
                    const [r, g, b] = color
                      .match(/\d+/g)
                      .map(Number)
                      .map(singleChannel);
                    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
                  };
                  const bright = luminance(foreground),
                    dark = luminance(background);
                  return {
                    label: button.textContent.trim(),
                    foreground,
                    background,
                    ratio:
                      (Math.max(bright, dark) + 0.05) /
                      (Math.min(bright, dark) + 0.05),
                    visibleAtCenter: button.contains(
                      document.elementFromPoint(
                        rect.x + rect.width / 2,
                        rect.y + rect.height / 2,
                      ),
                    ),
                  };
                })
              : undefined,
          needsManualReview: results.incomplete.map((rule) => ({
            rule: rule.id,
            nodes: rule.nodes.map((node) => ({
              target: node.target,
              message: node.any.map((result) => result.message),
              data: node.any.map((result) => result.data),
            })),
          })),
        };
      },
      { theme, selector },
    );
    measurements.push({ screen, theme, ...result });
  }
}
try {
  await page.goto(base + '/administration/tags');
  await page.getByRole('cell', { name: 'monkey', exact: true }).waitFor();
  await audit('Management list', 'main main');
  await page.getByRole('button', { name: 'Create tag', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await audit('Create tag', '[role=dialog]');
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Name', { exact: true }).focus();
  for (let n = 0; n < 6; n++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(50);
    assert.ok(
      await dlg.evaluate((el) => el.contains(document.activeElement)),
      await page.evaluate(() => document.activeElement.outerHTML.slice(0, 400)),
    );
  }
  await page.keyboard.press('Escape');
  await page.waitForFunction(
    () => document.activeElement?.textContent?.trim() === 'Create tag',
  );
  const asset = await page.evaluate(
    () =>
      Object.keys(
        JSON.parse(sessionStorage.getItem('falcon-tags-preview-v1'))
          .assignments,
      )[0],
  );
  await page.goto(base + '/assets/poles/' + encodeURIComponent(asset));
  await page.getByRole('button', { name: 'Add tags', exact: true }).waitFor();
  const cards = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: /^Tags/ }) })
    .first();
  await cards.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await cards.evaluate((el) =>
    el.parentElement.setAttribute('data-qa-tag-cards', ''),
  );
  await audit('Tags and risk cards', '[data-qa-tag-cards]');
  await page.getByRole('button', { name: 'Add tags', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await audit('Assignment picker', '[role=dialog]');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Review risk', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await audit('Risk review', '[role=dialog]');
  await writeFile(
    'qa/tags/accessibility.json',
    JSON.stringify(measurements, null, 2),
  );
  assert.deepEqual(
    measurements.flatMap((m) => m.violations),
    [],
  );
} finally {
  await browser.close();
}
