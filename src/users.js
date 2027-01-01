// Loaded users: their time zone, "today", language and settings
const crypto = require('crypto');
const openStorage = require('../storage');
const { formatter } = require('../dates');
const { DEFAULT, TIP_COUNT, TIP_LIMIT, translator } = require('../public/i18n');
const { cfg, BUILD, file, TZ, ADMIN_ID } = require('./config');
const { wake } = require('./schedule');
// Guests of the site are kept by a second storage, in memory: their data never gets into the database,
// and the lists of all users (reminders, summaries, backups, statistics) do not include them.
const GUEST = 'guest-';
const isGuest = (user) => String(user).startsWith(GUEST);
const main = openStorage(file('tasks.db'), process.env.DATA_KEY || cfg.DATA_KEY);
const memory = openStorage(':memory:', crypto.randomBytes(32).toString('hex'));
const storageOf = (user) => (isGuest(user) ? memory : main);
const storage = { ...main };
for (const name of ['saveUser', 'saveDay', 'saveHistory', 'loadUser', 'loadData', 'loadLog', 'loadHistory', 'replaceLog']) {
  storage[name] = (user, ...rest) => storageOf(user)[name](user, ...rest);
}
const db = {}; // users loaded from the database since the start
// every change of a user goes through here, so the periodic jobs learn about it
const save = (user) => {
  storage.saveUser(user, db[user]);
  if (!isGuest(user)) wake(user);
};

// The history takes most of the memory, so it is read on first use and dropped when not used.
// Every change of it is written to the database at once, so dropping loses nothing.
const LOG_IDLE = 10 * 60 * 1000;
const logs = new Map(); // user -> { log, usedAt }
const forgetLog = (user) => logs.delete(user);
const dropIdleLogs = (now = Date.now()) => {
  for (const [user, entry] of logs) if (now - entry.usedAt >= LOG_IDLE) logs.delete(user);
};
setInterval(dropIdleLogs, 60 * 1000).unref();

// u.log looks like an ordinary field; it is not enumerable, so copying or saving the user does not load it
function lazyLog(user, u) {
  const set = (log) => logs.set(user, { log, usedAt: Date.now() });
  Object.defineProperty(u, 'log', {
    get() {
      const entry = logs.get(user) || set(storage.loadLog(user)).get(user);
      entry.usedAt = Date.now();
      return entry.log;
    },
    set,
  });
  return u;
}
// Caches of a user's data kept in memory; other modules add their own
const caches = [forgetLog];
const onRollback = (forget) => caches.push(forget);

// Runs a change of one user as a single transaction. If it fails, the database keeps the old data,
// so the changed copy in memory is dropped and read again.
function atomic(user, fn) {
  try {
    return storageOf(user).transaction(fn);
  } catch (e) {
    if (!storageOf(user).inTransaction()) { // only the outer call: inside it the changes are not rolled back yet
      delete db[user];
      for (const forget of caches) forget(user);
      if (!isGuest(user)) wake(user);
      // other code expects a served user to stay loaded
      try { useZone(user); } catch (again) { console.error('Reload failed: ' + again.message); }
    }
    throw e;
  }
}
function forgetUser(user) {
  delete db[user];
  for (const forget of caches) forget(user);
  memory.dropUser(user);
}
let shift = 0; // day shift used to preview other dates

// Time zone of the user being served. All task processing is synchronous, so one variable is enough:
// every entry point has to call useZone() before it works with the list.
let zone = TZ;
const currentZone = () => zone;
// other modules look at another day through this; 0 = today
const setShift = (days) => { shift = days; };
const shifted = () => shift !== 0;

const validZone = (tz) => {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try { formatter('en-US', { timeZone: tz }); return true; } catch { return false; }
};

