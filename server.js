const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const file = (name) => path.join(__dirname, name);
const cfg = fs.existsSync(file('config.json'))
  ? JSON.parse(fs.readFileSync(file('config.json'), 'utf8').replace(/^\uFEFF/, '')) : {};
const TOKEN = process.env.BOT_TOKEN || cfg.BOT_TOKEN;
const URL_APP = process.env.WEBAPP_URL || cfg.WEBAPP_URL || '';
const TZ = cfg.TIMEZONE || 'Europe/Kyiv';
const PORT = process.env.SERVER_PORT || process.env.PORT || 3000;
if (!TOKEN) throw new Error('Нет BOT_TOKEN: создайте config.json');

const db = fs.existsSync(file('tasks.json'))
  ? JSON.parse(fs.readFileSync(file('tasks.json'), 'utf8')) : {};
const save = () => {
  fs.writeFileSync(file('tasks.tmp'), JSON.stringify(db));
  fs.renameSync(file('tasks.tmp'), file('tasks.json'));
};
let shift = 0; // сдвиг в днях для просмотра «будущего»
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + shift * 86400000));

// Один общий список: daily отличает ежедневное дело, done_on хранит день отметки
if (Object.values(db).some((u) => !u.tasks)) {
  if (fs.existsSync(file('tasks.json'))) fs.copyFileSync(file('tasks.json'), file('tasks.backup.json'));
  for (const u of Object.values(db)) {
    if (u.tasks) continue;
    const { daily = [], ...rest } = u;
    u.tasks = [
      ...daily.map((t) => ({ id: t.id, name: t.name, daily: true, done_on: t.done_on || null })),
      ...Object.values(rest).flat().map((t) => ({
        id: t.id, name: t.name, daily: false, done_on: t.done ? t.done_date || today() : null,
      })),
    ];
    for (const key of Object.keys(u)) if (key !== 'tasks') delete u[key];
  }
  save();
}

function list(user) {
  const u = (db[user] ||= { tasks: [] });
  // выполненные обычные дела живут до конца дня; их подзадачи поднимаются на освободившееся место
  const kept = [];
  const removed = []; // уровни удалённых родителей текущей задачи
  for (const t of u.tasks) {
    t.level ||= 0;
    while (removed.length && removed.at(-1) >= t.level) removed.pop();
    if (!t.daily && t.done_on && t.done_on !== today()) {
      removed.push(t.level);
      continue;
    }
    t.level -= removed.length;
    kept.push(t);
  }
  u.tasks = kept;
  for (const t of u.tasks) {
    t.id ||= crypto.randomUUID();
    if (t.weekday != null) { t.weekdays = [t.weekday]; delete t.weekday; } // из прошлой версии
  }
  return u.tasks;
}

// сколько строк занимает задача вместе с подзадачами
const size = (tasks, i) => {
  let n = 1;
  while (i + n < tasks.length && tasks[i + n].level > tasks[i].level) n++;
  return n;
};
// daily — задача повторяется; every — раз в N дней, weekdays — по дням недели (0 = вс)
// галочка повторяющейся задачи держится только в день отметки
const isDone = (t) => (t.daily ? t.done_on === today() : !!t.done_on);

// на паузе: отложенные вручную и запланированные на будущее (сами или их родитель)
const planned = (t) => {
  if (t.date) return t.date > today();
  if (!t.daily || isDone(t) || t.resumed === today()) return false;
  if (t.weekdays) return !t.weekdays.includes(new Date(today()).getUTCDay());
  // интервал: ждём, пока с отметки не пройдёт нужное число дней
  return !!t.done_on && (Date.parse(today()) - Date.parse(t.done_on)) / 86400000 < (t.every || 1);
};
const pausedIds = (tasks) => {
  const paused = new Set();
  let waiting = Infinity; // уровень задачи с будущей датой, внутри группы которой мы находимся
  for (const t of tasks) {
    if (t.level <= waiting) waiting = Infinity;
    if (planned(t) && waiting === Infinity) waiting = t.level;
    if (t.deferred || waiting !== Infinity) paused.add(t.id);
  }
  return paused;
};

