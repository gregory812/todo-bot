// Rules of the task list: levels, repetition, pauses and editing. No storage and no Telegram here;
// the current day is passed in as 'YYYY-MM-DD'.
const crypto = require('crypto');

// daily clean-up of the list: returns the tasks that are still alive on the given day
function prune(tasks, day) {
  // Finished one-off tasks live until the end of the day, but a subtask is never left without its
  // parent: a finished task stays while any of its subtasks does. So the list is read from the end.
  const kept = [];
  for (const t of [...tasks].reverse()) {
    t.level ||= 0;
    const finished = !t.daily && t.done_on && t.done_on < day;
    if (!finished || kept.at(-1)?.level > t.level) kept.push(t);
  }
  kept.reverse();
  for (const t of kept) {
    t.id ||= crypto.randomUUID();
    if (t.weekday != null) { t.weekdays = [t.weekday]; delete t.weekday; } // migrate data from the previous version
    // a monthly task saved earlier: its missed days are counted from the last completion or from now
    if (t.monthdays) t.since ||= t.done_on || day;
  }
  return kept;
}

// number of rows a task occupies together with its subtasks
const size = (tasks, i) => {
  let n = 1;
  while (i + n < tasks.length && tasks[i + n].level > tasks[i].level) n++;
  return n;
};
// daily means repeating; every = every N days, weekdays = on these weekdays (0 = Sunday),
// monthdays = on these days of the month (negative ones are counted from the end, -1 = the last day)
// a repeating task stays checked only on the day it was completed
const isDone = (t, day) => (t.daily ? t.done_on >= day : !!t.done_on);

// days of a month without repeats; positive ones first, then those counted from the end
const cleanMonthdays = (days) => [...new Set(Array.isArray(days) ? days : [])]
  .filter((n) => Number.isInteger(n) && n && Math.abs(n) <= 31)
  .sort((a, b) => (a < 0) - (b < 0) || Math.abs(a) - Math.abs(b));
// a day that a short month does not have moves to its last (or, from the end, first) day
function onMonthday(days, day) {
  const date = new Date(day);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  return days.some((n) => Math.min(Math.max(n > 0 ? n : last + 1 + n, 1), last) === date.getUTCDate());
}

// the latest of the chosen days of the month that is not after the given day
function lastTurn(days, day) {
  for (let n = 0; n <= 31; n++) {
    const d = new Date(Date.parse(day) - n * 86400000).toISOString().slice(0, 10);
    if (onMonthday(days, d)) return d;
  }
  return undefined;
}

// paused: postponed by hand or scheduled for the future (the task itself or its parent)
const planned = (t, day) => {
  if (t.date) return t.date > day && !t.done_on; // done ahead of time is finished, not waiting
  if (!t.daily || isDone(t, day) || t.resumed === day) return false;
  if (t.weekdays) return !t.weekdays.includes(new Date(day).getUTCDay());
  // a monthly task (a bill, for example) stays in the list from its day until it is done;
  // "since" is the day the repeat was set: earlier days are not counted as missed
  if (t.monthdays) {
    const turn = lastTurn(t.monthdays, day);
    return turn !== day && !(turn >= t.since && !(t.done_on >= turn));
  }
  // interval: wait until enough days have passed since completion
  return !!t.done_on && (Date.parse(day) - Date.parse(t.done_on)) / 86400000 < (t.every || 1);
};
const pausedIds = (tasks, day) => {
  const paused = new Set();
  let waiting = Infinity; // level of the future-dated task whose group we are inside
  for (const t of tasks) {
    if (t.level <= waiting) waiting = Infinity;
    if (planned(t, day) && waiting === Infinity) waiting = t.level;
    if (t.deferred || waiting !== Infinity) paused.add(t.id);
  }
  return paused;
};

