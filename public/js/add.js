// Adding tasks
// From the name window: a new row appears right in the tree and the name is typed into it.
let draft; // the row being typed; while it is open the list is not redrawn
let held; // an answer of the server that waits for the row to close
// Opens a row of the wanted level after the task "id": next to it, inside it or next to
// one of its parents.
function openNext(id, wanted, follow) {
  const level = Math.min(Math.max(wanted, 0), 3);
  const rows = [...$('list').children].filter((x) => x.dataset.id);
  let i = rows.findIndex((x) => x.dataset.id === id);
  while (i >= 0 && +rows[i].dataset.level > level) i--;
  const task = shownTasks.find((x) => x.id === rows[i]?.dataset.id);
  if (task) startDraft(task, task.level < level, false, follow);
}
// the height of the screen before any keyboard was opened
let tallest = innerHeight;
// the lowest line a typed row may reach and still be seen above the keyboard
function roomBottom() {
  tallest = Math.max(tallest, innerHeight);
  const view = window.visualViewport;
  const bottom = view ? view.offsetTop + view.height : innerHeight;
  const footer = document.querySelector('footer').offsetHeight;
  if (bottom < tallest * 0.8 || matchMedia('(pointer: fine)').matches) return bottom - footer - 8;
  return innerHeight * 0.5; // the phone does not tell about its keyboard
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
      const item = { id: newId, name, daily: false, done: false, date, editable: offset > 0,
        level: parent ? Math.min(parent.level + (sub ? 1 : 0), 3) : 0 };
      const at = !parent ? (atStart ? 0 : tasks.length) : sub && atStart ? i + 1 : branchEnd(tasks, i);
      // as on the server: inside a postponed task the new one is postponed too
      const above = tasks.slice(0, at).reverse().find((x) => x.level < item.level);
      item.deferred = !!above?.deferred;
      return [...tasks.slice(0, at), item, ...tasks.slice(at)];
    },
    revert: (tasks) => tasks.filter((x) => x.id !== newId),
  };
}
// Deletes a task. With subtasks it asks first: together with them, or the task alone. "close" shuts
// the window the deletion was started from, only once it is decided.
function removeTask(id, close = () => {}) {
  const i = shownTasks.findIndex((x) => x.id === id);
  const run = (keep) => { close(); deleteTask(id, keep); };
  if (i < 0 || branchEnd(shownTasks, i) - i < 2) return run();
  $('removeName').textContent = shownTasks[i].name;
  $('removeAll').onclick = () => { $('removeDialog').close(); run(); };
  $('removeOne').onclick = () => { $('removeDialog').close(); run(true); };
  $('removeDialog').showModal();
  $('removeDialog').focus(); // no button is chosen in advance
}
$('removeCancel').onclick = () => $('removeDialog').close();
// with "keep" the subtasks stay and move one level up
function deleteTask(id, keep) {
  let removed = [], after; // the branch as it was and the task above it, to put it back
  const change = {
    apply(tasks) {
      const i = tasks.findIndex((x) => x.id === id);
      if (i < 0) return tasks;
      const end = branchEnd(tasks, i);
      removed = tasks.slice(i, end);
      after = tasks[i - 1]?.id;
      const left = keep ? removed.slice(1).map((x) => ({ ...x, level: x.level - 1 })) : [];
      return [...tasks.slice(0, i), ...left, ...tasks.slice(end)];
    },
    revert(tasks) {
      if (!removed.length || tasks.some((x) => x.id === id)) return tasks;
      const rest = tasks.filter((x) => !removed.some((r) => r.id === x.id));
      const at = rest.findIndex((x) => x.id === after) + 1;
      return [...rest.slice(0, at), ...removed, ...rest.slice(at)];
    },
  };
  sendAtOnce('delete', { id, keep }, change);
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
// Adds a task. With "step" (it was typed and confirmed) a row for one more task opens under the
// new one, "step" levels lower than it, unless this is switched off in the settings.
async function addTask(data, step) {
  const day = offset;
  const id = newTaskId();
  const { drawn } = sendAtOnce('add', { ...data, newId: id }, addChange(data, id));
  if (step === undefined || !features.chain) return;
  // a phone opens its keyboard only inside a tap: a hidden field keeps it open until the next row
  // appears, and takes what is typed meanwhile
  const keeper = el('input', { className: 'keeper', maxLength: I18N.NAME_LIMIT, ariaLabel: t('namePlaceholder'), enterKeyHint: 'enter' });
  keeper.onkeydown = (e) => { if (e.key === 'Escape') keeper.blur(); };
  document.body.append(keeper);
  keeper.focus({ preventScroll: true });
  await drawn;
  // the new task takes its place first, only then the next row appears under it
  const arriving = document.querySelector(`#list li[data-id="${id}"]`)?.getAnimations() || [];
  await Promise.all(arriving.map((a) => a.finished.catch(() => {})));
  // nothing else may have been touched or opened while the screen was moving
  const added = document.activeElement === keeper && !draft && !pick && offset === day
    && !document.querySelector('dialog[open]') && shownTasks.find((x) => x.id === id);
  if (added) {
    openNext(id, added.level + step, true);
    const input = draft?.li.querySelector('input');
    if (input) input.value = keeper.value;
  }
  keeper.remove();
  if (!draft) document.body.style.paddingBottom = ''; // the chain has ended: the room below goes away
}
// without a task the row goes to the start or the end of the whole list
// With "follow" it is the next row of a chain: it fades in, and the list moves only if it has to.
function startDraft(task, sub, atStart, follow) {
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
  const input = el('input', { maxLength: I18N.NAME_LIMIT, placeholder: t('namePlaceholder'), ariaLabel: t('namePlaceholder'), enterKeyHint: features.chain ? 'enter' : 'done' });
  const close = (save, next) => {
    const name = input.value.trim();
    draft = null;
    li.remove();
    // before the next row of a chain the page keeps its length, so that the list does not jump
    if (!(save && name && next !== undefined && features.chain)) document.body.style.paddingBottom = '';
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
    el('button', { textContent: '✓', ariaLabel: t('done'), className: 'ok', onclick: () => close(true, 0) }),
    el('button', { textContent: '✕', ariaLabel: t('cancel'), onclick: () => close(false) }));
  if (task) rows[i].after(li);
  else if (atStart) $('list').prepend(li);
  else $('list').append(li);
  draft = { li, close };
  drawTree();
  input.focus({ preventScroll: true }); // at once, inside the tap, so that the keyboard opens
  // the keyboard takes the lower half of the screen: lift the row above it
  if (!task && atStart) scrollTo(0, 0); // the start of the list may be far above
  const excess = li.getBoundingClientRect().bottom - (follow ? roomBottom() : innerHeight * 0.4);
  if (excess > 0) {
    document.body.style.paddingBottom = innerHeight + 'px'; // room to lift even the last rows
    scrollBy({ top: excess, behavior: follow && !calm() ? 'smooth' : 'instant' });
  }
  if (follow && !calm()) li.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
}
// a tap elsewhere only closes the row, keeping the text if there is any
document.addEventListener('click', (e) => {
  if (!draft || draft.li.contains(e.target) || e.target.closest('dialog, li.slot, #templatesOpen')) return;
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
    if (name && (name !== task.name || note !== (task.note || ''))) rename(task, name, note);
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
  if ($('newName').value.trim()) return addAfter(sub, atStart, 0);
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
