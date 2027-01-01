// Drawing the task list
// Lines showing the group structure
const RADIUS = 8; // of the lower corners of the tree lines
function drawTree(list = $('list')) {
  const rows = [...list.children].filter((x) => x.dataset.level !== undefined && !x.matches('.folded, .editing'));
  const open = []; // open[n]: there is another level-n task below in the same group
  let below = 0;
  const width = list.classList.contains('picking') ? '3px' : '1.5px';
  for (let i = rows.length - 1; i >= 0; i--) {
    const level = +rows[i].dataset.level;
    const layers = [];
    // the lines meet a row in its middle, and the tall editor at its name field
    const tall = rows[i].classList.contains('editor');
    const mid = tall ? '33px' : '50%';
    const line = (x, y, w, h) =>
      layers.push(`linear-gradient(var(--tree),var(--tree)) ${x}px ${y}/${w} ${h} no-repeat`);
    for (let n = 1; n < level; n++) if (open[n]) line((n - 1) * 22 + 10, '0', width, '100%');
    if (level > 0) {
      const x = (level - 1) * 22 + 10;
      // "round" bends every branch, "corner" only the last one of its group
      const radius = treeStyle === 'round' || (treeStyle === 'corner' && !open[level]) ? RADIUS : 0;
      const w = parseFloat(width);
      // the vertical line ends where the turn begins, unless more tasks follow below
      const end = !radius ? mid : tall ? `${33 + w - radius}px` : `calc(50% + ${w / 2 - radius}px)`;
      line(x, '0', width, open[level] ? '100%' : end); // line down from the parent
      if (radius) { // a rounded turn towards the checkbox: a quarter of a ring
        const top = tall ? `${33 + w - radius}px` : `calc(50% + ${(w - radius) / 2}px)`;
        layers.push(`radial-gradient(circle at 100% 0, transparent ${radius - w - 0.5}px, var(--tree) ${radius - w}px, `
          + `var(--tree) ${radius - 0.5}px, transparent ${radius}px) ${x}px ${top}/${radius}px ${radius}px no-repeat`);
      }
      line(x + radius, mid, `${11 - radius}px`, width); // turn towards the checkbox
    }
    // under the editor the line starts below its frame, not inside it
    if (below > level) line(level * 22 + 10, '100%', width, tall ? '5px' : 'calc(50% - 12px)');
    rows[i].style.setProperty('--lines', layers.join(','));
    open[level] = true;
    open.length = level + 1;
    below = level;
  }
}

// the time of the device, under the date of today
const clock = () => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date());
function showTime() {
  const time = $('clock');
  if (time) time.textContent = clock();
}
setInterval(showTime, 5000);
document.addEventListener('visibilitychange', showTime);