// The wait of a repeating task for its next turn: the day it has started on and the day when
// the task is back. Nothing for a task that can be done now or is paused by hand.
function cooldown(t, day) {
  if (!t.daily || t.deferred || (!isDone(t, day) && !planned(t, day))) return undefined;
  const shift = (n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
  const turn = (d, done_on) => !planned({ ...t, done_on, resumed: undefined }, d);
  const find = (step, done_on) => {
    for (let n = 1; n <= 62; n++) if (turn(shift(n * step), done_on)) return shift(n * step);
    return undefined;
  };
  const to = find(1, t.done_on);
  // done today: the wait has just begun; otherwise since the previous turn or the completion
  let from = isDone(t, day) ? day : t.done_on;
  if (!isDone(t, day) && (t.weekdays || t.monthdays)) {
    const previous = t.monthdays ? lastTurn(t.monthdays, shift(-1)) : find(-1, null);
    if (!from || previous > from) from = previous;
  }
  return from && to ? { from, to } : undefined;
}

// applies one action to the list in place; day = today, planDate = the future day being viewed
// Words for a date in a chat command, in the three languages of the bot
const DAY_WORDS = { сегодня: 0, сьогодні: 0, today: 0, завтра: 1, tomorrow: 1, послезавтра: 2, післязавтра: 2 };
// starting from Sunday; a weekday is taken only after "в", "во", "у" or "on"
const WEEKDAY_WORDS = [['воскресенье', 'неділю', 'sunday'], ['понедельник', 'понеділок', 'monday'], ['вторник', 'вівторок', 'tuesday'],
  ['среду', 'середу', 'wednesday'], ['четверг', 'четвер', 'thursday'], ['пятницу', "п'ятницю", 'friday'], ['субботу', 'суботу', 'saturday']];
const shiftDay = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

// a date at the end of the text: "tomorrow", "on friday", "25.01" or "25.01.2027"
function takeDate(text, today) {
  const words = text.split(' ');
  const last = words.at(-1).toLowerCase().replace(/[’ʼ]/g, "'");
  const cut = (n, date) => (words.length > n ? { name: words.slice(0, -n).join(' '), date } : undefined);
  if (Object.hasOwn(DAY_WORDS, last)) return cut(1, shiftDay(today, DAY_WORDS[last]));
  const weekday = WEEKDAY_WORDS.findIndex((names) => names.includes(last));
  if (weekday >= 0 && /^(в|во|у|on)$/i.test(words.at(-2) || '')) {
    // the next such day, never today
    return cut(2, shiftDay(today, (weekday - new Date(today).getUTCDay() + 6) % 7 + 1));
  }
  const m = last.match(/^(\d{1,2})\.(\d{2})(?:\.(\d{4}))?$/);
  if (!m) return undefined;
  const [, d, month, year] = m;
  const make = (y) => {
    const date = `${y}-${month}-${d.padStart(2, '0')}`;
    const time = Date.parse(date); // a day that does not exist stays a part of the name
    return !Number.isNaN(time) && new Date(time).toISOString().startsWith(date) ? date : undefined;
  };
  const thisYear = Number(today.slice(0, 4));
  let date = make(year || thisYear);
  // without a year: the closest such day ahead
  if (!year && !(date >= today)) date = make(thisYear + 1);
  return date && date >= today ? cut(1, date) : undefined;
}

// "Buy bread tomorrow 18:00" -> name, date and time. Both are optional and come last,
// in any order. Dates are read only when the current day is given.
function parseTask(text, today) {
  let name = String(text || '').replace(/\s+/g, ' ').trim();
  let time, date;
  for (;;) {
    const m = !time && name.match(/^(.+) ([01]?\d|2[0-3]):([0-5]\d)$/);
    if (m) {
      name = m[1];
      time = `${m[2].padStart(2, '0')}:${m[3]}`;
      continue;
    }
    const found = today && !date && takeDate(name, today);
    if (!found) break;
    ({ name, date } = found);
  }
  return { name, ...(time && { time }), ...(date && date !== today && { date }) };
}

// Done marks by the hour of the day and the repeating tasks done most often since "since".
// "days" is [[date, tasks of that day]]. A mark set later for a past day has no real time (DAY_END).
function markStats(days, since) {
  const hours = Array(24).fill(0);
  const habits = new Map(); // id -> { name, count }
  for (const [date, tasks] of days) {
    for (const t of tasks) {
      if (t.done_on !== date) continue;
      if (t.done_at && t.done_at !== DAY_END) hours[+t.done_at.slice(0, 2)]++;
      if (!t.daily || date < since) continue;
      const habit = habits.get(t.id) || { count: 0 };
      habits.set(t.id, { name: t.name, count: habit.count + 1 }); // the latest name
    }
  }
  return { hours, habits: [...habits.values()].sort((a, b) => b.count - a.count).slice(0, 5) };
}

// looks of the task checkbox, drawn in public/index.html
const CHECK_STYLES = ['classic', 'square', 'blue', 'purple', 'gold', 'outline', 'cross', 'star', 'heart', 'dot', 'diamond', 'fire', 'red', 'pink', 'teal', 'indigo', 'graphite', 'sunset', 'ocean', 'rainbow', 'leaf', 'drop', 'dashed', 'double', 'minus', 'plus', 'exclaim', 'sparkle', 'flower', 'clover', 'note', 'sun', 'snow', 'lightning', 'rocket', 'party'];

// own notes and advice: at most TIP_LIMIT non-empty strings of up to 300 characters
const cleanTips = (tips) => tips.filter((x) => typeof x === 'string' && x.trim()).slice(0, TIP_LIMIT).map((x) => x.trim().slice(0, 300));

const { LANGS, TIP_LIMIT, NAME_LIMIT, TASK_LIMIT } = require('./public/i18n');

// Advice in the chat: every "every" days, and every "idle" days while the app and the bot are
// not used (0 = off; hours are parts of a day). Only in the daytime, and none after a month away.
// "sentAt" and "seenAt" are moments in milliseconds, "hour" is the user's local hour.
function tipDue({ every, idle, sentAt, seenAt }, now, hour) {
  if (hour < 9 || hour >= 23 || !sentAt) return false;
  const waited = (now - sentAt) / 86400000;
  const away = (now - (seenAt || now)) / 86400000;
  if (away > 30) return false;
  return (every > 0 && waited >= every) || (idle > 0 && away >= idle && waited >= idle);
}

// A random advice out of those not sent yet; when all have been, a new round starts.
// "sent" holds short fingerprints, so reordering the list does not matter.
function pickTip(tips, sent = [], random = Math.random) {
  if (!tips.length) return null;
  const mark = (x) => crypto.createHash('sha1').update(x).digest('base64url').slice(0, 8);
  const marks = tips.map(mark);
  let seen = sent.filter((x) => marks.includes(x));
  let left = tips.filter((x, i) => !seen.includes(marks[i]));
  if (!left.length) {
    const last = seen.at(-1); // not the same one twice in a row
    left = tips.filter((x) => tips.length === 1 || mark(x) !== last);
    seen = [];
  }
  const tip = left[Math.floor(random() * left.length)];
  return { tip, sent: [...seen, mark(tip)] };
}

const MOODS = ['energetic', 'calm', 'focus', 'happy', 'motivational', 'workout', 'relaxing', 'sleep', 'morning', 'epic'];
// Valid settings of a request or of a backup file, under the names they are stored with;
// a missing or wrong value is left out, so the current one stays.
function cleanSettings(data) {
  const out = {};
  if ([0, 7, 30, 90, 365].includes(data.keep)) out.keep = data.keep;
  if ([0, 1, 3, 7, 30].includes(data.backup)) out.backupEvery = data.backup;
  // 0.125, 0.25 and 0.5 of a day are 3, 6 and 12 hours
  if ([0, 0.125, 0.25, 0.5, 1, 3, 7, 30].includes(data.tipEvery)) out.tipEvery = data.tipEvery;
  if ([0, 0.125, 0.25, 0.5, 1, 3, 7, 14].includes(data.tipIdle)) out.tipIdle = data.tipIdle;
  if (LANGS.includes(data.lang)) out.lang = data.lang;
  if (CHECK_STYLES.includes(data.checkStyle)) out.checkStyle = data.checkStyle;
  if (['square', 'corner', 'round'].includes(data.treeStyle)) out.treeStyle = data.treeStyle;
  if (Number.isInteger(data.zoneTint) && data.zoneTint >= 0 && data.zoneTint <= 30) out.zoneTint = data.zoneTint;
  // the time of the morning summary, '' = off
  if (data.digest === '' || /^(0[6-9]|1[0-2]):(00|30)$/.test(data.digest)) out.digest = data.digest;
  for (const flag of ['notify', 'fold', 'pausedButton', 'grip', 'mascot', 'tapPlaces', 'plus', 'chain', 'tipSound', 'backdrop', 'zones']) if (typeof data[flag] === 'boolean') out[flag] = data[flag];
  if (['off', 'light', 'medium', 'heavy'].includes(data.vibration)) out.vibration = data.vibration;
  if (['fold', 'edit'].includes(data.tapMode)) out.tapMode = data.tapMode;
  if (['edit', 'none'].includes(data.leafTap)) out.leafTap = data.leafTap;
  if (['hue', 'huedim', 'huefade', 'light', 'flat'].includes(data.slotColor)) out.slotColor = data.slotColor;
  if (['full', 'app'].includes(data.chatList)) out.chatList = data.chatList;
  // the collapsed tasks of today, for the list in the chat
  if (Array.isArray(data.folded)) out.folded = data.folded.filter((x) => typeof x === 'string' && x.length <= 64).slice(0, 500);
  // music search: which styles are added to the query, and what the AI is asked
  if (data.music) {
    const { styles, custom, western, useName, instrumental, mood, tab, aiPrompt, aiLength, aiCustom } = data.music;
    out.music = {
      tab: tab === 'ai' ? 'ai' : 'music',
      western: western === true,
      useName: useName !== false,
      instrumental: instrumental === true,
      mood: MOODS.includes(mood) ? mood : '',
      styles: Array.isArray(styles) ? styles.filter((x) => typeof x === 'string' && x.length <= 30).slice(0, 40) : [],
      custom: String(custom || '').trim().slice(0, 60),
      aiLength: ['short', 'medium', 'full'].includes(aiLength) ? aiLength : 'short',
      aiPrompt: ['aiAdvice', 'aiSteps', 'aiIdeas'].includes(aiPrompt) ? aiPrompt : 'aiAdvice',
      aiCustom: String(aiCustom || '').trim().slice(0, 200),
    };
  }
  return out;
}

// how many levels of subtasks a task with its subtasks has
const depth = (block) => Math.max(...block.map((t) => t.level)) - block[0].level;

// Rearranging on a future day does not touch today's list. Each move is kept as "where the
// task has to be": its parents and its neighbours, the closest first. So it still fits
// after the list has changed in the meantime.
function moveOf(tasks, id) {
  const i = tasks.findIndex((t) => t.id === id);
  const { level } = tasks[i];
  const move = { id, parents: [], after: [], before: [] };
  for (let j = i - 1, lower = level; j >= 0; j--) {
    if (tasks[j].level < lower) { move.parents.push(tasks[j].id); lower = tasks[j].level; }
    else if (tasks[j].level === level && lower === level) move.after.push(tasks[j].id);
  }
  for (let j = i + size(tasks, i); j < tasks.length && tasks[j].level >= level; j++) {
    if (tasks[j].level === level) move.before.push(tasks[j].id);
  }
  return move;
}
// A task that is gone is skipped. A missing parent is replaced by the next one up, and a
// missing neighbour by the next one along.
function applyMoves(tasks, moves) {
  for (const move of moves) {
    const i = tasks.findIndex((t) => t.id === move.id);
    if (i < 0) continue;
    const block = tasks.splice(i, size(tasks, i));
    const find = (id) => tasks.findIndex((t) => t.id === id);
    const deepest = 3 - depth(block);
    const p = move.parents.map(find).find((k) => k >= 0 && tasks[k].level < deepest) ?? -1;
    const level = p < 0 ? 0 : Math.min(tasks[p].level + 1, 3);
    const end = p < 0 ? tasks.length : p + size(tasks, p);
    const sibling = (ids) => ids.map(find).find((k) => k > p && k < end && tasks[k].level === level);
    const next = sibling(move.before);
    const prev = sibling(move.after);
    const j = next ?? (prev !== undefined ? prev + size(tasks, prev) : move.after.length ? end : p + 1);
    const delta = level - block[0].level;
    for (const t of block) t.level = Math.max(0, Math.min(t.level + delta, 3));
    tasks.splice(j, 0, ...block);
  }
  return tasks;
}
// plans of a backup file: { day: [move, ...] }
function cleanPlans(plans) {
  const ids = (x) => (Array.isArray(x) ? x.filter((id) => typeof id === 'string').slice(0, 500) : []);
  return Object.fromEntries(Object.entries(plans || {})
    .filter(([day, moves]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && Array.isArray(moves))
    .map(([day, moves]) => [day, moves.filter((m) => typeof m?.id === 'string').slice(0, 200)
      .map((m) => ({ id: m.id, parents: ids(m.parents), after: ids(m.after), before: ids(m.before) }))]));
}

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/;

// names and levels of a template: at most 50, the first one on the top, no gaps in the tree
function cleanItems(items) {
  const clean = [];
  for (const item of Array.isArray(items) ? items.slice(0, 50) : []) {
    const name = String(item?.name || '').replace(/[\r\n]+/g, ' ').trim().slice(0, NAME_LIMIT);
    if (!name) continue;
    const deepest = clean.length ? Math.min(clean[clean.length - 1].level + 1, 3) : 0;
    clean.push({ name, level: Math.min(Math.max(Math.trunc(item.level) || 0, 0), deepest) });
  }
  return clean;
}

function applyChange(tasks, { action, id, name, daily, sub, beforeId, parentId, level: wanted, atStart, newId, every, weekdays, monthdays, date, time, note, early, keep, items }, day, planDate, now) {
  const clean = String(name || '').replace(/[\r\n]+/g, ' ').trim().slice(0, NAME_LIMIT);
  const i = tasks.findIndex((t) => t.id === id);
  const task = tasks[i];

  // the tasks of a template go to the end of the list
  if (action === 'template') {
    const added = cleanItems(items);
    if (tasks.length + added.length > TASK_LIMIT) return 'full';
    // the chosen place is counted as for a new task; without one it is the end of the list
    const level = task ? Math.min(task.level + (sub ? 1 : 0), 3) : 0;
    const at = !task ? (atStart ? 0 : tasks.length) : sub && atStart ? i + 1 : i + size(tasks, i);
    // inside a postponed task the template is postponed too
    const deferred = tasks.slice(0, at).reverse().find((t) => t.level < level)?.deferred;
    tasks.splice(at, 0, ...added.map((item) => ({ id: crypto.randomUUID(), ...item, level: Math.min(level + item.level, 3), daily: false,
      done_on: null, ...(planDate && { date: planDate }), ...(deferred && { deferred: true }) })));
    return;
  }

  if (action === 'add' && clean) {
    if (tasks.length >= TASK_LIMIT) return 'full';
    // the app shows a new task before the answer, so it names it itself
    const free = UUID.test(newId || '') && !tasks.some((t) => t.id === newId);
    const item = { id: free ? newId : crypto.randomUUID(), name: clean, daily: !!daily, done_on: null, level: 0 };
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) item.time = time;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date || '') && date > day) Object.assign(item, { daily: false, date });
    if (typeof note === 'string' && note.trim()) item.note = note.trim().slice(0, 2000);
    if (planDate) Object.assign(item, { daily: false, date: planDate }); // added while viewing a future day
    if (!task) {
      if (atStart) tasks.unshift(item);
      else tasks.push(item);
    } else if (sub) {
      item.level = Math.min(task.level + 1, 3);
      tasks.splice(atStart ? i + 1 : i + size(tasks, i), 0, item);
    } else {
      // task of the same level: after the selected one and all its subtasks
      item.level = task.level;
      tasks.splice(i + size(tasks, i), 0, item);
    }
    // inside a postponed task the new one is postponed too, however it was added
    for (let j = tasks.indexOf(item) - 1; j >= 0; j--) {
      if (tasks[j].level >= item.level) continue;
      if (tasks[j].deferred) item.deferred = true;
      break;
    }
  }
  if (action === 'duplicate' && task) {
    // unsaved edits from the dialog go to both; the copy takes the subtasks along and starts unfinished
    if (clean) task.name = clean;
    if (typeof note === 'string') task.note = note.trim().slice(0, 2000);
    const end = i + size(tasks, i);
    if (tasks.length + end - i > TASK_LIMIT) return 'full'; // the edits above are kept
    tasks.splice(end, 0, ...tasks.slice(i, end).map((t) => ({ ...t, id: crypto.randomUUID(), done_on: null, done_at: undefined, was: undefined, gone: undefined })));
    return;
  }
  if (task) {
    if (action === 'toggle') {
      const done = !isDone(task, day);
      task.done_on = done ? day : null;
      task.done_at = done ? now : undefined; // the time of day of the check mark
    }
    if (action === 'rename' && clean) {
      task.name = clean;
      if (typeof note === 'string') task.note = note.trim().slice(0, 2000) || undefined;
    }
    if (action === 'early') task.early = EARLY.includes(early) ? early : undefined;
    if (action === 'delete') {
      const count = size(tasks, i);
      if (keep === true) { // the task alone: its subtasks take one level up
        for (const t of tasks.slice(i + 1, i + count)) t.level--;
        tasks.splice(i, 1);
      } else tasks.splice(i, count);
    }
    if (action === 'defer') { // postpone or resume together with subtasks
      const deferred = !pausedIds(tasks, day).has(task.id);
      for (const t of tasks.slice(i, i + size(tasks, i))) {
        t.deferred = deferred;
        // "play" cancels waiting for the date of the tapped task only: subtasks may be planned ahead
        if (!deferred && t === task && t.date > day) delete t.date;
        if (!deferred) t.resumed = day; // and wakes a weekday task for today
        else delete t.resumed;
      }
    }
    if (action === 'place') {
      const block = tasks.splice(i, size(tasks, i));
      const deepest = 3 - depth(block); // the subtasks keep their levels
      const p = tasks.findIndex((t) => t.id === parentId);
      let j, level;
      if (p >= 0) { // dropped onto a task: becomes its last subtask
        j = p + size(tasks, p);
        level = Math.min(tasks[p].level + 1, 3);
      } else { // dropped between rows: takes the level of the row below
        j = tasks.findIndex((t) => t.id === beforeId);
        if (j < 0) j = tasks.length;
        const min = tasks[j]?.level || 0;
        const max = j ? Math.min(tasks[j - 1].level + 1, 3) : 0;
        level = Math.max(min, Math.min(Number(wanted) || 0, max));
      }
      if (level > deepest) { // too deep: higher up, after the rows that are deeper still
        level = Math.max(deepest, 0);
        while (tasks[j]?.level > level) j++;
      }
      const delta = level - task.level;
      for (const t of block) t.level = Math.min(t.level + delta, 3);
      tasks.splice(j, 0, ...block);
    }
    if (action === 'schedule') { // date and/or time
      const valid = (x, re) => (re.test(x || '') ? x : undefined);
      task.date = valid(date, /^\d{4}-\d{2}-\d{2}$/);
      task.time = valid(time, /^\d{2}:\d{2}/)?.slice(0, 5);
      if (task.date) { // a date replaces repetition
        const done = isDone(task, day);
        delete task.every;
        delete task.weekdays;
        delete task.monthdays;
        delete task.since;
        task.daily = false;
        task.done_on = done ? day : null;
      }
    }
    if (action === 'repeat') {
      if (every === undefined && weekdays === undefined && monthdays === undefined) delete task.time; // the "turn off" button
      const done = isDone(task, day);
      const last = task.daily ? task.done_on : null;
      delete task.every;
      delete task.weekdays;
      delete task.monthdays;
      delete task.since;
      delete task.date;
      if (Number.isInteger(every) && every >= 1 && every <= 7) task.every = every;
      else if (Array.isArray(weekdays)) {
        const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => weekdays.includes(d)); // starting from Monday
        if (days.length) task.weekdays = days;
      } else if (cleanMonthdays(monthdays).length) {
        task.monthdays = cleanMonthdays(monthdays);
        task.since = day;
      }
      task.daily = task.every !== undefined || task.weekdays !== undefined || task.monthdays !== undefined;
      task.done_on = done ? day : task.daily ? last : null;
    }
  }
}

