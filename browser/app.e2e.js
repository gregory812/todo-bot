// The Mini App in a real browser: the main actions in the past, today and the future, done by tapping,
// as a user does them. Run with "npm run test:browser"; the README says what has to be installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

// the browser library is not a dependency of the bot: the hosting does not need it
function loadPlaywright() {
  for (const name of ['playwright-core', 'playwright']) {
    try { return require(name); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }
  throw new Error('Playwright is not installed: run "npm install --no-save playwright-core"');
}
// its own Chromium if there is one, otherwise the Chrome or Edge of this computer
async function launch({ chromium }) {
  let error;
  for (const channel of [undefined, 'chrome', 'msedge']) {
    try { return await chromium.launch({ channel }); } catch (e) { error = e; }
  }
  throw error;
}

const PORT = 20000 + (process.pid % 20000);
const MOCK = `
process.env.WEBAPP_URL = 'https://list.example/';
// all the tests are one user who taps faster than a person can: no request limit here (test/limits.test.js checks it)
require('./src/limit').createLimit = () => ({ take: () => true, sweep() {}, size: () => 0 });
global.fetch = async (url) => (url.endsWith('getUpdates') ? new Promise(() => {})
  : { json: async () => ({ ok: true, result: { message_id: 1 } }) });`;

// what Telegram gives to the page
const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: '{"id":5,"language_code":"en"}' });
const secret = crypto.createHmac('sha256', 'WebAppData').update('x').digest();
params.set('hash', crypto.createHmac('sha256', secret).update([...params].map(([k, v]) => `${k}=${v}`).sort().join('\n')).digest('hex'));
const TELEGRAM = `window.Telegram = { WebApp: { initData: ${JSON.stringify(String(params))}, ready() {}, expand() {}, openLink() {},
  BackButton: { isVisible: false, show() { this.isVisible = true; }, hide() { this.isVisible = false; }, onClick(f) { this.press = f; } },
  HapticFeedback: { impactOccurred() {}, selectionChanged() {}, notificationOccurred() {} } } };`;

// today's list and yesterday's history, in the format that the server imports on the first start
function seed() {
  const day = (ago) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
  const task = (id, name, extra) => ({ id, name, level: 0, daily: false, done_on: null, ...extra });
  const past = [task('p1', 'Old project'), task('p2', 'Finished step', { level: 1, done_on: day(1) }), task('p3', 'Forgotten thing')];
  return { 5: { toured: true, tz: 'UTC', tasks: [task('t1', 'Home'), task('t2', 'Dishes', { level: 1 })], log: { [day(1)]: past } } };
}

let dir, server, browser, page;
const errors = [];

// stops the server and waits for it to exit: Windows cannot remove the folder of a running process
async function stop(server) {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const exited = new Promise((resolve) => server.once('exit', resolve));
  server.kill();
  await exited;
}
const remove = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-browser-'));
  for (const name of ['server.js', 'storage.js', 'tasks.js', 'dates.js', 'translate.js', 'src', 'public', 'docs']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  fs.writeFileSync(path.join(dir, 'mock.js'), MOCK);
  fs.writeFileSync(path.join(dir, 'tasks.json'), JSON.stringify(seed()));
  browser = await launch(loadPlaywright());
  server = spawn(process.execPath, ['-r', './mock.js', 'server.js'], { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'],
    env: { ...process.env, BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64), SERVER_PORT: String(PORT) } });
  await new Promise((resolve) => server.stdout.once('data', resolve));
  // the size of a phone, with a touch screen; UTC keeps the dates of the seed
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true,
    timezoneId: 'UTC', reducedMotion: 'reduce' });
  page = await context.newPage();
  // the sections of the settings are open, so that the tests reach every control
  await page.addInitScript(() => localStorage.setItem('optionGroups', '["general","chat","look","tasks","data"]'));
  page.setDefaultTimeout(5000); // a button that does not react must fail quickly
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/telegram-web-app.js', (route) => route.fulfill({ body: TELEGRAM, contentType: 'text/javascript' }));
  await page.goto(`http://localhost:${PORT}/`);
  await row('Home').waitFor();
  // most tests add one task at a time; the tests of the chain switch it on
  await page.evaluate(() => send('settings', { chain: false }));
});
// every test starts in today's list, so that one failure does not fail the others
test.beforeEach(async () => {
  await page.reload();
  await row('Home').waitFor();
});
test.after(async () => {
  await browser?.close();
  if (server) await stop(server);
  if (dir) remove(dir);
});

// a task row of the list on the screen (a neighbour day drawn by a swipe is not counted)
const list = () => page.locator('ul#list').first();
const row = (name) => list().locator('li[data-id]:not(.editing)').filter({ has: page.getByText(name, { exact: true }) });
const names = () => list().locator('li[data-id]:not(.folded) .name').allTextContents();
// an action is done when the server has answered and the list shows the result
async function until(check, message) {
  for (const end = Date.now() + 5000; !(await check());) {
    assert.ok(Date.now() < end, message);
    await page.waitForTimeout(50);
  }
}
const shows = (name) => until(async () => (await names()).includes(name), `"${name}" is not in the list`);
const hides = (name) => until(async () => !(await names()).includes(name), `"${name}" is still in the list`);
const onDay = (offset) => until(() => page.evaluate((n) => offset === n && shownOffset === n, offset), `day ${offset} is not shown`);

async function typeTask(name) {
  await page.locator('#list li.draft input').fill(name);
  await page.locator('#list li.draft button.ok').tap();
  await shows(name);
}
// "+" of the bottom panel, then the last of the offered places
async function addTask(name) {
  await page.locator('#add').tap();
  await page.locator('#list li.slot button').last().tap();
  await typeTask(name);
}
// the editor in the tree is opened by the settings button of a task
async function openEditor(name) {
  await row(name).locator('.repeat').tap();
  await page.locator('#editName').waitFor();
}
// all the settings: the confirm button of an unchanged editor
async function openSettings(name) {
  await openEditor(name);
  await page.locator('#editSave').tap();
  await page.locator('#repeat[open]').waitFor();
}
// the left quarter of a name ignores taps, so its right part is tapped
async function tapName(name) {
  const title = row(name).locator('.name');
  const box = await title.boundingBox();
  await title.tap({ position: { x: box.width * 0.8, y: box.height / 2 } });
}
async function renameAndDelete(name) {
  await openEditor(name);
  await page.locator('#editName').fill(`${name} renamed`);
  await page.locator('#editSave').tap();
  await shows(`${name} renamed`);
  await openSettings(`${name} renamed`);
  await page.locator('#remove').tap();
  await hides(`${name} renamed`);
}

