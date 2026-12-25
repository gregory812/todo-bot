const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const openStorage = require('./storage');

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
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
};
// switches to the user's zone; a zone sent by the Mini App is remembered for the chat
function useZone(user, tz) {
  const u = (db[user] ||= storage.loadUser(user) || { tasks: [] });
  if (validZone(tz) && u.tz !== tz) { u.tz = tz; save(user); }
  zone = validZone(u.tz) ? u.tz : TZ;
}
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(Date.now() + shift * 86400000));

storage.importJson(file('tasks.json'), today());

function list(user) {
  const u = db[user]; // loaded by useZone()
  // finished one-off tasks live until the end of the day; their subtasks move up into the freed place
  const kept = [];
  const removed = []; // levels of removed ancestors of the current task
  for (const t of u.tasks) {
    t.level ||= 0;
    while (removed.length && removed.at(-1) >= t.level) removed.pop();
    if (!t.daily && t.done_on && t.done_on < today()) {
      removed.push(t.level);
      continue;
    }
    t.level -= removed.length;
    kept.push(t);
  }
  u.tasks = kept;
  for (const t of u.tasks) {
    t.id ||= crypto.randomUUID();
    if (t.weekday != null) { t.weekdays = [t.weekday]; delete t.weekday; } // migrate data from the previous version
  }
  return u.tasks;
}

// number of rows a task occupies together with its subtasks
const size = (tasks, i) => {
  let n = 1;
  while (i + n < tasks.length && tasks[i + n].level > tasks[i].level) n++;
  return n;
};
// daily means repeating; every = every N days, weekdays = on these weekdays (0 = Sunday)
// a repeating task stays checked only on the day it was completed
const isDone = (t) => (t.daily ? t.done_on >= today() : !!t.done_on);

// paused: postponed by hand or scheduled for the future (the task itself or its parent)
const planned = (t) => {
  if (t.date) return t.date > today();
  if (!t.daily || isDone(t) || t.resumed === today()) return false;
  if (t.weekdays) return !t.weekdays.includes(new Date(today()).getUTCDay());
  // interval: wait until enough days have passed since completion
  return !!t.done_on && (Date.parse(today()) - Date.parse(t.done_on)) / 86400000 < (t.every || 1);
};
const pausedIds = (tasks) => {
  const paused = new Set();
  let waiting = Infinity; // level of the future-dated task whose group we are inside
  for (const t of tasks) {
    if (t.level <= waiting) waiting = Infinity;
    if (planned(t) && waiting === Infinity) waiting = t.level;
    if (t.deferred || waiting !== Infinity) paused.add(t.id);
  }
  return paused;
};