// date above the list
function showDate() {
  const date = new Intl.DateTimeFormat(t('locale'), { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' })
    .format(new Date(Date.now() + offset * 86400000));
  // on other days the distance from today takes a small line of its own above the date
  const distance = offset ? [el('small', { textContent: (offset > 0 ? '🔮 +' : '🕘 ') + offset + ' ' + t('daysShort') })] : [];
  const time = offset ? [] : [el('small', { id: 'clock', textContent: clock() })];
  $('today').replaceChildren(...distance, date[0].toUpperCase() + date.slice(1), ...time);
  $('today').classList.toggle('sim', !!offset);
}

// next task: the first unfinished one, and inside it the first unfinished subtask
function nextTask(tasks) {
  const open = (t) => !t.done && !t.deferred;
  let i = tasks.findIndex(open);
  for (let j = i + 1; i >= 0 && j < tasks.length && tasks[j].level > tasks[i].level; j++) {
    if (open(tasks[j])) i = j;
  }
  return tasks[i]?.id;
}

async function copyText(text, host = document.body) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // older web views: copy through a hidden field
    const field = el('textarea', { value: text, readOnly: true });
    host.append(field); // inside an open window: the page under it cannot be selected
    field.select();
    const done = document.execCommand('copy');
    field.remove();
    return done;
  }
}
// the small button at the end of a name or description field
for (const button of document.querySelectorAll('.copyText')) {
  button.onclick = async () => {
    const text = $(button.dataset.for).value;
    if (!text || !(await copyText(text, button.parentElement))) return;
    button.textContent = '✓';
    setTimeout(() => { button.textContent = '⧉'; }, 1000);
  };
}
// a description can be made taller or lower by either of its lower corners;
// the one edited in the tree can be shrunk down to a single line
for (const id of ['editNote', 'fullNote']) {
  const field = $(id);
  for (const side of ['left', 'right']) {
    const handle = el('span', { className: `grow ${side}`, ariaHidden: 'true' });
    handle.onpointerdown = (e) => {
      e.preventDefault(); // the keyboard stays as it is
      handle.setPointerCapture(e.pointerId);
      const from = e.clientY;
      const height = field.offsetHeight;
      handle.onpointermove = (ev) => {
        const size = Math.max(id === 'editNote' ? 42 : 56, Math.min(height + ev.clientY - from, innerHeight * 0.7));
        field.style.height = size + 'px';
        field.parentElement.classList.toggle('low', size < 60); // the copy button makes way for the corner
      };
      handle.onlostpointercapture = () => { handle.onpointermove = null; };
    };
    field.parentElement.append(handle);
  }
  field.addEventListener('input', () => fitNote(field));
}
// A name is one line of text in a field that grows when the text does not fit in one line.
function fitName(field) {
  if (!field.offsetParent) return;
  field.style.height = 'auto';
  field.style.height = Math.min(field.scrollHeight + field.offsetHeight - field.clientHeight, innerHeight * 0.5) + 'px';
}
for (const id of ['editName', 'fullName']) {
  const field = $(id);
  field.addEventListener('input', () => {
    if (/[\r\n]/.test(field.value)) field.value = field.value.replace(/[\r\n]+/g, ' '); // pasted lines
    fitName(field);
  });
  // Enter does not start a new line
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
}
// the description field is as tall as its text
function fitNote(field) {
  if (!field.offsetParent) return;
  field.style.height = 'auto';
  const size = Math.min(field.scrollHeight + field.offsetHeight - field.clientHeight, innerHeight * 0.7);
  field.style.height = size + 'px';
  field.parentElement.classList.toggle('low', size < 60); // the copy button makes way for the corner
}
function toast(text, parent = document.body) { // inside an open dialog it is not covered by it
  const note = el('div', { className: 'toast', textContent: text, role: 'status' });
  parent.append(note);
  setTimeout(() => note.remove(), 1800);
}
// A long press on a button; a short tap still clicks it. A finger is never quite still, so it
// may drift a little, and more once the press has counted; going further cancels.
// The action waits for the finger to be lifted: a window opened under a finger that still
// presses would take the touch, focus a text field and bring up the keyboard.
function holdButton(button, action) {
  let held = false;
  // a press that has counted does not scroll the page any more: that would cancel it
  button.addEventListener('touchmove', (e) => { if (held) e.preventDefault(); }, { passive: false });
  button.onpointerdown = (e) => {
    held = false;
    if (e.button !== 0 || draft) return;
    const eat = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
    const timer = setTimeout(() => {
      held = true;
      button.classList.add('held'); // the finger may be lifted now
      buzz(1);
    }, 300);
    const stop = (ev) => {
      clearTimeout(timer);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
      button.classList.remove('held');
      if (!held || ev.type !== 'pointerup') return;
      // the click of the released finger must not press anything, and only then the window opens
      addEventListener('click', eat, true);
      setTimeout(() => { removeEventListener('click', eat, true); action(); }, 60);
    };
    const move = (ev) => { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > (held ? 40 : 16)) { held = false; stop(ev); } };
    addEventListener('pointermove', move);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  };
}
// Check marks the server has not answered yet, by task id. A list drawn in the meantime
// (an answer to an earlier request) must not take them back.
const checking = new Map();

