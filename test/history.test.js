// The undo history of a huge list is limited by size
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('the oldest undo steps are dropped, the newest one always stays', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  for (const name of ['storage.js', 'tasks.js', 'dates.js', 'src', 'public']) {
    fs.cpSync(path.join(__dirname, '..', name), path.join(dir, name), { recursive: true });
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  Object.assign(process.env, { BOT_TOKEN: 'x', DATA_KEY: 'a'.repeat(64) });
  const { storage } = require(path.join(dir, 'src', 'users'));
  const { saveSteps } = require(path.join(dir, 'src', 'list'));
  const step = (mark, size) => ({ tasks: mark.repeat(size) });

  saveSteps('1', { undo: [step('a', 4e6), step('b', 4e6), step('c', 4e6)], redo: [] });
  assert.deepEqual(storage.loadHistory('1').undo.map((s) => s.tasks[0]), ['b', 'c']);
  saveSteps('1', { undo: [step('a', 11e6)], redo: [step('r', 11e6)] });
  const h = storage.loadHistory('1');
  assert.equal(h.undo.length + h.redo.length, 2);
});
