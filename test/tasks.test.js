const test = require('node:test');
const assert = require('node:assert/strict');
const { parseTask, due, dueEarly, prune, isDone, planned, pausedIds, applyChange, tipDue, pickTip, markStats } = require('../tasks');

const DAY = '2026-12-25'; // Friday
const YESTERDAY = '2026-12-24';
const TOMORROW = '2026-12-26';

const task = (id, level = 0, extra = {}) => ({ id, name: id, level, daily: false, done_on: null, ...extra });
const shape = (tasks) => tasks.map((t) => `${t.id}:${t.level}`).join(' ');
const run = (tasks, data, day = DAY, planDate) => { applyChange(tasks, data, day, planDate); return tasks; };
// a with subtask b, which has subtask c; then d
const tree = () => [task('a'), task('b', 1), task('c', 2), task('d')];

test('prune removes one-off tasks done before today', () => {
  const tasks = [task('old', 0, { done_on: YESTERDAY }), task('new', 0, { done_on: DAY }),
    task('daily', 0, { daily: true, done_on: YESTERDAY })];
  assert.equal(shape(prune(tasks, DAY)), 'new:0 daily:0');
});

test('prune keeps a finished task while it has subtasks', () => {
  const tasks = tree();
  tasks[0].done_on = tasks[1].done_on = YESTERDAY;
  assert.equal(shape(prune(tasks, DAY)), 'a:0 b:1 c:2 d:0');
  tasks[2].done_on = YESTERDAY; // the last unfinished one: the whole branch leaves
  assert.equal(shape(prune(tasks, DAY)), 'd:0');
});

test('prune fills ids and migrates the old weekday field', () => {
  const [t] = prune([{ name: 'x', daily: true, weekday: 5 }], DAY);
  assert.ok(t.id);
  assert.deepEqual(t.weekdays, [5]);
  assert.equal(t.weekday, undefined);
});

test('a repeating task stays done only on the day of completion', () => {
  const t = task('a', 0, { daily: true, done_on: DAY });
  assert.equal(isDone(t, DAY), true);
  assert.equal(isDone(t, TOMORROW), false);
});

test('planned: date, weekdays, interval and manual resume', () => {
  assert.equal(planned(task('a', 0, { date: TOMORROW }), DAY), true);
  assert.equal(planned(task('a', 0, { date: DAY }), DAY), false);
  const weekly = (weekdays, extra) => task('a', 0, { daily: true, weekdays, ...extra });
  assert.equal(planned(weekly([5]), DAY), false);
  assert.equal(planned(weekly([1]), DAY), true);
  assert.equal(planned(weekly([1], { resumed: DAY }), DAY), false);
  const every3 = (done_on) => task('a', 0, { daily: true, every: 3, done_on });
  assert.equal(planned(every3('2026-12-23'), DAY), true);
  assert.equal(planned(every3('2026-12-22'), DAY), false);
  assert.equal(planned(every3(null), DAY), false);
});

test('pausedIds: a future date pauses the whole group, a manual pause only marked tasks', () => {
  const dated = tree();
  dated[0].date = TOMORROW;
  assert.deepEqual([...pausedIds(dated, DAY)], ['a', 'b', 'c']);
  const manual = tree();
  manual[1].deferred = true;
  assert.deepEqual([...pausedIds(manual, DAY)], ['b']);
});

test('add: to the end, to the start, after a group and as a subtask', () => {
  const add = (extra) => {
    const tasks = tree();
    run(tasks, { action: 'add', name: 'new', ...extra });
    return tasks.map((t) => `${t.name}:${t.level}`).join(' ');
  };
  assert.equal(add({}), 'a:0 b:1 c:2 d:0 new:0');
  assert.equal(add({ atStart: true }), 'new:0 a:0 b:1 c:2 d:0');
  assert.equal(add({ id: 'a' }), 'a:0 b:1 c:2 new:0 d:0');
  assert.equal(add({ id: 'a', sub: true }), 'a:0 b:1 c:2 new:1 d:0');
  assert.equal(add({ id: 'a', sub: true, atStart: true }), 'a:0 new:1 b:1 c:2 d:0');
});

