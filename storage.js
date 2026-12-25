// SQLite storage: one row per user plus one row per history day, so a change rewrites only its owner's data.
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

module.exports = function openStorage(dbFile) {
  const sql = new DatabaseSync(dbFile);
  sql.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS log (user TEXT NOT NULL, day TEXT NOT NULL, tasks TEXT NOT NULL, PRIMARY KEY (user, day));`);
  const getUser = sql.prepare('SELECT data FROM users WHERE id = ?');
  const getDays = sql.prepare('SELECT day, tasks FROM log WHERE user = ?');
  const putUser = sql.prepare('INSERT OR REPLACE INTO users (id, data) VALUES (?, ?)');
  const putDay = sql.prepare('INSERT OR REPLACE INTO log (user, day, tasks) VALUES (?, ?, ?)');
  const dropDay = sql.prepare('DELETE FROM log WHERE user = ? AND day = ?');

  const saveUser = (id, { log, ...data }) => putUser.run(id, JSON.stringify(data));
  // writes one history day, or removes it if it is no longer in the log
  const saveDay = (id, day, tasks) => {
    if (tasks) putDay.run(id, day, JSON.stringify(tasks));
    else dropDay.run(id, day);
  };

  function loadUser(id) {
    const row = getUser.get(id);
    if (!row) return null;
    const log = Object.fromEntries(getDays.all(id).map((d) => [d.day, JSON.parse(d.tasks)]));
    return { ...JSON.parse(row.data), log };
  }

  // one-time move from tasks.json; the file is renamed afterwards and stays as a backup
  function importJson(jsonFile, today) {
    if (!fs.existsSync(jsonFile) || sql.prepare('SELECT 1 FROM users LIMIT 1').get()) return;
    const users = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
    sql.exec('BEGIN');
    try {
      for (const [id, old] of Object.entries(users)) {
        let u = old;
        if (!u.tasks) { // format of the very first version
          const { daily = [], ...rest } = u;
          u = { tasks: [
            ...daily.map((t) => ({ id: t.id, name: t.name, daily: true, done_on: t.done_on || null })),
            ...Object.values(rest).flat().map((t) => ({
              id: t.id, name: t.name, daily: false, done_on: t.done ? t.done_date || today : null,
            })),
          ] };
        }
        saveUser(id, u);
        for (const [day, tasks] of Object.entries(u.log || {})) saveDay(id, day, tasks);
      }
      sql.exec('COMMIT');
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
    fs.renameSync(jsonFile, jsonFile + '.migrated');
    console.log('tasks.json moved to the database, users: ' + Object.keys(users).length);
  }

  return { loadUser, saveUser, saveDay, importJson };
};
