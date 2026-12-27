// Past and future days: what they show and the calendar
const { size } = require('../tasks');
const { db, useZone, setShift, today, keepDays, prefs, dayAt } = require('./users');
const { list, futureTasks, view, historyOf } = require('./list');

const firstDay = (user) => { // earliest day in history (0 or negative)
  const first = Object.keys(db[user].log || {}).sort()[0];
  const min = first ? Math.round((Date.parse(first) - Date.parse(today())) / 86400000) : 0;
  return keepDays(db[user]) ? Math.max(min, -keepDays(db[user])) : min;
};

// What a future day's view may change: tasks planned for that day. Deleting or dragging takes subtasks along,
// so none of them may be active before that day.
const editableIds = (tasks, day) => new Set(tasks
  .filter((t, i) => t.date === day && tasks.slice(i + 1, i + size(tasks, i)).every((s) => s.date >= day))
  .map((t) => t.id));

// for the calendar: how many tasks were finished on each past day of the history
function calendarInfo(user, tz) {
  useZone(user, tz);
  list(user);
  const day = today();
  const done = {};
  for (const [date, tasks] of Object.entries(db[user].log || {})) {
    const count = date < day ? tasks.filter((t) => t.done_on === date).length : 0;
    if (count) done[date] = count;
  }
  return { today: day, min: firstDay(user), done };
}

// the saved list of a past day: the latest snapshot made on or before it
function pastTasks(u, days) {
  const day = dayAt(days);
  const key = Object.keys(u.log || {}).filter((d) => d <= day).sort().at(-1);
  return key ? u.log[key] : [];
}

function simulate(user, days) {
  list(user);
  const real = db[user];
  const min = firstDay(user);
  let tasks = real.tasks;
  if (days < 0) {
    tasks = pastTasks(real, days);
  }
  db[user] = { tasks: days > 0 ? futureTasks(real, dayAt(days)) : structuredClone(tasks), copy: true };
  setShift(days);
  try {
    const result = { ...view(user), min };
    if (days > 0) {
      const editable = editableIds(real.tasks, today());
      for (const t of result.tasks) t.editable = editable.has(t.id);
    }
    return result;
  } finally {
    db[user] = real;
    setShift(0);
  }
}

// The step that undo or redo takes. A step has the list, the plan of a day, or both.
// Today passes over pure plan changes; a future day sees only the changes made on it.
function findStep(stack, day) {
  for (let i = stack.length - 1; i >= 0; i--) {
    const step = stack[i];
    if (step.tasks === undefined && step.day !== day) continue;
    return !day || step.day === day ? i : -1;
  }
  return -1;
}

// A future day's view can undo and redo only the changes made while viewing that same day
function otherDay(user, offset) {
  const view = simulate(user, offset);
  const h = historyOf(user);
  const day = dayAt(offset);
  return { ...view, ...prefs(db[user]), canUndo: findStep(h.undo, day) >= 0, canRedo: findStep(h.redo, day) >= 0 };
}

module.exports = { firstDay, editableIds, calendarInfo, pastTasks, findStep, otherDay };