test('add: level is capped, names are trimmed, empty names are ignored', () => {
  const tasks = [task('deep', 3)];
  run(tasks, { action: 'add', id: 'deep', sub: true, name: `  ${'x'.repeat(600)}  ` });
  assert.equal(tasks[1].level, 3);
  assert.equal(tasks[1].name.length, 500);
  run(tasks, { action: 'add', name: '   ' });
  assert.equal(tasks.length, 2);
});

test('add on a future day creates a task planned for that day', () => {
  const t = run([], { action: 'add', name: 'x', daily: true }, DAY, TOMORROW)[0];
  assert.equal(t.date, TOMORROW);
  assert.equal(t.daily, false);
});

test('toggle and rename', () => {
  const tasks = tree();
  run(tasks, { action: 'toggle', id: 'a' });
  assert.equal(tasks[0].done_on, DAY);
  run(tasks, { action: 'toggle', id: 'a' });
  assert.equal(tasks[0].done_on, null);
  run(tasks, { action: 'rename', id: 'a', name: 'A', note: ' text ' });
  assert.deepEqual([tasks[0].name, tasks[0].note], ['A', 'text']);
});

test('delete takes subtasks along', () => {
  assert.equal(shape(run(tree(), { action: 'delete', id: 'a' })), 'd:0');
  assert.equal(shape(run(tree(), { action: 'delete', id: 'b' })), 'a:0 d:0');
});

test('place: onto a task, between rows and with a clamped level', () => {
  const place = (data) => shape(run(tree(), { action: 'place', ...data }));
  assert.equal(place({ id: 'd', parentId: 'a' }), 'a:0 b:1 c:2 d:1');
  assert.equal(place({ id: 'b', beforeId: 'a', level: 3 }), 'b:0 c:1 a:0 d:0');
  assert.equal(place({ id: 'd', beforeId: 'b', level: 0 }), 'a:0 d:1 b:1 c:2');
  assert.equal(place({ id: 'a', level: 2 }), 'd:0 a:1 b:2 c:3');
});

test('defer pauses a group and the second call resumes it', () => {
  const tasks = tree();
  tasks[2].date = TOMORROW;
  run(tasks, { action: 'defer', id: 'a' });
  assert.deepEqual(tasks.map((t) => !!t.deferred), [true, true, true, false]);
  run(tasks, { action: 'defer', id: 'a' });
  // the planned subtask keeps its date and goes on waiting
  assert.deepEqual([...pausedIds(tasks, DAY)], ['c']);
  assert.equal(tasks[2].date, TOMORROW);
  assert.equal(tasks[0].resumed, DAY);
  run(tasks, { action: 'defer', id: 'c' }); // "play" on the task itself starts it now
  assert.equal(tasks[2].date, undefined);
  assert.equal(pausedIds(tasks, DAY).size, 0);
});

test('schedule: a date replaces repetition, bad values are dropped', () => {
  const tasks = [task('a', 0, { daily: true, every: 2 })];
  run(tasks, { action: 'schedule', id: 'a', date: TOMORROW, time: '09:30:00' });
  const [t] = tasks;
  assert.deepEqual([t.date, t.time, t.daily, t.every], [TOMORROW, '09:30', false, undefined]);
  run(tasks, { action: 'schedule', id: 'a', date: 'soon', time: 'noon' });
  assert.deepEqual([t.date, t.time], [undefined, undefined]);
});