function change(user, { action, id, name, daily, sub, beforeId, parentId, level: wanted, atStart, every, weekdays, date, time, note }, planDate) {
  const tasks = list(user);
  const clean = String(name || '').trim().slice(0, 100);
  const i = tasks.findIndex((t) => t.id === id);
  const task = tasks[i];

  if (action === 'add' && clean) {
    const item = { id: crypto.randomUUID(), name: clean, daily: !!daily, done_on: null, level: 0 };
    if (planDate) Object.assign(item, { daily: false, date: planDate }); // added while viewing a future day
    if (!task) {
      if (atStart) tasks.unshift(item);
      else tasks.push(item);
    } else if (sub) {
      item.level = Math.min(task.level + 1, 3);
      item.deferred = !!task.deferred; // a subtask of a postponed task is postponed too
      tasks.splice(atStart ? i + 1 : i + size(tasks, i), 0, item);
    } else {
      // task of the same level: after the selected one and all its subtasks
      item.level = task.level;
      tasks.splice(i + size(tasks, i), 0, item);
    }
  }
  if (task) {
    if (action === 'toggle') task.done_on = isDone(task) ? null : today();
    if (action === 'rename' && clean) {
      task.name = clean;
      if (typeof note === 'string') task.note = note.trim().slice(0, 2000) || undefined;
    }
    if (action === 'delete') tasks.splice(i, size(tasks, i));
    if (action === 'defer') { // postpone or resume together with subtasks
      const deferred = !pausedIds(tasks).has(task.id);
      for (const t of tasks.slice(i, i + size(tasks, i))) {
        t.deferred = deferred;
        if (!deferred && t.date > today()) delete t.date; // "play" cancels waiting for the date
        if (!deferred) t.resumed = today(); // and wakes a weekday task for today
        else delete t.resumed;
      }
    }
    if (action === 'place') {
      const block = tasks.splice(i, size(tasks, i));
      const p = tasks.findIndex((t) => t.id === parentId);
      let j, level;
      if (p >= 0) { // dropped onto a task: becomes its last subtask
        j = p + size(tasks, p);
        level = Math.min(tasks[p].level + 1, 3);
      } else { // dropped between rows: takes the level of the row below
        j = tasks.findIndex((t) => t.id === beforeId);
        if (j < 0) j = tasks.length;
        const min = tasks[j]?.level || 0;
        const max = j ? Math.min(tasks[j - 1].level + 1, 3) : 0;
        level = Math.max(min, Math.min(Number(wanted) || 0, max));
      }
      const delta = level - task.level;
      for (const t of block) t.level = Math.min(t.level + delta, 3);
      tasks.splice(j, 0, ...block);
    }
    if (action === 'schedule') { // date and/or time
      const valid = (x, re) => (re.test(x || '') ? x : undefined);
      task.date = valid(date, /^\d{4}-\d{2}-\d{2}$/);
      task.time = valid(time, /^\d{2}:\d{2}/)?.slice(0, 5);
      if (task.date) { // a date replaces repetition
        const done = isDone(task);
        delete task.every;
        delete task.weekdays;
        task.daily = false;
        task.done_on = done ? today() : null;
      }
    }
    if (action === 'repeat') {
      if (every === undefined && weekdays === undefined) delete task.time; // the "turn off" button
      const done = isDone(task);
      const last = task.daily ? task.done_on : null;
      delete task.every;
      delete task.weekdays;
      delete task.date;
      if (Number.isInteger(every) && every >= 1 && every <= 7) task.every = every;
      else if (Array.isArray(weekdays)) {
        const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => weekdays.includes(d)); // starting from Monday
        if (days.length) task.weekdays = days;
      }
      task.daily = task.every !== undefined || task.weekdays !== undefined;
      task.done_on = done ? today() : task.daily ? last : null;
    }
  }
  save(user);
  return view(user);
}

// how often the backup is sent to the chat, in days (0 = never)
const backupEvery = (u) => u.backupEvery ?? 1;
const prefs = (u) => ({ keep: keepDays(u), backup: backupEvery(u), toured: !!u.toured, feedback: !!ADMIN_ID });

// daily snapshot: the last state of the list; keep = days to store (0 = whole history)
const keepDays = (u) => u.keep ?? 90;
function remember(user) {
  const u = db[user];
  const log = (u.log ||= {});
  const days = Object.keys(log).sort();
  const last = days.filter((d) => d < today()).at(-1);
  // do not duplicate identical days, so the file does not bloat
  if (last && JSON.stringify(log[last]) === JSON.stringify(u.tasks)) delete log[today()];
  else log[today()] = structuredClone(u.tasks);
  if (keepDays(u)) { // keep the last of the older ones: the stored period starts from it
    const cutoff = dayAt(-keepDays(u));
    for (const day of days.filter((d) => d < cutoff).slice(0, -1)) {
      delete log[day];
      storage.saveDay(user, day);
    }
  }
  storage.saveDay(user, today(), log[today()]);
  save(user);
}

function view(user) {
  const current = list(user);
  if (!shift && db[user].tasks === current && !('copy' in db[user])) remember(user);
  const paused = pausedIds(current);
  return { tasks: current.map((t) => ({ id: t.id, name: t.name, daily: t.daily, every: t.every, weekdays: t.weekdays, level: t.level, deferred: paused.has(t.id), date: t.date, time: t.time, note: t.note, done: isDone(t) })) };
}