// Tasks to remind about: active today, not done, and their time came less than "late" minutes ago.
// minutes = current time of day; the limit keeps old reminders from arriving after a downtime.
function due(tasks, day, minutes, late = 10) {
  const paused = pausedIds(tasks, day);
  return tasks.filter((t) => {
    if (!t.time || isDone(t, day) || paused.has(t.id)) return false;
    const [h, m] = t.time.split(':').map(Number);
    const passed = minutes - (h * 60 + m);
    return passed >= 0 && passed < late;
  });
}

// minutes before the time of a task when an extra reminder can be asked for
const EARLY = [10, 60, 1440];

// Extra reminders that have come: [{ task, day }], where day is the day of the task itself.
// It can be tomorrow, so the task has to be active and not done on that day.
function dueEarly(tasks, day, minutes, late = 10) {
  return [0, 1].flatMap((ahead) => {
    const target = shiftDay(day, ahead);
    const paused = pausedIds(tasks, target);
    return tasks.filter((t) => {
      if (!t.time || !t.early || isDone(t, target) || paused.has(t.id)) return false;
      // a missed monthly task stays in the list, but it is announced only before its own day
      if (t.monthdays && !onMonthday(t.monthdays, target)) return false;
      const [h, m] = t.time.split(':').map(Number);
      const passed = t.early - (ahead * 1440 + h * 60 + m - minutes);
      return passed >= 0 && passed < late;
    }).map((task) => ({ task, day: target }));
  });
}

