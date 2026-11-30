import { browser, base, check, done } from './lib.mjs';
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(() => {
  if (!sessionStorage.getItem('i')) {
    localStorage.clear();
    localStorage.setItem('ds_account', 'Admin (sample)');
    sessionStorage.setItem('i', '1');
  }
});
const one = await context.newPage();
await one.goto(`${base}/assets?q=BRA_C001A_DP0001`);
await one.waitForTimeout(2000);
const two = await context.newPage();
await two.goto(`${base}/assets?q=BRA_C001A_DP0001`);
await two.waitForTimeout(2500);
await one.getByRole('button', { name: 'Actions for BRA_C001A_DP0001' }).click();
await one.getByRole('menuitem', { name: 'Delete' }).click();
await one.locator('[data-slot=dialog-content]').getByRole('button', { name: 'Delete', exact: true }).click();
await one.waitForTimeout(1500);
check('second tab syncs', (await two.locator('main').first().innerText()).includes('No assets match your filters.'));
await one.goto(`${base}/assets?status=deleted`);
await one.waitForTimeout(1800);
check('reload keeps edits', (await one.locator('main').first().innerText()).includes('BRA_C001A_DP0001'));
await done();