// Undo/redo history (kept in memory until restart)
const history = {};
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

function simulate(user, days) {
  list(user);
  const real = db[user];
  const min = firstDay(user);
  let tasks = real.tasks;
  if (days < 0) {
    const day = dayAt(days);
    const key = Object.keys(real.log || {}).filter((d) => d <= day).sort().at(-1);
    tasks = key ? real.log[key] : [];
  }
  db[user] = { tasks: structuredClone(tasks), copy: true };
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

// A future day's view can undo and redo only the changes made while viewing that same day
function otherDay(user, offset) {
  const view = simulate(user, offset);
  const h = history[user];
  const day = dayAt(offset);
  return { ...view, ...prefs(db[user]), canUndo: h?.undo.at(-1)?.day === day, canRedo: h?.redo.at(-1)?.day === day };
}

function apply(user, data) {
  useZone(user, data.tz);
  const offset = Math.min(Math.max(Math.trunc(data.offset) || 0, -36500), 365);
  if (data.action === 'settings') {
    list(user);
    if ([0, 7, 30, 90, 365].includes(data.keep)) db[user].keep = data.keep;
    if ([0, 1, 3, 7, 30].includes(data.backup)) db[user].backupEvery = data.backup;
    if (data.toured === true) db[user].toured = true; // the tour has been offered
    remember(user);
    if (offset) return otherDay(user, Math.max(offset, firstDay(user)));
  }
  // other days are read-only, except for planning a future one
  const planning = offset > 0 && ['add', 'rename', 'delete', 'place', 'undo', 'redo'].includes(data.action);
  if (offset && !planning) return otherDay(user, offset);
  const h = (history[user] ||= { undo: [], redo: [] });
  list(user);
  const day = planning ? dayAt(offset) : undefined; // the future day the change is made from
  if (planning) { // adding is always allowed
    const allowed = data.action === 'undo' || data.action === 'redo' ? h[data.action].at(-1)?.day === day
      : data.action === 'add' || editableIds(db[user].tasks, day).has(data.id);
    if (!allowed) return otherDay(user, offset);
  }
  const before = JSON.stringify(db[user].tasks);
  let result;
  if (data.action === 'undo' || data.action === 'redo') {
    const from = h[data.action];
    const to = data.action === 'undo' ? h.redo : h.undo;
    if (from.length) {
      const step = from.pop();
      to.push({ tasks: before, day: step.day });
      db[user].tasks = JSON.parse(step.tasks);
    }
    result = change(user, { action: 'list' });
  } else {
    result = change(user, data, day);
    if (JSON.stringify(db[user].tasks) !== before) {
      h.undo.push({ tasks: before, day });
      if (h.undo.length > 50) h.undo.shift();
      h.redo = [];
    }
  }
  // stay on the day being viewed: the change is already in the real list
  if (planning) return otherDay(user, offset);
  return { ...result, ...prefs(db[user]), min: firstDay(user), canUndo: h.undo.length > 0, canRedo: h.redo.length > 0 };
}

// Make sure the request really comes from Telegram
function userFrom(initData) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');
  const check = [...params].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  const sign = crypto.createHmac('sha256', secret).update(check).digest('hex');
  const fresh = Date.now() / 1000 - params.get('auth_date') < 86400;
  return sign === hash && fresh ? String(JSON.parse(params.get('user')).id) : null;
}

