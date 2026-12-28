const test = require('node:test');
const assert = require('node:assert/strict');
const { applyChange, copyBlock, cleanSettings } = require('../tasks');

test('a check mark keeps its time of day, unchecking and copying drop it', () => {
  const tasks = [{ id: 'a', name: 'A', level: 0, daily: false, done_on: null }];
  applyChange(tasks, { action: 'toggle', id: 'a' }, '2026-12-28', undefined, '14:05');
  assert.equal(tasks[0].done_at, '14:05');
  assert.equal(copyBlock(tasks, 'a')[0].done_at, undefined);
  applyChange(tasks, { action: 'toggle', id: 'a' }, '2026-12-28', undefined, '14:10');
  assert.equal(tasks[0].done_at, undefined);
});

test('the settings of the chat list are checked', () => {
  assert.deepEqual(cleanSettings({ chatList: 'app', folded: ['a', 5] }), { chatList: 'app', folded: ['a'] });
  assert.deepEqual(cleanSettings({ chatList: 'x', folded: 'a' }), {});
});
