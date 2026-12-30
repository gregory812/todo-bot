// The task list of a user: changes, daily snapshots and the undo history
const { prune, isDone, pausedIds, applyChange, applyMoves, cooldown } = require('../tasks');
const { storage, db, save, today, localTime, keepDays, dayAt, shifted, atomic, onRollback } = require('./users');

function list(user) {
  const u = db[user]; // loaded by useZone()
  u.tasks = prune(u.tasks, today());
  mergePlans(user);
  return u.tasks;
}

// the moves planned for the days up to the given one, in the order of the days
const movesUntil = (u, day) => Object.keys(u.plans || {}).filter((d) => d <= day).sort().flatMap((d) => u.plans[d]);

// a planned day has come: its moves become part of the list, and undo can take this back
function mergePlans(user) {
  const u = db[user];
  const day = today();
  const due = Object.keys(u.plans || {}).filter((d) => d <= day);
  if (!due.length) return;
  atomic(user, () => {
    const before = JSON.stringify(u.tasks);
    applyMoves(u.tasks, movesUntil(u, day));
    for (const d of due) delete u.plans[d];
    if (JSON.stringify(u.tasks) !== before) {
      const h = historyOf(user);
      h.undo.push({ tasks: before });
      h.redo = [];
      saveSteps(user, h);
    }
    save(user);
  });
}

// The list as a future day shows it, on a copy.
const futureTasks = (u, day) => applyMoves(prune(structuredClone(u.tasks), day), movesUntil(u, day));

function change(user, data, planDate) {
  const full = applyChange(list(user), data, today(), planDate, localTime()) === 'full';
  save(user);
  return { ...view(user), ...(full && { full }) };
}

function remember(user) {
  atomic(user, () => {
    const u = db[user];
    const day = today();
    const log = (u.log ||= {});
    const days = Object.keys(log).sort();
    const last = days.filter((d) => d < day).at(-1);
    // do not duplicate identical days, so the file does not bloat
    if (last && JSON.stringify(log[last]) === JSON.stringify(u.tasks)) delete log[day];
    else log[day] = structuredClone(u.tasks);
    if (keepDays(u)) { // keep the last of the older ones: the stored period starts from it
      const cutoff = dayAt(-keepDays(u));
      for (const old of days.filter((d) => d < cutoff).slice(0, -1)) {
        delete log[old];
        storage.saveDay(user, old);
      }
    }
    storage.saveDay(user, day, log[day]);
    save(user);
  });
}

function view(user) {
  const current = list(user);
  if (!shifted() && db[user].tasks === current && !('copy' in db[user])) remember(user);
  const day = today();
  const paused = pausedIds(current, day);
  // whether a finished task will be paused once its mark is taken off: the page shows it ahead of the answer
  const pausedUnmarked = (t) => (isDone(t, day)
    && pausedIds(current.map((x) => (x === t ? { ...t, done_on: null } : x)), day).has(t.id)) || undefined;
  return { tasks: current.map((t) => ({ pausedUnmarked: pausedUnmarked(t),  id: t.id, name: t.name, daily: t.daily, every: t.every, weekdays: t.weekdays, monthdays: t.monthdays, cooldown: shifted() ? undefined : cooldown(t, day), level: t.level, deferred: paused.has(t.id), date: t.date, time: t.time, early: t.early, note: t.note, done: isDone(t, day), done_at: isDone(t, day) ? t.done_at : undefined })) };
}

// The steps hold copies of the list, so their total size is limited: a huge list keeps fewer of them.
// The oldest steps go first; the newest one of undo and of redo always stays.
const HISTORY_SIZE = 10e6; // characters
const sizeOf = (step) => (step.tasks?.length || 0) + (step.plan?.length || 0)
  + Object.values(step.log || {}).reduce((sum, day) => sum + (day?.length || 0), 0);

function saveSteps(user, h) {
  let size = [...h.undo, ...h.redo].reduce((sum, step) => sum + sizeOf(step), 0);
  for (const steps of [h.undo, h.redo]) {
    while (size > HISTORY_SIZE && steps.length > 1) size -= sizeOf(steps.shift());
  }
  storage.saveHistory(user, h);
}

// Undo/redo history, stored in the database so that it survives a restart.
// Every change of it is written at once, so an unused copy is dropped from memory.
// Do not keep the returned object across an await.
const HISTORY_IDLE = 10 * 60 * 1000;
const histories = new Map(); // user -> { history, usedAt }
function historyOf(user) {
  let entry = histories.get(user);
  if (!entry) histories.set(user, entry = { history: storage.loadHistory(user) || { undo: [], redo: [] } });
  entry.usedAt = Date.now();
  return entry.history;
}
const dropIdleHistories = (now = Date.now()) => {
  for (const [user, entry] of histories) if (now - entry.usedAt >= HISTORY_IDLE) histories.delete(user);
};
setInterval(dropIdleHistories, 60 * 1000).unref();
onRollback((user) => histories.delete(user));

module.exports = { list, movesUntil, futureTasks, change, remember, view, historyOf, saveSteps, dropIdleHistories };
