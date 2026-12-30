// An action from the Mini App or the chat
const { applyChange, cleanTips, cleanSettings, copyBlock, moveOf } = require('../tasks');
const { TIP_COUNT, TASK_LIMIT } = require('../public/i18n');
const { storage, db, save, useZone, today, localTime, prefs, dayAt, atomic } = require('./users');
const { list, movesUntil, futureTasks, change, remember, view, historyOf } = require('./list');
const { firstDay, editableIds, pastTasks, checkPast, restoreLog, findStep, otherDay } = require('./days');

// everything one action writes (the list, the history days, the undo steps) is saved together
const apply = (user, data) => atomic(user, () => act(user, data));

function act(user, data) {
  useZone(user, data.tz);
  const offset = Math.min(Math.max(Math.trunc(data.offset) || 0, -36500), 365);
  if (data.action === 'settings') {
    list(user);
    const chosen = cleanSettings(data);
    // a newly chosen time of the summary that has passed today starts from tomorrow
    if (chosen.digest && chosen.digest !== db[user].digest && chosen.digest <= localTime()) db[user].digestDay = today();
    Object.assign(db[user], chosen);
    // the "+" of a task and the places on tap are never both off: switching one off brings back the other
    if (db[user].plus === false && db[user].tapPlaces === false) db[user][chosen.plus === false ? 'tapPlaces' : 'plus'] = true;
    // a newly chosen frequency is counted from this moment
    if (chosen.tipEvery !== undefined || chosen.tipIdle !== undefined) db[user].tipSentAt = Date.now();
    // own notes and advice; until the first change the built-in ones are shown
    if (Array.isArray(data.tips)) {
      db[user].tips = cleanTips(data.tips);
      db[user].tipsSeen = TIP_COUNT;
    }
    if (data.toured === true) db[user].toured = true; // the tour has been offered
    remember(user);
    if (offset) return otherDay(user, Math.max(offset, firstDay(user)));
  }
  // a task of a past day can be copied to the end of today's list
  if (data.action === 'copy' && offset < 0) {
    const tasks = list(user);
    const block = copyBlock(pastTasks(db[user], offset), data.id);
    if (tasks.length + block.length > TASK_LIMIT) return { ...otherDay(user, offset), full: true };
    if (block.length) {
      const h = historyOf(user);
      h.undo.push({ tasks: JSON.stringify(tasks) });
      if (h.undo.length > 50) h.undo.shift();
      h.redo = [];
      tasks.push(...block);
      save(user);
      storage.saveHistory(user, h);
      view(user); // updates today's snapshot
    }
    return otherDay(user, offset);
  }
  // check marks of a past day can be set and removed
  if (data.action === 'toggle' && offset < 0) {
    list(user);
    const step = offset >= firstDay(user) && checkPast(user, offset, data.id);
    if (step) {
      const h = historyOf(user);
      h.undo.push(step);
      if (h.undo.length > 50) h.undo.shift();
      h.redo = [];
      storage.saveHistory(user, h);
      view(user); // updates today's snapshot
    }
    return otherDay(user, offset);
  }
  // otherwise other days are read-only, except for planning a future one
  const planning = offset > 0 && ['add', 'rename', 'schedule', 'early', 'duplicate', 'delete', 'place', 'undo', 'redo'].includes(data.action);
  if (offset && !planning && !(offset < 0 && ['undo', 'redo'].includes(data.action))) return otherDay(user, offset);
  const h = historyOf(user);
  list(user);
  const day = offset ? dayAt(offset) : undefined; // the other day the change is made from
  if (planning) { // adding is always allowed
    // every task can be moved on a future day (this changes only the plan of that day),
    // renamed and copied; the rest is for the tasks planned for that day
    const allowed = data.action === 'undo' || data.action === 'redo' ? findStep(h[data.action], day) >= 0
      : ['add', 'place', 'rename', 'duplicate'].includes(data.action) || editableIds(db[user].tasks, day).has(data.id);
    if (!allowed) return otherDay(user, offset);
    // only the time of a planned task can be set: it stays on its day
    if (data.action === 'schedule') data = { ...data, date: day };
  }
  const before = JSON.stringify(db[user].tasks);
  let result;
  if (data.action === 'undo' || data.action === 'redo') {
    const from = h[data.action];
    const to = data.action === 'undo' ? h.redo : h.undo;
    const i = findStep(from, day);
    if (i >= 0) {
      const [step] = from.splice(i, 1);
      const back = { day: step.day };
      if (step.tasks !== undefined) {
        back.tasks = before;
        db[user].tasks = JSON.parse(step.tasks);
      }
      if (step.plan !== undefined && step.day > today()) { // a day that has come has no plan
        const plans = (db[user].plans ||= {});
        back.plan = JSON.stringify(plans[step.day] || []);
        plans[step.day] = JSON.parse(step.plan);
      }
      if (step.log) back.log = restoreLog(user, step.log);
      to.push(back);
      save(user);
      storage.saveHistory(user, h);
    }
    result = change(user, { action: 'list' });
  } else if (planning && data.action === 'place') {
    const u = db[user];
    const shown = futureTasks(u, day);
    const was = JSON.stringify(shown);
    applyChange(shown, data, day);
    if (JSON.stringify(shown) !== was) {
      const moves = u.plans?.[day] || [];
      h.undo.push({ plan: JSON.stringify(moves), day });
      if (h.undo.length > 50) h.undo.shift();
      h.redo = [];
      (u.plans ||= {})[day] = [...moves.filter((m) => m.id !== data.id), moveOf(shown, data.id)].slice(-200);
      save(user);
      storage.saveHistory(user, h);
    }
  } else {
    // a task added on a rearranged day has to appear where it was put on that day
    const shown = planning && ['add', 'duplicate'].includes(data.action) && movesUntil(db[user], day).length
      ? futureTasks(db[user], day) : null;
    // the newer move wins: moving a task today cancels what was planned for it
    if (!planning && data.action === 'place') {
      for (const moves of Object.values(db[user].plans || {})) moves.splice(0, moves.length, ...moves.filter((m) => m.id !== data.id));
    }
    const known = new Set(db[user].tasks.map((t) => t.id));
    result = change(user, data, day);
    let plan;
    const added = shown && db[user].tasks.find((t) => !known.has(t.id));
    if (added) {
      const seen = new Set(shown.map((t) => t.id));
      applyChange(shown, data, day, day);
      const copy = shown.find((t) => !seen.has(t.id));
      if (copy) {
        const u = db[user];
        const moves = u.plans?.[day] || [];
        plan = JSON.stringify(moves);
        (u.plans ||= {})[day] = [...moves, { ...moveOf(shown, copy.id), id: added.id }].slice(-200);
        save(user);
      }
    }
    if (JSON.stringify(db[user].tasks) !== before) {
      h.undo.push({ tasks: before, day, plan });
      if (h.undo.length > 50) h.undo.shift();
      h.redo = [];
      storage.saveHistory(user, h);
    }
  }
  // stay on the day being viewed: the change is already in the real list
  if (offset) return { ...otherDay(user, offset), ...(result?.full && { full: true }) };
  return { ...result, ...prefs(db[user]), min: firstDay(user), canUndo: findStep(h.undo) >= 0, canRedo: findStep(h.redo) >= 0 };
}

module.exports = { apply };
