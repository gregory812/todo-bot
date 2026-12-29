// Adding tasks
// From the name window: a new row appears right in the tree and the name is typed into it.
let draft; // the row being typed; while it is open the list is not redrawn
let held; // an answer of the server that waits for the row to close
// Opens a row of the wanted level after the task "id": next to it, inside it or next to
// one of its parents.
function openNext(id, wanted) {
  const level = Math.min(Math.max(wanted, 0), 3);
  const rows = [...$('list').children].filter((x) => x.dataset.id);
  let i = rows.findIndex((x) => x.dataset.id === id);
  while (i >= 0 && +rows[i].dataset.level > level) i--;
  const task = shownTasks.find((x) => x.id === rows[i]?.dataset.id);
  if (task) startDraft(task, task.level < level, false);
}
// Adding and deleting do not wait for the server: the list changes at once
// randomUUID is missing in older web views
const newTaskId = () => crypto.randomUUID?.() || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,
  (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
// the index after the task at "i" and all its subtasks
function branchEnd(tasks, i) {
  let end = i + 1;
  while (end < tasks.length && tasks[end].level > tasks[i].level) end++;
  return end;
}
// the list as it is on the screen, with other tasks
const redraw = (tasks) => scrollAndReplay({ tasks, min: minOffset, canUndo: !$('undo').disabled, canRedo: !$('redo').disabled });
// Shows the change and sends it. "drawn" resolves when the list shows it,
// "answered" tells whether the server has taken it.
function sendAtOnce(action, data, change) {
  change.day = offset;
  unanswered.push(change);
  const drawn = redraw(shownTasks);
  // the answer must not replace the rows while they are still moving
  const moved = new Promise((done) => setTimeout(done, calm() ? 0 : 750));
  return { drawn, answered: send(action, data, moved, change) };
}
// the server has not taken the change: the list goes back, and is read again later
function takeBack(change) {
  unanswered = unanswered.filter((x) => x !== change);
  version = '';
  if (change.name) { // the typed text is not lost silently: the message stays until it is tapped
    $('error').textContent += ` «${change.name}»`;
    $('error').dataset.keep = '1';
  }
  if (change.day === offset && !dragging) redraw(change.revert(shownTasks));
  sync(5000);
}
// the same place in the list as the server chooses
function addChange({ name, sub, atStart, id }, newId) {
  const date = offset > 0 ? new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(Date.now() + offset * 86400000) : undefined;
  return {
    name,
    apply(tasks) {
      if (tasks.some((x) => x.id === newId)) return tasks;
      const i = tasks.findIndex((x) => x.id === id);
      const parent = tasks[i];
      const item = { id: newId, name, daily: false, done: false, date, editable: offset > 0, deferred: !!(sub && parent?.deferred),
        level: parent ? Math.min(parent.level + (sub ? 1 : 0), 3) : 0 };
      const at = !parent ? (atStart ? 0 : tasks.length) : sub && atStart ? i + 1 : branchEnd(tasks, i);
      return [...tasks.slice(0, at), item, ...tasks.slice(at)];
    },
    revert: (tasks) => tasks.filter((x) => x.id !== newId),
  };
}
// a task goes away together with its subtasks
function removeTask(id) {
  let removed = [], after; // what is gone and the task above it, to put it back
  const change = {
    apply(tasks) {
      const i = tasks.findIndex((x) => x.id === id);
      if (i < 0) return tasks;
      const end = branchEnd(tasks, i);
      removed = tasks.slice(i, end);
      after = tasks[i - 1]?.id;
      return [...tasks.slice(0, i), ...tasks.slice(end)];
    },
    revert(tasks) {
      if (!removed.length || tasks.some((x) => x.id === id)) return tasks;
      const at = tasks.findIndex((x) => x.id === after) + 1;
      return [...tasks.slice(0, at), ...removed, ...tasks.slice(at)];
    },
  };
  sendAtOnce('delete', { id }, change);
}
// puts a task with its subtasks before the task "beforeId" (to the end without it), at the given level
function moveBranch(tasks, id, beforeId, level) {
  const i = tasks.findIndex((x) => x.id === id);
  if (i < 0) return tasks;
  const end = branchEnd(tasks, i);
  const delta = level - tasks[i].level;
  const block = tasks.slice(i, end).map((x) => ({ ...x, level: x.level + delta }));
  const rest = [...tasks.slice(0, i), ...tasks.slice(end)];
  const j = rest.findIndex((x) => x.id === beforeId);
  const at = j < 0 ? rest.length : j;
  return [...rest.slice(0, at), ...block, ...rest.slice(at)];
}
function moveTask(id, beforeId, level) {
  const i = shownTasks.findIndex((x) => x.id === id);
  if (i < 0) return;
  const was = { beforeId: shownTasks[branchEnd(shownTasks, i)]?.id, level: shownTasks[i].level };
  sendAtOnce('place', { id, beforeId, level }, {
    apply: (tasks) => moveBranch(tasks, id, beforeId, level),
    revert: (tasks) => moveBranch(tasks, id, was.beforeId, was.level),
  });
}
// Adds a task. With "step" (it was typed and entered with Enter) a computer goes on:
// a row for one more task opens under the new one, "step" levels lower than it.
async function addTask(data, step) {
  const day = offset;
  const id = newTaskId();
  const { drawn } = sendAtOnce('add', { ...data, newId: id }, addChange(data, id));
  if (step === undefined || !matchMedia('(pointer: fine)').matches) return;
  await drawn;
  // nothing else may have been opened while the screen was moving
  if (draft || pick || offset !== day || document.querySelector('dialog[open]')) return;
  const added = shownTasks.find((x) => x.id === id);
  if (added) openNext(id, added.level + step);
}
// without a task the row goes to the start or the end of the whole list
function startDraft(task, sub, atStart) {
  if (sub && collapsed.delete(task.id)) { saveView(); applyView(); }
  const rows = [...$('list').children].filter((x) => x.dataset.id);
  let i = -1;
  if (task) {
    i = rows.findIndex((x) => x.dataset.id === task.id);
    if (i < 0) return;
    // a subtask at the start goes right under its task, everything else under the whole branch
    if (!(sub && atStart)) while (+rows[i + 1]?.dataset.level > task.level) i++;
  }
  const level = (task?.level || 0) + (sub ? 1 : 0);
  const li = el('li', { className: 'draft' });
  li.dataset.level = level;
  li.style.paddingLeft = level * 22 + 'px';
  const input = el('input', { maxLength: I18N.NAME_LIMIT, placeholder: t('namePlaceholder'), ariaLabel: t('namePlaceholder'), enterKeyHint: 'done' });
  const close = (save, next) => {
    const name = input.value.trim();
    draft = null;
    li.remove();
    document.body.style.paddingBottom = '';
    drawTree();
    const waiting = held;
    held = null;
    if (waiting) render(waiting);
    if (save && name) addTask({ name, sub, atStart, id: task?.id }, next);
  };
  input.onkeydown = (e) => {
    if (e.key === 'Escape') close(false);
    if (e.key !== 'Enter' || e.repeat || e.isComposing) return;
    e.preventDefault();
    // Ctrl (Cmd): the next row is a level higher, Alt: a level lower
    const step = e.ctrlKey || e.metaKey ? -1 : e.altKey ? 1 : 0;
    if (input.value.trim() || !step) return close(true, step);
    // an empty row just moves to another level
    let above = li.previousElementSibling;
    while (above && !above.dataset.id) above = above.previousElementSibling;
    if (!above) return;
    close(false);
    openNext(above.dataset.id, level + step);
  };
  li.append(el('span', { className: 'guard' }), input,
    el('button', { textContent: '✓', ariaLabel: t('done'), className: 'ok', onclick: () => close(true) }),
    el('button', { textContent: '✕', ariaLabel: t('cancel'), onclick: () => close(false) }));
  if (task) rows[i].after(li);
  else if (atStart) $('list').prepend(li);
  else $('list').append(li);
  draft = { li, close };
  drawTree();
  input.focus({ preventScroll: true }); // at once, inside the tap, so that the keyboard opens
  // the keyboard takes the lower half of the screen: lift the row above it
  if (!task && atStart) scrollTo(0, 0); // the start of the list may be far above
  const excess = li.getBoundingClientRect().bottom - innerHeight * 0.4;
  if (excess > 0) {
    document.body.style.paddingBottom = innerHeight + 'px'; // room to lift even the last rows
    scrollBy(0, excess);
  }
}
// a tap elsewhere only closes the row, keeping the text if there is any
document.addEventListener('click', (e) => {
  if (!draft || draft.li.contains(e.target) || e.target.closest('dialog, li.slot')) return;
  e.preventDefault();
  e.stopPropagation();
  // a "+" must not move, though the row above it goes away; a typed task takes that row's place
  const plus = e.target.closest('#list .plus');
  const adds = !draft.editor && draft.li.querySelector('input').value.trim();
  keepStill(plus && !adds ? plus.closest('li') : null, () => draft.close(true));
}, true);
for (const [id, sub, atStart] of [['editTask', false, false], ['editFirst', true, true], ['editSub', true, false]]) {
  $(id).onclick = () => {
    const task = edited;
    const name = $('editName').value.trim();
    const note = $('editNote').value;
    closeEdit();
    startDraft(task, sub, atStart);
    if (name && (name !== task.name || note !== (task.note || ''))) send('rename', { id: task.id, name, note });
  };
}
async function addAfter(sub, atStart = false, step) {
  const name = $('newName').value.trim();
  if (!name) return $('newName').focus();
  $('dialog').close();
  if (sub && collapsed.delete(current.id)) saveView();
  await addTask({ name, sub, atStart, id: current?.id }, step);
}
// with an empty field a button of the "+" window moves the typing to the tree
function choosePlace(sub, atStart = false) {
  if ($('newName').value.trim()) return addAfter(sub, atStart);
  $('dialog').close();
  startDraft(current, sub, atStart);
}
$('asTask').onclick = () => choosePlace(false);
$('asSub').onclick = () => choosePlace(true);
$('asFirst').onclick = () => choosePlace(true, true);
$('cancel').onclick = () => $('dialog').close();
// the "?" shows captions inside the buttons
function showAddHelp(on) {
  $('dialog').classList.toggle('help', on);
}
$('addHelp').onclick = () => showAddHelp(!$('dialog').classList.contains('help'));
// a see-through window lets the tree be checked while typing; the value is remembered on this device
function setOpacity(value) {
  $('dialog').style.opacity = value / 100;
  $('dialog').classList.toggle('clear', value < 100); // without the dark veil behind it
}
let opacity = 100;
try { opacity = Math.max(+localStorage.getItem('opacity') || 100, 50); } catch {}
$('opacity').value = opacity;
setOpacity(opacity);
$('opacity').oninput = () => {
  setOpacity(+$('opacity').value);
  try { localStorage.setItem('opacity', $('opacity').value); } catch {}
};

$('add').onclick = () => openPick(null, $('add'));