test('repeat: interval, weekdays and turning off', () => {
  const tasks = [task('a', 0, { date: TOMORROW, time: '10:00' })];
  const [t] = tasks;
  run(tasks, { action: 'repeat', id: 'a', every: 3 });
  assert.deepEqual([t.daily, t.every, t.date, t.time], [true, 3, undefined, '10:00']);
  run(tasks, { action: 'repeat', id: 'a', weekdays: [0, 5, 1, 9] });
  assert.deepEqual([t.every, t.weekdays], [undefined, [1, 5, 0]]);
  run(tasks, { action: 'repeat', id: 'a' });
  assert.deepEqual([t.daily, t.weekdays, t.time], [false, undefined, undefined]);
});

test('due: only active unfinished tasks whose time has just come', () => {
  const at = (id, extra) => task(id, 0, { time: '09:30', ...extra });
  const tasks = [at('now'), at('done', { done_on: DAY }), at('paused', { deferred: true }),
    at('future', { date: TOMORROW }), at('today', { date: DAY }), task('untimed')];
  const ids = (minutes) => due(tasks, DAY, minutes).map((t) => t.id);
  assert.deepEqual(ids(9 * 60 + 30), ['now', 'today']);
  assert.deepEqual(ids(9 * 60 + 39), ['now', 'today']);
  assert.deepEqual(ids(9 * 60 + 29), []);
  assert.deepEqual(ids(9 * 60 + 40), []);
});

test('parseTask takes an optional time from the end', () => {
  assert.deepEqual(parseTask(' Buy  bread 9:05 '), { name: 'Buy bread', time: '09:05' });
  assert.deepEqual(parseTask('Call at 25:00'), { name: 'Call at 25:00' });
  assert.deepEqual(parseTask('18:00'), { name: '18:00' });
  assert.equal(run([], { action: 'add', ...parseTask('x 18:00') })[0].time, '18:00');
});

test('duplicate copies a task with its subtasks right below, unfinished', () => {
  const tasks = tree();
  tasks[1].done_on = DAY;
  run(tasks, { action: 'duplicate', id: 'a', name: 'A' });
  assert.deepEqual(tasks.map((t) => `${t.name}:${t.level}`), ['A:0', 'b:1', 'c:2', 'A:0', 'b:1', 'c:2', 'd:0']);
  assert.equal(new Set(tasks.map((t) => t.id)).size, 7);
  assert.equal(tasks[4].done_on, null);
});

test('tips are trimmed, filtered and limited', () => {
  const { cleanTips } = require('../tasks');
  assert.deepStrictEqual(cleanTips([' a ', '', '  ', 5, null, 'b']), ['a', 'b']);
  assert.strictEqual(cleanTips(Array(600).fill('x')).length, 500);
  assert.strictEqual(cleanTips(['x'.repeat(400)])[0].length, 300);
});

test('copyBlock takes a past task with subtasks to the top level, unfinished', () => {
  const { copyBlock } = require('../tasks');
  const source = tree();
  Object.assign(source[1], { done_on: YESTERDAY, date: YESTERDAY, deferred: true });
  const copy = copyBlock(source, 'b');
  assert.equal(shape(copy.map((t) => ({ ...t, id: t.name }))), 'b:0 c:1');
  assert.deepEqual([copy[0].done_on, copy[0].date, copy[0].deferred], [null, undefined, undefined]);
  assert.notEqual(copy[0].id, 'b');
  assert.deepEqual(copyBlock(source, 'none'), []);
});

test('only valid settings are taken, under their stored names', () => {
  const { cleanSettings } = require('../tasks');
  assert.deepStrictEqual(cleanSettings({ backup: 7, lang: 'en', mascot: true, notify: 'no', checkStyle: 'x' }),
    { backupEvery: 7, lang: 'en', mascot: true });
  assert.deepStrictEqual(cleanSettings({}), {});
  assert.deepStrictEqual(cleanSettings({ vibration: 'heavy' }), { vibration: 'heavy' });
  assert.deepStrictEqual(cleanSettings({ vibration: 'max' }), {});
  assert.deepStrictEqual(cleanSettings({ plus: false }), { plus: false });
  assert.strictEqual(cleanSettings({ music: { mood: 'x' } }).music.mood, '');
});

