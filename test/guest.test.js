// Guest mode of the site: the real server with a fake Telegram
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const PORT = 20000 + ((process.pid + 7) % 20000);
const MOCK = "global.fetch = async (url) => url.endsWith('getUpdates') ? new Promise(() => {}) : { json: async () => ({ ok: true, result: {} }) };";

test('a guest gets a list with a history and stays out of the database', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['server.js', 'storage.js', 'tasks.js', 'dates.js', 'translate.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  fs.writeFileSync(path.join(dir, 'mock.js'), MOCK);
  const server = spawn(process.execPath, ['-r', './mock.js', 'server.js'], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64), SERVER_PORT: String(PORT) } });
  t.after(async () => {
    const exited = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await exited;
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  await new Promise((resolve) => server.stdout.once('data', resolve));

  const post = async (url, body) => {
    const r = await fetch(`http://localhost:${PORT}${url}`, { method: 'POST', body: JSON.stringify(body) });
    return r.status === 200 ? r.json() : r.status;
  };
  const open = async () => `guest:${(await post('/guest', { lang: 'ru-RU', tz: 'Europe/Kyiv' })).session}`;
  const first = await open(), second = await open();
  const api = (action, extra, initData = first) => post('/api', { initData, tz: 'Europe/Kyiv', action, ...extra });

  const today = await api('list');
  assert.equal(today.tasks[0].name, 'Зарядка');
  assert.equal(today.feedback, false);
  assert.ok((await api('list', { offset: -3 })).tasks.length > 3);
  const stats = await api('stats');
  assert.ok(stats.total > 10 && stats.activeDays > 20);

  await api('toggle', { id: today.tasks[0].id });
  assert.equal((await api('list')).tasks[0].done, true);
  assert.equal((await api('list', {}, second)).tasks[0].done, false); // each guest has a list of his own
  for (const action of ['feedback', 'translate', 'weblink', 'weblogout']) assert.equal(await api(action, { text: 'x' }), 403);
  // templates: insert, save as own, delete
  const items = [{ name: 'Root', level: 0 }, { name: 'Child', level: 3 }];
  const added = (await api('template', { items })).tasks.slice(-2);
  assert.deepEqual(added.map((x) => [x.name, x.level]), [['Root', 0], ['Child', 1]]);
  const saved = await api('templateSave', { id: added[0].id });
  assert.deepEqual(saved.templates[0].items, [{ name: 'Root', level: 0 }, { name: 'Child', level: 1 }]);
  assert.equal((await api('templateSave', { id: added[0].id })).templates.length, 1);
  assert.equal((await api('templates', {}, second)).templates.length, 0);
  assert.equal((await api('templateDelete', { template: (await api('templates')).templates[0].id })).templates.length, 0);
  assert.ok((await api('template', { items, offset: 2 })).tasks.some((x) => x.name === 'Root'));
  const root = (await api('list')).tasks[0].id;
  const inside = (await api('template', { items, id: root, sub: true, atStart: true })).tasks;
  assert.deepEqual(inside.slice(1, 3).map((x) => [x.name, x.level]), [['Root', 1], ['Child', 2]]);
  assert.equal((await api('template', { items, atStart: true })).tasks[0].name, 'Root');
  // a future day with rearranged tasks: the template goes to the place seen on that day
  const ahead = 5;
  const view = async () => (await api('list', { offset: ahead })).tasks;
  const own = async (name, extra) => (await api('add', { name, ...extra })).tasks.find((x) => x.name === name).id;
  const a = await own('A'), b = await own('B'), child = await own('A1', { id: a, sub: true });
  await api('place', { offset: ahead, id: child, parentId: b, level: 1 });
  const order = async () => (await view()).filter((x) => ['A', 'B', 'A1', 'T', 'T1'].includes(x.name)).map((x) => [x.name, x.level]);
  const before = await order();
  const block = [{ name: 'T', level: 0 }, { name: 'T1', level: 1 }];
  await api('template', { offset: ahead, items: block, id: child });
  const expected = [...before];
  expected.splice(expected.findIndex((x) => x[0] === 'A1') + 1, 0, ['T', 1], ['T1', 2]);
  assert.deepEqual(await order(), expected);
  // a task moved up on a future day keeps its deeper level in the real list: the template must not fall apart
  {
    const offset = 6;
    const add = async (name, id) => (await api('add', { name, id, sub: !!id })).tasks.find((x) => x.name === name).id;
    const l1 = await add('L1'), l2 = await add('L2', l1), l3 = await add('L3', l2), l4 = await add('L4', l3);
    const l11 = await add('L11'), l22 = await add('L22', l11);
    await api('place', { offset, id: l4, parentId: l11, level: 1 });
    const block = [{ name: 'H', level: 0 }, { name: 'H1', level: 1 }, { name: 'H2', level: 1 }];
    const names = ['L1', 'L2', 'L3', 'L4', 'L11', 'L22', 'H', 'H1', 'H2'];
    const order = async () => (await api('list', { offset })).tasks.filter((x) => names.includes(x.name)).map((x) => [x.name, x.level]);
    const expect = async (items) => {
      const list = await order();
      const at = list.findIndex((x) => x[0] === 'L4') + 1;
      assert.deepEqual(list.slice(at, at + items.length), items);
    };
    await api('template', { offset, items: block, id: l4, sub: true });
    await expect([['H', 2], ['H1', 3], ['H2', 3]]);
    await api('undo', { offset });
    // on the deepest level the tasks of the template stand side by side, in their order
    await api('place', { offset, id: l4, parentId: l22, level: 2 });
    await api('template', { offset, items: block, id: l4, sub: true });
    await expect([['H', 3], ['H1', 3], ['H2', 3]]);
  }
  assert.equal(await post('/events', { initData: first }), 401);
  assert.equal(await api('list', {}, 'guest:nobody'), 401);

  const db = new DatabaseSync(path.join(dir, 'tasks.db'));
  for (const table of ['users', 'history', 'log', 'weeks', 'outbox']) {
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, table);
  }
  db.close();
});
