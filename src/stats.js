// Statistics: of a user for himself and of the whole bot for its owner
const { pausedIds } = require('../tasks');
const { ADMIN_ID } = require('./config');
const { storage, db, save, useZone, today, tr, dayAt } = require('./users');
const { calendarInfo } = require('./days');
const { tg } = require('./telegram');

// Statistics for the owner of the bot (ADMIN_ID): only numbers, nothing about the tasks.
const isAdmin = (user) => !!ADMIN_ID && user === ADMIN_ID;

// the dates of the first and the latest visit
function seen(user) {
  useZone(user);
  const u = db[user];
  const day = today();
  if (u.lastSeen === day) return;
  u.lastSeen = day;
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

function statsText() {
  const users = otherUsers().map((id) => db[id] || storage.loadUser(id));
  const since = (days) => new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
  const count = (field, days) => users.filter((u) => u[field] >= since(days)).length;
  const tasks = users.reduce((sum, u) => sum + u.tasks.length, 0);
  return [`📊 Пользователей (без вас): ${users.length}`,
    `Заходили сегодня: ${count('lastSeen', 1)}, за 7 дней: ${count('lastSeen', 7)}, за 30 дней: ${count('lastSeen', 30)}`,
    `Новых за 7 дней: ${count('firstSeen', 7)}`,
    `Дел в списках сейчас: ${tasks}`,
    'Даты заходов записываются с момента появления этой статистики.',
    `Сообщения о новых пользователях: ${alertsOn() ? 'включены' : 'выключены'}.`].join('\n');
}

// A user's own numbers, from the kept history and today's list.
function ownStats(user) {
  const t = tr(user);
  const { done, today: day } = calendarInfo(user);
  const tasks = db[user].tasks;
  const doneToday = tasks.filter((x) => x.done_on === day).length;
  if (doneToday) done[day] = doneToday;
  const days = Object.entries(done);
  const since = (n) => days.filter(([date]) => date >= dayAt(1 - n));
  const sum = (list) => list.reduce((total, [, n]) => total + n, 0);
  const month = since(30);
  const paused = pausedIds(tasks, day);
  const lines = [t('myStats'),
    t('statsDone', { today: doneToday, week: sum(since(7)), month: sum(month) })];
  if (days.length) {
    const [date, n] = days.reduce((best, x) => (x[1] > best[1] ? x : best));
    const weekdays = Array(7).fill(0);
    for (const [d, count] of days) weekdays[new Date(d).getUTCDay()] += count;
    lines.push(
      t('statsActive', { n: month.length, average: month.length ? Math.round(sum(month) / month.length * 10) / 10 : 0 }),
      t('statsBest', { date: date.split('-').reverse().join('.'), n }),
      t('statsWeekday', { day: t('days').split(' ')[weekdays.indexOf(Math.max(...weekdays))] }),
      t('statsTotal', { n: sum(days) }));
  }
  lines.push(t('statsList', {
    open: tasks.filter((x) => x.done_on !== day && !paused.has(x.id)).length,
    repeat: tasks.filter((x) => x.daily).length,
    paused: paused.size,
  }));
  return lines.join('\n');
}

module.exports = { isAdmin, seen, alertsOn, alertButton, reportNewUser, statsText, ownStats };