test('today: add, check, undo, redo, edit and delete', async () => {
  await addTask('Bread');
  await row('Home').locator('.plus').tap();
  await page.locator('#list li.slot button').first().tap();
  await typeTask('Laundry');

  const box = row('Bread').locator('input[type=checkbox]');
  await box.tap();
  await until(() => row('Bread').evaluate((li) => li.classList.contains('done')), 'the task is not checked');
  await page.locator('#undo').tap();
  await until(() => box.isChecked().then((checked) => !checked), 'undo did not work');
  await page.locator('#redo').tap();
  await until(() => box.isChecked(), 'redo did not work');

  await renameAndDelete('Laundry');
});

// days are switched by a swipe or the calendar; here the function behind both is called
const turnDay = (step) => page.evaluate((n) => travel(offset + n), step);

test('future: add, set a time, edit and delete', async () => {
  await turnDay(1);
  await onDay(1);
  await addTask('Call');
  await row('Call').locator('.plus').tap();
  await page.locator('#list li.slot button').first().tap();
  await typeTask('Ask about the trip');

  await openSettings('Call');
  await page.locator('#time').fill('18:30');
  await page.locator('#saveDate').tap();
  await until(() => page.evaluate(() => shownTasks.some((t) => t.name === 'Call' && t.time === '18:30')), 'the time is not saved');

  await renameAndDelete('Ask about the trip');
  await turnDay(-1);
  await onDay(0);
});

test('past: only completed tasks and copying to today', async () => {
  await turnDay(-1);
  await onDay(-1);
  assert.deepEqual(await names(), ['Old project', 'Finished step', 'Forgotten thing']);
  await page.locator('#undoneToggle').tap();
  await hides('Forgotten thing');
  assert.deepEqual(await names(), ['Old project', 'Finished step']);
  await page.locator('#undoneToggle').tap();
  await shows('Forgotten thing');
  await row('Forgotten thing').locator('.copy').tap();
  await turnDay(1);
  await onDay(0);
  await shows('Forgotten thing');
});

test('past: a check mark can be set, removed and undone', async () => {
  await turnDay(-1);
  await onDay(-1);
  const box = row('Old project').locator('input[type=checkbox]');
  const marked = (value) => until(async () => (await box.isChecked()) === value, `the mark is not ${value}`);
  await box.tap();
  await marked(true);
  await until(async () => (await row('Old project').locator('.doneAt').textContent().catch(() => '')) === '23:59', 'no time');
  await page.locator('#undo').tap();
  await marked(false);
  await page.locator('#redo').tap();
  await marked(true);
  await box.tap();
  await marked(false);
});

test('future: any task can be renamed and copied, but not deleted or timed', async () => {
  await turnDay(1);
  await onDay(1);
  await openEditor('Home');
  assert.equal(await page.locator('#editRemove').isVisible(), false);
  await page.locator('#editName').fill('House');
  await page.locator('#editSave').tap();
  await shows('House');
  await openSettings('House');
  for (const id of ['#remove', '#time', '#early', '#monthBox', '#defer']) {
    assert.equal(await page.locator(id).isVisible(), false, `${id} is shown`);
  }
  await page.locator('#fullNote').fill('About it');
  await page.locator('#saveDays').tap();
  await openSettings('House');
  assert.equal(await page.locator('#fullNote').inputValue(), 'About it');
  await page.locator('#duplicate').tap();
  await until(async () => (await names()).filter((x) => x === 'House').length === 2, 'no copy');
  // back as it was, for the tests that follow
  for (let i = 0; i < 3; i++) {
    const was = await page.evaluate(() => JSON.stringify(shownTasks));
    await page.locator('#undo').tap();
    await until(async () => (await page.evaluate(() => JSON.stringify(shownTasks))) !== was, 'undo did nothing');
  }
  await shows('Home');
});

test('calendar and swipe over the header', async () => {
  await page.locator('#today').tap();
  await page.locator('#calendar').waitFor();
  await page.keyboard.press('Escape');

  const header = await page.locator('.head').boundingBox();
  const touch = await page.context().newCDPSession(page);
  const send = (type, x) => touch.send('Input.dispatchTouchEvent',
    { type, touchPoints: x === undefined ? [] : [{ x, y: header.y + header.height / 2 }] });
  const swipe = async (from, to) => {
    await send('touchStart', from);
    for (let i = 1; i <= 8; i++) await send('touchMove', from + (to - from) * i / 8);
    await send('touchEnd');
  };
  await swipe(100, 300);
  await onDay(-1);
  await swipe(300, 100);
  await onDay(0);
});

test('statistics dialog', async () => {
  await page.locator('#statsOpen').tap();
  await page.locator('#statsDialog[open]').waitFor();
  await page.locator('.statsKpis .statsCard').first().waitFor();
  assert.equal(await page.locator('.statsKpis .statsCard').count(), 4);
  assert.equal(await page.locator('.statsBars:not(.statsHours) .statsBarCol').count(), 14);
  assert.equal(await page.locator('.statsWeekBars .statsWeekRow').count(), 7);
  // seed has 1 finished task yesterday, so streak is 1 and clicking its bar offers "Open day"
  await page.locator('.statsBars:not(.statsHours) .statsBarCol').nth(12).tap();
  await page.locator('.statsDetail .statsJump').waitFor();
  await page.locator('.statsDetail .statsJump').tap();
  await onDay(-1);
  assert.equal(await page.locator('#statsDialog[open]').count(), 0);
});

test('advice: a new one goes to the top and can be dragged', async () => {
  const texts = () => page.locator('#tipList span').allTextContents();
  await page.locator('#tipsOpen').tap();
  for (const text of ['Another rule', 'My rule']) {
    await page.locator('#tipNew').fill(text);
    await page.locator('#tipAdd').tap();
    await until(async () => (await texts())[0] === text, 'the new tip is not first');
  }
  const from = await page.locator('#tipList .handle').nth(0).boundingBox();
  const to = await page.locator('#tipList li').nth(1).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, to.y + to.height - 4, { steps: 8 });
  await page.mouse.up();
  await until(async () => (await texts())[1] === 'My rule', 'the tip has not moved');
  await page.reload();
  await row('Home').waitFor();
  await page.locator('#tipsOpen').tap();
  assert.equal((await texts())[1], 'My rule');
});

test('the task in the middle of the screen stays while places for a new one are shown', async () => {
  for (let i = 1; i <= 25; i++) await page.evaluate((name) => send('add', { name }), `Item ${i}`);
  await page.evaluate(() => scrollTo(0, 300));
  const middle = row('Item 12');
  await middle.evaluate((li) => scrollBy(0, li.getBoundingClientRect().top - innerHeight / 2 + 20));
  const top = async () => (await middle.boundingBox()).y;
  const was = await top();
  await page.locator('#add').tap();
  await page.locator('#list li.slot').first().waitFor({ state: 'attached' });
  assert.ok(Math.abs(await top() - was) < 3, 'the task has moved when the places appeared');
  await page.locator('#add').tap();
  await until(async () => !(await page.locator('#list li.slot').count()), 'the places are not closed');
  assert.ok(Math.abs(await top() - was) < 3, 'the task has moved when the places disappeared');
});

