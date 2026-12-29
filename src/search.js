// Search over the current list and the finished tasks of the kept history
const { isDone } = require('../tasks');
const { db, useZone, today } = require('./users');
const { list } = require('./list');

const LIMIT = 50;
const plain = (text) => String(text || '').toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();

// [{ id, name, status: 'open' | 'planned' | 'done', date, offset }], finished ones from the newest
function searchTasks(user, tz, text) {
  useZone(user, tz);
  const wanted = plain(text);
  if (wanted.length < 2) return [];
  const tasks = list(user);
  const day = today();
  const matches = (t) => plain(t.name).includes(wanted) || plain(t.note).includes(wanted);
  const found = new Map(); // the same task on the same day is listed once
  const add = (t, status, date) => found.set(`${t.id}@${date || ''}`, {
    id: t.id, name: t.name, status, date, offset: date ? Math.round((Date.parse(date) - Date.parse(day)) / 86400000) : 0,
  });
  for (const t of tasks.filter(matches)) {
    if (isDone(t, day)) add(t, 'done', t.daily ? day : t.done_on); // a parent may be finished earlier
    else if (t.date > day) add(t, 'planned', t.date);
    else add(t, 'open');
  }
  for (const [date, past] of Object.entries(db[user].log || {})) {
    if (date < day) for (const t of past) if (t.done_on === date && matches(t)) add(t, 'done', date);
  }
  const order = { open: 0, planned: 1, done: 2 };
  return [...found.values()]
    .sort((a, b) => order[a.status] - order[b.status] || String(b.date).localeCompare(String(a.date)))
    .slice(0, LIMIT);
}

module.exports = { searchTasks };
