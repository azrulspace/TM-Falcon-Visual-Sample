import { check, session, open, dialog, done } from './lib.mjs';
const p = await session('Operator (sample)');
await open(p, '/assets?q=BRA_C001A_DP0001');
const focused = () => p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim() ?? '');
await p.getByRole('tab', { name: 'Cable' }).focus();
await p.keyboard.press('Enter');
await p.waitForTimeout(800);
check('tab bar by keyboard', p.url().endsWith('/cables'), p.url());
await open(p, '/assets?q=BRA_C001A_DP0001');
await p.getByRole('checkbox', { name: 'Select BRA_C001A_DP0001' }).focus();
await p.keyboard.press('Space');
check('checkbox by keyboard', (await p.getByRole('region', { name: 'Bulk actions toolbar' }).count()) === 1);
await p.getByRole('button', { name: 'Actions for BRA_C001A_DP0001' }).focus();
await p.keyboard.press('Enter');
await p.getByRole('menuitem', { name: 'Add tags' }).waitFor();
await p.keyboard.press('Enter');
await p.waitForTimeout(500);
check('row menu opens dialog by keyboard', (await dialog(p).innerText()).includes('Add tags to BRA_C001A_DP0001'));
check('dialog takes focus', await p.evaluate(() => Boolean(document.activeElement?.closest('[role=dialog]'))), await focused());
for (let i = 0; i < 8; i++) {
  await p.keyboard.press('Tab');
  await p.waitForTimeout(200); // a person's pace, so focus guards settle
}
check('focus stays in dialog', await p.evaluate(() => Boolean(document.activeElement?.closest('[role=dialog]'))), await focused());
await p.keyboard.press('Escape');
await p.keyboard.press('Escape');
await p.waitForTimeout(500);
check('escape closes', (await p.getByRole('dialog').count()) === 0);
// Tags never change a risk level, and a review changes only review data
await open(p, '/assets/TGP_P001');
const risk = () => p.locator('section[aria-labelledby^=risk-heading]').innerText();
const tags = () => p.locator('section[aria-labelledby^=tags-heading]').innerText();
const before = await risk();
await p.getByRole('button', { name: 'Add tags' }).click();
await dialog(p).getByRole('combobox').fill('drone');
await dialog(p).getByRole('combobox').press('Enter');
await dialog(p).getByRole('button', { name: 'Add 1 tag' }).click();
await p.waitForTimeout(800);
check('tags never change risk', (await risk()) === before);
const tagged = await tags();
await p.getByRole('button', { name: 'Review risk' }).click();
await dialog(p).getByText('Low', { exact: true }).click();
await dialog(p).getByText('I have reviewed this asset and confirm this risk level.').click();
await dialog(p).getByRole('button', { name: 'Confirm and save' }).click();
await p.waitForTimeout(800);
check('review changes only review data', (await tags()) === tagged && (await risk()).includes('Low'));
await done();
