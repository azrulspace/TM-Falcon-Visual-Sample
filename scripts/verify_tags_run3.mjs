// Browser verification for tags Run 3 (event tags, inbox filter and connections).
// Start the dev server first, then run:
//   TAGS_URL=http://localhost:5173 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/verify_tags_run3.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const base = process.env.TAGS_URL || 'http://localhost:5173';
const out = 'qa/tags_runs';
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
const errors = [];
const record = (id, pass, note) => results.push({ id, status: pass ? 'PASS' : 'FAIL', note });
const settle = (page, ms = 800) => page.waitForTimeout(ms);
const open = async (page, path, ms = 1500) => {
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(ms);
};
const watch = (page) => {
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/Failed to load resource|AJAXError|tile|WebGL/i.test(message.text())) errors.push(message.text());
  });
};

async function session(account, width = 1440, theme = 'dark') {
  const context = await browser.newContext({ viewport: { width, height: 1100 } });
  // The web font comes from another host and can stall the first load, so walks skip it.
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  await context.addInitScript(([name, mode]) => {
    if (!sessionStorage.getItem('verify_init')) {
      if (!localStorage.getItem('verify_seeded')) {
        localStorage.clear();
        localStorage.setItem('verify_seeded', '1');
      }
      localStorage.setItem('ds_account', name);
      localStorage.setItem('ds_theme', mode);
      sessionStorage.setItem('verify_init', '1');
    }
  }, [account, theme]);
  const page = await context.newPage();
  watch(page);
  return { context, page };
}

// Tag changes are read from the event history panel
const historyOf = async (target) => {
  await target.locator('section[aria-labelledby^=event-tags]').getByRole('button', { name: /^History \(\d+\)$/ }).click();
  await settle(target, 500);
  const text = await target.locator('[data-testid=risk-history-sheet]').innerText();
  await target.keyboard.press('Escape');
  await settle(target, 300);
  return text;
};
const { buildSeed, SEED_EVENTS } = await import('../src/features/tags/seed.ts');
const withCctv = buildSeed().eventLinks.filter((link) => link.tagId === 'tag_cctv_present').length;

const operator = await session('Operator (sample)');
const page = operator.page;
const card = page.locator('section[aria-labelledby^=event-tags]');
const box = card.getByRole('combobox');
const list = card.getByRole('list', { name: 'Tags on this event' });
const notice = () => card.locator('[id$=-notice]').innerText();

await open(page, '/events/EVT-0001');
const riskText = async () => (await page.locator('main').first().innerText()).match(/risk assessment[\s\S]{0,600}/i)?.[0].split(/\nTags\n/)[0] ?? '';
const riskBefore = await riskText();
record('Event Tags field with safety line', (await card.innerText()).includes('Tags do not change the risk level.') && (await card.innerText()).includes('0 of 20'), 'Field shows the count and the helper line.');
await box.fill('onke');
await settle(page, 200);
const options = await page.getByRole('option').allInnerTexts();
record('AC 1 suggestions contain the text, any case, up to 8', options.length > 0 && options.length <= 8 && options[0].toLowerCase().includes('onke') && (await page.locator('[role=option] mark').count()) > 0, `${options.length} options, match highlighted.`);
await box.fill('mon');
await box.press('ArrowDown');
await box.press('ArrowUp');
await box.press('Enter');
await settle(page);
record('AC 2 picking an existing tag adds it at once', (await list.innerText()).includes('monkey'), 'Added with the keyboard.');
await box.fill('zipline');
await settle(page, 200);
const createOption = await page.getByRole('option', { name: 'Create "zipline" for events only' }).count();
await box.press('Enter');
await settle(page);
record('AC 3 new tag is created and added', createOption === 1 && (await list.innerText()).includes('zipline'), 'Create "zipline" saved with Enter.');
await box.fill('THEFT');
await box.press('Enter');
await settle(page);
record('AC 4 existing name in any case adds the existing tag', (await list.innerText()).includes('theft') && !(await list.innerText()).includes('THEFT'), 'theft added, nothing created.');
await box.fill('Monkey');
await box.press('Enter');
await settle(page, 300);
record('AC 5 duplicate adds nothing', (await notice()) === 'monkey is already on this event.' && (await list.getByText('monkey', { exact: true }).count()) === 1, await notice());
await box.fill('CCTV Present');
await box.press('Enter');
await settle(page, 300);
record('AC 10 deactivated tag', (await notice()) === 'This tag is deactivated' && !(await list.innerText()).includes('CCTV'), await notice());
await box.fill('x'.repeat(41));
record('Name longer than 40 characters', (await notice()) === 'Tag names can have up to 40 characters.', await notice());
await box.fill('');
await box.press('Backspace');
record('Backspace on an empty field removes nothing', (await list.locator('li').count()) === 3, 'Three tags remain.');
await card.getByRole('button', { name: 'Remove tag zipline' }).focus();
await page.keyboard.press('Enter');
await settle(page);
const removed = (await page.getByText('Removed zipline.').count()) === 1 && !(await list.innerText()).includes('zipline');
await page.getByRole('button', { name: 'Undo' }).first().click();
await settle(page);
record('AC 6 remove saves at once with undo', removed && (await list.innerText()).includes('zipline'), 'Removed zipline, Undo restored it.');
const historyText = await historyOf(page);
record('AC 11 event history', historyText.includes('Tag removed: zipline') && historyText.includes('Tag added: zipline') && historyText.includes('Operator (sample)'), 'Added and removed entries with user and time.');
const riskAfter = await riskText();
if (riskAfter !== riskBefore) console.log(JSON.stringify({ riskBefore, riskAfter }));
record('AC 7 risk untouched by tag writes', riskBefore.length > 0 && riskAfter === riskBefore, `Risk card text compared before and after tag writes.`);
await card.scrollIntoViewIfNeeded();
await page.screenshot({ path: `${out}/run3_event_tags.png` });

