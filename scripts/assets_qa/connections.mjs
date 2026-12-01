import { check, session, open, go, main, dialog, done } from './lib.mjs';
const p = await session('Admin (sample)');
const t0 = Date.now();
await open(p, '/settings/sites');
let rows = (await p.locator('tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')).join(' ; ');
check('site counts', rows.includes('Bukit Raja') && rows.includes('7,052 15,658') && rows.includes('2,597 5,542'), rows);
// move an asset between sites
await go(p, '/assets?q=TPG_C001A_DP0001'); await p.locator('tbody tr a').first().click(); await p.waitForTimeout(700);
await p.getByRole('button', { name: 'Edit' }).click(); await p.waitForTimeout(900);
await p.getByLabel('Site', { exact: true }).selectOption({ label: 'Bukit Raja' }); await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(900);
await go(p, '/settings/sites'); rows = (await p.locator('tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')).join(' ; ');
check('move changes both', rows.includes('7,053 15,658') && rows.includes('2,596 5,542'), rows);
await p.getByRole('link', { name: /2,596 assets on Teluk/ }).click(); await p.waitForTimeout(900);
check('site link asset tab', p.url().includes('/assets?siteId=') && (await main(p)).includes('2,596 assets'), p.url());
await go(p, '/settings/sites'); await p.getByRole('link', { name: /15,658 cables on Bukit/ }).click(); await p.waitForTimeout(900);
check('site link cable tab', p.url().includes('/cables?siteId=') && (await main(p)).includes('15,658 cables'), p.url());
await go(p, '/settings/sites/site-tpg/edit', 1500);
const tagged = (await main(p)).match(/Tagged events:\s*([\d,]+) of ([\d,]+)/);
check('tagged events row', Boolean(tagged) && !(await main(p)).includes('Tagged assets'), (await main(p)).slice(-300));
await p.getByRole('link', { name: new RegExp(`${tagged?.[1]} of`) }).click(); await p.waitForTimeout(1500);
check('tagged link opens the inbox', p.url().includes('/events?') && p.url().includes('tags=any') && (await p.getByText('Has any tag').count()) === 1, p.url());
// site delete blocked by derived counts
await go(p, '/settings/sites'); await p.getByRole('button', { name: 'Delete site Bukit Raja' }).click(); await p.waitForTimeout(400);
check('delete blocked', (await dialog(p).innerText()).includes('7,053 assets'), await dialog(p).innerText());
await p.keyboard.press('Escape');
// rename site reaches asset list and map
await go(p, '/settings/sites/site-tpg/edit', 1500); await p.getByLabel('Name').fill('Panglima Hub'); await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(1200);
await go(p, '/assets/TGP_P001'); check('rename on detail', (await main(p)).includes('Panglima Hub'));
// asset map
await go(p, '/assets/maps?feature=TPG_C001', 4000);
let body = await p.locator('body').innerText();
check('map asset inspector', body.includes('TPG_C001') && body.includes('Panglima Hub') && body.includes('In Service') && !body.includes('Not reviewed') && !/\d+ of 20/.test(body), body.slice(-900));
await p.getByRole('button', { name: /Open in Assets/ }).click(); await p.waitForTimeout(900);
check('map to detail', p.url().endsWith('/assets/TGP_P001'), p.url());
await go(p, '/assets/maps?feature=TPG_C001A_FD1', 4000); body = await p.locator('body').innerText();
check('map cable', body.includes('TPG_C001A_FD1') && (await p.getByRole('button', { name: /Open in Assets/ }).count()) === 1, body.slice(-600));
// events
await go(p, '/events?asset=AST-001'); await p.waitForTimeout(800);
const evt = await p.evaluate(() => null);
await go(p, '/events?asset=AST-003'); const refs = await p.locator('tbody a[title^="Asset TPG_"]').count();
check('event inbox asset links', refs > 0, String(refs));
const href = await p.locator('tbody a[title^="Asset TPG_"]').first().getAttribute('href');
await p.locator('tbody tr').filter({ has: p.locator('a[title^="Asset TPG_"]') }).first().dblclick(); await p.waitForTimeout(2000);
const card = await main(p);
check('event detail asset link and chips', p.url().includes('/events/') && (await p.locator(`main a[href="${href}"]`).count()) >= 1, p.url() + ' ' + href);
// devices
await go(p, '/assets/inventory', 1500);
const dref = p.locator('tbody a[title^="Asset TPG_"]').first();
const code = (await dref.innerText()).trim(); const dhref = await dref.getAttribute('href');
check('device asset code', code.startsWith('TPG_'), code);
await dref.click(); await p.waitForTimeout(900); await p.getByRole('button', { name: 'Delete' }).click(); await p.waitForTimeout(300);
const dlg = await dialog(p).innerText();
if (dlg.includes('parent of')) { check('device parent skip', true); await p.keyboard.press('Escape'); }
else {
  await dialog(p).getByRole('button', { name: 'Delete', exact: true }).click(); await p.waitForTimeout(900);
  await go(p, '/assets/inventory', 1500);
  check('deleted asset on devices', (await main(p)).includes('Deleted asset') && (await p.locator(`tbody a[href="${dhref}"]`).count()) >= 1);
}
// search
await p.keyboard.press('Meta+k'); await p.waitForTimeout(400);
await p.keyboard.type('BRA_C001A_DP0002'); await p.waitForTimeout(500);
check('search asset', (await p.getByRole('option', { name: /BRA_C001A_DP0002/ }).count()) >= 1);
const input = p.locator('[cmdk-input]'); await input.fill('BRA-KLG'); await p.waitForTimeout(400);
check('search cable', (await p.getByRole('option', { name: /BRA-KLG 144C_J_A/ }).count()) >= 1);
await input.fill('Import NEPS'); await p.waitForTimeout(300); await p.getByRole('option', { name: 'Import NEPS files' }).click(); await p.waitForTimeout(700);
check('search import entry', p.url().endsWith('/assets/import'));
console.log('ms', Date.now() - t0);
await done();