test('planned moves still fit after the list has changed', () => {
  const { moveOf, applyMoves } = require('../tasks');
  const list = (text) => text.split(' ').map((x) => ({ id: x.replace(/>/g, ''), level: x.length - x.replace(/>/g, '').length }));
  const show = (tasks) => tasks.map((t) => '>'.repeat(t.level) + t.id).join(' ');
  const move = moveOf(list('a >b >c d'), 'c'); // c was put after b, inside a
  assert.strictEqual(show(applyMoves(list('a >c >b d'), [move])), 'a >b >c d');
  assert.strictEqual(show(applyMoves(list('a >x d >c'), [move])), 'a >x >c d'); // b is gone
  assert.strictEqual(show(applyMoves(list('b c d'), [move])), 'b c d'); // the parent is gone
  assert.strictEqual(show(applyMoves(list('a d'), [move])), 'a d'); // the task is gone
});

test('advice in the chat: on schedule, when away, in the daytime', () => {
  const HOUR = 3600000;
  const now = Date.parse('2026-01-20T12:00:00Z');
  const due = ({ every = 7, idle = 0, waited = 0, away = 0 }, hour = 12) =>
    tipDue({ every, idle, sentAt: now - waited * HOUR, seenAt: now - away * HOUR }, now, hour);
  assert.equal(due({ waited: 7 * 24 }), true);
  assert.equal(due({ waited: 6 * 24 }), false);
  assert.equal(due({ every: 0.125, waited: 3 }), true); // several a day
  assert.equal(due({ every: 0.125, waited: 2.5 }), false);
  assert.equal(due({ idle: 0.25, waited: 6, away: 6 }), true);
  assert.equal(due({ idle: 0.25, waited: 6, away: 5 }), false);
  assert.equal(due({ every: 0, waited: 999, away: 1 }), false);
  assert.equal(due({ every: 0.125, waited: 9 }, 3), false); // night
  assert.equal(due({ waited: 999, away: 31 * 24 }), false); // gone for more than a month
});

test('advice is picked at random without repeats', () => {
  const tips = ['a', 'b', 'c', 'd'];
  let sent = [];
  const round = tips.map(() => { const next = pickTip(tips, sent); sent = next.sent; return next.tip; });
  assert.deepStrictEqual([...round].sort(), tips);
  assert.notEqual(pickTip(tips, sent).tip, round.at(-1)); // a new round
  assert.equal(pickTip(['a'], pickTip(['a']).sent).tip, 'a');
  assert.equal(pickTip([]), null);
});

test('repeat on days of the month, also counted from the end', () => {
  const { planned, cooldown, applyChange } = require('../tasks');
  const tasks = [{ id: 'a', name: 'Rent', level: 0, daily: false, done_on: null }];
  applyChange(tasks, { action: 'repeat', id: 'a', monthdays: [-1, 15, 15, 0, 40] }, '2027-02-01');
  assert.deepStrictEqual(tasks[0].monthdays, [15, -1]);
  assert.strictEqual(planned(tasks[0], '2027-02-15'), false);
  assert.strictEqual(planned(tasks[0], '2027-02-28'), false);
  assert.strictEqual(planned(tasks[0], '2027-02-27'), false); // the 15th is missed
  assert.strictEqual(planned({ ...tasks[0], done_on: '2027-02-15' }, '2027-02-27'), true);
  // the 31st moves to the last day of a short month
  assert.strictEqual(planned({ daily: true, monthdays: [31] }, '2027-04-30'), false);
  tasks[0].done_on = '2027-02-15';
  assert.deepStrictEqual(cooldown(tasks[0], '2027-02-15'), { from: '2027-02-15', to: '2027-02-28' });
  assert.deepStrictEqual(cooldown(tasks[0], '2027-02-20'), { from: '2027-02-15', to: '2027-02-28' });
  assert.strictEqual(cooldown(tasks[0], '2027-02-28'), undefined);
});