await open(page, `/events/${SEED_EVENTS.nearLimit}`);
await box.fill('crowd');
await box.press('Enter');
await settle(page);
await box.fill('monkeys');
await box.press('Enter');
await settle(page, 300);
record('AC 9 limit keeps the text', (await notice()) === 'An event can have up to 20 tags.' && (await box.inputValue()) === 'monkeys', await notice());

// Inbox
await open(page, '/events');
const kpiBefore = await page.locator('main').first().innerText().then((text) => text.slice(0, text.indexOf('All')));
await open(page, '/events?tags=tag_monkey,tag_theft');
const rows = await page.locator('tbody tr').count();
const ids = await page.locator('tbody tr').allInnerTexts();
const unique = new Set(ids.map((text) => text.match(/EVT[-_]\d+/)?.[0]));
record('AC 13 any of, each event once', rows > 0 && unique.size === rows, `${rows} rows, ${unique.size} unique events.`);
const kpiAfter = await page.locator('main').first().innerText().then((text) => text.slice(0, text.indexOf('All')));
record('FR 16 summary counts behave as with other filters', kpiAfter === kpiBefore, 'Summary cells ignore filters, tab counts follow them.');
const allTab = await page.locator('button', { hasText: /^All\s*\d+$/ }).first().innerText();
record('Status tab count follows the tag filter', allTab.replace(/\D/g, '') === String(rows), `All tab: ${allTab.replace(/\n/g, ' ')}`);
await open(page, '/events?tags=tag_monkey,tag_theft&priority=High&tab=new');
const combined = await page.locator('tbody tr').allInnerTexts();
record('AC 14 combined with other filters', combined.length > 0 && combined.length < rows + 1 && combined.every((text) => text.includes('High') && text.includes('New')), `${combined.length} rows match tags, High and New.`);
await open(page, '/events?tags=tag_cctv_present');
record('AC 15 deactivated tag filter', (await page.locator('tbody tr').count()) === withCctv && (await page.locator('tbody').innerText()).includes(SEED_EVENTS.withInactive.slice(4)), 'Events keep the deactivated tag.');
await open(page, '/events?tags=tag_fence_damage&priority=Low');
record('AC 16 empty state', (await page.getByText('No events have the selected tags.').count()) === 1, 'Exact empty text.');
await page.getByRole('button', { name: 'Clear all filters' }).click();
await settle(page);
record('Clear filters removes the tags parameter', !page.url().includes('tags=') && (await page.locator('tbody tr').count()) > 3, page.url());
await open(page, '/events?tags=tag_unknown,tag_theft');
record('C24 unknown id notice in the inbox', (await page.getByText('Some tags in this link no longer exist.').count()) === 1, 'Notice shown, known tag applied.');
await open(page, '/events');
await page.getByRole('button', { name: 'Tags', exact: true }).click();
await page.getByRole('list', { name: 'Tags' }).getByText('person', { exact: true }).click();
await settle(page);
record('Filter picked in the toolbar writes the URL', page.url().includes('tags=tag_person'), page.url());
await page.screenshot({ path: `${out}/run3_inbox_filter.png` });