const FEEDBACK_PER_DAY = 5;
// forwards a user's feedback to the admin; returns the text to show to the user
async function sendFeedback(from, text) {
  const clean = String(text || '').trim().slice(0, 2000);
  if (!ADMIN_ID) return { ok: false, message: 'Отзывы пока не настроены.' };
  if (!clean) return { ok: false, message: 'Напишите текст отзыва.' };
  const user = String(from.id);
  useZone(user);
  const day = today();
  const u = db[user];
  const count = u.feedback?.day === day ? u.feedback.count : 0;
  if (count >= FEEDBACK_PER_DAY) return { ok: false, message: 'На сегодня лимит отзывов исчерпан, напишите завтра.' };
  u.feedback = { day, count: count + 1 }; // counted before sending, so parallel requests cannot pass the limit
  save(user);
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ') || 'Без имени';
  const author = `${name}${from.username ? ' @' + from.username : ''} (ID ${user})`;
  // plain text without parse_mode: nothing in the message is treated as markup
  await tg('sendMessage', { chat_id: ADMIN_ID, text: `💬 Отзыв от ${author}\n\n${clean}` });
  return { ok: true, message: 'Спасибо, отзыв отправлен!' };
}

http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const user = userFrom(data.initData);
        if (!user) return res.writeHead(401).end();
        const result = data.action === 'feedback'
          ? await sendFeedback(JSON.parse(new URLSearchParams(data.initData).get('user')), data.text)
          : apply(user, data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (e) { console.error(e.message); res.writeHead(400).end(); }
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(file('public/index.html')).pipe(res);
}).listen(PORT, () => console.log('Сервер запущен, порт ' + PORT));

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const json = await r.json();
  if (!json.ok) throw new Error(json.description);
  return json.result;
}

const LIST_BTN = '📋 Список';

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
  const date = new Intl.DateTimeFormat('ru-RU', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'long' })
    .format(new Date());
  const header = `<b>${date[0].toUpperCase() + date.slice(1)}</b>\n\n`;
  const parts = [''];
  const tasks = list(user);
  const paused = pausedIds(tasks);
  const open = (t) => !isDone(t) && !paused.has(t.id);

  // next task (shown in bold), same as in the Mini App
  let n = tasks.findIndex(open);
  for (let j = n + 1; n >= 0 && j < tasks.length && tasks[j].level > tasks[n].level; j++) {
    if (open(tasks[j])) n = j;
  }

  const shown = []; // for each level: whether the task on it made it into the list
  const rows = [];
  tasks.forEach((t, i) => {
    const visible = t.done_on >= today() ? isDone(t) || open(t) : open(t);
    shown.length = t.level;
    shown[t.level] = visible;
    if (!visible) return;
    const depth = shown.slice(0, t.level).filter(Boolean).length;
    const done = isDone(t);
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
  parts[0] = header + (parts[0] || 'На сегодня дел нет.');
  return parts;
}

// ONE-TIME IMPORT of a past day from a forwarded chat list (can be removed after use)
function importList(user, text) {
  useZone(user);
  list(user);
  if (db[user].imported) return null;
  const [header, ...lines] = text.split('\n');
  const format = new Intl.DateTimeFormat('ru-RU', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'long' });
  const ago = [...Array(14).keys()].map((n) => n + 1)
    .find((n) => format.format(new Date(Date.now() - n * 86400000)) === header.trim().toLowerCase());
  if (!ago) return null;
  const day = dayAt(-ago);
  const tasks = lines.flatMap((line) => {
    const m = line.match(/^([\s│├└]*)(✅|👉|▫️?|⬜)\s*(?:\[(\d\d:\d\d)\]\s*)?(.+)$/u);
    if (!m) return [];
    const level = m[1] ? Math.min(Math.max(Math.round((m[1].length - 1) / 2), 1), 3) : 0;
    return [{ id: crypto.randomUUID(), name: m[4].trim(), level, time: m[3], daily: false,
      done_on: m[2] === '✅' ? day : null }];
  });
  if (!tasks.length) return null;
  (db[user].log ||= {})[day] = tasks;
  db[user].imported = true;
  storage.saveDay(user, day, tasks);
  save(user);
  return { day, count: tasks.length };
}

