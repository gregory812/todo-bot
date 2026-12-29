// The history is loaded only when needed and can be dropped from memory without loss
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('the history is read on first use and survives being dropped', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  const { storage, db, save, useZone, dropIdleLogs } = require(path.join(dir, 'src', 'users'));
  const day = [{ id: 'a', name: 'old', done_on: '2026-01-01' }];
  storage.saveUser('1', { tasks: [] });
  storage.saveDay('1', '2026-01-01', day);
  const read = t.mock.method(storage, 'loadLog');

  useZone('1');
  save('1');
  assert.equal(read.mock.callCount(), 0); // neither loading nor saving a user reads the history
  assert.deepEqual(db['1'].log['2026-01-01'], day);
  assert.deepEqual(db['1'].log['2026-01-01'], day);
  assert.equal(read.mock.callCount(), 1);

  dropIdleLogs(Date.now() + 3600000);
  assert.deepEqual(db['1'].log['2026-01-01'], day);
  assert.equal(read.mock.callCount(), 2);
  assert.deepEqual(storage.loadUser('1').log['2026-01-01'], day);
});

test('the undo steps are dropped when idle and read again from the database', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  const { storage } = require(path.join(dir, 'src', 'users'));
  const { historyOf, dropIdleHistories } = require(path.join(dir, 'src', 'list'));
  storage.saveHistory('1', { undo: [{ tasks: '[]' }], redo: [] });
  const read = t.mock.method(storage, 'loadHistory');

  assert.equal(historyOf('1').undo.length, 1);
  historyOf('1');
  assert.equal(read.mock.callCount(), 1);
  dropIdleHistories(Date.now() + 3600000);
  assert.equal(historyOf('1').undo.length, 1);
  assert.equal(read.mock.callCount(), 2);
});