test('a task never moves when its "+" is tapped', async () => {
  // puts the task at the given height, taps its "+" and compares
  async function tapPlus(name, height) {
    const task = row(name);
    await task.evaluate((li, y) => scrollBy(0, li.getBoundingClientRect().top - y), height);
    const was = (await task.boundingBox()).y;
    await task.locator('.plus').tap();
    await page.waitForTimeout(100);
    const moved = (await task.boundingBox()).y - was;
    assert.ok(Math.abs(moved) < 2, `"${name}" at ${height} has moved by ${moved}`);
  }
  await tapPlus('Item 12', 660); // the places below do not fit on the screen
  await tapPlus('Item 14', 500); // while the places of a task above are open
  await tapPlus('Item 14', 500); // the same "+" closes them
  await tapPlus('Item 25', 640); // the end of the list
  await tapPlus('Item 24', 600);
  await page.locator('#add').tap(); // all the places at once
  await tapPlus('Item 23', 400);
  await tapPlus('Item 25', 650);
  await tapPlus('Item 25', 650);
  // the tap that closes an empty typing row or the editor above
  await row('Item 20').locator('.plus').tap();
  await page.locator('#list li.slot button').first().tap();
  await page.locator('#list li.draft input').waitFor();
  await tapPlus('Item 22', 500);
  assert.equal(await page.locator('#list li.draft').count(), 0);
  await openEditor('Item 20');
  await tapPlus('Item 22', 500);
  assert.equal(await page.locator('#list li.editor').count(), 0);
});

test('the editor is lifted above the on-screen keyboard', async () => {
  await openEditor('Dishes');
  // a short list: the editor is put low on the screen, as in a long one
  await page.evaluate(() => { document.querySelector('#list').style.paddingTop = '400px'; });
  await page.locator('#editName').tap();
  const bottom = async () => { const b = await page.locator('#list li.editor').boundingBox(); return b.y + b.height; };
  try {
    await page.setViewportSize({ width: 390, height: 420 }); // the keyboard has opened
    const footer = async () => (await page.locator('footer').boundingBox()).y;
    await until(async () => (await bottom()) <= await footer(), 'the keyboard covers the editor');
  } finally {
    await page.setViewportSize({ width: 390, height: 760 });
  }
});

test('the first task stays when places are shown at the start of the list', async () => {
  await page.evaluate(() => scrollTo(0, 0));
  const first = page.locator('#list li[data-id]').first();
  const was = (await first.boundingBox()).y;
  for (let i = 0; i < 2; i++) { // shows the places, then closes them
    await page.locator('#add').tap();
    await page.waitForTimeout(100);
    assert.ok(Math.abs((await first.boundingBox()).y - was) < 3, 'the first task has moved');
  }
});

test('the header does not move while the list scrolls', async () => {
  const top = () => page.locator('.head').evaluate((x) => x.getBoundingClientRect().top);
  await page.evaluate(() => scrollTo(0, 0));
  const was = await top();
  await page.evaluate(() => scrollTo(0, 100));
  assert.equal(await top(), was);
});

test('tree lines: the chosen corners are drawn and remembered', async () => {
  await row('Home').waitFor();
  const home = await row('Home').getAttribute('data-id');
  for (const name of ['Branch A', 'Branch B']) await page.evaluate((d) => send('add', d), { name, sub: true, id: home });
  const curves = () => page.locator('#list').evaluate((x) => x.innerHTML.split('radial-gradient').length - 1);
  const counts = {};
  for (const style of ['square', 'corner', 'round']) {
    await page.evaluate((treeStyle) => send('settings', { treeStyle }), style);
    counts[style] = await curves();
  }
  assert.equal(counts.square, 0);
  assert.ok(counts.corner > 0 && counts.corner < counts.round, JSON.stringify(counts));
  await page.evaluate(() => send('settings', { treeStyle: 'square' }));
  await page.reload();
  await row('Home').waitFor();
  assert.equal(await curves(), 0);
  await page.evaluate(() => send('settings', { treeStyle: 'round' }));
});

test('the tips have a scrollbar, and "Close" is level with "Add"', async () => {
  await page.locator('#tipsOpen').tap();
  for (let i = 0; i < 15; i++) { // enough notes to scroll
    await page.locator('#tipNew').fill(`Note ${i}`);
    await page.locator('#tipAdd').tap();
    await page.locator('#tipList span', { hasText: `Note ${i}` }).first().waitFor();
  }
  const thumb = page.locator('#tipBar i');
  await thumb.waitFor();
  const was = (await thumb.boundingBox()).y;
  await page.locator('#tipList').evaluate((x) => { x.scrollTop = x.scrollHeight; });
  await until(async () => (await thumb.boundingBox()).y > was, 'the thumb has not moved');
  const middle = async (id) => { const r = await page.locator(id).boundingBox(); return r.y + r.height / 2; };
  assert.ok(Math.abs(await middle('#tipAdd') - await middle('#tipsClose')) < 1);
  await page.locator('#tipsClose').tap();
});

test('on a computer Enter goes on with the next task of the same level', async () => {
  await page.evaluate(() => send('settings', { chain: true }));
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 }, timezoneId: 'UTC', reducedMotion: 'reduce' });
  const pc = await context.newPage();
  await pc.route('**/telegram-web-app.js', (route) => route.fulfill({ body: TELEGRAM, contentType: 'text/javascript' }));
  await pc.goto(page.url());
  await pc.locator('#list li[data-id]').first().waitFor();
  await pc.locator('#add').click();
  await pc.locator('#list li.slot button').last().click();
  const input = pc.locator('#list li.draft input');
  for (const name of ['Chain one', 'Chain two']) {
    await input.fill(name);
    await input.press('Enter');
    await pc.locator('#list li', { hasText: name }).waitFor();
    await input.waitFor();
  }
  // Alt+Enter goes a level down, Ctrl+Enter a level up; an empty row moves too
  const level = () => pc.locator('#list li.draft').getAttribute('data-level').then(Number);
  const added = async (name, key, expected) => {
    await input.fill(name);
    await input.press(key);
    await pc.locator('#list li[data-id]', { hasText: name }).waitFor();
    await until(async () => (await input.count()) && (await input.inputValue()) === '' && (await level()) === expected, `${key} after ${name}`);
  };
  const start = await level();
  await added('Chain three', 'Alt+Enter', start + 1);
  await added('Chain four', 'Control+Enter', start);
  await input.press('Alt+Enter');
  await until(async () => (await level()) === start + 1, 'the empty row has not moved down');
  await input.press('Control+Enter');
  await until(async () => (await level()) === start, 'the empty row has not moved up');
  await input.press('Enter'); // an empty row ends the chain
  await until(async () => !(await input.count()), 'the row is still open');
  const names = await pc.locator('#list li[data-id] .name').allTextContents();
  assert.deepEqual(names.slice(-4), ['Chain one', 'Chain two', 'Chain three', 'Chain four']);
  await context.close();
  await page.evaluate(() => send('settings', { chain: false }));
});