// Tag Management counts open the lists with the same number of rows (C9)
await operator.context.close();
const admin = await session('Admin (sample)');
const a = admin.page;
await open(a, '/settings/tags?size=100');
const wanted = ['tag_monkey', 'tag_theft', 'tag_drone', 'tag_cctv_present'];
const mismatches = [];
for (const id of wanted) {
  await open(a, '/settings/tags?size=100', 900);
  const links = a.locator(`[data-tag-row=${id}] a`);
  const assets = Number(await links.nth(0).innerText());
  const events = Number(await links.nth(1).innerText());
  await links.nth(1).click();
  await settle(a, 1200);
  const eventRows = await a.locator('tbody tr').count();
  await open(a, '/settings/tags?size=100', 900);
  await a.locator(`[data-tag-row=${id}] a`).nth(0).click();
  await settle(a, 1200);
  const assetRows = await a.locator('tbody tr').count();
  if (assets !== assetRows || events !== eventRows) mismatches.push(`${id}: assets ${assets}/${assetRows}, events ${events}/${eventRows}`);
}
record('C9 counts equal filtered rows', mismatches.length === 0, mismatches.join('; ') || `Checked ${wanted.length} tags.`);

// Rename and merge reach events (C4, C5)
await open(a, '/settings/tags');
await open(a, '/settings/tags?q=person');
await a.click('#tag-actions-tag_person');
await a.getByRole('menuitem', { name: 'Rename' }).click();
await a.getByRole('textbox', { name: 'Tag name' }).fill('pedestrian');
await a.click('[data-slot=dialog-content] button[type=submit]');
await settle(a);
await open(a, '/settings/tags?q=monkeys');
await a.click('#tag-actions-tag_monkeys');
await a.getByRole('menuitem', { name: 'Merge into another tag' }).click();
await a.locator('[data-slot=dialog-content] select').selectOption({ label: 'monkey' });
await a.getByRole('button', { name: 'Merge tags' }).click();
await settle(a);
await open(a, `/events/${SEED_EVENTS.person}`);
record('C4 rename reaches event chips', (await a.locator('section[aria-labelledby^=event-tags]').innerText()).includes('pedestrian'), 'The event shows pedestrian.');
await open(a, `/events/${SEED_EVENTS.mergeCandidate}`);
const merged = await historyOf(a);
record('C5 merge reaches events and history', merged.includes('monkeys, merged into monkey'), 'History reads merged into.');
await open(a, '/events?tags=tag_monkeys');
record('Merged id in a URL resolves to the survivor', (await a.locator('tbody tr').count()) >= 4, 'tag_monkeys shows the monkey events.');

// Tab sync (C14)
const second = await admin.context.newPage();
watch(second);
await open(second, '/events/EVT-0253');
await open(a, '/events/EVT-0253');
const field = a.locator('section[aria-labelledby^=event-tags]').getByRole('combobox');
await field.fill('second tab');
await field.press('Enter');
await settle(a, 1000);
record('C14 second tab updates', (await second.locator('section[aria-labelledby^=event-tags]').innerText()).includes('second tab'), 'The other tab shows the new tag without a reload.');
await a.reload({ waitUntil: 'domcontentloaded' });
await settle(a, 1200);
record('C14 reload keeps data', (await a.locator('section[aria-labelledby^=event-tags]').innerText()).includes('second tab'), 'Tag still present after reload.');
await second.close();

// Failure and conflict (C23) through Prototype tools
const tools = async (label) => {
  await a.getByRole('button', { name: 'User account menu' }).click();
  await a.getByRole('menuitem', { name: 'Prototype tools' }).click();
  await a.getByRole('radiogroup', { name: 'Tag failure injection' }).getByText(label, { exact: true }).click();
  await a.keyboard.press('Escape');
  await settle(a, 500);
};
await tools('Next save fails');
await field.fill('retry me');
await field.press('Enter');
await settle(a);
const failed = (await a.getByText('Unable to save. Try again.').count()) === 1;
await a.getByRole('button', { name: 'Retry' }).click();
await settle(a);
record('C23 failure then retry', failed && (await a.locator('section[aria-labelledby^=event-tags]').innerText()).includes('retry me'), 'Inline error, Retry saved the tag.');
await tools('Next save conflicts');
await field.fill('conflict me');
await field.press('Enter');
await settle(a);
record('C23 conflict message with reload', (await a.getByText('This event was changed by someone else. Reload to see the latest.').count()) === 1 && (await a.getByRole('button', { name: 'Reload' }).count()) === 1, 'Exact conflict text.');

// Optional connections
await open(a, '/cases/CAS-0007');
record('C19 case source event chips', (await a.getByRole('button', { name: /monkey.*Show tag details/ }).count()) >= 1, 'CAS-0007 shows EVT-0257 tags.');
await open(a, '/events/EVT-0257');
await a.getByRole('button', { name: /monkey.*Show tag details/ }).first().click();
const popover = await a.locator('[data-slot=popover-content]').innerText();
record('C17 chip popover', popover.includes('Assets') && popover.includes('Events') && popover.includes('Open in Tag Management'), 'Counts and Admin link.');
await a.keyboard.press('Escape');
await a.keyboard.press('Meta+k');
await settle(a, 400);
record('C15 global search finds tags', (await a.getByRole('option', { name: /Tag monkey: events/ }).count()) === 1 && (await a.getByRole('option', { name: /Tag monkey: assets/ }).count()) === 1, 'Asset and event entries per tag.');
record('C16 command palette', (await a.getByRole('option', { name: /Filter events by tag/ }).count()) === 1 && (await a.getByRole('option', { name: /Tag Management/ }).count()) >= 1, 'Both commands listed.');
await a.getByRole('option', { name: /Filter events by tag/ }).click();
await settle(a, 1000);
record('C16 filter command opens the inbox filter', a.url().includes('/events') && (await a.getByText('Filter by tag').count()) === 1, a.url());

