// Shared state, view settings and interface language
const tg = webApp(window.Telegram.WebApp);
tg.ready(); tg.expand(); tg.disableVerticalSwipes?.();
const $ = (id) => document.getElementById(id);
let dragging = false;
let keep = 90; // how long history is kept, 0 = forever
let tips = null; // the user's notes; null until changed, then the built-in advice is not used
let tipEvery = 7; // days between tips in the chat (hours are parts of a day), 0 = off
let tipIdle = 3; // the same for tips sent while the user is away
let tipSound = false; // tips arrive silently unless the sound is turned on
const builtInTips = () => Array.from({ length: I18N.TIP_COUNT }, (x, i) => t(`tip${i + 1}`));
// The saved list holds what the bot sends to the chat: the user's notes and the built-in advice.
// The window shows them apart, so here the advice is told by its text in any language.
let allBuiltIn;
function isBuiltIn(text) {
  allBuiltIn ??= new Set(I18N.LANGS.flatMap((l) => {
    const say = I18N.translator(l);
    return Array.from({ length: I18N.TIP_COUNT }, (x, i) => say(`tip${i + 1}`));
  }));
  return allBuiltIn.has(text);
}
const notes = () => (tips || []).filter((text) => !isBuiltIn(text));
const keptAdvice = () => (tips ? tips.filter(isBuiltIn) : builtInTips());
// the built-in advice is shown one at a time, in a new random order for every opening
let adviceOrder = [];
let adviceAt = 0;
function shuffleAdvice() {
  adviceOrder = Array.from({ length: I18N.TIP_COUNT }, (x, i) => i);
  for (let i = adviceOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [adviceOrder[i], adviceOrder[j]] = [adviceOrder[j], adviceOrder[i]];
  }
  showAdvice(0);
}
function showAdvice(at) {
  adviceAt = (at + adviceOrder.length) % adviceOrder.length;
  $('adviceText').textContent = t(`tip${adviceOrder[adviceAt] + 1}`);
  $('adviceText').scrollTop = 0;
  $('adviceCount').textContent = `${adviceAt + 1} / ${adviceOrder.length}`;
}
$('adviceBack').onclick = () => showAdvice(adviceAt - 1);
$('adviceNext').onclick = () => showAdvice(adviceAt + 1);
function fillTips() {
  $('tipList').replaceChildren(...notes().map((text, i) => {
    const remove = el('button', { textContent: '✕', ariaLabel: t('remove') });
    // the first tap asks, the second one deletes
    remove.onclick = () => {
      if (remove.textContent === '✕') remove.textContent = t('remove') + '?';
      else saveTips(notes().filter((x, j) => j !== i));
    };
    const li = el('li');
    const handle = el('button', { type: 'button', className: 'handle', textContent: '≡', title: t('holdToDrag'), ariaLabel: t('holdToDrag') });
    handle.onpointerdown = (e) => dragTip(e, li);
    li.dataset.index = i;
    li.append(handle, el('span', { textContent: text }), remove);
    return li;
  }));
  requestAnimationFrame(drawTipBar); // once the window is on the screen
}
// the thumb shows which part of the list is on the screen
function drawTipBar() {
  const list = $('tipList');
  const bar = $('tipBar');
  bar.hidden = list.scrollHeight <= list.clientHeight;
  if (bar.hidden) return;
  const height = Math.max(list.clientHeight ** 2 / list.scrollHeight, 30);
  const part = list.scrollTop / (list.scrollHeight - list.clientHeight);
  Object.assign(bar.firstElementChild.style, { height: height + 'px', top: part * (list.clientHeight - height) + 'px' });
}
$('tipList').addEventListener('scroll', drawTipBar);
addEventListener('resize', drawTipBar);
// the list also follows a pointer that drags along the bar
$('tipBar').onpointerdown = (e) => {
  const list = $('tipList');
  const bar = $('tipBar');
  const move = (ev) => {
    const height = bar.firstElementChild.offsetHeight;
    const part = (ev.clientY - bar.getBoundingClientRect().top - height / 2) / (bar.clientHeight - height);
    list.scrollTop = part * (list.scrollHeight - list.clientHeight);
  };
  bar.setPointerCapture(e.pointerId);
  bar.onpointermove = move;
  bar.onlostpointercapture = () => { bar.onpointermove = null; };
  move(e);
};
// The tip is carried by the pointer, its place in the list shows where it will land;
// the new order is saved when it is released.
function dragTip(e, li) {
  if (e.button !== 0) return;
  e.preventDefault();
  const list = $('tipList');
  const rect = li.getBoundingClientRect();
  const shift = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  const ghost = li.cloneNode(true);
  ghost.classList.add('tipGhost');
  ghost.style.width = rect.width + 'px';
  $('tips').append(ghost); // inside the dialog: nothing outside can be drawn above it
  li.classList.add('moving');
  buzz(1);
  let x = e.clientX;
  let y = e.clientY;
  const follow = () => {
    ghost.style.left = x - shift.x + 'px';
    ghost.style.top = y - shift.y + 'px';
    const next = [...list.children].find((row) => {
      const r = row.getBoundingClientRect();
      return row !== li && y < r.top + r.height / 2;
    }) || null;
    if (li.nextElementSibling !== next) list.insertBefore(li, next);
  };
  // at an edge the list scrolls for as long as the pointer stays there
  const scroll = setInterval(() => {
    const box = list.getBoundingClientRect();
    const step = y < box.top + 30 ? -8 : y > box.bottom - 30 ? 8 : 0;
    if (!step) return;
    list.scrollTop += step;
    follow();
  }, 16);
  const move = (ev) => { x = ev.clientX; y = ev.clientY; follow(); };
  const end = () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', end);
    removeEventListener('pointercancel', end);
    clearInterval(scroll);
    ghost.remove();
    li.classList.remove('moving');
    const old = notes();
    const order = [...list.children].map((row) => +row.dataset.index);
    if (order.some((from, to) => from !== to)) saveTips(order.map((from) => old[from]));
  };
  follow();
  addEventListener('pointermove', move);
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
}
async function saveTips(list) {
  await send('settings', { tips: [...list, ...keptAdvice()] });
  fillTips();
}
let zoneTint = 5; // brightness of the highlighted drag zone, %
let checkStyle = 'classic';
let treeStyle = 'round'; // corners of the tree lines: square, corner (the lowest one is rounded), round
const CHECK_STYLES = ['classic', 'square', 'blue', 'purple', 'gold', 'outline', 'cross', 'star', 'heart', 'dot', 'diamond', 'fire', 'red', 'pink', 'teal', 'indigo', 'graphite', 'sunset', 'ocean', 'rainbow', 'leaf', 'drop', 'dashed', 'double', 'minus', 'plus', 'exclaim', 'sparkle', 'flower', 'clover', 'note', 'sun', 'snow', 'lightning', 'rocket', 'party']; // the same list as in tasks.js
// The header of Telegram itself gets the colour of the top of the app background, the same
// mix as --sky in editing.css; without the background it has the colour of the theme again.
function paintHeader() {
  const theme = tg.themeParams || {};
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const bg = rgb(theme.bg_color || '#ffffff');
  const accent = rgb(theme.button_color || '#2481cc');
  const sky = '#' + bg.map((v, i) => Math.round(v + (accent[i] - v) * 0.11).toString(16).padStart(2, '0')).join('');
  tg.setHeaderColor?.(features.backdrop ? sky : theme.header_bg_color || 'bg_color');
}
tg.onEvent?.('themeChanged', paintHeader);
function setCheckStyle(name) {
  checkStyle = name;
  $('list').dataset.check = name;
  $('checkCurrent').dataset.check = name;
  for (const b of $('checkStyles').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.check === name);
}
let notify = true; // reminders in the chat
let digest = ''; // the time of the morning summary, '' = off
let chatList = 'full'; // the list in the chat: 'full', or 'app' with collapsed tasks
let sentFolded = '[]'; // the collapsed tasks of today that the server knows
let music = { styles: [], custom: '' };
const features = { zones: true, fold: true, pausedButton: true, grip: true, mascot: false, tapPlaces: true, plus: true, chain: true,
  tapMode: 'fold', leafTap: 'edit', slotColor: 'hue', backdrop: true, vibration: 'light' }; // optional functions, switched in the settings