// switches to the user's zone; a zone sent by the Mini App is remembered for the chat
function useZone(user, tz) {
  const u = (db[user] ||= lazyLog(user, storage.loadData(user) || { tasks: [] }));
  if (validZone(tz) && u.tz !== tz) { u.tz = tz; save(user); }
  zone = validZone(u.tz) ? u.tz : TZ;
}

// the first visit: take the language from Telegram and show how the list looks
function greet(user, code) {
  useZone(user);
  const u = db[user];
  if (u.started || u.lang || u.toured || u.tasks.length || Object.keys(u.log || {}).length) return false;
  u.started = true;
  u.firstSeen = today();
  u.lang = ['ru', 'uk'].includes(String(code).slice(0, 2)) ? String(code).slice(0, 2) : DEFAULT;
  const t = translator(u.lang);
  u.tasks = [['sample1', 0], ['sample2', 0], ['sample3', 1]]
    .map(([key, level]) => ({ id: crypto.randomUUID(), name: t(key), level, daily: false, done_on: null }));
  save(user);
  return true;
}

const today = () => formatter('en-CA', { timeZone: zone }).format(new Date(Date.now() + shift * 86400000));

storage.importJson(file('tasks.json'), today());

// the time of day in the zone of the user, "HH:MM"
const localTime = () => formatter('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  .format(new Date());

// translator for the user's language; the user must already be loaded by useZone()
const tr = (user) => translator(db[user].lang);

// how often the backup is sent to the chat, in days (0 = never)
const backupEvery = (u) => u.backupEvery ?? 1;

// how often advice is sent to the chat, in days (0 = never): on schedule and when the user is away
const tipEvery = (u) => u.tipEvery ?? 7;
const tipIdle = (u) => u.tipIdle ?? 3;

// The saved list of advice, or null while the built-in one is in use. Built-in advice
// that appeared after the list was saved goes to its end. Lists saved earlier knew 12.
function tipsOf(u) {
  if (!u.tips) return null;
  const t = translator(u.lang || DEFAULT);
  const seen = u.tipsSeen ?? 12;
  const added = Array.from({ length: Math.max(TIP_COUNT - seen, 0) }, (x, i) => t(`tip${seen + i + 1}`));
  return [...u.tips, ...added].slice(0, TIP_LIMIT);
}

// daily snapshot: the last state of the list; keep = days to store (0 = whole history)
const keepDays = (u) => u.keep ?? 90;
const prefs = (u) => ({ keep: keepDays(u), backup: backupEvery(u), build: BUILD, toured: !!u.toured, digest: u.digest || '', tips: tipsOf(u), tipEvery: tipEvery(u), tipIdle: tipIdle(u), tipSound: u.tipSound === true, music: u.music || { styles: [], custom: '' }, zoneTint: u.zoneTint ?? 5, checkStyle: u.checkStyle || 'classic', treeStyle: u.treeStyle || 'round', tapMode: u.tapMode || 'fold', leafTap: u.leafTap || 'edit', slotColor: u.slotColor || 'hue', backdrop: u.backdrop !== false, zones: u.zones !== false, vibration: u.vibration || 'light', notify: u.notify !== false, fold: u.fold !== false, pausedButton: u.pausedButton !== false, grip: u.grip !== false, mascot: u.mascot === true, chain: u.chain !== false, tapPlaces: u.tapPlaces !== false, plus: u.plus !== false || u.tapPlaces === false, chatList: u.chatList || 'full', folded: u.folded || [], lang: u.lang || DEFAULT, feedback: !!ADMIN_ID && !u.guest });

// Other days are computed on a copy, nothing is changed.
// The future is built from the current list, the past from the latest snapshot for that day.
const dayAt = (days) => { shift = days; const d = today(); shift = 0; return d; };

module.exports = { GUEST, isGuest, forgetUser, storage, db, save, useZone, currentZone, setShift, greet, today, localTime, tr, backupEvery, keepDays, prefs, dayAt, shifted, forgetLog, atomic, onRollback, dropIdleLogs, tipEvery, tipIdle, tipsOf };