function change(user, { action, id, name, daily, sub, beforeId, parentId, level: wanted, atStart, every, weekdays, date, time }) {
  const tasks = list(user);
  const clean = String(name || '').trim().slice(0, 100);
  const i = tasks.findIndex((t) => t.id === id);
  const task = tasks[i];

  if (action === 'add' && clean) {
    const item = { id: crypto.randomUUID(), name: clean, daily: !!daily, done_on: null, level: 0 };
    if (!task) {
      if (atStart) tasks.unshift(item);
      else tasks.push(item);
    } else if (sub) {
      item.level = Math.min(task.level + 1, 3);
      item.deferred = !!task.deferred; // подзадача отложенной тоже отложена
      tasks.splice(atStart ? i + 1 : i + size(tasks, i), 0, item);
    } else {
      // задача того же уровня: после выбранной и всех её подзадач
      item.level = task.level;
      tasks.splice(i + size(tasks, i), 0, item);
    }
  }
  if (task) {
    if (action === 'toggle') task.done_on = isDone(task) ? null : today();
    if (action === 'rename' && clean) task.name = clean;
    if (action === 'delete') tasks.splice(i, size(tasks, i));
    if (action === 'defer') { // отложить или вернуть вместе с подзадачами
      const deferred = !pausedIds(tasks).has(task.id);
      for (const t of tasks.slice(i, i + size(tasks, i))) {
        t.deferred = deferred;
        if (!deferred && t.date > today()) delete t.date; // «play» отменяет ожидание даты
        if (!deferred) t.resumed = today(); // и на сегодня будит задачу с днями недели
        else delete t.resumed;
      }
    }
    if (action === 'place') {
      const block = tasks.splice(i, size(tasks, i));
      const p = tasks.findIndex((t) => t.id === parentId);
      let j, level;
      if (p >= 0) { // бросили на задачу: последняя подзадача
        j = p + size(tasks, p);
        level = Math.min(tasks[p].level + 1, 3);
      } else { // бросили между строками: уровень нижней соседки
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
    if (action === 'schedule') { // дата и/или время
      const valid = (x, re) => (re.test(x || '') ? x : undefined);
      task.date = valid(date, /^\d{4}-\d{2}-\d{2}$/);
      task.time = valid(time, /^\d{2}:\d{2}/)?.slice(0, 5);
      if (task.date) { // дата заменяет повторение
        const done = isDone(task);
        delete task.every;
        delete task.weekdays;
        task.daily = false;
        task.done_on = done ? today() : null;
      }
    }
    if (action === 'repeat') {
      if (every === undefined && weekdays === undefined) delete task.time; // «Отключить»
      const done = isDone(task);
      const last = task.daily ? task.done_on : null;
      delete task.every;
      delete task.weekdays;
      delete task.date;
      if (Number.isInteger(every) && every >= 1 && every <= 7) task.every = every;
      else if (Array.isArray(weekdays)) {
        const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => weekdays.includes(d)); // с понедельника
        if (days.length) task.weekdays = days;
      }
      task.daily = task.every !== undefined || task.weekdays !== undefined;
      task.done_on = done ? today() : task.daily ? last : null;
    }
  }
  save();
  return view(user);
}

// снимок дня: последнее состояние списка; keep — сколько дней хранить (0 = всю историю)
const keepDays = (u) => u.keep ?? 90;
function remember(user) {
  const u = db[user];
  const log = (u.log ||= {});
  const days = Object.keys(log).sort();
  const last = days.filter((d) => d < today()).at(-1);
  // одинаковые дни не дублируем, чтобы файл не разрастался
  if (last && JSON.stringify(log[last]) === JSON.stringify(u.tasks)) delete log[today()];
  else log[today()] = structuredClone(u.tasks);
  if (keepDays(u)) { // из более старых оставляем последний: с него начинается хранимый период
    const cutoff = dayAt(-keepDays(u));
    for (const day of days.filter((d) => d < cutoff).slice(0, -1)) delete log[day];
  }
  save();
}

function view(user) {
  const current = list(user);
  if (!shift && db[user].tasks === current && !('copy' in db[user])) remember(user);
  const paused = pausedIds(current);
  return { tasks: current.map((t) => ({ id: t.id, name: t.name, daily: t.daily, every: t.every, weekdays: t.weekdays, level: t.level, deferred: paused.has(t.id), date: t.date, time: t.time, done: isDone(t) })) };
}

// История для отмены и повтора (хранится в памяти до перезапуска)
const history = {};
// Другие дни: считаем на копии, ничего не изменяя.
// Будущее строится от текущего списка, прошлое от последнего снимка на тот день.
const dayAt = (days) => { shift = days; const d = today(); shift = 0; return d; };
const firstDay = (user) => { // самый ранний день истории (0 или отрицательное число)
  const first = Object.keys(db[user].log || {}).sort()[0];
  const min = first ? Math.round((Date.parse(first) - Date.parse(today())) / 86400000) : 0;
  return keepDays(db[user]) ? Math.max(min, -keepDays(db[user])) : min;
};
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
    return { ...view(user), min };
  } finally {
    db[user] = real;
    shift = 0;
  }
}

function apply(user, data) {
  const offset = Math.min(Math.max(Math.trunc(data.offset) || 0, -36500), 365);
  if (data.action === 'settings') {
    list(user);
    if ([0, 7, 30, 90, 365].includes(data.keep)) db[user].keep = data.keep;
    remember(user);
    if (offset) return { ...simulate(user, Math.max(offset, firstDay(user))), keep: keepDays(db[user]) };
  }
  if (offset) return { ...simulate(user, offset), keep: keepDays(db[user]) };
  const h = (history[user] ||= { undo: [], redo: [] });
  list(user);
  const before = JSON.stringify(db[user].tasks);
  let result;
  if (data.action === 'undo' || data.action === 'redo') {
    const from = h[data.action];
    const to = data.action === 'undo' ? h.redo : h.undo;
    if (from.length) {
      to.push(before);
      db[user].tasks = JSON.parse(from.pop());
    }
    result = change(user, { action: 'list' });
  } else {
    result = change(user, data);
    if (JSON.stringify(db[user].tasks) !== before) {
      h.undo.push(before);
      if (h.undo.length > 50) h.undo.shift();
      h.redo = [];
    }
  }
  return { ...result, keep: keepDays(db[user]), min: firstDay(user), canUndo: h.undo.length > 0, canRedo: h.redo.length > 0 };
}

