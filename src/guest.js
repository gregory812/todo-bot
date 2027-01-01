// Guest mode: the real app for a visitor without Telegram. A guest is an ordinary user whose data is
// kept by a second storage in memory, with an invented history; after an hour it is removed.
const crypto = require('crypto');
const { LANGS, DEFAULT } = require('../public/i18n');
const { storage, db, save, useZone, today, forgetUser, GUEST } = require('./users');
const { createLimit } = require('./limit');

const LIFE = 60 * 60 * 1000;
const MAX = 100; // guests at the same time
const DAYS = 30; // of the invented history
const newLimit = createLimit({ burst: 20, perSecond: 0.1 }); // new guests, from everybody together
const sessions = new Map(); // token -> { id, expires }

// habits; a task with subtasks; one-off tasks; a planned task
const NAMES = {
  ru: ['Зарядка', 'Выпить воды', 'Почитать 20 минут', 'Ремонт на кухне', 'Выбрать краску', 'Позвать мастера', 'Купить продукты', 'Ответить на письма', 'Позвонить родным', 'Оплатить интернет', 'Разобрать фото', 'Полить цветы', 'Вынести мусор', 'Записаться к врачу', 'Подарок другу'],
  uk: ['Зарядка', 'Випити води', 'Почитати 20 хвилин', 'Ремонт на кухні', 'Обрати фарбу', 'Покликати майстра', 'Купити продукти', 'Відповісти на листи', 'Подзвонити рідним', 'Оплатити інтернет', 'Розібрати фото', 'Полити квіти', 'Винести сміття', 'Записатися до лікаря', 'Подарунок другу'],
  en: ['Morning exercise', 'Drink water', 'Read for 20 minutes', 'Kitchen repairs', 'Choose the paint', 'Call a handyman', 'Buy groceries', 'Answer emails', 'Call the family', 'Pay for the internet', 'Sort the photos', 'Water the plants', 'Take out the rubbish', 'Book a doctor', 'A present for a friend'],
};

function fill(id, lang, tz) {
  storage.saveUser(id, { tasks: [], lang, guest: true, started: true, mascot: true, firstSeen: '' });
  useZone(id, tz);
  const day = today();
  const ago = (n) => new Date(Date.parse(day) - n * 86400000).toISOString().slice(0, 10);
  const names = NAMES[lang];
  const task = (name, more) => ({ id: crypto.randomUUID(), name, level: 0, daily: false, done_on: null, ...more });
  const at = () => `${String(8 + Math.floor(Math.random() * 14)).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`;
  const habits = names.slice(0, 3).map((name) => task(name, { daily: true }));
  const log = {};
  for (let n = DAYS; n > 0; n--) {
    const date = ago(n);
    const often = 0.4 + Math.random() * 0.55; // some days go better than others
    const mark = (t) => (Math.random() < often ? { ...t, done_on: date, done_at: at() } : t);
    habits.forEach((habit, i) => { habits[i] = mark(habit); });
    const others = names.slice(6, 14).sort(() => Math.random() - 0.5).slice(0, 2 + Math.floor(Math.random() * 3));
    log[date] = [...habits.map((h) => ({ ...h })), ...others.map((name) => mark(task(name)))];
  }
  storage.replaceLog(id, log);
  db[id].tasks = [
    ...habits,
    task(names[3]), task(names[4], { level: 1, done_on: day, done_at: '09:15' }), task(names[5], { level: 1 }),
    task(names[6]), task(names[7]),
    task(names[14], { date: ago(-2) }),
  ];
  save(id);
}

function drop(token) {
  forgetUser(sessions.get(token).id);
  sessions.delete(token);
}

function cleanUp(now = Date.now()) {
  for (const [token, s] of sessions) if (s.expires <= now) drop(token);
}
setInterval(cleanUp, 60 * 1000).unref();

// returns the token of a new guest, or null when there are too many
function openGuest({ lang, tz } = {}) {
  cleanUp();
  if (sessions.size >= MAX || !newLimit.take('all')) return null;
  const token = crypto.randomBytes(24).toString('base64url');
  const id = GUEST + crypto.randomUUID();
  const code = String(lang).slice(0, 2);
  fill(id, LANGS.includes(code) ? code : DEFAULT, tz);
  sessions.set(token, { id, expires: Date.now() + LIFE });
  return token;
}

const guestId = (token) => {
  const s = sessions.get(token);
  return s && s.expires > Date.now() ? s.id : null;
};

module.exports = { openGuest, guestId, cleanUp, LIFE };