test('monthly repeat: chosen in the task window, the wait is drawn after completion', async () => {
  await page.evaluate(() => send('add', { name: 'Pay rent' }));
  const task = row('Pay rent');
  await task.locator('.repeat').tap();
  await page.locator('#editSave').tap();
  await page.locator('#monthBox summary').tap();
  await page.locator('#fromEnd').check();
  await page.locator('#monthdays button', { hasText: /^-1$/ }).tap();
  await page.locator('#saveDays').tap();
  await until(async () => (await task.locator('.repeat').innerHTML()).includes('>-1<'), 'no monthly icon');
  await page.evaluate(() => send('toggle', { id: shownTasks.find((x) => x.name === 'Pay rent').id }));
  await until(async () => !!(await task.locator('.repeat.cooling .cool').getAttribute('d').catch(() => '')), 'no sector');
});

test('one button for music and AI: it remembers the last used page; the answer is asked to be short', async () => {
  await page.evaluate(() => { Telegram.WebApp.openLink = (url) => { window.opened = url; }; });
  await openEditor('Home');
  await page.locator('#musicFind').tap();
  assert.ok(await page.locator('#musicPanel').isVisible(), 'music is not the first page');
  await page.locator('#tabAi').tap();
  await page.locator('#aiPrompt').selectOption('aiSteps');
  await page.locator('#aiGo').tap();
  const url = new URL(await page.evaluate(() => window.opened));
  assert.equal(url.host, 'www.google.com');
  assert.equal(url.searchParams.get('udm'), '50');
  assert.match(url.searchParams.get('q'), /«Home».*at most 5 points/);
  await until(() => page.evaluate(() => music.tab === 'ai'), 'the page is not remembered');
  await page.locator('#musicFind').tap(); // the name field is still open
  assert.ok(await page.locator('#aiPanel').isVisible(), 'the last used page is not open');
  await page.locator('#musicClose').tap();
});

test('AI mode can be turned off on this device: the same question goes to a regular search', async () => {
  await page.evaluate(() => { Telegram.WebApp.openLink = (url) => { window.opened = url; }; });
  await openEditor('Home');
  await page.locator('#musicFind').tap();
  await page.locator('#aiMode').uncheck();
  await page.locator('#aiGo').tap();
  const url = new URL(await page.evaluate(() => window.opened));
  assert.equal(url.searchParams.has('udm'), false);
  assert.match(url.searchParams.get('q'), /«Home».*at most 5 points/);
  assert.equal(await page.evaluate(() => localStorage.getItem('aiMode')), 'off');
  await page.locator('#musicFind').tap();
  await page.locator('#aiMode').check();
  await page.locator('#musicClose').tap();
});

test('search finds a task, and an advance reminder is chosen in the task window', async () => {
  await page.locator('#searchOpen').tap();
  await page.locator('#searchText').fill('dish');
  await page.locator('#searchList button', { hasText: 'Dishes' }).waitFor();
  await page.locator('#searchClose').tap();
  await openSettings('Home');
  await page.locator('#early').selectOption('60');
  await page.locator('#saveDays').tap();
  await until(() => page.evaluate(() => shownTasks.find((x) => x.name === 'Home').early === 60), 'not saved');
});

test('places: a collapsed task stays collapsed; a tap on a name shows them; description only when written', async () => {
  await page.evaluate(() => send('add', { name: 'Step', sub: true, id: shownTasks.find((x) => x.name === 'Home').id }));
  await row('Home').locator('.fold').tap();
  const slots = page.locator('#list li.slot button');
  await row('Home').locator('.plus').tap();
  assert.equal(await slots.count(), 3);
  assert.equal(await row('Home').locator('.fold').getAttribute('aria-expanded'), 'false');
  await page.keyboard.press('Escape');

  await openEditor('Home');
  assert.equal(await slots.count(), 3);
  assert.equal(await page.locator('#editNote').isVisible(), false);
  await page.locator('#editName').fill('House');
  await slots.last().tap(); // the editor is saved, the new task is typed
  await typeTask('Garden');
  await shows('House');

  await page.evaluate(() => send('rename', { id: shownTasks.find((x) => x.name === 'House').id, name: 'House', note: 'one\ntwo\nthree\nfour\nfive' }));
  await openEditor('House');
  assert.ok(await page.locator('#editNote').evaluate((x) => x.scrollHeight <= x.clientHeight && x.clientHeight > 70));
  await page.locator('#editCancel').tap();
  assert.equal(await slots.count(), 0);
  await row('House').locator('.fold').tap();
  // the following tests expect the old name
  await page.evaluate(() => send('rename', { id: shownTasks.find((x) => x.name === 'House').id, name: 'Home', note: '' }));
  await shows('Home');
});

test('settings keep their height when Telegram reports a zero viewport height', async () => {
  await page.evaluate(() => document.documentElement.style.setProperty('--tg-viewport-stable-height', '0px'));
  await page.locator('#settings').tap();
  const { height, screen } = await page.locator('#options').evaluate((x) => ({ height: x.offsetHeight, screen: innerHeight }));
  assert.ok(height > screen / 2, `the window is only ${height}px high`);
  await page.locator('#optionsClose').tap();
  await page.evaluate(() => document.documentElement.style.removeProperty('--tg-viewport-stable-height'));
});

test('the "+" of tasks can be hidden, but never together with the places on tap', async () => {
  await page.locator('#settings').tap();
  await page.locator('#plus').tap();
  await page.locator('#list.noplus').waitFor({ state: 'attached' });
  await page.locator('#tapPlaces').tap(); // the "+" comes back
  await page.locator('#list:not(.noplus)').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#plus').isChecked(), true);
  await page.locator('#plus').tap(); // and now the places do
  await page.locator('#list.noplus').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#tapPlaces').isChecked(), true);
  await page.locator('#optionsClose').tap();
  assert.equal(await page.locator('#list .plus:visible').count(), 0);
  // the same on a future day, where the editor of any task offers the places
  await turnDay(1);
  await onDay(1);
  assert.equal(await page.locator('#list .plus:visible').count(), 0);
  await openEditor('Home');
  await page.locator('#list li.slot').first().waitFor();
});

test('no errors on the page', async () => {
  assert.equal(await page.locator('#error').textContent(), '');
  assert.deepEqual(errors, []);
});