// Vibration of the chosen strength: [a press, a long press or picking up, a step while dragging].
// Telegram has only ready-made kinds, '' stands for its "selection changed".
const BUZZ = { light: ['light', 'medium', ''], medium: ['medium', 'heavy', 'light'], heavy: ['heavy', 'heavy', 'medium'] };
function buzz(kind = 0) {
  const style = BUZZ[features.vibration]?.[kind]; // nothing while it is off
  if (style) tg.HapticFeedback?.impactOccurred(style);
  else if (style === '') tg.HapticFeedback?.selectionChanged();
}
let shownTasks = []; // tasks of the last drawn list
let flashed = null; // the task just found by the search
// what is collapsed and whether paused tasks are hidden is remembered on this device
// Past days, today and future days are folded independently.
const FOLD_KEYS = { past: 'collapsedPast', now: 'collapsed', future: 'collapsedFuture' };
const folds = { past: new Set(), now: new Set(), future: new Set() };
let collapsed = folds.now; // the set of the day on the screen
let hidePaused = false;
let hideUndone = false; // past days only
let showTimes = false; // done tasks show when they were checked
try {
  for (const [when, key] of Object.entries(FOLD_KEYS)) {
    // the first time the other days start the same as today
    const saved = JSON.parse(localStorage.getItem(key) ?? localStorage.getItem('collapsed')) || [];
    folds[when] = new Set(saved);
  }
  collapsed = folds.now;
  hidePaused = localStorage.getItem('hidePaused') === '1';
  hideUndone = localStorage.getItem('hideUndone') === '1';
  showTimes = localStorage.getItem('showTimes') === '1';
} catch {}
function saveView() {
  try {
    for (const [when, key] of Object.entries(FOLD_KEYS)) localStorage.setItem(key, JSON.stringify([...folds[when]]));
    localStorage.setItem('hidePaused', hidePaused ? '1' : '0');
    localStorage.setItem('hideUndone', hideUndone ? '1' : '0');
    localStorage.setItem('showTimes', showTimes ? '1' : '0');
  } catch {}
  // the chat list follows what is collapsed in today's list
  const folded = JSON.stringify([...folds.now]);
  if (chatList === 'app' && folded !== sentFolded) {
    sentFolded = folded;
    send('settings', { folded: [...folds.now] });
  }
}
const visibleRows = () => [...$('list').children].filter((x) => x.dataset.id && !x.classList.contains('folded'));