// the time given to a check mark that is set on a day already over
const DAY_END = '23:59';

// Checks or unchecks a task on a past day, in place. "states" are [{ day, tasks }] from that day
// on, the last one being today's list: a change of the past has to reach the days after it.
// A removed mark is kept in "was", so that setting it again brings back its own time.
// "earlier" is the task as it was before that day: its previous completion.
function togglePast(states, id, earlier) {
  const [{ day, tasks }, ...later] = states;
  const task = tasks.find((t) => t.id === id);
  if (!task) return false;
  // a parent finished earlier stays in the list with its subtasks: it is checked here too
  const had = task.done_on;
  const done = !isDone(task, day);
  if (done) {
    // a repeating task counts as done only if the removed mark was of this very day
    const was = task.daily && task.was?.on !== day ? undefined : task.was;
    task.done_on = was?.on ?? day;
    task.done_at = was ? was.at : DAY_END;
    delete task.was;
    // deleted since then: unchecking must not bring it back
    if (later.length && !later.at(-1).tasks.some((t) => t.id === id)) task.gone = true;
  }
  // a repeating task goes back to its previous completion
  const last = task.daily && earlier?.done_on < day ? earlier : undefined;
  const mark = done ? { done_on: task.done_on, done_at: task.done_at } : { done_on: last?.done_on ?? null, done_at: last?.done_at };
  if (!done) {
    if (task.done_at) task.was = { on: had, at: task.done_at };
    Object.assign(task, mark);
  }
  for (const state of later) {
    const same = state.tasks.find((t) => t.id === id);
    // a completion of a later day is not touched
    if (same) {
      if (done ? !(same.done_on >= day) : same.done_on === had) Object.assign(same, mark);
    } else if (!done && !task.daily && !task.gone) restore(state.tasks, tasks, id);
  }
  if (!done) delete task.gone;
  // finished one-off tasks leave the days that follow
  for (const state of later) state.tasks = prune(state.tasks, state.day);
  return true;
}