test('built-in advice is leafed through one at a time, apart from the notes', async () => {
  await page.locator('#tipsOpen').tap();
  const first = await page.locator('#adviceText').textContent();
  await page.locator('#adviceNext').tap();
  assert.notEqual(await page.locator('#adviceText').textContent(), first);
  await page.locator('#adviceBack').tap();
  assert.equal(await page.locator('#adviceText').textContent(), first);
  assert.equal(await page.locator('#tipList span', { hasText: first }).count(), 0);
});

test('a found task is shown even inside a collapsed branch', async () => {
  await row('Home').locator('.fold').tap();
  await page.locator('#searchOpen').tap();
  await page.locator('#searchText').fill('dish');
  await page.locator('#searchList button', { hasText: 'Dishes' }).tap();
  await page.locator('#list li.found', { hasText: 'Dishes' }).waitFor();
});

test('a check mark stays while an earlier answer is drawn', async () => {
  const boxes = page.locator('#list li[data-id] input[type=checkbox]');
  await page.evaluate(() => {
    const boxes = document.querySelectorAll('#list li[data-id] input[type=checkbox]');
    send('list'); // its answer comes before the check mark is sent
    boxes[0].click();
  });
  await page.evaluate(() => queue);
  assert.equal(await boxes.nth(0).isChecked(), true);
});

test('a name folds the subtasks; the settings button leads to the editor and then to all settings', async () => {
  await tapName('Home');
  await until(async () => (await row('Home').locator('.fold').textContent()).startsWith('▸'), 'not folded');
  assert.equal(await page.locator('#list li.editor').count(), 0);
  await tapName('Home');
  await until(async () => (await row('Home').locator('.fold').textContent()) === '▾', 'not unfolded');
  await openEditor('Home');
  const more = page.locator('#editSave.more');
  assert.equal(await more.count(), 1);
  await page.locator('#editName').fill('Home!');
  assert.equal(await more.count(), 0);
  await page.locator('#editName').fill('Home');
  assert.equal(await more.count(), 1);
  await page.locator('#editSave').tap();
  await page.locator('#repeat[open]').waitFor();
  assert.equal(await page.locator('#fullName').inputValue(), 'Home');
});

// a finger that stays on a button and is then lifted
async function longPress(locator, drift = 0) {
  const box = await locator.boundingBox();
  const touch = await page.context().newCDPSession(page);
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  // the finger slides a little soon after it lands and again later
  for (const part of drift ? [0.5, 1] : []) {
    await page.waitForTimeout(part < 1 ? 100 : 350);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x - drift * part, y: point.y + drift * part }] });
  }
  await page.waitForTimeout(drift ? 250 : 700);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
}
const lastButton = () => row('Home').evaluate((li) => li.lastElementChild.classList[0]);
async function choose(id, value) {
  await page.locator('#settings').tap();
  await page.locator('#' + id).selectOption(value);
  await page.evaluate(() => queue);
  await page.locator('#optionsClose').tap();
}

test('a long press on the settings button at the edge opens all settings', async () => {
  assert.equal(await lastButton(), 'repeat');
  // no field may get the focus, not even for a moment: that would bring up the keyboard
  await page.evaluate(() => {
    window.typed = [];
    addEventListener('focusin', (e) => { if (e.target.matches('input, textarea')) typed.push(e.target.id); });
  });
  await longPress(row('Home').locator('.repeat'));
  await page.locator('#repeat[open]').waitFor();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#repeat[open]').count(), 1);
  assert.equal(await page.locator('#list li.editor, li.ghost').count(), 0);
  assert.deepEqual(await page.evaluate(() => typed), []);
});

test('the icon of the confirm button is in the middle', async () => {
  await openEditor('Home');
  // the icon is the only thing in the button, so its box is centred when the layout is
  assert.equal(await page.locator('#editSave').evaluate((b) => getComputedStyle(b).display), 'flex');
  await page.locator('#editSave').screenshot({ path: path.join(os.tmpdir(), 'confirm.png') });
});

test('a tap on a task without subtasks can do nothing', async () => {
  await choose('leafTap', 'none');
  await tapName('Dishes');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#list li.editor').count(), 0);
  await choose('leafTap', 'edit');
});

test('the earlier way: a tap on a name opens the editor, the button all settings', async () => {
  await choose('tapMode', 'edit');
  assert.equal(await lastButton(), 'plus');
  await tapName('Home');
  await page.locator('#editName').waitFor();
  assert.equal(await page.locator('#editSave.more').count(), 0);
  await page.locator('#editSave').tap();
  await row('Home').locator('.repeat').tap();
  await page.locator('#repeat[open]').waitFor();
  await page.locator('#repeatClose').tap();
  await choose('tapMode', 'fold');
});

test('the places for a new task are colored by level, by hue or brightness, even or as a gradient', async () => {
  // the look of one place of every level on the screen
  const looks = async () => {
    await page.locator('#add').tap();
    await page.locator('#list li.slot').first().waitFor();
    const found = await page.locator('#list li.slot').evaluateAll((all) => Object.fromEntries(all.map((li) => {
      const s = getComputedStyle(li.querySelector('button'));
      return [li.dataset.level, [s.color, s.backgroundColor, s.backgroundImage]];
    })));
    await page.reload();
    await row('Home').waitFor();
    return found;
  };
  const hue = await looks();
  assert.notEqual(hue[0][0], hue[1][0]);
  await choose('slotColor', 'light');
  const light = await looks();
  assert.equal(light[0][0], light[1][0]);
  assert.match(light[0][2], /linear-gradient/);
  assert.notEqual(light[0][2], light[1][2]);
  await choose('slotColor', 'flat');
  const flat = await looks();
  assert.equal(flat[0][2], 'none');
  assert.notEqual(flat[0][1], flat[1][1]);
  await choose('slotColor', 'huefade');
  const turning = await looks();
  assert.match(turning[0][2], /linear-gradient/);
  assert.notEqual(turning[0][2], turning[1][2]);
  await choose('slotColor', 'huedim');
  const fading = await looks();
  assert.match(fading[0][2], /linear-gradient/);
  assert.notEqual(fading[0][0], fading[1][0]);
  await choose('slotColor', 'hue');
});

test('a finger that drifts a little still makes a long press', async () => {
  await longPress(row('Home').locator('.repeat'), 10);
  await page.locator('#repeat[open]').waitFor();
});

test('the app has a background that can be turned off', async () => {
  const on = () => page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage.startsWith('linear-gradient'));
  const flip = async () => {
    await page.locator('#settings').tap();
    await page.locator('#backdrop').tap();
    await page.evaluate(() => queue);
    await page.locator('#optionsClose').tap();
  };
  // the header of Telegram follows the top of the app
  await page.evaluate(() => { tg.setHeaderColor = (color) => { window.header = color; }; });
  const header = () => page.evaluate(() => window.header);
  assert.equal(await on(), true);
  await flip();
  assert.equal(await on(), false);
  assert.equal(await header(), 'bg_color');
  await flip();
  assert.equal(await header(), '#e7f1f9');
});

