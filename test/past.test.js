// Check marks of past days
const test = require('node:test');
const assert = require('node:assert/strict');
const { togglePast } = require('../tasks');

const task = (id, extra) => ({ id, name: id, level: 0, daily: false, done_on: null, ...extra });
const days = (first, ...rest) => [first, ...rest].map((tasks, i) => ({ day: `2026-01-0${i + 1}`, tasks }));
const find = (state, id) => state.tasks.find((t) => t.id === id);

test('a late check mark gets the end of the day and leaves the next days', () => {
  const states = days([task('a'), task('b', { level: 1 })], [task('a'), task('b', { level: 1 })]);
  togglePast(states, 'a');
  assert.equal(find(states[0], 'a').done_at, '23:59');
  assert.deepEqual(states[1].tasks.map((t) => [t.id, t.level]), [['b', 0]]);
});

test('removing a mark returns the task with its subtasks; setting it again returns its time', () => {
  const states = days([task('x'), task('a', { done_on: '2026-01-01', done_at: '10:15' }), task('b', { level: 1 })],
    [task('x'), task('b')]);
  togglePast(states, 'a');
  assert.deepEqual(states[1].tasks.map((t) => [t.id, t.level, t.done_on]), [['x', 0, null], ['a', 0, null], ['b', 1, null]]);
  togglePast(states, 'a');
  assert.equal(find(states[0], 'a').done_at, '10:15');
  assert.equal(find(states[1], 'a'), undefined);
});

test('a repeating task: later completions stay, the earlier one comes back', () => {
  const daily = (done_on) => task('d', { daily: true, done_on });
  const states = days([daily('2025-12-30')], [daily('2025-12-30')], [daily('2026-01-03')]);
  togglePast(states, 'd', daily('2025-12-30'));
  assert.deepEqual(states.map((s) => s.tasks[0].done_on), ['2026-01-01', '2026-01-01', '2026-01-03']);
  togglePast(states, 'd', daily('2025-12-30'));
  assert.deepEqual(states.map((s) => s.tasks[0].done_on), ['2025-12-30', '2025-12-30', '2026-01-03']);
});

test('a task deleted since then does not come back', () => {
  const states = days([task('a')], []);
  togglePast(states, 'a');
  togglePast(states, 'a');
  assert.deepEqual(states[1].tasks, []);
});
