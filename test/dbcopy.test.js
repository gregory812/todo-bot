// WAL mode and the copy of the database
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const openStorage = require('../storage');

const key = 'a'.repeat(64);

test('the database uses WAL and its copy is complete and readable', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  const dbFile = path.join(dir, 'tasks.db');
  const dest = path.join(dir, 'backup', 'tasks.db');
  const storage = openStorage(dbFile, key);
  storage.saveUser('1', { tasks: [{ id: 'a' }] });
  const mode = new DatabaseSync(dbFile);
  assert.equal(mode.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
  mode.close();

  assert.equal(storage.copyTo(dest), true);
  assert.deepEqual(openStorage(dest, key).loadData('1'), { tasks: [{ id: 'a' }] });

  // the next copy replaces the previous one; without free space the previous one stays
  storage.saveUser('2', { tasks: [] });
  assert.equal(storage.copyTo(dest, 0), false);
  assert.equal(openStorage(dest, key).loadData('2'), null);
  assert.equal(storage.copyTo(dest), true);
  assert.deepEqual(openStorage(dest, key).loadData('2'), { tasks: [] });
  assert.equal(fs.existsSync(dest + '.tmp'), false);
});