test('mascot: taking off a mark drops the letters of the name, then the name returns', async () => {
  await addTask('Falling letters');
  const box = row('Falling letters').locator('input[type=checkbox]');
  // the mark is sent a moment after the tap: the settings must not redraw the list before the server has it
  const saved = page.waitForResponse((r) => r.request().postData()?.includes('"toggle"'));
  await box.tap();
  await saved;
  await page.locator('#settings').tap();
  await page.locator('#mascot').tap();
  await page.locator('#optionsClose').tap();
  await until(() => page.evaluate(() => features.mascot), 'the mascot is not on');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    await box.tap();
    assert.equal(await page.locator('.letters span').count(), 'Fallingletters'.length);
    await until(async () => !(await page.locator('.letters').count()), 'the letters did not go away');
    assert.equal(await row('Falling letters').locator('.name').evaluate((n) => n.style.color), '');
  } finally {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#settings').tap();
    await page.locator('#mascot').tap();
    await page.locator('#optionsClose').tap();
  }
});

test('mascot: the name is struck only after the dance', async () => {
  await addTask('Struck later');
  await page.locator('#settings').tap();
  await page.locator('#mascot').tap();
  await page.locator('#optionsClose').tap();
  await until(() => page.evaluate(() => features.mascot), 'the mascot is not on');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    await page.evaluate(() => Dancer.load());
    const name = row('Struck later').locator('.name');
    await row('Struck later').locator('input[type=checkbox]').tap();
    await page.locator('canvas.dancer').waitFor();
    assert.equal(await name.evaluate((n) => n.style.textDecorationColor), 'transparent');
    await until(async () => !(await page.locator('.letters').count()), 'the letters did not go away');
    assert.equal(await name.evaluate((n) => n.style.textDecorationColor + n.style.color), '');
  } finally {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#settings').tap();
    await page.locator('#mascot').tap();
    await page.locator('#optionsClose').tap();
  }
});

test('mascot: the letters fly back with the looks of the highlighted task', async () => {
  const box = row('Dishes').locator('input[type=checkbox]');
  const saved = page.waitForResponse((r) => r.request().postData()?.includes('"toggle"'));
  await box.tap();
  await saved;
  await page.locator('#settings').tap();
  await page.locator('#mascot').tap();
  await page.locator('#optionsClose').tap();
  await until(() => page.evaluate(() => features.mascot), 'the mascot is not on');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    await box.tap();
    assert.equal(await page.locator('.letters').evaluate((n) => getComputedStyle(n).fontWeight), '700');
    await until(async () => !(await page.locator('.letters').count()), 'the letters did not go away');
    assert.equal(await row('Dishes').locator('.name').evaluate((n) => getComputedStyle(n).fontWeight), '700');
  } finally {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#settings').tap();
    await page.locator('#mascot').tap();
    await page.locator('#optionsClose').tap();
  }
});

test('the highlight fades away from a checked task', async () => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    const box = row('Dishes').locator('input[type=checkbox]');
    await box.tap();
    await until(() => row('Dishes').evaluate((li) => !li.classList.contains('next') && li.getAnimations().length === 1), 'no fading');
    await until(() => row('Dishes').evaluate((li) => !li.getAnimations().length), 'the fading does not end');
    await box.tap();
  } finally {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
});

test('a deleted task leaves smoothly, as with undo', async () => {
  await addTask('Short lived');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    await openEditor('Short lived');
    await page.locator('#editRemove').tap();
    await page.locator('body > li').waitFor(); // the copy of the row that fades away
    await until(async () => !(await page.locator('body > li').count()), 'the copy stays on the screen');
    await hides('Short lived');
  } finally {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
});

test('a new task arrives smoothly, its buttons vibrate, "Close" of the search is in the middle', async () => {
  await page.evaluate(() => {
    window.felt = 0;
    Telegram.WebApp.HapticFeedback.impactOccurred = () => { felt++; };
  });
  await page.locator('#searchOpen').tap();
  assert.equal(await page.evaluate(() => felt), 1);
  const middle = (selector) => page.locator(selector).evaluate((n) => { const r = n.getBoundingClientRect(); return r.left + r.width / 2; });
  assert.ok(Math.abs(await middle('#searchClose') - await middle('#searchDialog')) < 1);
  await page.locator('#searchClose').tap();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    await addTask('Flies in');
    assert.ok(await row('Flies in').evaluate((li) => li.getAnimations().length), 'no animation');
  } finally {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
});

test('a task is added and deleted without waiting for the server', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await page.route('**/api', async (route) => { await gate; await route.continue(); });
  try {
    await addTask('Instant'); // shown although no answer has come
    await openEditor('Instant');
    await page.locator('#editRemove').tap();
    await hides('Instant');
    await addTask('Stays');
  } finally {
    release();
  }
  await until(() => page.evaluate(() => !sending), 'the requests are not answered');
  await page.unroute('**/api');
  await page.reload();
  await shows('Stays');
  assert.ok(!(await names()).includes('Instant'));
});

test('a change the server has not taken is rolled back', async () => {
  await addTask('Keep me');
  await until(() => page.evaluate(() => !sending), 'the task is not saved');
  await page.route('**/api', (route) => route.fulfill({ status: 500 }));
  try {
    await page.evaluate(() => removeTask(shownTasks.find((x) => x.name === 'Keep me').id));
    await until(() => page.evaluate(() => !sending), 'no answer');
    await shows('Keep me');
    await page.evaluate(() => addTask({ name: 'Never saved' }));
    await until(() => page.evaluate(() => !sending), 'no answer');
    await hides('Never saved');
    assert.match(await page.locator('#error').textContent(), /Never saved/);
  } finally {
    await page.unroute('**/api');
  }
});

test('the "back" button closes what is open, and the targets for a finger are wide', async () => {
  const shown = () => page.evaluate(() => Telegram.WebApp.BackButton.isVisible);
  const back = () => page.evaluate(() => Telegram.WebApp.BackButton.press());
  await until(async () => !(await shown()), 'the button is shown with nothing open');
  await openSettings('Home');
  await until(shown, 'no button');
  await back();
  await until(async () => !(await page.locator('#repeat[open]').count()), 'the window is open');
  await openEditor('Home');
  await back();
  await until(async () => !(await page.locator('li.editor').count()) && !(await shown()), 'the editor is open');

  // a tap next to the check box checks the task
  const box = row('Dishes').locator('input[type=checkbox]');
  const was = await box.isChecked();
  const r = await box.boundingBox();
  await page.touchscreen.tap(r.x - 8, r.y + r.height / 2);
  await until(async () => (await box.isChecked()) !== was, 'the tap did not check');
});