// Проверяем, что запрос действительно пришёл из Telegram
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

http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const user = userFrom(data.initData);
        if (!user) return res.writeHead(401).end();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(apply(user, data)));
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

// Список в виде текста; длинный делится на несколько сообщений
function textList(user) {
  const escape = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const date = new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'long' })
    .format(new Date());
  const header = `<b>${date[0].toUpperCase() + date.slice(1)}</b>\n\n`;
  const parts = [''];
  const tasks = list(user);
  const paused = pausedIds(tasks);
  const open = (t) => !isDone(t) && !paused.has(t.id);

  // следующее дело (выделяется жирным), как в Mini App
  let n = tasks.findIndex(open);
  for (let j = n + 1; n >= 0 && j < tasks.length && tasks[j].level > tasks[n].level; j++) {
    if (open(tasks[j])) n = j;
  }

  const shown = []; // для каждого уровня: попала ли задача на нём в список
  const rows = [];
  tasks.forEach((t, i) => {
    const visible = t.done_on === today() ? isDone(t) || open(t) : open(t);
    shown.length = t.level;
    shown[t.level] = visible;
    if (!visible) return;
    const depth = shown.slice(0, t.level).filter(Boolean).length;
    let name = escape(t.name);
    if (i === n) name = `<b><u>${name}</u></b>`;
    // у выполненной зачёркнуто всё; моноширинный шрифт Telegram не зачёркивает, поэтому без него
    let time = t.time ? `[<code>${t.time}</code>] ` : '';
    if (isDone(t)) {
      name = `<s>${t.time ? `[${t.time}] ` : ''}${name}</s>`;
      time = '';
    }
    rows.push({ depth, text: `${isDone(t) ? '✅' : i === n ? '👉' : '▫️'} ${time}${name}\n` });
  });
  // линии дерева: идём снизу вверх, чтобы знать, есть ли ниже «соседи» на каждом уровне
  const below = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const { depth } = rows[i];
    let prefix = '';
    for (let d = 1; d < depth; d++) prefix += below[d] ? '│\u2003' : '\u2003\u2003';
    if (depth) prefix = `\u2002${prefix}${below[depth] ? '├' : '└'} `;
    rows[i].text = prefix + rows[i].text;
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

// РАЗОВЫЙ ИМПОРТ прошлого дня из пересланного списка чата (после использования можно удалить)
function importList(user, text) {
  list(user);
  if (db[user].imported) return null;
  const [header, ...lines] = text.split('\n');
  const format = new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'long' });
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
  save();
  return { day, count: tasks.length };
}

async function bot() {
  let offset = 0;
  const hasApp = URL_APP.startsWith('https://') && !URL_APP.includes('ваш');
  const button = { text: 'Мои дела', web_app: { url: URL_APP } };
  if (hasApp) await tg('setChatMenuButton', { menu_button: { type: 'web_app', ...button } }).catch(console.error);
  for (;;) {
    try {
      const updates = await tg('getUpdates',
        { offset, timeout: 30, allowed_updates: ['message', 'callback_query'] });
      for (const u of updates) {
        offset = u.update_id + 1;
        const q = u.callback_query; // нажата кнопка под сообщением
        const m = q ? q.message : u.message;
        if (!m || m.chat.type !== 'private' || (!q && !m.text)) continue;
        const user = String(q ? q.from.id : m.from.id);
        const send = (text, extra = {}) => tg('sendMessage', { chat_id: m.chat.id, text, ...extra });
        const buttons = { inline_keyboard: [[{ text: LIST_BTN, callback_data: 'list' }]] };
        const sendList = async () => {
          const parts = textList(user);
          for (const [i, part] of parts.entries()) {
            await send(part, { parse_mode: 'HTML', ...(i === parts.length - 1 && { reply_markup: buttons }) });
          }
        };

        if (q) {
          await tg('answerCallbackQuery', { callback_query_id: q.id }).catch(console.error);
          if (q.data === 'list') await sendList();
        } else if (m.text === LIST_BTN || m.text === '/list') {
          await sendList();
        } else if (m.text.startsWith('/') || m.text === '🗑 Очистить') {
          await send('Клавиатура внизу убрана.', { reply_markup: { remove_keyboard: true } });
          await send('Задачи добавляются в «Мои дела» кнопкой «+». Обычные сообщения здесь остаются вашими заметками.', { reply_markup: buttons });
        }
        // обычный текст остаётся в чате как заметка: бот на него не отвечает
        if (!q) { // разовый импорт прошлого дня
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