// Redrawing replaces the rows, so the highlight is followed by the task: it goes on blinking from
// the same moment, and fades away, not vanishes, on the row that has lost it
const PULSE = 2000, FADE = 700; // ms; PULSE is the period of the animation in base.css
let lit; // the highlighted row: { id, row, since, day }
const fades = new Map(); // id -> { from: the strength of the highlight, since }
function glow(list, row) {
  const now = performance.now(), id = row?.dataset.id;
  if (lit && lit.day !== offset) { // another day is not a change of the highlight
    lit = null;
    fades.clear();
  }
  if (lit && lit.id !== id) {
    const part = ((now - lit.since) % PULSE) / PULSE;
    const x = part < 0.5 ? part * 2 : 2 - part * 2;
    fades.set(lit.id, { from: 0.28 * x * x * (3 - 2 * x), since: now });
  }
  const since = lit && lit.id === id ? lit.since : now;
  if (row && row !== lit?.row) row.style.animationDelay = `${since - now}ms`;
  lit = id ? { id, row, since, day: offset } : null;
  fades.delete(id);
  for (const [other, fade] of fades) {
    const li = list.querySelector(`li[data-id="${other}"]`);
    if (now - fade.since >= FADE || !li) fades.delete(other);
    else if (!calm() && li.animate && !li.fading) {
      li.fading = li.animate([fade.from, 0].map((a) => ({ backgroundColor: `rgba(46,182,103,${a})`, borderRadius: '8px' })), FADE);
      li.fading.currentTime = now - fade.since;
    }
  }
}
// hides collapsed branches and paused tasks, then redraws the lines and the blinking row
// arranges the rows of a list element; "folded" is the set of collapsed tasks of its day
function arrange(list, tasks, folded) {
  list.classList.toggle('nogrip', !features.grip);
  list.classList.toggle('noplus', !features.plus);
  list.classList.toggle('times', showTimes);
  const rows = new Map([...list.children].filter((x) => x.dataset.id).map((x) => [x.dataset.id, x]));
  // the next task blinks only today: past and future days are not for checking off
  const next = list.classList.contains('view') ? null : nextTask(tasks);
  // a paused task is hidden only together with a fully paused branch, so no active subtask is left orphaned
  const idle = tasks.map((task) => task.deferred);
  for (let i = tasks.length - 1; i >= 0; i--) {
    for (let j = i + 1; j < tasks.length && tasks[j].level > tasks[i].level; j++) idle[i] &&= tasks[j].deferred;
  }
  const hiding = features.pausedButton && hidePaused;
  // on a past day unfinished tasks can be hidden, except those that have a finished task inside
  const past = list.matches('.view:not(.future)');
  const undone = tasks.map((task) => past && !task.done);
  for (let i = tasks.length - 1; i >= 0; i--) {
    for (let j = i + 1; j < tasks.length && tasks[j].level > tasks[i].level; j++) undone[i] &&= undone[j];
  }
  const dropped = (i) => hideUndone && undone[i];
  list.querySelector('.none')?.remove();
  let foldedAt = Infinity; // level of the collapsed task whose branch we are inside
  let marked; // the row that blinks: the next task or the collapsed task that hides it
  tasks.forEach((task, i) => {
    if (task.level <= foldedAt) foldedAt = Infinity;
    const li = rows.get(task.id);
    const hidden = foldedAt !== Infinity || (hiding && idle[i]) || dropped(i);
    li.classList.toggle('folded', hidden);
    li.classList.remove('next');
    li.classList.toggle('found', task.id === flashed);
    li.querySelector('.fold')?.remove();
    if (!hidden) {
      let count = 0; // subtasks that folding would hide
      for (let j = i + 1; tasks[j]?.level > task.level; j++) if (!dropped(j)) count++;
      const closed = features.fold && folded.has(task.id);
      if (features.fold && count) {
        li.querySelector('.grip').before(el('button', { className: 'fold', textContent: closed ? '▸' + count : '▾',
          ariaLabel: t(closed ? 'expand' : 'collapse'), ariaExpanded: String(!closed),
          onclick: () => { if (!folded.delete(task.id)) folded.add(task.id); saveView(); applyView(); } }));
        if (closed) foldedAt = task.level;
      }
    }
    if (task.id === next) marked = hidden ? [...rows.values()].slice(0, i).reverse().find((x) => !x.classList.contains('folded')) : li;
  });
  marked?.classList.add('next');
  if (list === $('list')) glow(list, marked); // a neighbour day drawn by a swipe is not counted
  if (hideUndone && tasks.length && undone.every(Boolean)) list.append(el('li', { className: 'empty none', textContent: t('noneDone') }));
  drawTree(list);
  return { idle, undone };
}
function applyView() {
  const tasks = shownTasks;
  const { idle, undone } = arrange($('list'), tasks, collapsed);
  const unfinished = undone.filter(Boolean).length;
  $('undoneToggle').hidden = !unfinished;
  const finished = tasks.filter((task) => task.done).length;
  const undoneLabel = t(hideUndone ? 'showUndone' : 'hideUndone', { n: finished });
  // like the pause button: the count of finished tasks is visible, the check mark is drawn in CSS
  Object.assign($('undoneToggle'), { textContent: finished, title: undoneLabel, ariaLabel: undoneLabel });
  $('undoneToggle').setAttribute('aria-pressed', hideUndone);
  const paused = idle.filter(Boolean).length;
  $('pausedToggle').hidden = !features.pausedButton || !paused;
  const pausedLabel = t(hidePaused ? 'showPaused' : 'hidePaused', { n: paused });
  // only the count is visible, the pause sign is drawn in CSS
  Object.assign($('pausedToggle'), { textContent: paused, title: pausedLabel, ariaLabel: pausedLabel });
  $('pausedToggle').setAttribute('aria-pressed', hidePaused);
  // the clock swaps the icons of done tasks for the time of their check marks
  const timesLabel = t(showTimes ? 'hideTimes' : 'showTimes');
  Object.assign($('timesToggle'), { hidden: !tasks.some((task) => task.done_at), title: timesLabel, ariaLabel: timesLabel });
  $('timesToggle').setAttribute('aria-pressed', showTimes);
  // one button collapses every branch, or expands all when everything is already collapsed
  const parents = parentIds();
  const allClosed = parents.every((id) => collapsed.has(id));
  const label = t(allClosed ? 'expandAll' : 'collapseAll');
  Object.assign($('foldAll'), { hidden: !features.fold || !parents.length, textContent: allClosed ? '⊞' : '⊟', title: label, ariaLabel: label });
}
const parentIds = () => shownTasks.filter((task, i) => shownTasks[i + 1]?.level > task.level).map((task) => task.id);
let backup = 1; // days between backups in the chat, 0 = off
let offered = false; // the tour was offered in this session
let offset = 0; // how many days ahead we are looking
let minOffset = 0; // the oldest day that can be opened, from the server
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; // the device's time zone
let lang = I18N.DEFAULT;
let t = I18N.translator(lang);
function setLang(value) {
  lang = value;
  t = I18N.translator(lang);
  document.documentElement.lang = lang;
  document.title = t('appName');
  for (const x of document.querySelectorAll('[data-t]')) x.textContent = t(x.dataset.t);
  for (const x of document.querySelectorAll('[data-tl]')) { x.ariaLabel = t(x.dataset.tl); if (!x.matches('dialog, textarea')) x.title = x.ariaLabel; } // no hint over text fields
  for (const x of document.querySelectorAll('[data-tp]')) x.placeholder = t(x.dataset.tp);
  try { localStorage.setItem('lang', lang); } catch {} // for the first screen of the next opening
}
try { setLang(localStorage.getItem('lang') || lang); } catch {}
