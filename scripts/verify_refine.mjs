// Browser verification of the refinement: tag scope, tag cells, pinned columns, event tags card and
// category colours. Start the dev server first, then run:
//   ASSETS_URL=http://localhost:5173 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/verify_refine.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { browser, check, done, go, open, session } from './assets_qa/lib.mjs';

const out = 'qa/refine';
await mkdir(out, { recursive: true });
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const settle = (page, ms = 700) => page.waitForTimeout(ms);
const wide = { width: 1366, height: 900 };
const dialog = (page) => page.locator('[data-slot=dialog-content]');
const popover = (page) => page.locator('[data-slot=popover-content]').last();
const tagsCard = (page) => page.locator('[data-testid=event-tags-card]');
const options = async (page) => (await page.getByRole('option').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());

// 1. Scope
const p = await session('Admin (sample)', wide);
await open(p, '/settings/tags');
await p.click('#create-tag-button');
const boxes = dialog(p).getByRole('checkbox');
check('1 both places checked by default', (await boxes.count()) === 2 && (await boxes.nth(0).isChecked()) && (await boxes.nth(1).isChecked()));
await boxes.nth(0).click();
await boxes.nth(1).click();
await dialog(p).getByRole('textbox', { name: 'Tag name' }).fill('gate open');
await dialog(p).getByRole('button', { name: 'Create tag' }).click();
check('1 one place is required', (await dialog(p).innerText()).includes('Choose at least one place.'));
await boxes.nth(0).click();
await shot(p, '1_create_dialog');
await dialog(p).getByRole('button', { name: 'Create tag' }).click();
await settle(p);
await go(p, '/settings/tags?q=gate');
const row = p.locator('[data-tag-row]').first();
check('1 listed for assets only', (await row.innerText()).includes('Assets') && (await row.innerText()).includes('Not used on events'), await row.innerText());
await go(p, '/events?tags=tag_monkey');
await p.getByRole('button', { name: /^Tags/ }).first().click();
const filterNames = await popover(p).getByRole('list', { name: 'Tags' }).innerText();
check('1 not in the event filter', !filterNames.includes('gate open') && !filterNames.includes('cable sag') && filterNames.includes('kite string'));
await p.keyboard.press('Escape');
await go(p, '/assets');
await p.getByRole('button', { name: /^Tags/ }).first().click();
const assetNames = await popover(p).getByRole('list', { name: 'Tags' }).innerText();
check('1 in the asset filter without event only tags', assetNames.includes('gate open') && !assetNames.includes('kite string') && !assetNames.includes('graffiti'));
await p.keyboard.press('Escape');
await go(p, '/events/EVT-0200', 1800);
const field = tagsCard(p).getByRole('combobox');
await field.fill('gate');
await settle(p, 300);
check('1 not suggested on events', !(await options(p)).some((text) => text.startsWith('gate open')), (await options(p)).join('|'));
await field.fill('gate open');
await settle(p, 300);
check('1 widen option', (await options(p))[0] === 'Use "gate open" on events too', (await options(p)).join('|'));
await field.press('Enter');
await settle(p);
check('1 added to the event', (await tagsCard(p).innerText()).includes('gate open'));
await field.fill('brand new');
await settle(p, 300);
check('1 create option names the place', (await options(p)).includes('Create "brand new" for events only'), (await options(p)).join('|'));
await field.fill('');
await go(p, '/settings/tags?q=gate');
const chips = await p.locator('[data-tag-row]').first().innerText();
check('1 Tag Management shows both places', /Assets[\s\S]*Events/.test(chips) && !chips.includes('Not used'), chips);
await p.getByRole('button', { name: 'Actions for gate open' }).click();
await p.getByRole('menuitem', { name: 'Change where it is used' }).click();
await dialog(p).getByRole('checkbox').nth(1).click();
check('1 used place cannot be removed', (await dialog(p).innerText()).includes('gate open is on 1 event. Remove it from that event first, or keep Events selected.') && (await dialog(p).getByRole('button', { name: 'Save changes' }).isDisabled()));
check('1 link to the filtered inbox', (await dialog(p).getByRole('link', { name: /View the events/ }).getAttribute('href')).startsWith('/events?tags='));
await shot(p, '1_scope_blocked');
await p.keyboard.press('Escape');
await go(p, '/settings/tags?tab=history');
check('1 history line', (await p.locator('tbody').innerText()).includes('Assets, Events'));
await go(p, '/settings/tags?scope=Event&size=100');
check('1 scope filter', !(await p.locator('tbody').innerText()).includes('cable sag') && (await p.getByLabel('Used on').inputValue()) === 'Event');

