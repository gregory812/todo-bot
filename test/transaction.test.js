// A failure in the middle of an action changes neither the database nor what the user sees
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

test('a failed action or restore is rolled back in the database and in memory', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  const load = (name) => require(path.join(dir, 'src', name));
  const { storage, db, useZone } = load('users');
  const { apply } = load('actions');
  const { restore } = load('backup');
  const { historyOf } = load('list');

  apply('1', { action: 'add', name: 'first' });
  const saved = () => structuredClone([storage.loadUser('1'), storage.loadHistory('1')]);
  const seen = () => JSON.parse(JSON.stringify([db['1'].tasks, db['1'].log, historyOf('1')]));
  const before = [saved(), seen()];

  // the database refuses to write the undo steps, which come after the list and the history day
  const sql = new DatabaseSync(path.join(dir, 'tasks.db'));
  t.after(() => sql.close());
  sql.exec("CREATE TRIGGER fail BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT, 'disk failure'); END");

  assert.throws(() => apply('1', { action: 'add', name: 'second' }), /disk failure/);
  assert.deepEqual([saved(), seen()], before);

  const backup = { tasks: [{ id: 'b', name: 'restored' }], log: { '2026-01-01': [] }, settings: {} };
  assert.throws(() => restore('1', backup), /disk failure/);
  useZone('1');
  assert.deepEqual([saved(), seen()], before);

  // the next actions work as usual
  sql.exec('DROP TRIGGER fail');
  apply('1', { action: 'add', name: 'second' });
  assert.deepEqual(storage.loadData('1').tasks.map((x) => x.name), ['first', 'second']);
});