// one row of the list of the day "day" (0 = today)
function buildRow(task, day, list) {
  const mark = checking.get(task.id);
  const done = mark && mark.day === day ? mark.checked : task.done;
  const li = el('li', { className: (done ? 'done' : '') + (task.deferred ? ' deferred' : '') + (task.editable ? ' editable' : '') });
  li.dataset.id = task.id;
  li.dataset.level = task.level;
  li.style.paddingLeft = task.level * 22 + 'px';
  const plus = el('button', { textContent: '+', className: 'plus', title: t('addAfter'),
    onclick: (e) => openPick(task, e.currentTarget) });
  const box = el('input', { type: 'checkbox', checked: done, ariaLabel: task.name,
    onchange: () => { buzz(); li.classList.toggle('done', box.checked); if (box.checked) celebrate(task.level, box); showMascot(li, box.checked); checking.set(task.id, { day, checked: box.checked, waiting: (checking.get(task.id)?.waiting || 0) + 1 }); send('toggle', { id: task.id }, new Promise((shown) => setTimeout(shown, 250))); } });
  const name = el('span', { className: task.note ? 'name noted' : 'name', textContent: task.name });
  // Two ways, chosen in the settings. 'fold': a tap on the name folds or unfolds the subtasks, and
  // the settings button stands at the edge. 'edit': a tap opens the editor, the button all settings.
  const folding = features.tapMode !== 'edit';
  // Dead zone: the left quarter of the name, but no more than 48px, ignores taps, so a missed checkbox does nothing.
  const dead = () => Math.min(name.offsetWidth / 4, 48);
  name.onclick = (e) => {
    const left = li.getBoundingClientRect().left + name.offsetLeft;
    if (e.clientX <= left + dead()) return;
    if (!folding) return openEdit(task);
    const fold = li.querySelector('.fold');
    if (fold) fold.click();
    else if (features.leafTap !== 'none') openEdit(task);
  };
  holdToDrag(li, list);
  // while the mascot dances, a tap where the name stands untransformed still works
  li.addEventListener('click', (e) => {
    if (e.target !== li || !name.classList.contains('wall')) return;
    if (e.clientX - li.getBoundingClientRect().left > name.offsetLeft + dead()) name.onclick(e);
  });
  const kind = el('button', { className: task.daily || task.date || task.time ? 'repeat on' : 'repeat settings',
    title: t('configure'), innerHTML: repeatIcon(task), onclick: () => (folding ? openEdit : openRepeat)(task) });
  if (folding) holdButton(kind, () => openRepeat(task)); // a long press: all settings at once
  if (task.cooldown) {
    kind.classList.add('cooling');
    kind.wait = task.cooldown;
    drawCooldown(kind);
  }
  // a tap on the handle offers places to move to, holding it drags
  const grip = el('button', { className: 'grip', textContent: '≡', title: t('gripHint'), ariaLabel: t('move'),
    onclick: () => openMove(task.id) });
  if (day >= 0) holdButton(plus, () => openMove(task.id)); // a long press on "+": the same
  const guard = el('label', { className: 'guard' }); // a tap around the box checks it too
  guard.append(box);
  // on a past day a tap on the name of a task without subtasks copies its text
  if (day < 0) name.onclick = async () => {
    const fold = folding && li.querySelector('.fold');
    if (fold) fold.click();
    else toast(t(await copyText(task.name) ? 'textCopied' : 'failed'));
  };
  // a past day is read-only, but its tasks can be copied to today
  const copy = day < 0 && el('button', { className: 'copy', textContent: '⧉', title: t('copyToday'), ariaLabel: t('copyToday'),
    onclick: async () => { await send('copy', { id: task.id }); toast(t('copied')); } });
  if (task.done_at) {
    kind.classList.add('timed');
    kind.append(el('span', { className: 'doneAt', textContent: task.done_at }));
  }
  // at the edge the button does not split the part of the row that can be dragged
  li.append(guard, name, grip, ...(folding ? [copy || plus, kind] : [kind, copy || plus]));
  return li;
}
function render(data) {
  const moving = pick?.move && pick.day === offset ? pick.move : null; // the places are shown again
  closePick();
  if (draft?.editor) closeEdit();
  collapsed = folds[offset < 0 ? 'past' : offset > 0 ? 'future' : 'now'];
  if (data.lang && data.lang !== lang) setLang(data.lang);
  if (data.keep !== undefined) keep = data.keep;
  if (data.backup !== undefined) backup = data.backup;
  if (data.notify !== undefined) notify = data.notify;
  if (data.digest !== undefined) digest = data.digest;
  if (data.chatList !== undefined) chatList = data.chatList;
  if (data.folded !== undefined) sentFolded = JSON.stringify(data.folded);
  if (data.build) $('build').textContent = 'build ' + data.build;
  if (data.music !== undefined) music = data.music;
  if (data.tips !== undefined) tips = data.tips;
  if (data.tipEvery !== undefined) tipEvery = data.tipEvery;
  if (data.tipIdle !== undefined) tipIdle = data.tipIdle;
  if (data.tipSound !== undefined) tipSound = data.tipSound;
  if (data.zoneTint !== undefined) zoneTint = data.zoneTint;
  if (data.checkStyle !== undefined) setCheckStyle(data.checkStyle);
  if (data.treeStyle !== undefined && data.treeStyle !== treeStyle) {
    treeStyle = data.treeStyle;
    drawTree();
  }
  for (const name of ['fold', 'pausedButton', 'grip', 'mascot', 'tapPlaces', 'plus', 'chain', 'tapMode', 'leafTap', 'slotColor', 'backdrop', 'zones', 'vibration']) if (data[name] !== undefined) features[name] = data[name];
  $('list').dataset.slots = features.slotColor;
  document.body.classList.toggle('backdrop', features.backdrop);
  paintHeader();
  if (data.mascot && !calm()) Dancer.load(); // ready before the first checkbox
  if (data.feedback !== undefined) $('feedbackOpen').hidden = !data.feedback;
  if (data.toured === false && !offered) { // first opening: offer the tour once, after the list is drawn
    offered = true;
    setTimeout(() => $('welcome').showModal());
  }
  showDate();
  // other days are read-only, but tasks can be added to future ones
  $('list').classList.toggle('view', !!offset);
  $('list').classList.toggle('future', offset > 0);
  $('add').disabled = offset < 0;
  minOffset = data.min || 0;
  $('undo').disabled = !data.canUndo;
  $('redo').disabled = !data.canRedo;
    const list = $('list');
    const tasks = withPending(data.tasks);
    list.replaceChildren(...tasks.map((task) => buildRow(task, offset, list)));
    shownTasks = tasks;
    applyView();
    forgetNearby();
    if ($('options').open) fillOptions();
    if (!tasks.length) list.append(el('li', { className: 'empty', textContent: t('empty') }));
    if (moving) openMove(moving);
}
