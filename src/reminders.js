// Reminders about tasks with a time
const { due, dueEarly, isDone } = require('../tasks');
const { storage, db, save, useZone, today, localTime, tr, dayAt } = require('./users');
const { list } = require('./list');
const { apply } = require('./actions');
const { tg, enqueue } = require('./telegram');

// Reminders: a chat message when the time of a task comes (the user's local time)
const HOUR = 3600000;

// Snoozed reminders: { id, at } waits for a moment, { id, day, time } for the local time of a day
function takeSnoozed(u, tasks, day, time) {
  const ready = [];
  const waiting = (u.snoozed || []).filter((s) => {
    if (s.at ? Date.now() < s.at : day < s.day || (day === s.day && time < s.time)) return true;
    const task = tasks.find((t) => t.id === s.id);
    // the schedule of a repeating task does not matter here: the reminder was asked for
    if (task && !task.deferred && !isDone(task, day) && (s.at || day === s.day)) ready.push(task);
    return false;
  });
  const changed = waiting.length !== (u.snoozed || []).length;
  u.snoozed = waiting.length ? waiting : undefined;
  return { ready, changed };
}

function takeReminders(user) {
  useZone(user);
  const u = db[user];
  if (u.notify === false) return [];
  const time = localTime();
  const [h, m] = time.split(':').map(Number);
  const day = today();
  // the key of an extra reminder ends with the day of its task and lives until that day is over,
  // so it is not repeated after midnight
  const sent = u.reminded?.day === day ? u.reminded.keys
    : (u.reminded?.keys || []).filter((k) => k.endsWith(`@${day}`));
  const key = (t) => `${t.id}@${t.time}`; // a changed time reminds again
  const current = list(user);
  const { ready, changed } = takeSnoozed(u, current, day, time);
  // a snoozed reminder that has come replaces the regular one
  const skip = new Set([...sent, ...ready.map(key)]);
  const tasks = [...ready, ...due(current, day, h * 60 + m).filter((t) => !skip.has(key(t)))];
  const early = dueEarly(current, day, h * 60 + m)
    .map((x) => ({ ...x, key: `${x.task.id}@${x.task.time}-${x.task.early}@${x.day}` }))
    .filter((x) => !sent.includes(x.key));
  if (tasks.length || early.length || changed) {
    // marked before sending: a failed message is not repeated on every check
    u.reminded = { day, keys: [...sent, ...tasks.map(key), ...early.map((x) => x.key)] };
    save(user);
  }
  return [...tasks.map((task) => ({ task })), ...early.map((x) => ({ task: x.task, ahead: x.day }))];
}

// The buttons under a reminder: "rem:<action>:<day of the reminder>:<task id>"
function reminderMessage(user, { task, ahead }) {
  const t = tr(user);
  const button = (action, label) => ({ text: t(label), callback_data: `rem:${action}:${today()}:${task.id}` });
  const rows = [[button('done', 'remDone'), button('hour', 'remHour'), button('day', 'remDay')]];
  // an extra reminder says how long is left; it can only complete a task of today
  const left = ahead ? `${t(`early${task.early}`)}: ` : '';
  if (ahead) rows[0] = ahead === today() ? rows[0].slice(0, 1) : [];
  // Telegram takes at most 64 bytes of button data; only an id from an edited backup can be that long
  const fits = rows[0].length && Buffer.byteLength(rows[0][0].callback_data) <= 64;
  return {
    chat_id: user,
    text: `⏰ ${left}${task.time ? `${task.time} — ` : ''}${task.name}`,
    ...(fits && { reply_markup: { inline_keyboard: rows } }),
  };
}

// a pressed button; returns the line that tells the user what has been done
function pressReminder(user, data) {
  const [, action, sentOn, id] = data.split(':');
  useZone(user);
  const t = tr(user);
  const u = db[user];
  const day = today();
  const task = list(user).find((x) => x.id === id);
  if (!task) return t('remGone');
  // yesterday's reminder of a repeating task must not change today's turn
  if (task.daily && sentOn !== day) return t('remOld');
  if (isDone(task, day)) return t('remAlready');
  const snooze = (when) => {
    u.snoozed = [...(u.snoozed || []).filter((s) => s.id !== id), { id, ...when }].slice(-50);
    save(user);
  };
  if (action === 'done') {
    apply(user, { action: 'toggle', id }); // the same path as in the Mini App, so it can be undone there
    return t('remDoneOk');
  }
  if (action === 'hour') {
    snooze({ at: Date.now() + HOUR });
    return t('remHourOk');
  }
  const next = dayAt(1);
  // a date would end the repetition, so a repeating task is only reminded once more
  if (task.daily) snooze({ day: next, time: task.time || '09:00' });
  else apply(user, { action: 'schedule', id, date: next, time: task.time });
  return t(task.daily ? 'remDayRepeat' : 'remDayMoved');
}

function remind() {
  for (const user of storage.userIds()) {
    try {
      for (const reminder of takeReminders(user)) {
        const message = reminderMessage(user, reminder);
        enqueue(user, () => tg('sendMessage', message));
      }
    } catch (e) { console.error('Reminder failed: ' + e.message); }
  }
}

module.exports = { remind, pressReminder };