test('a task is moved without dragging: by the handle, by a long press on "+" and from its settings', async () => {
  await addTask('Mover');
  await until(() => page.evaluate(() => !sending), 'not saved');
  const at = () => page.evaluate(() => { const i = shownTasks.findIndex((x) => x.name === 'Mover'); return [i, shownTasks[i].level]; });
  const places = page.locator('#list li.slot button');
  // the server keeps what the screen shows
  const kept = async (expected) => {
    await until(() => page.evaluate(() => !sending), 'not saved');
    await page.reload();
    await row('Home').waitFor();
    assert.deepEqual(await at(), expected);
  };

  await row('Mover').locator('.grip').tap();
  await places.first().tap(); // the start of the list
  assert.deepEqual(await at(), [0, 0]);
  await kept([0, 0]);

  await row('Mover').locator('.grip').tap();
  await row('Mover').locator('.grip').tap(); // a second tap cancels
  assert.equal(await places.count(), 0);

  await page.evaluate(() => send('settings', { plus: true }));
  const plus = await row('Mover').locator('.plus').boundingBox();
  await page.mouse.move(plus.x + plus.width / 2, plus.y + plus.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(450);
  await page.mouse.up();
  await places.last().tap(); // the end of the list
  const end = await page.evaluate(() => shownTasks.length - 1);
  await kept([end, 0]);

  await openSettings('Mover');
  await page.locator('#moveTask').tap();
  await places.first().tap();
  await kept([0, 0]);
});

test('the list stays under the bottom panel, the buttons of the task window are centred', async () => {
  for (let i = 0; i < 20; i++) await page.evaluate((n) => send('add', { name: `Long ${n}` }), i);
  // a check box scrolled behind the panel must not show through it or take its taps
  assert.ok(await page.evaluate(() => {
    const panel = document.querySelector('footer').getBoundingClientRect();
    const box = [...document.querySelectorAll('#list label.guard')].at(-8);
    const r = box.getBoundingClientRect();
    scrollBy(0, r.top - panel.top - 4);
    const now = box.getBoundingClientRect();
    return !!document.elementFromPoint(now.left + now.width / 2, now.top + now.height / 2).closest('footer');
  }), 'the check box is over the panel');
  await page.evaluate(() => scrollTo(0, 0));
  await openSettings('Home');
  const [done, cancel] = await Promise.all(['#saveDays', '#repeatClose'].map((id) => page.locator(id).boundingBox()));
  assert.ok(Math.abs(done.width - cancel.width) < 1, 'the two buttons differ');
});

test('the flash of undo ends in the row\'s own background', async () => {
  await addTask('Flash');
  await row('Flash').locator('input[type=checkbox]').tap();
  await until(() => page.evaluate(() => !sending), 'not saved');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    await page.locator('#undo').tap();
    // the last moment of the flash: the row must not be covered with an opaque colour
    const last = await page.waitForFunction(() => {
      const li = [...document.querySelectorAll('#list li[data-id]')].find((x) => x.textContent.includes('Flash'));
      const flash = li?.getAnimations().find((a) => !a.animationName && a.effect.getTiming().duration === 700);
      if (!flash) return false;
      flash.pause();
      flash.currentTime = 699;
      return getComputedStyle(li).backgroundColor;
    });
    const colour = await last.jsonValue();
    const alpha = /\/ ([\d.]+)\)|rgba\([^)]*, ([\d.]+)\)/.exec(colour);
    assert.ok(alpha && +(alpha[1] ?? alpha[2]) < 0.5, `opaque background: ${colour}`);
  } finally {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
});

test('the settings are in sections that fold, on and off are switches', async () => {
  await page.locator('#settings').tap();
  const headers = page.locator('#options details.group>summary');
  assert.equal(await headers.count(), 6);
  for (const header of await headers.all()) await header.tap(); // all were open
  assert.equal(await page.locator('#notify').isVisible(), false);
  await headers.nth(1).tap();
  assert.equal(await page.locator('#notify').isVisible(), true);
  const { width, height } = await page.locator('#notify').boundingBox();
  assert.ok(width > height, 'not a switch');
  await page.locator('#optionsClose').tap();
});

test('the room added to keep a row still goes away on scrolling back', async () => {
  for (let i = 1; i <= 25; i++) await page.evaluate((name) => send('add', { name }), `Item ${i}`);
  await page.locator('#add').tap(); // all the places are shown: the page is much longer
  await page.evaluate(() => scrollTo(0, 1e6));
  await page.locator('#add').tap();
  const bottom = () => page.evaluate(() => Math.round($('list').getBoundingClientRect().bottom));
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => parseFloat(document.body.style.minHeight) <= innerHeight);
  await page.evaluate(() => scrollTo(0, 1e6));
  assert.ok(await bottom() > 400, 'the end of the list stays on the screen');
});

test('the dragged copy of a row shows the name hidden by the mascot', async () => {
  await page.evaluate(() => {
    const name = document.querySelector('#list li[data-id] .name');
    name.style.color = name.style.textDecorationColor = 'transparent'; // as during the show
    name.classList.add('wall');
    drag({ preventDefault() {}, clientX: 100, clientY: name.getBoundingClientRect().top }, name.closest('li'), $('list'));
  });
  const name = page.locator('li.ghost .name');
  assert.notEqual(await name.evaluate((x) => getComputedStyle(x).color), 'rgba(0, 0, 0, 0)');
  assert.equal(await name.evaluate((x) => x.classList.contains('wall')), false);
  await page.evaluate(() => dispatchEvent(new PointerEvent('pointerup')));
});

test('a task added next to a paused subtask looks paused before the answer', async () => {
  const paused = await page.evaluate(() => {
    const tasks = [{ id: 'p', level: 0, deferred: true }, { id: 's', level: 1, deferred: true }];
    return addChange({ name: 'x', id: 's' }, 'new').apply(tasks).map((x) => x.deferred);
  });
  assert.deepEqual(paused, [true, true, true]);
});

test('after a typed task the row of the next one opens, unless switched off', async () => {
  const input = page.locator('li.draft input');
  const enter = async (name) => {
    await page.locator('#add').tap();
    await page.locator('#list li.slot button').last().tap();
    await input.fill(name);
    await page.locator('li.draft .ok').tap();
  };
  await page.evaluate(() => send('settings', { chain: true }));
  await enter('Chained');
  await page.waitForFunction(() => document.activeElement?.closest('li.draft') && !document.querySelector('.keeper'));
  assert.equal(await input.inputValue(), '');
  await page.locator('li.draft .ok').tap(); // an empty row ends the chain
  assert.equal(await input.count(), 0);
  await page.evaluate(() => send('settings', { chain: false }));
  await enter('Alone');
  await row('Alone').waitFor();
  assert.equal(await page.locator('li.draft, .keeper').count(), 0);
});