test('the wait of a task repeated every few days or on weekdays', () => {
  const { cooldown } = require('../tasks');
  assert.deepStrictEqual(cooldown({ daily: true, every: 3, done_on: '2027-03-01' }, '2027-03-02'), { from: '2027-03-01', to: '2027-03-04' });
  // 2027-03-03 is a Wednesday, the task is for Mondays
  assert.deepStrictEqual(cooldown({ daily: true, weekdays: [1], done_on: null }, '2027-03-03'), { from: '2027-03-01', to: '2027-03-08' });
});

test('a date at the end of a chat command: words, weekdays and numbers', () => {
  const day = '2026-12-28'; // Monday
  const parse = (text) => parseTask(text, day);
  assert.deepStrictEqual(parse('Buy bread tomorrow 18:00'), { name: 'Buy bread', time: '18:00', date: '2026-12-29' });
  assert.deepStrictEqual(parse('Купить хлеб 9:00 завтра'), { name: 'Купить хлеб', time: '09:00', date: '2026-12-29' });
  assert.deepStrictEqual(parse('Позвонить в пятницу'), { name: 'Позвонить', date: '2027-01-01' });
  assert.deepStrictEqual(parse('Звіт у п’ятницю'), { name: 'Звіт', date: '2027-01-01' });
  assert.deepStrictEqual(parse('Report on Monday'), { name: 'Report', date: '2027-01-04' });
  assert.deepStrictEqual(parse('Pay 25.01'), { name: 'Pay', date: '2027-01-25' });
  assert.deepStrictEqual(parse('Walk today'), { name: 'Walk' });
  for (const name of ['tomorrow', 'Отчет за пятницу', 'Check 31.02', 'Version 2.5', 'Old 01.01.2020']) {
    assert.deepStrictEqual(parse(name), { name });
  }
});

test('an extra reminder: before the time, also over midnight', () => {
  const at = (time, early, extra) => [task('a', 0, { time, early, ...extra })];
  const ids = (list, minutes) => dueEarly(list, DAY, minutes).map((x) => x.day);
  assert.deepStrictEqual(ids(at('14:00', 60), 13 * 60), [DAY]);
  assert.deepStrictEqual(ids(at('14:00', 60), 12 * 60 + 59), []);
  assert.deepStrictEqual(ids(at('00:05', 10), 23 * 60 + 55), [TOMORROW]);
  assert.deepStrictEqual(ids(at('09:00', 1440, { date: TOMORROW }), 9 * 60), [TOMORROW]);
  assert.deepStrictEqual(ids(at('09:00', 1440, { done_on: DAY }), 9 * 60), []);
  assert.deepStrictEqual(ids(at('09:00', undefined), 8 * 60), []);
});

test('a monthly task stays in the list until it is done', () => {
  const list = [task('rent', 0, { done_on: null })];
  const waiting = (day) => planned(list[0], day);
  run(list, { action: 'repeat', id: 'rent', monthdays: [5] }, '2026-12-28');
  assert.equal(waiting('2026-12-28'), true); // the 5th before the repeat was set is not missed
  assert.equal(waiting('2027-01-05'), false);
  assert.equal(waiting('2027-01-20'), false);
  run(list, { action: 'toggle', id: 'rent' }, '2027-01-20');
  assert.equal(waiting('2027-01-21'), true);
  assert.equal(waiting('2027-02-05'), false);
  assert.equal(waiting('2027-03-10'), false); // missed in February
  assert.deepStrictEqual(dueEarly([{ ...list[0], time: '09:00', early: 60 }], '2027-03-10', 8 * 60), []);
  // saved before this rule: the day after the last completion counts
  const old = prune([task('old', 0, { daily: true, monthdays: [5], done_on: '2026-11-05' })], '2026-12-28');
  assert.equal(planned(old[0], '2026-12-28'), false);
});