// C21 pole events tab: tag the first listed event, then look for the chip
await open(a, '/assets/poles/TGP_P005?tab=events');
const firstHref = await a.locator('table a[href^="/events/"]').first().getAttribute('href');
await open(a, firstHref);
await field.fill('on pole');
await field.press('Enter');
await settle(a);
await open(a, '/assets/poles/TGP_P005?tab=events');
record('C21 pole Events tab chips', (await a.locator('table').getByText('on pole').count()) === 1, `${firstHref} shows its tag in the table.`);

// C18 overview popup
await open(a, '/events/EVT-0248');
await field.fill('on map');
await field.press('Enter');
await settle(a);
await open(a, '/overview?selected=event:EVT-0248', 3500);
let popup = await a.getByTestId('event-popup-content').count();
if (!popup) {
  await open(a, '/overview?type=event&id=EVT-0248', 3500);
  popup = await a.getByTestId('event-popup-content').count();
}
const popupText = popup ? await a.getByTestId('event-popup-content').innerText() : '';
record('C18 overview popup chips', popupText.includes('on map'), popup ? 'Popup shows the tag.' : 'Popup did not open.');
await a.screenshot({ path: `${out}/run3_overview_popup.png` });

// Connection checks
await open(a, '/settings/tags');
await a.getByRole('button', { name: 'User account menu' }).click();
await a.getByRole('menuitem', { name: 'Prototype tools' }).click();
await a.getByRole('button', { name: 'Run connection checks' }).click();
await a.waitForSelector('text=/\\d+ passed, \\d+ failed, \\d+ skipped\\./');
const summary = await a.getByText(/\d+ passed, \d+ failed, \d+ skipped\./).innerText();
const checks = (await a.locator('li', { has: a.locator('.font-mono') }).allInnerTexts()).map((text) => text.replace(/\n+/g, ' | '));
record('Connection checks C1 to C30', summary.includes('0 failed') && checks.length === 30, summary);
await a.screenshot({ path: `${out}/run3_connection_checks.png` });
await admin.context.close();

// Viewer (AC 8 and C13)
const viewer = await session('Viewer (sample)', 1180, 'light');
await open(viewer.page, `/events/${SEED_EVENTS.threeTags}`);
const viewerCard = viewer.page.locator('section[aria-labelledby^=event-tags]');
record('AC 8 viewer sees chips without controls', (await viewerCard.getByRole('combobox').count()) === 0 && (await viewerCard.getByRole('button', { name: /^Remove tag/ }).count()) === 0 && (await viewerCard.innerText()).includes('monkey'), 'No combobox and no remove control.');
await viewer.context.close();

// Tablet, keyboard and names
const tablet = await session('Operator (sample)', 820, 'light');
await open(tablet.page, '/events/EVT-0258', 2000);
const tabletBox = tablet.page.locator('section[aria-labelledby^=event-tags]').getByRole('combobox');
await tabletBox.focus();
await tablet.page.keyboard.type('the');
await settle(tablet.page, 200);
await tablet.page.keyboard.press('Escape');
await settle(tablet.page, 200);
record('Escape closes suggestions', (await tablet.page.getByRole('listbox', { name: 'Tag suggestions' }).count()) === 0, 'List closed, text kept.');
const unnamed = await tablet.page.evaluate(() =>
  [...document.querySelectorAll('section[aria-labelledby^=event-tags] button, section[aria-labelledby^=event-tags] input')]
    .filter((el) => !(el.getAttribute('aria-label') || el.textContent.trim() || el.labels?.length))
    .map((el) => el.outerHTML.slice(0, 80)),
);
record('Screen reader labels on the Tags field', unnamed.length === 0, unnamed.length ? unnamed.join(' ') : 'Every control has a name.');
await tablet.page.screenshot({ path: `${out}/run3_tablet_event.png`, fullPage: true });
await tablet.context.close();

await writeFile(`${out}/run3_results.json`, JSON.stringify({ results, checks, errors }, null, 2));
for (const row of results) console.log(`${row.status} ${row.id}: ${row.note}`);
console.log(`Console errors: ${errors.length}`);
if (errors.length) console.log(errors.slice(0, 5));
await browser.close();
if (results.some((row) => row.status === 'FAIL') || errors.length) process.exit(1);