// Puts a finished one-off task back into a later list, together with the finished parents
// that left the list with it.
function restore(list, source, id) {
  let i = source.findIndex((t) => t.id === id);
  const chain = [id];
  for (let level = source[i].level; level && i > 0; i--) {
    const up = source[i - 1];
    if (up.level < level) { chain.unshift(up.id); level = up.level; }
  }
  for (const next of chain) if (!list.some((t) => t.id === next)) putBack(list, source, next);
}
// to its old place, with its subtasks that are in the list
function putBack(list, source, id) {
  const i = source.findIndex((t) => t.id === id);
  const block = [{ ...source[i] }];
  for (const old of source.slice(i + 1, i + size(source, i))) {
    const j = list.findIndex((t) => t.id === old.id);
    if (j >= 0) block.push({ ...list.splice(j, 1)[0], level: old.level });
  }
  delete block[0].was;
  list.push(...block);
  applyMoves(list, [moveOf(source, id)]);
}

// a task with its subtasks, taken from a past day, ready to be appended to today's list
function copyBlock(source, id) {
  const i = source.findIndex((t) => t.id === id);
  if (i < 0) return [];
  return source.slice(i, i + size(source, i)).map(({ date, deferred, resumed, since, done_at, was, gone, ...t }) =>
    ({ ...t, id: crypto.randomUUID(), level: t.level - source[i].level, done_on: null }));
}

module.exports = { cleanItems, markStats, togglePast, moveOf, applyMoves, cleanPlans, cleanSettings, copyBlock, CHECK_STYLES, cleanTips, tipDue, pickTip, parseTask, due, dueEarly, EARLY, prune, size, isDone, planned, pausedIds, applyChange, cooldown, cleanMonthdays };