test('a new task takes the id given by the app, unless it is wrong or taken', () => {
  const { applyChange } = require('../tasks');
  const newId = '123e4567-e89b-42d3-a456-426614174000';
  const tasks = [];
  for (const id of [newId, newId, 'wrong']) applyChange(tasks, { action: 'add', name: 'A', newId: id }, '2026-01-01');
  assert.equal(tasks[0].id, newId);
  assert.equal(new Set(tasks.map((t) => t.id)).size, 3);
  assert.notEqual(tasks[2].id, 'wrong');
});

test('delete: with subtasks, or the task alone with the subtasks moved one level up', () => {
  const list = () => [{ id: 'a', level: 0 }, { id: 'b', level: 1 }, { id: 'c', level: 2 }, { id: 'd', level: 1 }, { id: 'e', level: 0 }];
  const shape = (tasks) => tasks.map((x) => x.id + x.level).join(' ');
  const after = (data) => { const tasks = list(); applyChange(tasks, { action: 'delete', ...data }); return shape(tasks); };
  assert.strictEqual(after({ id: 'a' }), 'e0');
  assert.strictEqual(after({ id: 'a', keep: true }), 'b0 c1 d0 e0');
  assert.strictEqual(after({ id: 'b', keep: true }), 'a0 c1 d1 e0');
  assert.strictEqual(after({ id: 'e', keep: true }), 'a0 b1 c2 d1');
});

test('markStats: done marks by hour, and the repeating tasks done most often', () => {
  const t = (id, day, at, daily = true) => ({ id, name: id + day, daily, done_on: day, done_at: at });
  const { hours, habits } = markStats([
    ['2026-01-01', [t('a', '2026-01-01', '07:10')]],
    ['2026-02-01', [t('a', '2026-02-01', '07:50'), t('b', '2026-02-01', '23:59'), t('c', '2026-02-01', '18:00', false)]],
    ['2026-02-02', [t('a', '2026-02-02', '08:00'), t('b', '2026-02-01', '12:00')]], // b was done the day before
  ], '2026-01-15');
  assert.strictEqual(hours[7], 2);
  assert.strictEqual(hours.reduce((x, y) => x + y), 4); // a mark set later has no time
  assert.deepStrictEqual(habits, [{ name: 'a2026-02-02', count: 2 }, { name: 'b2026-02-01', count: 1 }]);
});

test('a task added inside a postponed task is postponed, next to a subtask too', () => {
  const list = [task('p', 0, { deferred: true }), task('s', 1, { deferred: true })];
  run(list, { action: 'add', name: 'next to it', id: 's' });
  run(list, { action: 'add', name: 'under it', id: 's', sub: true });
  run(list, { action: 'add', name: 'outside', id: 'p' });
  assert.deepStrictEqual(list.map((t) => !!t.deferred), [true, true, true, true, false]);
  const own = [task('p'), task('s', 1, { deferred: true })]; // only the subtask is postponed
  run(own, { action: 'add', name: 'next to it', id: 's' });
  assert.ok(!own[2].deferred);
});

test('place: a task with subtasks does not go so deep that they lose their levels', () => {
  const list = () => [task('a'), task('b', 1), task('c', 2), task('d'), task('e', 1)];
  assert.equal(shape(run(list(), { action: 'place', id: 'd', parentId: 'b' })), 'a:0 b:1 c:2 d:2 e:3');
  assert.equal(shape(run(list(), { action: 'place', id: 'd', parentId: 'c' })), 'a:0 b:1 c:2 d:2 e:3');
  assert.equal(shape(run(list(), { action: 'place', id: 'd', beforeId: 'c', level: 3 })), 'a:0 b:1 d:2 e:3 c:2');
});
