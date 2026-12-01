import { check, session, open, dialog, done } from './lib.mjs';
const p = await session('Operator (sample)');
await open(p, '/assets?q=BRA_C001A_DP0001');
const focused = () => p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim() ?? '');
await p.getByRole('tab', { name: 'Cable' }).focus();
await p.keyboard.press('Enter');
await p.waitForTimeout(800);
check('tab bar by keyboard', p.url().endsWith('/cables'), p.url());
await open(p, '/assets?q=BRA_C001A_DP0001');
check('no row checkboxes', (await p.getByRole('checkbox', { name: 'Select BRA_C001A_DP0001' }).count()) === 0);
await p.getByRole('button', { name: 'Actions for BRA_C001A_DP0001' }).focus();
await p.keyboard.press('Enter');
await p.getByRole('menuitem', { name: 'Edit' }).waitFor();
const items = await p.getByRole('menuitem').allInnerTexts();
check('row menu has Edit and Delete only', items.map((item) => item.trim()).join() === 'Edit,Delete', items.join());
await p.keyboard.press('End');
await p.keyboard.press('Enter');
await p.waitForTimeout(500);
check('row menu opens dialog by keyboard', (await dialog(p).innerText()).includes('BRA_C001A_DP0001'));
check('dialog takes focus', await p.evaluate(() => Boolean(document.activeElement?.closest('[role=dialog]'))), await focused());
for (let i = 0; i < 8; i++) {
  await p.keyboard.press('Tab');
  await p.waitForTimeout(200); // a person's pace, so focus guards settle
}
check('focus stays in dialog', await p.evaluate(() => Boolean(document.activeElement?.closest('[role=dialog]'))), await focused());
await p.keyboard.press('Escape');
await p.waitForTimeout(500);
check('escape closes', (await p.getByRole('dialog').count()) === 0);
await done();
