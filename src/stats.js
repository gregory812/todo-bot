// Statistics: of a user for himself and of the whole bot for its owner
const { pausedIds, isDone, markStats } = require('../tasks');
const fs = require('fs');
const { ADMIN_ID, file } = require('./config');
const { storage, db, save, useZone, today, tr, isGuest } = require('./users');
const { calendarInfo } = require('./days');
const { tg } = require('./telegram');

// Statistics for the owner of the bot (ADMIN_ID): only numbers, nothing about the tasks.
const isAdmin = (user) => !!ADMIN_ID && user === ADMIN_ID;

// the dates of the first and the latest visit
function seen(user) {
  if (isGuest(user)) return;
  useZone(user);
  const u = db[user];
  const day = today();
  const now = Date.now();
  // the moment is saved not more often than once in five minutes
  if (u.lastSeen === day && now - u.lastSeenAt < 5 * 60000) return;
  u.lastSeen = day;
  u.lastSeenAt = now;
  save(user);
}

const alertsOn = () => { useZone(ADMIN_ID); return db[ADMIN_ID].userAlerts !== false; };

const alertButton = (on) => ({ inline_keyboard: [[{ callback_data: 'alerts',
  text: on ? '🔕 Не сообщать о новых' : '🔔 Сообщать о новых' }]] });

// everyone but the owner: his own numbers are not a part of the common statistics
const otherUsers = () => storage.userIds().filter((id) => !isAdmin(id));

async function reportNewUser(user, lang) {
  if (!ADMIN_ID || isAdmin(user) || !alertsOn()) return;
  await tg('sendMessage', { chat_id: ADMIN_ID, reply_markup: alertButton(true),
    text: `🎉 Новый пользователь (язык: ${lang}). Всего: ${otherUsers().length}` });
}

// the size of the database and the room left for it
function diskText() {
  const size = (name) => (fs.existsSync(file(name)) ? fs.statSync(file(name)).size : 0);
  const mb = (bytes) => (bytes / 1024 / 1024).toFixed(2) + ' МБ';
  const { bavail, bsize } = fs.statfsSync(file('.'));
  return `База: ${mb(size('tasks.db') + size('tasks.db-wal'))}, копия на диске: ${mb(size('backup/tasks.db'))}, свободно: ${mb(bavail * bsize)}`;
}

function statsText() {
  const users = otherUsers().map((id) => db[id] || storage.loadData(id));
  const since = (days) => new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
  const count = (field, days) => users.filter((u) => u[field] >= since(days)).length;
  const tasks = users.reduce((sum, u) => sum + u.tasks.length, 0);
  return [`📊 Пользователей (без вас): ${users.length}`,
    `Заходили сегодня: ${count('lastSeen', 1)}, за 7 дней: ${count('lastSeen', 7)}, за 30 дней: ${count('lastSeen', 30)}`,
    `Новых за 7 дней: ${count('firstSeen', 7)}`,
    `Дел в списках сейчас: ${tasks}`,
    diskText(),
    'Даты заходов записываются с момента появления этой статистики.',
    `Сообщения о новых пользователях: ${alertsOn() ? 'включены' : 'выключены'}.`].join('\n');
}

// Helper to shift a 'YYYY-MM-DD' string by UTC calendar days (DST-safe)
const addDays = (dateStr, delta) => new Date(Date.parse(dateStr) + delta * 86400000).toISOString().slice(0, 10);

// Structured statistics for the Mini App and the /stats command
function userStatsData(user, tz) {
  const { done, today: day, min } = calendarInfo(user, tz);
  const tasks = db[user].tasks;
  const doneToday = tasks.filter((x) => x.done_on === day).length;
  if (doneToday) done[day] = doneToday;
  const entries = Object.entries(done).filter(([, n]) => n > 0);
  const since = (n) => entries.filter(([date]) => date >= addDays(day, 1 - n));
  const sum = (items) => items.reduce((total, [, n]) => total + n, 0);
  const monthEntries = since(30);
  const month = sum(monthEntries);
  const week = sum(since(7));
  const total = sum(entries);
  const activeDays = monthEntries.length;
  const average = activeDays ? Math.round((month / activeDays) * 10) / 10 : 0;

  let best = null;
  const weekdays = Array(7).fill(0);
  for (const [date, count] of entries) {
    if (!best || count > best.count || (count === best.count && date > best.date)) {
      best = { date, count };
    }
    weekdays[new Date(date).getUTCDay()] += count;
  }
  const maxWeekday = Math.max(...weekdays);
  const bestWeekday = maxWeekday > 0 ? weekdays.indexOf(maxWeekday) : null;

  // Current streak: include today if doneToday > 0, otherwise count backwards from yesterday
  let streak = 0;
  let cursor = doneToday > 0 ? day : addDays(day, -1);
  while (done[cursor] > 0) {
    streak++;
    cursor = addDays(cursor, -1);
  }

  // Best streak in the kept history
  const sortedDays = entries.map(([date]) => date).sort();
  let bestStreak = 0;
  let run = 0;
  let prev = null;
  for (const date of sortedDays) {
    if (prev && addDays(prev, 1) === date) run++;
    else run = 1;
    if (run > bestStreak) bestStreak = run;
    prev = date;
  }

  const paused = pausedIds(tasks, day);
  const past = Object.entries(db[user].log || {}).filter(([date]) => date < day).sort(([a], [b]) => a.localeCompare(b));
  return {
    today: day,
    min,
    done,
    doneToday,
    week,
    month,
    activeDays,
    average,
    total,
    best,
    weekdays,
    bestWeekday,
    streak,
    bestStreak,
    prevWeek: sum(since(14)) - week,
    ...markStats([...past, [day, tasks]], addDays(day, -29)),
    list: {
      open: tasks.filter((x) => !isDone(x, day) && !paused.has(x.id)).length,
      repeat: tasks.filter((x) => x.daily).length,
      paused: paused.size,
    },
  };
}

// A user's own numbers, from the kept history and today's list.
function ownStats(user) {
  const t = tr(user);
  const s = userStatsData(user);
  const lines = [t('myStats'),
    t('statsDone', { today: s.doneToday, week: s.week, month: s.month })];
  if (s.best) {
    lines.push(
      t('statsActive', { n: s.activeDays, average: s.average }),
      t('statsBest', { date: s.best.date.split('-').reverse().join('.'), n: s.best.count }),
      t('statsWeekday', { day: t('days').split(' ')[s.bestWeekday] }),
      t('statsTotal', { n: s.total }));
  }
  lines.push(t('statsList', s.list));
  return lines.join('\n');
}

module.exports = { isAdmin, seen, alertsOn, alertButton, reportNewUser, statsText, ownStats, userStatsData };
