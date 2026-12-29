// SQLite storage: one row per user plus one row per history day, so a change rewrites only its owner's data.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { DatabaseSync } = require('node:sqlite');

// Task data is encrypted with AES-256-GCM. The owner (user id, history day) is authenticated too,
// so a value copied into another row does not decrypt.
module.exports = function openStorage(dbFile, keyHex) {
  if (!/^[0-9a-f]{64}$/i.test(keyHex || '')) {
    throw new Error('DATA_KEY must be 64 hex characters. Generate one with: '
      + `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`);
  }
  const key = Buffer.from(keyHex, 'hex');
  // v1: encrypted JSON. v2: the same, compressed before encryption (the history, which takes most of the disk).
  const encrypt = (version, bytes, owner) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(owner));
    const data = Buffer.concat([cipher.update(bytes), cipher.final()]);
    return version + ':' + Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
  };
  const seal = (value, owner) => encrypt('v1', Buffer.from(JSON.stringify(value)), owner);
  const sealPacked = (value, owner) => encrypt('v2', zlib.deflateRawSync(JSON.stringify(value)), owner);
  const unseal = (text, owner) => {
    const packed = text.startsWith('v2:');
    if (!packed && !text.startsWith('v1:')) return JSON.parse(text); // saved before encryption
    const raw = Buffer.from(text.slice(3), 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), { authTagLength: 16 })
      .setAAD(Buffer.from(owner)).setAuthTag(raw.subarray(12, 28));
    const data = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    return JSON.parse(packed ? zlib.inflateRawSync(data) : data);
  };

  const sql = new DatabaseSync(dbFile);
  sql.exec('PRAGMA secure_delete = ON'); // overwrite replaced data instead of leaving it in the file
  // changes are appended to tasks.db-wal and moved into the database later; needs a local disk
  const { journal_mode: journal } = sql.prepare('PRAGMA journal_mode = WAL').get();
  if (journal !== 'wal') console.warn('SQLite WAL is not available, journal mode: ' + journal);
  sql.exec('PRAGMA synchronous = FULL'); // a saved change survives a power cut
  sql.exec('PRAGMA journal_size_limit = 8388608'); // do not let the WAL file stay large
  sql.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS history (user TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS log (user TEXT NOT NULL, day TEXT NOT NULL, tasks TEXT NOT NULL, PRIMARY KEY (user, day));
    CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL, data TEXT NOT NULL);`);
  const getUser = sql.prepare('SELECT data FROM users WHERE id = ?');
  const getDays = sql.prepare('SELECT day, tasks FROM log WHERE user = ?');
  const putUser = sql.prepare('INSERT OR REPLACE INTO users (id, data) VALUES (?, ?)');
  const putDay = sql.prepare('INSERT OR REPLACE INTO log (user, day, tasks) VALUES (?, ?, ?)');
  const dropDay = sql.prepare('DELETE FROM log WHERE user = ? AND day = ?');

  // the history is not part of the user row; a spread does not read a lazy "log", so saving never loads it
  const saveUser = (id, user) => {
    const data = { ...user };
    delete data.log;
    putUser.run(id, seal(data, id));
  };
  // writes one history day, or removes it if it is no longer in the log
  const saveDay = (id, day, tasks) => {
    if (tasks) putDay.run(id, day, sealPacked(tasks, `${id}/${day}`));
    else dropDay.run(id, day);
  };

  // undo and redo steps live in their own table, so ordinary saves do not rewrite them
  const getHistory = sql.prepare('SELECT data FROM history WHERE user = ?');
  const putHistory = sql.prepare('INSERT OR REPLACE INTO history (user, data) VALUES (?, ?)');
  const saveHistory = (id, history) => putHistory.run(id, sealPacked(history, `${id}/history`));
  const loadHistory = (id) => {
    const row = getHistory.get(id);
    return row ? unseal(row.data, `${id}/history`) : null;
  };

  // messages that are not sent yet, so that a restart does not lose them
  const putOutbox = sql.prepare('INSERT INTO outbox (user, data) VALUES (?, ?)');
  const dropOutbox = sql.prepare('DELETE FROM outbox WHERE id = ?');
  const addOutbox = (user, value) => Number(putOutbox.run(user, seal(value, `${user}/outbox`)).lastInsertRowid);
  const removeOutbox = (id) => { dropOutbox.run(id); };
  // a row that cannot be read is removed
  const loadOutbox = () => sql.prepare('SELECT id, user, data FROM outbox ORDER BY id').all().flatMap((row) => {
    try {
      return [{ id: row.id, ...unseal(row.data, `${row.user}/outbox`) }];
    } catch (e) {
      console.warn('Unsent message cannot be read, removed: ' + e.message);
      removeOutbox(row.id);
      return [];
    }
  });

  // the current list and settings, without the history
  const loadData = (id) => {
    const row = getUser.get(id);
    return row ? unseal(row.data, id) : null;
  };
  const loadLog = (id) => Object.fromEntries(getDays.all(id).map((d) => [d.day, unseal(d.tasks, `${id}/${d.day}`)]));
  const loadUser = (id) => {
    const data = loadData(id);
    return data && { ...data, log: loadLog(id) };
  };

  // fail at startup on a wrong key, not on the first request
  const sample = sql.prepare("SELECT id, data FROM users WHERE data LIKE 'v1:%' LIMIT 1").get();
  if (sample) {
    try { unseal(sample.data, sample.id); } catch { throw new Error('DATA_KEY does not match the database'); }
  }

  // encrypt rows written before encryption was added
  function encryptPlain() {
    const users = sql.prepare("SELECT id, data FROM users WHERE data NOT LIKE 'v1:%'").all();
    const days = sql.prepare("SELECT user, day, tasks FROM log WHERE tasks NOT GLOB 'v[12]:*'").all();
    if (!users.length && !days.length) return;
    sql.exec('BEGIN');
    for (const u of users) putUser.run(u.id, seal(JSON.parse(u.data), u.id));
    for (const d of days) putDay.run(d.user, d.day, sealPacked(JSON.parse(d.tasks), `${d.user}/${d.day}`));
    sql.exec('COMMIT');
    sql.exec('VACUUM');
  }
  encryptPlain();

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

  const userIds = () => sql.prepare('SELECT id FROM users').all().map((u) => u.id);

  // All or nothing: the writes made by fn are saved together or not at all. A call made inside
  // another one joins it, so only the outer one commits. fn must be synchronous.
  let depth = 0;
  function transaction(fn) {
    if (depth) return fn();
    sql.exec('BEGIN');
    depth = 1;
    try {
      const result = fn();
      sql.exec('COMMIT');
      return result;
    } catch (e) {
      // after some errors (a full disk, for example) SQLite has already rolled back by itself
      try { sql.exec('ROLLBACK'); } catch {}
      throw e;
    } finally {
      depth = 0;
    }
  }
  const inTransaction = () => depth > 0;

  // replaces the whole history of a user
  function replaceLog(id, log) {
    transaction(() => {
      sql.prepare('DELETE FROM log WHERE user = ?').run(id);
      for (const [day, tasks] of Object.entries(log)) saveDay(id, day, tasks);
    });
  }

  // Writes a consistent copy of the database to dest, replacing the previous one only when the new one is ready.
  // Returns false, and keeps the previous copy, if the disk has no room for it.
  const RESERVE = 20 * 1024 * 1024; // left free for the database itself to grow
  function copyTo(dest, freeBytes) {
    const tmp = dest + '.tmp';
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.rmSync(tmp, { force: true }); // left over from an interrupted copy
    const size = (f) => (fs.existsSync(f) ? fs.statSync(f).size : 0);
    const { bavail, bsize } = fs.statfsSync(path.dirname(dest));
    if ((freeBytes ?? bavail * bsize) < size(dbFile) + size(dbFile + '-wal') + RESERVE) return false;
    try {
      sql.prepare('VACUUM INTO ?').run(tmp);
      const fd = fs.openSync(tmp, 'r+');
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.renameSync(tmp, dest);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    return true;
  }

  // Compresses history rows written by earlier versions, a few at a time. "from" is where the previous
  // call stopped; returns null when there is nothing left.
  const oldRows = [
    { select: sql.prepare("SELECT rowid AS row, user, day, tasks AS text FROM log WHERE rowid > ? AND tasks GLOB 'v1:*' ORDER BY rowid LIMIT ?"),
      update: sql.prepare('UPDATE log SET tasks = ? WHERE rowid = ?'), owner: (r) => `${r.user}/${r.day}` },
    { select: sql.prepare("SELECT rowid AS row, user, data AS text FROM history WHERE rowid > ? AND data GLOB 'v1:*' ORDER BY rowid LIMIT ?"),
      update: sql.prepare('UPDATE history SET data = ? WHERE rowid = ?'), owner: (r) => `${r.user}/history` },
  ];
  function compressOld(from = { table: 0, row: 0 }, limit = 200) {
    const { select, update, owner } = oldRows[from.table];
    const rows = select.all(from.row, limit);
    if (!rows.length) return from.table + 1 < oldRows.length ? { table: from.table + 1, row: 0, count: 0 } : null;
    let count = 0;
    sql.exec('BEGIN');
    try {
      for (const r of rows) {
        let value;
        try {
          value = unseal(r.text, owner(r));
        } catch (e) {
          console.warn('History row cannot be read, left as it is: ' + e.message);
          continue;
        }
        update.run(sealPacked(value, owner(r)), r.row);
        count++;
      }
      sql.exec('COMMIT');
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
    return { table: from.table, row: rows.at(-1).row, count };
  }

  // Gives the space freed by compression back to the disk. VACUUM needs about twice the size of the data
  // while it runs; returns false if there is no room (the freed space is then reused by new data).
  const pragma = (name) => Object.values(sql.prepare('PRAGMA ' + name).get())[0];
  const mostlyUsed = () => pragma('freelist_count') * 4 < pragma('page_count');
  function shrink(freeBytes) {
    const used = (pragma('page_count') - pragma('freelist_count')) * pragma('page_size');
    const { bavail, bsize } = fs.statfsSync(path.dirname(path.resolve(dbFile)));
    if ((freeBytes ?? bavail * bsize) < 2 * used + RESERVE) return false;
    sql.exec('VACUUM');
    sql.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return true;
  }

  return { addOutbox, removeOutbox, loadOutbox, transaction, inTransaction, compressOld, shrink, mostlyUsed, copyTo, loadHistory, saveHistory, loadUser, loadData, loadLog, saveUser, saveDay, replaceLog, importJson, userIds };
};