// 2. Tag cells
const cellState = (page, selector) =>
  page.$$eval(selector, (rows) =>
    rows.slice(0, 12).map((tr) => {
      const cell = tr.querySelector('[data-tag-cell]');
      const column = (cell ?? [...tr.querySelectorAll('span')].find((span) => span.textContent === 'No tags'))?.closest('td');
      const shown = cell ? cell.querySelectorAll('[data-cell-chip]').length : 0;
      const more = cell?.textContent.match(/\+(\d+)/)?.[1];
      return { height: Math.round(tr.getBoundingClientRect().height), width: Math.round(column.getBoundingClientRect().width), x: Math.round(column.getBoundingClientRect().x), total: shown + Number(more ?? 0) };
    }),
  );
await go(p, '/assets', 1500);
const assetCells = await cellState(p, 'main tbody tr');
check('2 asset counts', assetCells.map((c) => c.total).join() === '0,1,2,3,4,0,6,9,12,15,18,20', assetCells.map((c) => c.total).join());
check('2 asset rows keep one height, width and place', new Set(assetCells.map((c) => `${c.height} ${c.width} ${c.x}`)).size === 1, JSON.stringify(assetCells));
await shot(p, '2_assets_cells');
const cell = p.locator('[data-tag-cell=BRA_C001A_DP0011]');
await cell.hover();
await settle(p);
check('2 hover opens all tags', (await popover(p).innerText()).includes('20 tags') && (await popover(p).locator('li').count()) === 20);
await shot(p, '2_assets_popover');
await p.mouse.move(5, 5);
await settle(p);
await cell.focus();
await p.keyboard.press('Enter');
await settle(p);
check('2 Enter opens the popover and focus moves in', await p.evaluate(() => Boolean(document.activeElement?.closest('[data-slot=popover-content]'))));
await p.keyboard.press('Escape');
await settle(p);
check('2 Escape closes and focus returns', (await p.locator('[data-slot=popover-content]').count()) === 0 && (await p.evaluate(() => document.activeElement?.getAttribute('data-tag-cell'))) === 'BRA_C001A_DP0011');
await cell.click();
await settle(p);
check('2 click opens without opening the row', p.url().endsWith('/assets') && (await popover(p).innerText()).includes('20 tags'));
await p.keyboard.press('Escape');
const inactive = p.locator('[data-tag-cell=BRA_C001A_DP0001]');
check('2 inactive chip', (await inactive.locator('[title=Inactive]').count()) === 1 && !(await inactive.innerText()).includes('(inactive)'));
await p.locator('thead').getByRole('button', { name: 'Tags' }).click();
await settle(p);
await p.locator('thead').getByRole('button', { name: 'Tags' }).click();
await settle(p);
check('2 assets sort by tag count', p.url().includes('sort=tags') && (await cellState(p, 'main tbody tr'))[0].total === 20, p.url());
await go(p, '/events', 2000);
const eventCells = await cellState(p, 'main tbody tr');
check('2 event counts', eventCells.map((c) => c.total).join() === '0,1,2,3,5,0,8,10,14,17,20,2', eventCells.map((c) => c.total).join());
// The first row has no asset chip, so it is compared on width and place only.
check('2 event rows keep one height, width and place', new Set(eventCells.slice(1).map((c) => `${c.height} ${c.width} ${c.x}`)).size === 1 && new Set(eventCells.map((c) => `${c.width} ${c.x}`)).size === 1, JSON.stringify(eventCells));
await p.locator('th', { hasText: 'Tags' }).click();
await settle(p);
check('2 events sort by tag count', (await cellState(p, 'main tbody tr'))[0].total === 20);

// 3. Pinned columns
await go(p, '/overview');
await go(p, '/events', 2000);
const region = p.getByRole('region', { name: 'Events table, scrolls sideways' });
const pins = () =>
  region.evaluate((box) => ({
    left: box.hasAttribute('data-under-left'),
    right: box.hasAttribute('data-under-right'),
    room: box.scrollWidth - box.clientWidth,
    columns: [...box.querySelectorAll('thead [data-col]')].map((th) => {
      const head = th.getBoundingClientRect();
      const cells = [...box.querySelectorAll(`tbody [data-col="${th.dataset.col}"]`)].slice(0, 6);
      const aligned = cells.every((td) => Math.abs(td.getBoundingClientRect().x - head.x) < 1 && Math.abs(td.getBoundingClientRect().width - head.width) < 1);
      // The pinned cell is what a person sees at its own centre.
      const seen = cells.slice(0, 4).every((td) => {
        const r = td.getBoundingClientRect();
        return td.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 4));
      });
      return { id: th.dataset.col, x: Math.round(head.x), aligned, seen, solid: cells.every((td) => !/rgba\(.*, 0\)$/.test(getComputedStyle(td).backgroundColor)) };
    }),
  }));
