// Backups sent to the chat and restoring from them
const crypto = require('crypto');
const { formatter } = require('../dates');
const { cleanTips, cleanSettings, cleanPlans, cleanMonthdays, EARLY } = require('../tasks');
const { TOKEN } = require('./config');
const { TIP_COUNT, NAME_LIMIT, TASK_LIMIT } = require('../public/i18n');
const { storage, db, save, useZone, currentZone, today, backupEvery, keepDays, prefs, tipsOf, forgetLog, atomic } = require('./users');
const { list, historyOf, saveSteps } = require('./list');
const { tg } = require('./telegram');
const { PRIORITY } = require('./sendqueue');
const { createExpiringMap } = require('./expiring');

// Backup: a plain JSON file with the user's own data, sent to their chat
const BACKUP_HOUR = 9; // automatic backups are sent after this hour, user's local time

// returns null when an automatic backup is not needed
function makeBackup(user, manual) {
  useZone(user);
  const u = db[user];
  const day = today();
  if (!manual) {
    const every = backupEvery(u);
    const hour = Number(formatter('en-GB', { timeZone: currentZone(), hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    if (!every || hour < BACKUP_HOUR || u.backupRefused === day) return null;
    if (u.backupAt && (Date.parse(day) - Date.parse(u.backupAt)) / 86400000 < every) return null;
  }
  const tasks = list(user);
  // the history is read only when it is needed: this check runs for every user again and again
  if (!manual && !tasks.length && !u.tips?.length && !Object.keys(u.log).length) return null;
  const p = prefs(u);
  const settings = {
    backup: p.backup, lang: u.lang, checkStyle: p.checkStyle, treeStyle: u.treeStyle, notify: p.notify, fold: p.fold,
    zoneTint: p.zoneTint, digest: u.digest, pausedButton: p.pausedButton, grip: p.grip, mascot: p.mascot, tapPlaces: p.tapPlaces, plus: p.plus, chain: p.chain, music: p.music,
    chatList: p.chatList, tapMode: u.tapMode, leafTap: u.leafTap, slotColor: u.slotColor, backdrop: p.backdrop, zones: p.zones, vibration: u.vibration,
    tipEvery: u.tipEvery, tipIdle: u.tipIdle, tipSound: u.tipSound, // only when chosen by the user
  };
  const hash = crypto.createHash('sha256').update(JSON.stringify([tasks, u.tips, settings, u.plans])).digest('hex');
  if (!manual && hash === u.backupHash) return null; // nothing changed since the last one
  const json = JSON.stringify({ version: 1, date: day, timezone: currentZone(), keep: keepDays(u), settings, tips: tipsOf(u) || undefined, tipsSeen: u.tips && TIP_COUNT, plans: u.plans, tasks, log: u.log });
  if (!manual) forgetLog(user); // a round over all users must not keep every history in memory
  return { day, hash, json };
}

async function sendBackup(user, manual = false, label = 'backup') {
  const backup = makeBackup(user, manual);
  if (!backup) return;
  const form = new FormData();
  form.append('chat_id', user);
  form.append('disable_notification', 'true');
  form.append('document', new Blob([backup.json], { type: 'application/json' }), `todo-${label}-${backup.day}.json`);
  try {
    await tg('sendDocument', form, manual ? PRIORITY.reply : PRIORITY.background);
  } catch (e) {
    // the user has blocked the bot or is deleted: the next automatic try is tomorrow
    if (e.code === 403) {
      db[user].backupRefused = backup.day;
      save(user);
    }
    throw e;
  }
  Object.assign(db[user], { backupAt: backup.day, backupHash: backup.hash });
  save(user);
}

let backingUp = false;

async function autoBackup() {
  if (backingUp) return;
  backingUp = true;
  try {
    for (const user of storage.userIds()) {
      // one failed user (for example, the bot is blocked) must not stop the others
      await sendBackup(user).catch((e) => console.error('Backup failed: ' + e.message));
    }
  } finally {
    backingUp = false;
  }
}

// Restore: the user sends a backup file back and confirms the replacement
const MAX_BACKUP = 20 * 1024 * 1024; // the largest file a bot can download
// user -> parsed backup waiting for confirmation; dropped if not answered, it can take megabytes
const pending = createExpiringMap(30 * 60 * 1000);

// A file from the chat is untrusted: only known fields with expected values get into the list
// (the Mini App puts some of them into HTML)
function cleanTasks(tasks) {
  if (!Array.isArray(tasks)) throw new Error('not a list');
  if (tasks.length > TASK_LIMIT) throw new Error('too many tasks');
  const match = (x, re) => (typeof x === 'string' && re.test(x) ? x : undefined);
  const day = (x) => match(x, /^\d{4}-\d{2}-\d{2}$/);
  return tasks.map((t) => {
    if (typeof t?.name !== 'string' || !t.name.trim()) throw new Error('task without a name');
    const weekdays = Array.isArray(t.weekdays) ? [1, 2, 3, 4, 5, 6, 0].filter((d) => t.weekdays.includes(d)) : [];
    return {
      id: match(t.id, /^[\w-]{1,64}$/) || crypto.randomUUID(),
      name: t.name.trim().slice(0, NAME_LIMIT),
      note: typeof t.note === 'string' ? t.note.slice(0, 2000) : undefined,
      level: [1, 2, 3].includes(t.level) ? t.level : 0,
      daily: t.daily === true,
      done_on: day(t.done_on) || null,
      done_at: match(t.done_at, /^\d{2}:\d{2}$/),
      was: match(t.was?.on, /^\d{4}-\d{2}-\d{2}$/) && match(t.was?.at, /^\d{2}:\d{2}$/) ? { on: t.was.on, at: t.was.at } : undefined,
      gone: t.gone === true || undefined,
      deferred: t.deferred === true || undefined,
      resumed: day(t.resumed),
      since: day(t.since),
      date: day(t.date),
      time: match(t.time, /^\d{2}:\d{2}$/),
      early: EARLY.includes(t.early) ? t.early : undefined,
      every: Number.isInteger(t.every) && t.every >= 1 && t.every <= 7 ? t.every : undefined,
      weekdays: weekdays.length ? weekdays : undefined,
      monthdays: cleanMonthdays(t.monthdays).length ? cleanMonthdays(t.monthdays) : undefined,
    };
  });
}

function parseBackup(text) {
  const data = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (data?.version !== 1) throw new Error('unknown format');
  const log = Object.entries(data.log || {}).filter(([day]) => /^\d{4}-\d{2}-\d{2}$/.test(day));
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? data.date : '?',
    // missing in old backups; "keep" has always been a field of its own
    settings: cleanSettings({ ...data.settings, keep: data.keep }),
    // missing in old backups and while the built-in tips are in use
    tips: Array.isArray(data.tips) ? cleanTips(data.tips) : undefined,
    tipsSeen: Number.isInteger(data.tipsSeen) ? data.tipsSeen : undefined,
    tasks: cleanTasks(data.tasks),
    plans: cleanPlans(data.plans),
    log: Object.fromEntries(log.map(([day, tasks]) => [day, cleanTasks(tasks)])),
  };
}

async function readBackup(document) {
  if (document.file_size > MAX_BACKUP) throw new Error('file is too big');
  const { file_path } = await tg('getFile', { file_id: document.file_id });
  const r = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${file_path}`);
  if (!r.ok) throw new Error('download failed');
  return parseBackup(await r.text());
}

function restore(user, backup) {
  atomic(user, () => {
    useZone(user);
    const before = JSON.stringify(list(user));
    const u = db[user];
    u.tasks = backup.tasks;
    u.log = backup.log;
    u.plans = backup.plans; // the old plans belong to the old list
    Object.assign(u, backup.settings);
    if (backup.tips !== undefined) { // otherwise the current ones stay
      u.tips = backup.tips;
      u.tipsSeen = backup.tipsSeen;
    }
    storage.replaceLog(user, u.log);
    save(user);
    const h = historyOf(user);
    h.undo = [{ tasks: before }]; // the list can be brought back with the undo button
    h.redo = [];
    saveSteps(user, h);
  });
}

module.exports = { autoBackup, sendBackup, pending, readBackup, restore };