const HELP = `<b>Список дел: справка</b>

<b>Чат</b>
/list или «📱 Список» — дела на сегодня для телефона
/listpc или «💻 Список» — то же для ПК
/backup — прислать бэкап (файл JSON без шифрования)
/feedback текст — отправить отзыв автору бота (он увидит ваше имя)
Чтобы восстановить список, отправьте боту файл бэкапа и подтвердите замену
/help или «❓ Справка» — эта справка
/start — показать кнопки заново
Обычные сообщения остаются заметками.

В списке: ✅ сделано сегодня, 👉 следующее дело, в скобках время.

<b>Приложение «Мои дела»</b> (кнопка у поля ввода)
• Галочка — отметить дело. Мигает следующее по очереди.
• Название — изменить и добавить описание (📝). Левая треть названия не реагирует на нажатие.
• ≡ или название — перетащить (на телефоне удержать).
• При перетаскивании: зона 1 — верхний уровень, зона 2 — второй, правая часть — по месту; наведите на дело, чтобы сделать подзадачей.
• Кнопка настроек дела — пауза, удаление, повтор через 1–7 дней или по дням недели, дата и время, отключение расписания.
• + у дела — дело того же уровня или подзадача в начало или конец.

<b>Нижняя панель</b>
↶ ↷ — отменить и вернуть
◀ ▶ — прошлые и будущие дни. В будущем дне можно добавлять дела, а запланированные на этот день — изменять, удалять и перетаскивать. Сегодня они стоят на паузе и включаются в свой день
⚙ — срок хранения истории, частота бэкапа, ширина зон и обучение. Бэкап приходит после 9:00 без звука, если список изменился
+ — новое дело в начало или конец списка

<b>Клавиши на ПК</b>
Enter — того же уровня (внизу: в конец)
Alt+Enter — подзадача в конец
Ctrl+Enter — подзадача в начало (внизу: в начало)

<b>Правила</b>
Выполненные разовые дела исчезают на следующий день. Повторяющиеся остаются и ждут своего дня на паузе. Дела с будущей датой тоже на паузе. Напоминаний бот не присылает.

Часовой пояс берётся с устройства, на котором открыто приложение. После переезда откройте приложение, чтобы обновить его и в чате.`;

// Backup: a plain JSON file with the user's own data, sent to their chat
const BACKUP_HOUR = 9; // automatic backups are sent after this hour, user's local time

// returns null when an automatic backup is not needed
function makeBackup(user, manual) {
  useZone(user);
  const u = db[user];
  const day = today();
  if (!manual) {
    const every = backupEvery(u);
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    if (!every || hour < BACKUP_HOUR) return null;
    if (u.backupAt && (Date.parse(day) - Date.parse(u.backupAt)) / 86400000 < every) return null;
  }
  const tasks = list(user);
  const log = u.log || {};
  if (!manual && !tasks.length && !Object.keys(log).length) return null;
  const hash = crypto.createHash('sha256').update(JSON.stringify(tasks)).digest('hex');
  if (!manual && hash === u.backupHash) return null; // nothing changed since the last one
  const json = JSON.stringify({ version: 1, date: day, timezone: zone, keep: keepDays(u), tasks, log }, null, 1);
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
    keep: [0, 7, 30, 90, 365].includes(data.keep) ? data.keep : undefined,
    tasks: cleanTasks(data.tasks),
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
  if (backup.keep !== undefined) u.keep = backup.keep;
  storage.replaceLog(user, u.log);
  save(user);
  const h = (history[user] ||= { undo: [], redo: [] });
  h.undo = [{ tasks: before }]; // the list can be brought back with the undo button
  h.redo = [];
}