const start = await pins();
check('3 table scrolls, right separator only', start.room > 0 && !start.left && start.right, JSON.stringify(start));
await region.locator('tbody tr').nth(1).locator('[data-col=select] > div').click();
await region.evaluate((box) => (box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2));
await region.locator('tbody tr').nth(2).hover();
await settle(p);
const middle = await pins();
check('3 middle: both separators, pinned cells fixed, aligned and opaque', middle.left && middle.right && middle.columns.every((c, i) => c.aligned && c.seen && c.solid && c.x === start.columns[i].x), JSON.stringify(middle));
await shot(p, '3_events_middle');
await region.evaluate((box) => (box.scrollLeft = box.scrollWidth));
await settle(p);
const end = await pins();
check('3 far right: left separator only', end.left && !end.right && end.columns.every((c) => c.aligned && c.seen), JSON.stringify(end));
await shot(p, '3_events_end');
await region.focus();
await p.keyboard.press('ArrowLeft');
await settle(p);
check('3 arrow keys scroll', (await region.evaluate((box) => box.scrollWidth - box.clientWidth - box.scrollLeft)) > 20);
await p.getByRole('button', { name: 'Add tags to EVT-0254' }).click();
await popover(p).getByRole('combobox').fill('monkey');
await popover(p).getByRole('combobox').press('Enter');
await settle(p);
check('3 Add tags from the row', (await popover(p).innerText()).includes('monkey') && p.url().includes('/events') && !p.url().includes('/events/EVT'));
await shot(p, '3_events_add_tags');
await p.keyboard.press('Escape');
await p.keyboard.press('Escape');
await p.setViewportSize({ width: 2200, height: 900 });
await settle(p);
const roomy = await pins();
check('3 no separator when the table fits', roomy.room <= 1 && !roomy.left && !roomy.right, JSON.stringify(roomy));
await p.setViewportSize({ width: 1024, height: 800 });
await settle(p);
const narrow = await pins();
check('3 narrow: checkbox, Event and Actions stay pinned', narrow.columns.map((c) => c.id).join() === 'select,event,actions' && narrow.columns.every((c) => c.aligned), JSON.stringify(narrow));
await p.setViewportSize(wide);
for (const [path, name] of [['/assets', 'assets table'], ['/assets/inventory', 'Devices table'], ['/cases', 'Cases table']]) {
  await p.setViewportSize({ width: 1024, height: 800 });
  await go(p, path, 1800);
  const box = p.getByRole('region', { name: `${name}, scrolls sideways` });
  await box.evaluate((el) => (el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2));
  await settle(p, 400);
  const state = await box.evaluate((el) => ({ pinned: el.querySelectorAll('thead [data-pin]').length, aligned: [...el.querySelectorAll('thead [data-col]')].every((th) => { const td = el.querySelector(`tbody [data-col="${th.dataset.col}"]`); return Math.abs(td.getBoundingClientRect().x - th.getBoundingClientRect().x) < 1; }), room: el.scrollWidth - el.clientWidth }));
  check(`3 ${path} pinned`, state.pinned >= 2 && state.aligned, JSON.stringify(state));
  await shot(p, `3_${path.split('/').pop()}_pinned`);
}
await p.setViewportSize(wide);
const viewer = await session('Viewer (sample)', wide);
await open(viewer, '/events', 2200);
check('3 viewer has Open only', (await viewer.getByRole('button', { name: 'Open EVT-0258' }).count()) === 1 && (await viewer.getByRole('button', { name: /^Add tags to/ }).count()) === 0 && (await viewer.getByRole('button', { name: /^More actions for/ }).count()) === 0);

