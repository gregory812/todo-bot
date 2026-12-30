// The list of a user has a limit, so that one user cannot use up the memory and the disk
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { applyChange } = require('../tasks');
const { TASK_LIMIT } = require('../public/i18n');

const make = (n) => Array.from({ length: n }, (x, i) => ({ id: `t${i}`, name: `${i}`, level: i ? 1 : 0, daily: false, done_on: null }));

test('adding and duplicating stop at the limit, the rest still works', () => {
  const tasks = make(TASK_LIMIT - 1);
  assert.equal(applyChange(tasks, { action: 'add', name: 'last' }, '2026-12-30'), undefined);
  assert.equal(tasks.length, TASK_LIMIT);
  assert.equal(applyChange(tasks, { action: 'add', name: 'over' }, '2026-12-30'), 'full');
  assert.equal(applyChange(tasks, { action: 'duplicate', id: 't0', name: 'renamed' }, '2026-12-30'), 'full');
  assert.equal(tasks.length, TASK_LIMIT);
  assert.equal(tasks[0].name, 'renamed'); // the edits from the dialog are not lost
  applyChange(tasks, { action: 'toggle', id: 't5' }, '2026-12-30', undefined, '10:00');
  assert.equal(tasks.find((t) => t.id === 't5').done_on, '2026-12-30');
});

test('the app is told that the list is full, a larger backup is refused', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  const load = (name) => require(path.join(dir, 'src', name));
  const { db, useZone } = load('users');
  const { apply } = load('actions');

  useZone('1');
  db['1'].tasks = make(TASK_LIMIT);
  const today = apply('1', { action: 'add', name: 'over' });
  assert.equal(today.full, true);
  assert.equal(today.tasks.length, TASK_LIMIT);
  assert.equal(apply('1', { action: 'add', name: 'over', offset: 1 }).full, true);
  assert.equal(apply('1', { action: 'delete', id: 't1' }).full, undefined);
  assert.equal(apply('1', { action: 'add', name: 'fits' }).full, undefined);

  const { readBackup } = load('backup');
  const realFetch = global.fetch;
  t.after(() => { global.fetch = realFetch; });
  const read = (tasks) => {
    global.fetch = async (url) => (url.endsWith('/getFile')
      ? { json: async () => ({ ok: true, result: { file_path: 'f' } }) }
      : { ok: true, text: async () => JSON.stringify({ version: 1, tasks }) });
    return readBackup({ file_id: '1', file_size: 1 });
  };
  assert.equal((await read(make(TASK_LIMIT))).tasks.length, TASK_LIMIT);
  await assert.rejects(read(make(TASK_LIMIT + 1)), /too many tasks/);
});