async function bot() {
  let offset = 0;
  const hasApp = URL_APP.startsWith('https://') && !URL_APP.includes('ваш');
  const button = { text: 'Мои дела', web_app: { url: URL_APP } };
  if (hasApp) await tg('setChatMenuButton', { menu_button: { type: 'web_app', ...button } }).catch(console.error);
  await tg('setMyCommands', { commands: [
    { command: 'list', description: 'Список для телефона' },
    { command: 'listpc', description: 'Список для ПК' },
    { command: 'backup', description: 'Прислать бэкап' },
    { command: 'help', description: 'Справка' },
  ] }).catch(console.error);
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
        const send = (text, extra = {}) => tg('sendMessage', { chat_id: m.chat.id, text, ...extra });
        const buttons = { inline_keyboard: [[{ text: '📱 Список', callback_data: 'list' },
          { text: '💻 Список', callback_data: 'listpc' }],
          [{ text: '❓ Справка', callback_data: 'help' }]] };
        const sendHelp = () => send(HELP, { parse_mode: 'HTML', reply_markup: buttons });
        const sendList = async (width) => {
          const parts = textList(user, width);
          for (const [i, part] of parts.entries()) {
            await send(part, { parse_mode: 'HTML', ...(i === parts.length - 1 && { reply_markup: buttons }) });
          }
        };

        if (q) {
          await tg('answerCallbackQuery', { callback_query_id: q.id }).catch(console.error);
          if (q.data === 'restore' || q.data === 'cancel') {
            const waiting = pending.get(user);
            // the buttons work once and only for the file they were sent for
            const valid = waiting && waiting.message === m.message_id;
            await tg('editMessageReplyMarkup', { chat_id: m.chat.id, message_id: m.message_id }).catch(console.error);
            if (!valid) await send('Этот запрос устарел. Отправьте файл ещё раз.');
            else {
              pending.delete(user);
              if (q.data === 'cancel') await send('Восстановление отменено.');
              else {
                await sendBackup(user, true, 'before-restore'); // if this fails, nothing is replaced
                restore(user, waiting.backup);
                await send('Задачи восстановлены. Копия прежнего списка — в файле выше.', { reply_markup: buttons });
              }
            }
          }
          if (q.data === 'list') await sendList(PHONE_WIDTH);
          if (q.data === 'listpc') await sendList(PC_WIDTH);
          if (q.data === 'help') await sendHelp();
        } else if (m.document) {
          // other files stay in the chat as notes
          if (m.document.file_name?.toLowerCase().endsWith('.json')) {
            const backup = await readBackup(m.document).catch((e) => console.error('Restore: ' + e.message));
            if (!backup) await send('Не удалось прочитать файл. Нужен бэкап этого бота (JSON до 5 МБ).');
            else {
              const sent = await send(`Заменить текущие задачи и историю данными из бэкапа от ${backup.date}? Задач в нём: ${backup.tasks.length}.`,
                { reply_markup: { inline_keyboard: [[{ text: 'Заменить', callback_data: 'restore' }, { text: 'Отмена', callback_data: 'cancel' }]] } });
              pending.set(user, { backup, message: sent.message_id });
            }
          }
        } else if (m.text === LIST_BTN || m.text === '/list') {
          await sendList(PHONE_WIDTH);
        } else if (m.text === '/help') {
          await sendHelp();
        } else if (m.text === '/backup') {
          await sendBackup(user, true);
        } else if (m.text === '/id') {
          await send(`Ваш ID: ${user}`);
        } else if (/^\/feedback(\s|$)/.test(m.text)) {
          const text = m.text.slice('/feedback'.length).trim();
          if (!text) await send('Напишите отзыв после команды, например: /feedback Не хватает поиска');
          else await send((await sendFeedback(m.from, text)).message);
        } else if (m.text === '/listpc') {
          await sendList(PC_WIDTH);
        } else if (m.text.startsWith('/') || m.text === '🗑 Очистить') {
          await send('Клавиатура внизу убрана.', { reply_markup: { remove_keyboard: true } });
          await send('Задачи добавляются в «Мои дела» кнопкой «+». Обычные сообщения здесь остаются вашими заметками.', { reply_markup: buttons });
        }
        // plain text stays in the chat as a note: the bot does not reply
        if (!q && m.text) { // one-time import of a past day
          const done = importList(user, m.text);
          if (done) await send(`История за ${done.day} сохранена, задач: ${done.count}.`);
        }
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
