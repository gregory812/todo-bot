const test = require('node:test');
const assert = require('node:assert/strict');
const openStorage = require('../storage');

test('undo history is stored per user', () => {
  const storage = openStorage(':memory:', 'a'.repeat(64));
  const history = { undo: [{ tasks: '[]' }], redo: [] };
  assert.equal(storage.loadHistory('1'), null);
  storage.saveHistory('1', history);
  assert.deepEqual(storage.loadHistory('1'), history);
  assert.equal(storage.loadHistory('2'), null);
});
