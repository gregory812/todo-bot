// Editing a task in the tree, notes and advice
function openEdit(task) {
  edited = task;
  $('editFirst').disabled = $('editSub').disabled = task.level >= 3;
  $('editName').value = task.name;
  $('editNote').value = task.note || '';
  $('editNote').parentElement.hidden = !task.note; // added in the task settings
  openRow(task);
  if (!draft?.editor) return;
  markSave();
  fitName($('editName'));
  fitNote($('editNote')); // only now is the field on the screen and can be measured
  if (features.tapPlaces) keepStill(draft.li, () => openSlots(task, null));
}
// The fields and buttons of #edit are shown right in the tree, in place of the task's row.
const PAUSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>';
const PLAY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>';
function openRow(task) {
  const label = t(task.deferred ? 'resume' : 'postpone');
  Object.assign($('editPause'), { title: label, ariaLabel: label, hidden: offset !== 0, innerHTML: task.deferred ? PLAY_ICON : PAUSE_ICON });
  $('editRemove').hidden = offset > 0 && !task.editable;
  const row = [...$('list').children].find((x) => x.dataset.id === task.id);
  if (!row) return;
  const li = el('li', { className: 'editor' });
  li.dataset.level = task.level;
  li.style.paddingLeft = task.level * 22 + 'px';
  row.before(li);
  row.classList.add('editing'); // hidden while the editor stands in its place
  li.append($('edit'));
  $('edit').show();
  document.activeElement?.blur(); // the keyboard opens only when a field is tapped
  tall = Math.max(innerHeight, visualViewport?.height || 0);
  // counts as a row being typed: the list is not redrawn, a tap elsewhere saves
  draft = {
    li,
    editor: true,
    close: (save) => (save && $('editName').value.trim() ? saveEdit() : closeEdit()),
  };
  drawTree();
  li.scrollIntoView({ block: 'nearest' });
}
function closeEdit() {
  if (!draft?.editor) return $('edit').close();
  clearTimeout(lifting);
  document.body.style.paddingBottom = '';
  closePick(); // the places shown around the editor go with it
  const { li } = draft;
  draft = null;
  $('edit').close();
  document.body.append($('edit'));
  li.remove();
  $('list').querySelector('li.editing')?.classList.remove('editing');
  drawTree();
  const waiting = held;
  held = null;
  if (waiting) render(waiting);
}
// The on-screen keyboard must not cover the editor in the tree: once a field is tapped,
// the editor is lifted to stand right above the keyboard.
let tall = 0; // the height of the screen without the keyboard
let lifting;
function liftEditor() {
  const field = document.activeElement;
  if (!draft?.editor || !field?.matches('#editName, #editNote')) return;
  const view = window.visualViewport;
  // not every phone tells the height of the keyboard: then it is taken for half of the screen
  const seen = view && view.height < tall - 120 ? view.offsetTop + view.height : tall / 2;
  // where the page shrinks above the keyboard, the bottom panel stands on top of it
  const limit = Math.min(seen, document.querySelector('footer').getBoundingClientRect().top) - 8;
  const box = draft.li.getBoundingClientRect();
  if (box.bottom <= limit) return;
  // the top stays under the header; in a too low space the tapped field matters more
  const under = document.querySelector('.head').getBoundingClientRect().bottom;
  const by = Math.max(Math.min(box.bottom - limit, box.top - under), field.getBoundingClientRect().bottom - limit);
  document.body.style.paddingBottom = tall + 'px'; // room to lift even the last rows
  scrollBy(0, by);
}
// the keyboard slides in: wait until the height stops changing
function liftSoon(delay) {
  if (!matchMedia('(pointer: coarse)').matches) return; // no on-screen keyboard
  clearTimeout(lifting);
  lifting = setTimeout(liftEditor, delay);
}
for (const id of ['editName', 'editNote']) $(id).addEventListener('focus', () => liftSoon(600));
window.visualViewport?.addEventListener('resize', () => liftSoon(150));
function saveEdit() {
  const name = $('editName').value.trim();
  if (!name) return $('editName').focus();
  closeEdit();
  const note = $('editNote').value;
  if (name !== edited.name || note !== (edited.note || '')) return rename(edited, name, note);
}
// A new name or note. If it could not be saved, the typed text comes back in the editor;
// while something else is being typed, it is shown under the error message instead.
async function rename(task, name, note) {
  if (await send('rename', { id: task.id, name, note })) return true;
  const shown = !draft && shownTasks.find((x) => x.id === task.id);
  if (shown) openEdit(shown);
  if (shown && draft?.editor) {
    $('editName').value = name;
    $('editNote').value = note;
    $('editNote').parentElement.hidden = !note && !shown.note;
    fitName($('editName'));
    fitNote($('editNote'));
    markSave();
  } else {
    $('error').textContent += ` «${name}»${note ? ` ${note}` : ''}`;
    $('error').dataset.keep = '1';
  }
  return false;
}
// The confirm button of the editor. When a tap on a name folds, an unchanged editor leads with it
// to all the settings of the task.
const edits = () => $('editName').value.trim() !== edited.name || $('editNote').value !== (edited.note || '');
function markSave() {
  const more = features.tapMode !== 'edit' && !edits();
  const label = t(more ? 'configure' : 'save');
  $('editSave').classList.toggle('more', more);
  Object.assign($('editSave'), { title: label, ariaLabel: label });
}
for (const id of ['editName', 'editNote']) $(id).addEventListener('input', markSave);
$('editSave').onclick = () => {
  if (features.tapMode === 'edit' || edits()) return saveEdit();
  const { id } = edited;
  closeEdit(); // may draw a newer list, so the task is looked up after it
  const task = shownTasks.find((x) => x.id === id);
  if (task) openRepeat(task);
};
$('duplicate').onclick = () => {
  $('repeat').close();
  send('duplicate', { id: repeated.id, name: $('fullName').value, note: $('fullNote').value });
};
$('fullMusic').onclick = () => {
  // the same window as from the name field
  edited = repeated;
  $('editName').value = $('fullName').value;
  $('musicFind').onclick();
};
$('tipsOpen').onclick = () => { shuffleAdvice(); fillTips(); $('tips').showModal(); };
$('tipsClose').onclick = () => $('tips').close();
$('tipAdd').onclick = async () => {
  const text = $('tipNew').value.trim();
  if (!text) return;
  if (notes().length + keptAdvice().length >= I18N.TIP_LIMIT) return toast(t('tipsFull'));
  await saveTips([text, ...notes()]);
  $('tipNew').value = '';
  $('tipList').scrollTop = 0;
};
$('editCancel').onclick = () => closeEdit();
// deletes at once, like the button in the repeat dialog: undo brings the task back
$('editPause').onclick = async () => {
  const { id } = edited;
  if (!$('editName').value.trim()) return $('editName').focus();
  await saveEdit(); // the typed text first
  send('defer', { id });
};
$('editRemove').onclick = () => {
  removeTask(edited.id, closeEdit);
};
$('edit').onkeydown = (e) => {
  if (e.key === 'Escape') return closeEdit();
  if (e.key !== 'Enter' || e.repeat) return;
  if (e.target.id === 'editName' || e.ctrlKey || e.metaKey) { e.preventDefault(); saveEdit(); }
};