// 4. Event detail
await go(p, '/events/EVT-0201', 2000);
const place = () =>
  p.evaluate(() => {
    const card = document.querySelector('[data-testid=event-tags-card]');
    const facts = [...document.querySelectorAll('h2, h3')].filter((h) => /Key operational facts/.test(h.textContent) && h.offsetParent).pop();
    return { count: document.querySelectorAll('[data-testid=event-tags-card]').length, previous: card.previousElementSibling?.textContent.slice(0, 40), below: facts ? card.getBoundingClientRect().y > facts.getBoundingClientRect().y : false, rightOf: facts ? Math.abs(card.getBoundingClientRect().x - facts.closest('section, div.rounded-xl').getBoundingClientRect().x) < 2 : false, history: /History \(/.test(card.textContent), block: card.textContent.includes('Tag history') || card.textContent.includes('No tag changes yet') };
  });
let at = await place();
check('4 right column, below the key facts', at.count === 1 && at.below && at.rightOf, JSON.stringify(at));
check('4 no history link without entries', !at.history && !at.block);
await tagsCard(p).getByRole('combobox').fill('monkey');
await tagsCard(p).getByRole('combobox').press('Enter');
await settle(p, 900);
check('4 history link with the count', (await tagsCard(p).getByRole('button', { name: 'History (1)' }).count()) === 1);
await shot(p, '4_event_detail');
await tagsCard(p).getByRole('button', { name: 'History (1)' }).click();
await settle(p);
const sheet = p.locator('[data-testid=risk-history-sheet]');
check('4 history panel filtered to Tags', (await sheet.getByTestId('risk-history-filter-tags').getAttribute('aria-pressed')) === 'true' && (await sheet.getByTestId('risk-history-entry-tag').count()) === 1);
await shot(p, '4_event_history');
await p.keyboard.press('Escape');
await p.setViewportSize({ width: 1100, height: 900 });
await settle(p);
at = await place();
check('4 narrow: follows the risk assessment', at.count === 1 && /Risk assessment/i.test(at.previous ?? ''), JSON.stringify(at));
await p.setViewportSize(wide);
await open(viewer, '/events/EVT-0238', 1800);
check('4 viewer sees chips only', (await tagsCard(viewer).getByRole('combobox').count()) === 0 && (await tagsCard(viewer).innerText()).includes('monkey') && !(await tagsCard(viewer).innerText()).includes('Tags do not change'));

// 5. Category colours
await go(p, '/assets/categories');
for (const [code, preset] of [['FDP', 'red'], ['FDC', null]]) {
  const card = p.getByRole('region', { name: `Category ${code}`, exact: true });
  await card.getByRole('button', { name: new RegExp(`^Colour for ${code},`) }).click();
  if (preset) await popover(p).getByRole('radio', { name: preset }).click();
  else await popover(p).getByRole('textbox', { name: 'Hex colour' }).fill('#e11d9a');
  await popover(p).getByRole('button', { name: 'Done' }).click();
  await settle(p, 300);
  await card.getByRole('button', { name: 'Save' }).click();
  await settle(p, 900);
}
await shot(p, '5_categories');
const colourOf = (code) => p.locator('main tbody .category_badge', { hasText: new RegExp(`^${code}$`) }).first().evaluate((el) => getComputedStyle(el).color);
await go(p, '/assets?q=BRA_C001');
check('5 custom colour in the list', (await colourOf('FDC')) === 'rgb(225, 29, 154)', await colourOf('FDC'));
check('5 preset colour in the list', (await colourOf('FDP')) === 'rgb(248, 113, 113)', await colourOf('FDP'));
await go(p, '/assets/maps', 5000);
await p.getByRole('button', { name: 'Legend' }).click();
await settle(p);
const rules = await p.evaluate(() => document.getElementById('category_colours').textContent);
check('5 map symbols', rules.includes('.cat_FDC{--category-ink:#E11D9A') && rules.includes('.cat_FDP{--category-ink:var(--category-red)') && (await p.locator('.cat_FDC').first().evaluate((el) => getComputedStyle(el).borderTopColor)) === 'rgb(225, 29, 154)');
await shot(p, '5_map_legend');

// 6. Checks from Prototype tools
await go(p, '/settings/tags');
await p.getByRole('button', { name: 'User account menu' }).click();
await p.getByRole('menuitem', { name: 'Prototype tools' }).click();
await p.getByRole('button', { name: 'Run asset checks' }).click();
await p.getByText(/^Site checks: \d+ passed/).waitFor({ timeout: 60000 });
const summaries = await p.getByText(/^(Asset checks|Tag connection checks|Site checks): \d+ passed/).allInnerTexts();
check('6 no check fails', summaries.length === 3 && summaries.every((text) => text.includes(' 0 failed')), summaries.join(' '));
await shot(p, '6_checks');
await writeFile(`${out}/refine_results.json`, JSON.stringify({ checks: summaries }, null, 2));
console.log(summaries.join('\n'));
await done();
