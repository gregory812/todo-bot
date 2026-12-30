const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const openStorage = require('../storage');

test('undo history is stored per user', () => {
  const storage = openStorage(':memory:', 'a'.repeat(64));
  const history = { undo: [{ tasks: '[]' }], redo: [] };
  assert.equal(storage.loadHistory('1'), null);
  storage.saveHistory('1', history);
  assert.deepEqual(storage.loadHistory('1'), history);
  assert.equal(storage.loadHistory('2'), null);
});

test('rows saved before encryption, history days included, are encrypted at the start', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const file = path.join(dir, 'tasks.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE log (user TEXT NOT NULL, day TEXT NOT NULL, tasks TEXT NOT NULL, PRIMARY KEY (user, day));`);
  old.prepare('INSERT INTO users VALUES (?, ?)').run('1', '{"tasks":[]}');
  old.prepare('INSERT INTO log VALUES (?, ?, ?)').run('1', '2026-01-01', '[{"name":"old"}]');
  old.close();
  const storage = openStorage(file, 'a'.repeat(64));
  assert.deepEqual(storage.loadUser('1'), { tasks: [], log: { '2026-01-01': [{ name: 'old' }] } });
  const sql = new DatabaseSync(file);
  assert.match(sql.prepare('SELECT tasks FROM log').get().tasks, /^v2:/);
  sql.close();
});
