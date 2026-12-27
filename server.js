const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const openStorage = require('./storage');
const { formatter } = require('./dates');
const { execFileSync } = require('child_process');

// the build of the running server: the last commit at the moment of the start
let BUILD = 'unknown';
try {
  BUILD = execFileSync('git', ['log', '-1', '--format=%h %cd', '--date=format:%Y-%m-%d %H:%M'], { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch {} // no git or not a clone: the app shows "unknown"
const { LANGS, DEFAULT, translator } = require('./public/i18n');
const { toEnglish } = require('./translate');
const { parseTask, due, prune, size, isDone, pausedIds, applyChange, cleanTips, cleanSettings, copyBlock, moveOf, applyMoves, cleanPlans } = require('./tasks');

const file = (name) => path.join(__dirname, name);
const cfg = fs.existsSync(file('config.json'))
  ? JSON.parse(fs.readFileSync(file('config.json'), 'utf8').replace(/^\uFEFF/, '')) : {};
const TOKEN = process.env.BOT_TOKEN || cfg.BOT_TOKEN;
const URL_APP = process.env.WEBAPP_URL || cfg.WEBAPP_URL || '';
const TZ = cfg.TIMEZONE || 'Europe/Kyiv';
const ADMIN_ID = String(process.env.ADMIN_ID || cfg.ADMIN_ID || ''); // feedback is sent to this chat
const PORT = process.env.SERVER_PORT || process.env.PORT || 3000;
if (!TOKEN) throw new Error('Нет BOT_TOKEN: создайте config.json');

const storage = openStorage(file('tasks.db'), process.env.DATA_KEY || cfg.DATA_KEY);
const db = {}; // users loaded from the database since the start
const save = (user) => storage.saveUser(user, db[user]);
let shift = 0; // day shift used to preview other dates
// Time zone of the user being served. All task processing is synchronous, so one variable is enough:
// every entry point has to call useZone() before it works with the list.
let zone = TZ;
const validZone = (tz) => {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try { formatter('en-US', { timeZone: tz }); return true; } catch { return false; }
};
// switches to the user's zone; a zone sent by the Mini App is remembered for the chat
function useZone(user, tz) {
  const u = (db[user] ||= storage.loadUser(user) || { tasks: [] });
  if (validZone(tz) && u.tz !== tz) { u.tz = tz; save(user); }
  zone = validZone(u.tz) ? u.tz : TZ;
}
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

// translator for the user's language; the user must already be loaded by useZone()
const tr = (user) => translator(db[user].lang);

function list(user) {
  const u = db[user]; // loaded by useZone()
  u.tasks = prune(u.tasks, today());
  mergePlans(user);
  return u.tasks;
}

// the moves planned for the days up to the given one, in the order of the days
const movesUntil = (u, day) => Object.keys(u.plans || {}).filter((d) => d <= day).sort().flatMap((d) => u.plans[d]);
// a planned day has come: its moves become part of the list, and undo can take this back
function mergePlans(user) {
  const u = db[user];
  const day = today();
  const due = Object.keys(u.plans || {}).filter((d) => d <= day);
  if (!due.length) return;
  const before = JSON.stringify(u.tasks);
  applyMoves(u.tasks, movesUntil(u, day));
  for (const d of due) delete u.plans[d];
  if (JSON.stringify(u.tasks) !== before) {
    const h = historyOf(user);
    h.undo.push({ tasks: before });
    h.redo = [];
    storage.saveHistory(user, h);
  }
  save(user);
}
// The list as a future day shows it, on a copy.
const futureTasks = (u, day) => applyMoves(prune(structuredClone(u.tasks), day), movesUntil(u, day));

function change(user, data, planDate) {
  applyChange(list(user), data, today(), planDate);
  save(user);
  return view(user);
}

// how often the backup is sent to the chat, in days (0 = never)
const backupEvery = (u) => u.backupEvery ?? 1;
const prefs = (u) => ({ keep: keepDays(u), backup: backupEvery(u), build: BUILD, toured: !!u.toured, tips: u.tips || null, music: u.music || { on: true, styles: [], custom: '' }, zoneTint: u.zoneTint ?? 5, checkStyle: u.checkStyle || 'classic', notify: u.notify !== false, fold: u.fold !== false, pausedButton: u.pausedButton !== false, grip: u.grip !== false, mascot: u.mascot === true, lang: u.lang || DEFAULT, feedback: !!ADMIN_ID });

// Sync between devices. The version is a fingerprint of everything a device shows for today:
// it changes with the list, the settings and the day.
function versionOf(user, tz) {
  useZone(user, tz);
  return crypto.createHash('sha1').update(JSON.stringify([today(), list(user), prefs(db[user]), db[user].plans])).digest('base64url').slice(0, 12);
}

// every open app holds one connection, through which it learns the current version
const streams = new Map(); // user -> Set of responses
function announce(user) {
  const open = streams.get(user);
  if (!open) return;
  const version = versionOf(user);
  for (const res of open) res.write(version + '\n');
}
// empty lines keep the idle connections from being cut off on the way
setInterval(() => { for (const open of streams.values()) for (const res of open) res.write('\n'); }, 25000);

function subscribe(user, res) {
  const open = streams.get(user) || new Set();
  if (open.size >= 5) { const [oldest] = open; open.delete(oldest); oldest.end(); } // forgotten tabs
  streams.set(user, open.add(res));
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
  res.write(versionOf(user) + '\n');
  res.on('close', () => {
    open.delete(res);
    if (!open.size && streams.get(user) === open) streams.delete(user);
  });
}

// daily snapshot: the last state of the list; keep = days to store (0 = whole history)
const keepDays = (u) => u.keep ?? 90;
function remember(user) {
  const u = db[user];
  const day = today();
  const log = (u.log ||= {});
  const days = Object.keys(log).sort();
  const last = days.filter((d) => d < day).at(-1);
  // do not duplicate identical days, so the file does not bloat
  if (last && JSON.stringify(log[last]) === JSON.stringify(u.tasks)) delete log[day];
  else log[day] = structuredClone(u.tasks);
  if (keepDays(u)) { // keep the last of the older ones: the stored period starts from it
    const cutoff = dayAt(-keepDays(u));
    for (const old of days.filter((d) => d < cutoff).slice(0, -1)) {
      delete log[old];
      storage.saveDay(user, old);
    }
  }
  storage.saveDay(user, day, log[day]);
  save(user);
}

function view(user) {
  const current = list(user);
  if (!shift && db[user].tasks === current && !('copy' in db[user])) remember(user);
  const day = today();
  const paused = pausedIds(current, day);
  return { tasks: current.map((t) => ({ id: t.id, name: t.name, daily: t.daily, every: t.every, weekdays: t.weekdays, level: t.level, deferred: paused.has(t.id), date: t.date, time: t.time, note: t.note, done: isDone(t, day) })) };
}

// Undo/redo history, stored in the database so that it survives a restart
const history = {};
const historyOf = (user) => (history[user] ||= storage.loadHistory(user) || { undo: [], redo: [] });
// Other days are computed on a copy, nothing is changed.
// The future is built from the current list, the past from the latest snapshot for that day.
const dayAt = (days) => { shift = days; const d = today(); shift = 0; return d; };
const firstDay = (user) => { // earliest day in history (0 or negative)
  const first = Object.keys(db[user].log || {}).sort()[0];
  const min = first ? Math.round((Date.parse(first) - Date.parse(today())) / 86400000) : 0;
  return keepDays(db[user]) ? Math.max(min, -keepDays(db[user])) : min;
};
// What a future day's view may change: tasks planned for that day. Deleting or dragging takes subtasks along,
// so none of them may be active before that day.
const editableIds = (tasks, day) => new Set(tasks
  .filter((t, i) => t.date === day && tasks.slice(i + 1, i + size(tasks, i)).every((s) => s.date >= day))
  .map((t) => t.id));

// for the calendar: how many tasks were finished on each past day of the history
function calendarInfo(user, tz) {
  useZone(user, tz);
  list(user);
  const day = today();
  const done = {};
  for (const [date, tasks] of Object.entries(db[user].log || {})) {
    const count = date < day ? tasks.filter((t) => t.done_on === date).length : 0;
    if (count) done[date] = count;
  }
  return { today: day, min: firstDay(user), done };
}

// the saved list of a past day: the latest snapshot made on or before it
function pastTasks(u, days) {
  const day = dayAt(days);
  const key = Object.keys(u.log || {}).filter((d) => d <= day).sort().at(-1);
  return key ? u.log[key] : [];
}

function simulate(user, days) {
  list(user);
  const real = db[user];
  const min = firstDay(user);
  let tasks = real.tasks;
  if (days < 0) {
    tasks = pastTasks(real, days);
  }
  db[user] = { tasks: days > 0 ? futureTasks(real, dayAt(days)) : structuredClone(tasks), copy: true };
  shift = days;
  try {
    const result = { ...view(user), min };
    if (days > 0) {
      const editable = editableIds(real.tasks, today());
      for (const t of result.tasks) t.editable = editable.has(t.id);
    }
    return result;
  } finally {
    db[user] = real;
    shift = 0;
  }
}

// The step that undo or redo takes. A step has the list, the plan of a day, or both.
// Today passes over pure plan changes; a future day sees only the changes made on it.
function findStep(stack, day) {
  for (let i = stack.length - 1; i >= 0; i--) {
    const step = stack[i];
    if (step.tasks === undefined && step.day !== day) continue;
    return !day || step.day === day ? i : -1;
  }
  return -1;
}

// A future day's view can undo and redo only the changes made while viewing that same day
function otherDay(user, offset) {
  const view = simulate(user, offset);
  const h = historyOf(user);
  const day = dayAt(offset);
  return { ...view, ...prefs(db[user]), canUndo: findStep(h.undo, day) >= 0, canRedo: findStep(h.redo, day) >= 0 };
}

function apply(user, data) {
  useZone(user, data.tz);
  const offset = Math.min(Math.max(Math.trunc(data.offset) || 0, -36500), 365);
  if (data.action === 'settings') {
    list(user);
    Object.assign(db[user], cleanSettings(data));
    // own notes and advice; until the first change the built-in ones are shown
    if (Array.isArray(data.tips)) {
      db[user].tips = cleanTips(data.tips);
    }
    if (data.toured === true) db[user].toured = true; // the tour has been offered
    remember(user);
    if (offset) return otherDay(user, Math.max(offset, firstDay(user)));
  }
  // a task of a past day can be copied to the end of today's list
  if (data.action === 'copy' && offset < 0) {
    const tasks = list(user);
    const block = copyBlock(pastTasks(db[user], offset), data.id);
    if (block.length) {
      const h = historyOf(user);
      h.undo.push({ tasks: JSON.stringify(tasks) });
      if (h.undo.length > 50) h.undo.shift();
      h.redo = [];
      tasks.push(...block);
      save(user);
      storage.saveHistory(user, h);
      view(user); // updates today's snapshot
    }
    return otherDay(user, offset);
  }
  // other days are read-only, except for planning a future one
  const planning = offset > 0 && ['add', 'rename', 'schedule', 'duplicate', 'delete', 'place', 'undo', 'redo'].includes(data.action);
  if (offset && !planning) return otherDay(user, offset);
  const h = historyOf(user);
  list(user);
  const day = planning ? dayAt(offset) : undefined; // the future day the change is made from
  if (planning) { // adding is always allowed
    // every task can be moved on a future day: this changes only the plan of that day
    const allowed = data.action === 'undo' || data.action === 'redo' ? findStep(h[data.action], day) >= 0
      : data.action === 'add' || data.action === 'place' || editableIds(db[user].tasks, day).has(data.id);
    if (!allowed) return otherDay(user, offset);
    // only the time of a planned task can be set: it stays on its day
    if (data.action === 'schedule') data = { ...data, date: day };
  }
  const before = JSON.stringify(db[user].tasks);
  let result;
  if (data.action === 'undo' || data.action === 'redo') {
    const from = h[data.action];
    const to = data.action === 'undo' ? h.redo : h.undo;
    const i = findStep(from, day);
    if (i >= 0) {
      const [step] = from.splice(i, 1);
      const back = { day: step.day };
      if (step.tasks !== undefined) {
        back.tasks = before;
        db[user].tasks = JSON.parse(step.tasks);
      }
      if (step.plan !== undefined && step.day > today()) { // a day that has come has no plan
        const plans = (db[user].plans ||= {});
        back.plan = JSON.stringify(plans[step.day] || []);
        plans[step.day] = JSON.parse(step.plan);
      }
      to.push(back);
      save(user);
      storage.saveHistory(user, h);
    }
    result = change(user, { action: 'list' });
  } else if (planning && data.action === 'place') {
    const u = db[user];
    const shown = futureTasks(u, day);
    const was = JSON.stringify(shown);
    applyChange(shown, data, day);
    if (JSON.stringify(shown) !== was) {
      const moves = u.plans?.[day] || [];
      h.undo.push({ plan: JSON.stringify(moves), day });
      if (h.undo.length > 50) h.undo.shift();
      h.redo = [];
      (u.plans ||= {})[day] = [...moves.filter((m) => m.id !== data.id), moveOf(shown, data.id)].slice(-200);
      save(user);
      storage.saveHistory(user, h);
    }
  } else {
    // a task added on a rearranged day has to appear where it was put on that day
    const shown = planning && ['add', 'duplicate'].includes(data.action) && movesUntil(db[user], day).length
      ? futureTasks(db[user], day) : null;
    // the newer move wins: moving a task today cancels what was planned for it
    if (!planning && data.action === 'place') {
      for (const moves of Object.values(db[user].plans || {})) moves.splice(0, moves.length, ...moves.filter((m) => m.id !== data.id));
    }
    const known = new Set(db[user].tasks.map((t) => t.id));
    result = change(user, data, day);
    let plan;
    const added = shown && db[user].tasks.find((t) => !known.has(t.id));
    if (added) {
      const seen = new Set(shown.map((t) => t.id));
      applyChange(shown, data, day, day);
      const copy = shown.find((t) => !seen.has(t.id));
      if (copy) {
        const u = db[user];
        const moves = u.plans?.[day] || [];
        plan = JSON.stringify(moves);
        (u.plans ||= {})[day] = [...moves, { ...moveOf(shown, copy.id), id: added.id }].slice(-200);
        save(user);
      }
    }
    if (JSON.stringify(db[user].tasks) !== before) {
      h.undo.push({ tasks: before, day, plan });
      if (h.undo.length > 50) h.undo.shift();
      h.redo = [];
      storage.saveHistory(user, h);
    }
  }
  // stay on the day being viewed: the change is already in the real list
  if (planning) return otherDay(user, offset);
  return { ...result, ...prefs(db[user]), min: firstDay(user), canUndo: findStep(h.undo) >= 0, canRedo: findStep(h.redo) >= 0 };
}

// Make sure the request really comes from Telegram
function userFrom(initData) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');
  const check = [...params].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  const sign = crypto.createHmac('sha256', secret).update(check).digest();
  const given = Buffer.from(hash || '', 'hex');
  // constant-time comparison: the response time does not reveal how much of the signature matched
  const valid = given.length === sign.length && crypto.timingSafeEqual(given, sign);
  const fresh = Date.now() / 1000 - params.get('auth_date') < 86400;
  return valid && fresh ? String(JSON.parse(params.get('user')).id) : null;
}

const FEEDBACK_PER_DAY = 5;
// forwards a user's feedback to the admin; returns the text to show to the user
async function sendFeedback(from, text) {
  const clean = String(text || '').trim().slice(0, 2000);
  const user = String(from.id);
  useZone(user);
  const t = tr(user);
  if (!ADMIN_ID) return { ok: false, message: t('noFeedback') };
  if (!clean) return { ok: false, message: t('emptyFeedback') };
  const day = today();
  const u = db[user];
  const count = u.feedback?.day === day ? u.feedback.count : 0;
  if (count >= FEEDBACK_PER_DAY) return { ok: false, message: t('feedbackLimit') };
  u.feedback = { day, count: count + 1 }; // counted before sending, so parallel requests cannot pass the limit
  save(user);
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ') || 'Без имени';
  const author = `${name}${from.username ? ' @' + from.username : ''} (ID ${user})`;
  // plain text without parse_mode: nothing in the message is treated as markup
  await tg('sendMessage', { chat_id: ADMIN_ID, text: `💬 Отзыв от ${author}\n\n${clean}` });
  return { ok: true, message: t('feedbackSent') };
}

// Styles and scripts of the page. Only the files found at startup are served,
// so a request path can never point outside of these folders.
const TYPES = { css: 'text/css', js: 'text/javascript' };
const ASSETS = new Set(['/i18n.js', '/dancer.js',
  ...Object.keys(TYPES).flatMap((dir) => fs.readdirSync(file('public/' + dir)).map((name) => `/${dir}/${name}`))]);

http.createServer((req, res) => {
  const asset = req.url.split('?')[0];
  if (req.method === 'GET' && ASSETS.has(asset)) {
    // no-cache: after an update the page must not run with files of the previous version
    res.writeHead(200, { 'Content-Type': `${TYPES[asset.split('.').pop()]}; charset=utf-8`, 'Cache-Control': 'no-cache' });
    return fs.createReadStream(file('public' + asset)).pipe(res);
  }
  // the optional mascot model is a local file that is not kept in the repository
  if (req.method === 'GET' && req.url.split('?')[0] === '/mascot.glb') {
    const model = file('public/mascot.glb');
    if (!fs.existsSync(model)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Cache-Control': 'max-age=86400' });
    return fs.createReadStream(model).pipe(res);
  }
  if (req.method === 'POST' && req.url === '/events') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
    req.on('end', () => {
      try {
        const user = userFrom(JSON.parse(body).initData);
        if (!user) return res.writeHead(401).end();
        subscribe(user, res);
      } catch (e) { console.error(e.message); res.writeHead(400).end(); }
    });
    return;
  }
  if (req.method === 'POST' && req.url === '/api') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const user = userFrom(data.initData);
        if (!user) return res.writeHead(401).end();
        if (data.action === 'list') {
          const code = JSON.parse(new URLSearchParams(data.initData).get('user')).language_code;
          if (greet(user, code)) {
            enqueue(user, () => setChatLang(user));
            reportNewUser(user, db[user].lang).catch((e) => console.error(e.message));
          }
        }
        seen(user);
        // the device already shows this version: there is nothing to send
        const same = data.action === 'list' && !data.offset && data.version && data.version === versionOf(user, data.tz);
        const result = same ? { same: true }
          : data.action === 'feedback'
          ? await sendFeedback(JSON.parse(new URLSearchParams(data.initData).get('user')), data.text)
          : data.action === 'calendar' ? calendarInfo(user, data.tz)
          : data.action === 'translate' ? { text: await toEnglish(data.text) }
          : apply(user, data);
        if (data.action === 'settings' && LANGS.includes(data.lang)) enqueue(user, () => setChatLang(user));
        if (result.tasks) {
          result.version = versionOf(user);
          if (data.action !== 'list') announce(user); // tell the other devices
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (e) { console.error(e.message); res.writeHead(400).end(); }
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(file('public/index.html')).pipe(res);
}).listen(PORT, () => console.log(`Сервер запущен, порт ${PORT}, сборка ${BUILD}`));

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const json = await r.json();
  if (!json.ok) throw new Error(json.description);
  return json.result;
}

const LIST_BTN = '📋 Список';
const hasApp = URL_APP.startsWith('https://') && !URL_APP.includes('ваш');

const menuButton = (t) => ({ type: 'web_app', text: t('appName'), web_app: { url: URL_APP } });
const commands = (t) => [['add', 'cmdAdd'], ['list', 'cmdList'], ['listpc', 'cmdListPc'], ['backup', 'cmdBackup'], ['stats', 'cmdStats'], ['help', 'cmdHelp']]
  .map(([command, key]) => ({ command, description: t(key) }));

// the command menu and the app button of one chat follow the chosen language
async function setChatLang(user) {
  useZone(user);
  const t = tr(user);
  await tg('setMyCommands', { scope: { type: 'chat', chat_id: user }, commands: commands(t) });
  if (hasApp) await tg('setChatMenuButton', { chat_id: user, menu_button: menuButton(t) });
}

// characters per line in the chat list; lower a value if lines still wrap on that device
const PHONE_WIDTH = 30;
const PC_WIDTH = 60;

// splits text by words; "used" is the room already taken on the first line
function wrap(text, width, used = 0) {
  const max = Math.max(width, 12);
  const lines = [''];
  for (let word of text.split(/\s+/).filter(Boolean)) {
    for (;;) {
      const room = max - (lines.length === 1 ? used : 0);
      const line = lines.at(-1);
      const joined = line ? `${line} ${word}` : word;
      if (joined.length <= room) { lines[lines.length - 1] = joined; break; }
      if (line) { lines.push(''); continue; }
      lines[lines.length - 1] = word.slice(0, room); // a very long word is cut
      word = word.slice(room);
      lines.push('');
    }
  }
  return lines;
}

// The list as text; a long one is split into several messages
function textList(user, width = PHONE_WIDTH) {
  useZone(user);
  const escape = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const date = formatter(tr(user)('locale'), { timeZone: zone, weekday: 'short', day: 'numeric', month: 'long' })
    .format(new Date());
  const header = `<b>${date[0].toUpperCase() + date.slice(1)}</b>\n\n`;
  const parts = [''];
  const tasks = list(user);
  const day = today();
  const paused = pausedIds(tasks, day);
  const open = (t) => !isDone(t, day) && !paused.has(t.id);

  // next task (shown in bold), same as in the Mini App
  let n = tasks.findIndex(open);
  for (let j = n + 1; n >= 0 && j < tasks.length && tasks[j].level > tasks[n].level; j++) {
    if (open(tasks[j])) n = j;
  }

  const shown = []; // for each level: whether the task on it made it into the list
  const rows = [];
  tasks.forEach((t, i) => {
    const visible = t.done_on >= day ? isDone(t, day) || open(t) : open(t);
    shown.length = t.level;
    shown[t.level] = visible;
    if (!visible) return;
    const depth = shown.slice(0, t.level).filter(Boolean).length;
    const done = isDone(t, day);
    // wrap the name by hand, because Telegram has no hanging indent
    const stamp = t.time ? t.time.length + 3 : 0;
    const pieces = wrap(t.name, width - depth * 5, stamp).map((piece) => {
      const text = escape(piece);
      if (done) return `<s>${text}</s>`;
      return i === n ? `<b><u>${text}</u></b>` : text;
    });
    // a done task is fully struck through; Telegram cannot strike monospace text, so it is not used
    if (t.time) pieces[0] = done ? `<s>[${t.time}] </s>${pieces[0]}` : `[<code>${t.time}</code>] ${pieces[0]}`;
    rows.push({ depth, mark: done ? '✅' : i === n ? '👉' : '▫️', pieces });
  });
  // tree lines: go bottom-up to know whether there are siblings below on each level
  const below = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const { depth } = rows[i];
    let prefix = '';
    for (let d = 1; d < depth; d++) prefix += below[d] ? '│\u2003' : '\u2003\u2003';
    // continuation lines keep the tree lines and start where the text starts
    // a task with subtasks also gets a line leading down to them
    const hasChild = rows[i + 1]?.depth > depth;
    const own = depth ? `\u2002${prefix}${below[depth] ? '│\u2003' : '\u2003\u2003'}` : (hasChild ? '\u2002' : '');
    const next = own + (hasChild ? '│\u2002' : '\u2003\u2002');
    if (depth) prefix = `\u2002${prefix}${below[depth] ? '├' : '└'} `;
    const { mark, pieces } = rows[i];
    rows[i].text = `${prefix}${mark} ${pieces.join(`\n${next}`)}\n`;
    below[depth] = true;
    below.length = depth + 1;
  }
  for (const { text } of rows) {
    if (parts.at(-1).length + text.length > 3500) parts.push('');
    parts[parts.length - 1] += text;
  }
  parts[0] = header + (parts[0] || tr(user)('nothingToday'));
  return parts;
}

// Backup: a plain JSON file with the user's own data, sent to their chat
const BACKUP_HOUR = 9; // automatic backups are sent after this hour, user's local time

// returns null when an automatic backup is not needed
function makeBackup(user, manual) {
  useZone(user);
  const u = db[user];
  const day = today();
  if (!manual) {
    const every = backupEvery(u);
    const hour = Number(formatter('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    if (!every || hour < BACKUP_HOUR) return null;
    if (u.backupAt && (Date.parse(day) - Date.parse(u.backupAt)) / 86400000 < every) return null;
  }
  const tasks = list(user);
  const log = u.log || {};
  if (!manual && !tasks.length && !Object.keys(log).length && !u.tips?.length) return null;
  const p = prefs(u);
  const settings = {
    backup: p.backup, lang: u.lang, checkStyle: p.checkStyle, notify: p.notify, fold: p.fold,
    zoneTint: p.zoneTint, pausedButton: p.pausedButton, grip: p.grip, mascot: p.mascot, music: p.music,
  };
  const hash = crypto.createHash('sha256').update(JSON.stringify([tasks, u.tips, settings, u.plans])).digest('hex');
  if (!manual && hash === u.backupHash) return null; // nothing changed since the last one
  const json = JSON.stringify({ version: 1, date: day, timezone: zone, keep: keepDays(u), settings, tips: u.tips, plans: u.plans, tasks, log }, null, 1);
  return { day, hash, json };
}

async function sendBackup(user, manual = false, label = 'backup') {
  const backup = makeBackup(user, manual);
  if (!backup) return;
  const form = new FormData();
  form.append('chat_id', user);
  form.append('disable_notification', 'true');
  form.append('document', new Blob([backup.json], { type: 'application/json' }), `todo-${label}-${backup.day}.json`);
  const r = await (await fetch(`https://api.telegram.org/bot${TOKEN}/sendDocument`, { method: 'POST', body: form })).json();
  if (!r.ok) throw new Error(r.description);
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

// Reminders: a chat message when the time of a task comes (the user's local time)
function takeReminders(user) {
  useZone(user);
  const u = db[user];
  if (u.notify === false) return [];
  const [h, m] = formatter('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date()).split(':').map(Number);
  const day = today();
  const sent = u.reminded?.day === day ? u.reminded.keys : [];
  const key = (t) => `${t.id}@${t.time}`; // a changed time reminds again
  const tasks = due(list(user), day, h * 60 + m).filter((t) => !sent.includes(key(t)));
  if (tasks.length) {
    // marked before sending: a failed message is not repeated on every check
    u.reminded = { day, keys: [...sent, ...tasks.map(key)] };
    save(user);
  }
  return tasks;
}

function remind() {
  for (const user of storage.userIds()) {
    try {
      for (const { time, name } of takeReminders(user)) {
        enqueue(user, () => tg('sendMessage', { chat_id: user, text: `⏰ ${time} — ${name}` }));
      }
    } catch (e) { console.error('Reminder failed: ' + e.message); }
  }
}

// Restore: the user sends a backup file back and confirms the replacement
const MAX_BACKUP = 5 * 1024 * 1024;
const pending = new Map(); // user -> parsed backup waiting for confirmation

// A file from the chat is untrusted: only known fields with expected values get into the list
// (the Mini App puts some of them into HTML)
function cleanTasks(tasks) {
  if (!Array.isArray(tasks)) throw new Error('not a list');
  const match = (x, re) => (typeof x === 'string' && re.test(x) ? x : undefined);
  const day = (x) => match(x, /^\d{4}-\d{2}-\d{2}$/);
  return tasks.map((t) => {
    if (typeof t?.name !== 'string' || !t.name.trim()) throw new Error('task without a name');
    const weekdays = Array.isArray(t.weekdays) ? [1, 2, 3, 4, 5, 6, 0].filter((d) => t.weekdays.includes(d)) : [];
    return {
      id: match(t.id, /^[\w-]{1,64}$/) || crypto.randomUUID(),
      name: t.name.trim().slice(0, 100),
      note: typeof t.note === 'string' ? t.note.slice(0, 2000) : undefined,
      level: [1, 2, 3].includes(t.level) ? t.level : 0,
      daily: t.daily === true,
      done_on: day(t.done_on) || null,
      deferred: t.deferred === true || undefined,
      resumed: day(t.resumed),
      date: day(t.date),
      time: match(t.time, /^\d{2}:\d{2}$/),
      every: Number.isInteger(t.every) && t.every >= 1 && t.every <= 7 ? t.every : undefined,
      weekdays: weekdays.length ? weekdays : undefined,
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
  useZone(user);
  const before = JSON.stringify(list(user));
  const u = db[user];
  u.tasks = backup.tasks;
  u.log = backup.log;
  u.plans = backup.plans; // the old plans belong to the old list
  Object.assign(u, backup.settings);
  if (backup.tips !== undefined) u.tips = backup.tips; // otherwise the current ones stay
  storage.replaceLog(user, u.log);
  save(user);
  const h = historyOf(user);
  h.undo = [{ tasks: before }]; // the list can be brought back with the undo button
  h.redo = [];
  storage.saveHistory(user, h);
}

const buttons = (t) => ({ inline_keyboard: [[{ text: t('phone'), callback_data: 'list' },
  { text: t('pc'), callback_data: 'listpc' }],
  [{ text: t('helpButton'), callback_data: 'help' }, { text: t('statsButton'), callback_data: 'stats' }]] });

// Updates of one user are handled strictly in the order they arrived,
// different users do not wait for each other.
const queues = new Map(); // user -> promise of the last queued task
function enqueue(user, task) {
  const next = (queues.get(user) || Promise.resolve())
    .then(task)
    .catch((e) => console.error(e.message)); // a failed task must not stop the queue
  queues.set(user, next);
  next.then(() => { if (queues.get(user) === next) queues.delete(user); });
}

// q: the pressed button under a message (if any), m: the message itself
async function handleUpdate(user, q, m) {
  useZone(user);
  const t = tr(user);
  const send = (text, extra = {}) => tg('sendMessage', { chat_id: m.chat.id, text, ...extra });
  const sendStats = () => {
    const own = ownStats(user);
    if (!isAdmin(user)) return send(own, { reply_markup: buttons(t) });
    const rows = [...buttons(t).inline_keyboard, ...alertButton(alertsOn()).inline_keyboard];
    const all = statsText();
    useZone(user);
    return send(`${own}\n\n${all}`, { reply_markup: { inline_keyboard: rows } });
  };
  const sendHelp = () => send(t('help'), { parse_mode: 'HTML', reply_markup: buttons(t) });
  const sendList = async (width) => {
    const parts = textList(user, width);
    for (const [i, part] of parts.entries()) {
      await send(part, { parse_mode: 'HTML', ...(i === parts.length - 1 && { reply_markup: buttons(t) }) });
    }
  };

  if (q) {
    await tg('answerCallbackQuery', { callback_query_id: q.id }).catch(console.error);
    if (q.data === 'restore' || q.data === 'cancel') {
      const waiting = pending.get(user);
      // the buttons work once and only for the file they were sent for
      const valid = waiting && waiting.message === m.message_id;
      await tg('editMessageReplyMarkup', { chat_id: m.chat.id, message_id: m.message_id }).catch(console.error);
      if (!valid) await send(t('stale'));
      else {
        pending.delete(user);
        if (q.data === 'cancel') await send(t('restoreCancelled'));
        else {
          await sendBackup(user, true, 'before-restore'); // if this fails, nothing is replaced
          restore(user, waiting.backup);
          if (waiting.backup.settings.lang) await setChatLang(user).catch((e) => console.error(e.message));
          const restored = tr(user); // the language may have changed
          await send(restored('restored'), { reply_markup: buttons(restored) });
        }
      }
    }
    if (q.data === 'alerts' && isAdmin(user)) {
      const on = !alertsOn();
      db[user].userAlerts = on;
      save(user);
      // only this button changes, the others under the message stay
      const rows = (m.reply_markup?.inline_keyboard || [[]]).map((row) =>
        (row[0]?.callback_data === 'alerts' ? alertButton(on).inline_keyboard[0] : row));
      await tg('editMessageReplyMarkup', { chat_id: m.chat.id, message_id: m.message_id, reply_markup: { inline_keyboard: rows } }).catch(console.error);
    }
    if (q.data === 'list') await sendList(PHONE_WIDTH);
    if (q.data === 'listpc') await sendList(PC_WIDTH);
    if (q.data === 'help') await sendHelp();
    if (q.data === 'stats') await sendStats();
  } else if (m.document) {
    // other files stay in the chat as notes
    if (m.document.file_name?.toLowerCase().endsWith('.json')) {
      const backup = await readBackup(m.document).catch((e) => console.error('Restore: ' + e.message));
      if (!backup) await send(t('badFile'));
      else {
        const warning = backup.tips || Object.keys(backup.settings).length > 1 ? `\n${t('tipsReplaced')}` : '';
        const sent = await send(t('confirmRestore', { date: backup.date, n: backup.tasks.length }) + warning,
          { reply_markup: { inline_keyboard: [[{ text: t('replace'), callback_data: 'restore' }, { text: t('cancel'), callback_data: 'cancel' }]] } });
        pending.set(user, { backup, message: sent.message_id });
      }
    }
  } else if (m.text === LIST_BTN || m.text === '/list') {
    await sendList(PHONE_WIDTH);
  } else if (/^\/add(\s|$)/.test(m.text)) {
    const task = parseTask(m.text.slice('/add'.length));
    if (!task.name) await send(t('addHow'));
    else {
      apply(user, { action: 'add', ...task }); // the same path as in the Mini App, so it can be undone there
      await send(t('added', { name: task.name.slice(0, 100) + (task.time ? ` (${task.time})` : '') }), { reply_markup: buttons(t) });
    }
  } else if (m.text === '/help') {
    await sendHelp();
  } else if (m.text === '/backup') {
    await sendBackup(user, true);
  } else if (m.text === '/stats') {
    await sendStats();
  } else if (m.text === '/id') {
    await send(t('yourId', { id: user }));
  } else if (/^\/feedback(\s|$)/.test(m.text)) {
    const text = m.text.slice('/feedback'.length).trim();
    if (!text) await send(t('feedbackHow'));
    else await send((await sendFeedback(m.from, text)).message);
  } else if (m.text === '/listpc') {
    await sendList(PC_WIDTH);
  } else if (m.text.startsWith('/') || m.text === '🗑 Очистить') {
    await send(t('keyboardRemoved'), { reply_markup: { remove_keyboard: true } });
    await send(t('addHint'), { reply_markup: buttons(t) });
  }
  // plain text stays in the chat as a note: the bot does not reply
}

async function bot() {
  let offset = 0;
  const t = translator(DEFAULT); // defaults for chats that have not chosen a language
  if (hasApp) await tg('setChatMenuButton', { menu_button: menuButton(t) }).catch(console.error);
  await tg('setMyCommands', { commands: commands(t) }).catch(console.error);
  for (;;) {
    try {
      const updates = await tg('getUpdates',
        { offset, timeout: 30, allowed_updates: ['message', 'callback_query'] });
      for (const u of updates) {
        offset = u.update_id + 1;
        const q = u.callback_query; // a button under a message was pressed
        const m = q ? q.message : u.message;
        if (!m || m.chat.type !== 'private' || (!q && !m.text && !m.document)) continue;
        const user = String(q ? q.from.id : m.from.id);
        // not awaited: the next update must not wait; a command may have changed the list
        const from = q ? q.from : m.from;
        enqueue(user, async () => {
          if (greet(user, from.language_code)) {
            await setChatLang(user).catch((e) => console.error(e.message));
            await reportNewUser(user, db[user].lang).catch((e) => console.error(e.message));
          }
          seen(user);
          await handleUpdate(user, q, m).finally(() => announce(user));
        });
      }
    } catch (e) {
      console.error(e.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}
bot();
autoBackup();
setInterval(autoBackup, 10 * 60 * 1000);
remind();
setInterval(remind, 30 * 1000);
