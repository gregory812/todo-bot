// Check marks of past days
const test = require('node:test');
const assert = require('node:assert/strict');
const { togglePast } = require('../tasks');

const task = (id, extra) => ({ id, name: id, level: 0, daily: false, done_on: null, ...extra });
const days = (first, ...rest) => [first, ...rest].map((tasks, i) => ({ day: `2026-01-0${i + 1}`, tasks }));
const find = (state, id) => state.tasks.find((t) => t.id === id);

test('a late check mark gets the end of the day; a parent stays while it has subtasks', () => {
  const tree = () => [task('a'), task('b', { level: 1 })];
  const states = days(tree(), tree());
  togglePast(states, 'a');
  assert.equal(find(states[0], 'a').done_at, '23:59');
  assert.deepEqual(states[1].tasks.map((t) => [t.id, t.level]), [['a', 0], ['b', 1]]);
  togglePast(states, 'b'); // nothing is left open: both leave the next days
  assert.deepEqual(states[1].tasks, []);
  togglePast(states, 'b');
  assert.deepEqual(states[1].tasks.map((t) => [t.id, t.level, t.done_on]), [['a', 0, '2026-01-01'], ['b', 1, null]]);
});

test('removing a mark returns the task; setting it again returns its time', () => {
  const states = days([task('x'), task('a', { done_on: '2026-01-01', done_at: '10:15' }), task('y')],
    [task('x'), task('y')]);
  togglePast(states, 'a');
  assert.deepEqual(states[1].tasks.map((t) => [t.id, t.level, t.done_on]), [['x', 0, null], ['a', 0, null], ['y', 0, null]]);
  togglePast(states, 'a');
  assert.equal(find(states[0], 'a').done_at, '10:15');
  assert.equal(find(states[1], 'a'), undefined);
});

test('a parent finished on an earlier day can be unchecked and checked again', () => {
  const tree = () => [task('a', { done_on: '2025-12-30', done_at: '08:00' }), task('b', { level: 1 })];
  const states = days(tree(), tree());
  togglePast(states, 'a', tree()[0]);
  assert.deepEqual(states.map((s) => s.tasks[0].done_on), [null, null]);
  togglePast(states, 'a', tree()[0]);
  assert.deepEqual(states.map((s) => [s.tasks[0].done_on, s.tasks[0].done_at]), [['2025-12-30', '08:00'], ['2025-12-30', '08:00']]);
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