test('in a chain the typed task stays where it was typed, the next row comes after it', async () => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => send('settings', { chain: true }));
  await page.locator('#add').tap();
  await page.locator('#list li.slot button').last().tap();
  const input = page.locator('li.draft input');
  await input.fill('Stays here');
  const top = (selector) => page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, selector);
  const was = await top('li.draft');
  await page.locator('li.draft .ok').tap();
  await input.and(page.locator(':focus')).waitFor();
  await page.waitForTimeout(600);
  const task = await row('Stays here').boundingBox();
  assert.ok(Math.abs(task.y - was) < 3, `moved from ${was} to ${task.y}`);
  assert.ok(await top('li.draft') > task.y, 'the next row is under the task');
  await page.locator('li.draft .ok').tap();
  await page.evaluate(() => send('settings', { chain: false }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the buttons of the task settings stand off the bottom edge like off the sides', async () => {
  await page.evaluate(() => openRepeat(shownTasks[0]));
  const { gap, side } = await page.evaluate(() => {
    const box = $('repeat').getBoundingClientRect(), button = $('repeatClose').getBoundingClientRect();
    return { gap: box.bottom - button.bottom, side: box.right - button.right };
  });
  assert.ok(Math.abs(gap - side) < 2, `${gap} below, ${side} at the side`);
});

test('after undo the dragged copy of the moved task stays under the finger', async () => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const id = await page.evaluate(async () => {
    const rows = [...$('list').querySelectorAll('li[data-id]')];
    const last = rows.at(-1).dataset.id;
    moveTask(last, rows[0].dataset.id, 0);
    return last;
  });
  const row = page.locator(`#list li[data-id="${id}"]`);
  const flown = () => row.evaluate((x) => Promise.all(x.getAnimations().map((a) => a.finished)));
  await page.waitForTimeout(1500);
  await page.locator('#undo').tap();
  await page.waitForFunction((x) => document.querySelector(`#list li[data-id="${x}"]`).style.position, id);
  const position = () => row.evaluate((x) => {
    drag({ preventDefault() {}, clientX: 100, clientY: x.getBoundingClientRect().top + 5 }, x, $('list'));
    const result = getComputedStyle(document.querySelector('li.ghost')).position;
    dispatchEvent(new PointerEvent('pointerup'));
    return result;
  });
  assert.equal(await position(), 'fixed'); // while the row is still flying
  await page.waitForTimeout(1500);
  await flown();
  assert.equal(await position(), 'fixed');
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('a task with subtasks taken at the end of the list stays under the finger', async () => {
  const got = await page.evaluate(async () => {
    await send('add', { name: 'Tail parent' });
    const id = shownTasks.at(-1).id;
    for (let i = 1; i <= 8; i++) await send('add', { name: `Tail ${i}`, id, sub: true });
    for (let i = 1; i <= 12; i++) await send('add', { name: `Above ${i}`, atStart: true });
    scrollTo(0, 1e6);
    const li = $('list').querySelector(`li[data-id="${id}"]`);
    const y = li.getBoundingClientRect().top + 10;
    drag({ preventDefault() {}, clientX: 100, clientY: y }, li, $('list'));
    dispatchEvent(new PointerEvent('pointermove', { clientX: 100, clientY: y }));
    const top = parseFloat(document.querySelector('li.ghost').style.top); // without the tilt of the copy
    dispatchEvent(new PointerEvent('pointerup'));
    return Math.abs(y - 10 - top);
  });
  assert.ok(got < 5, `the copy is ${got}px away`);
});

test('a dragged task with subtasks does not go to the last level', async () => {
  const level = await page.evaluate(async () => {
    const add = async (data) => { await send('add', data); };
    await add({ name: 'Deep 0', atStart: true });
    const id = (name) => shownTasks.find((x) => x.name === name).id;
    await add({ name: 'Deep 1', id: id('Deep 0'), sub: true });
    await add({ name: 'Deep 2', id: id('Deep 1'), sub: true });
    await add({ name: 'Carried', atStart: true });
    await add({ name: 'Carried sub', id: id('Carried'), sub: true });
    scrollTo(0, 0);
    const box = (name) => $('list').querySelector(`li[data-id="${id(name)}"]`).getBoundingClientRect();
    const li = $('list').querySelector(`li[data-id="${id('Carried')}"]`);
    drag({ preventDefault() {}, clientX: 100, clientY: box('Carried').top + 5 }, li, $('list'));
    // to the far right under the deepest row
    dispatchEvent(new PointerEvent('pointermove', { clientX: 370, clientY: box('Deep 2').bottom - 3 }));
    const result = +li.dataset.level;
    dispatchEvent(new PointerEvent('pointerup'));
    return result;
  });
  assert.equal(level, 2);
});

test('a link from the app opens the list in an ordinary browser, once', async () => {
  await send_add('Seen in the browser');
  await page.locator('#settings').tap();
  await page.locator('details[data-group="web"] summary').tap();
  await page.locator('#webCopy').tap();
  await page.waitForFunction(() => $('webLink').value);
  const token = new URL(await page.locator('#webLink').inputValue()).hash;
  const other = await page.context().browser().newContext();
  const pc = await other.newPage();
  await pc.route('**/telegram-web-app.js', (route) => route.fulfill({ body: TELEGRAM.replace(/initData: "[^"]*"/, 'initData: ""'), contentType: 'text/javascript' }));
  const base = new URL(page.url()).origin;
  await pc.goto(`${base}/${token}`);
  await pc.locator('#list li', { hasText: 'Seen in the browser' }).waitFor();
  assert.equal(new URL(pc.url()).hash, '');
  const second = await other.browser().newContext();
  const stranger = await second.newPage();
  await stranger.route('**/telegram-web-app.js', (route) => route.fulfill({ body: TELEGRAM.replace(/initData: "[^"]*"/, 'initData: ""'), contentType: 'text/javascript' }));
  await stranger.goto(`${base}/${token}`);
  // a used link: the project site with the way to get a new one
  await stranger.waitForURL(`${base}/about/`);
  await stranger.locator('#signin', { hasText: '/web' }).waitFor();
  await stranger.locator('button[data-set="ru"]').click();
  await stranger.locator('#signin', { hasText: 'Чтобы' }).waitFor();
  await stranger.waitForFunction(() => document.querySelector('#shots img')?.naturalWidth > 0);
  await page.locator('#webOut').tap();
  await page.waitForFunction(() => $('webNote').textContent);
  await pc.reload();
  await pc.waitForURL(`${base}/about/`);
  await second.close();
  await other.close();
});
async function send_add(name) { await page.evaluate((n) => send('add', { name: n, atStart: true }), name); }
