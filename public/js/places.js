// Choosing the place for a new task
let current;
function openDialog(task) {
  current = task;
  $('after').textContent = task ? t('after', { name: task.name }) : t('newTask');
  for (const id of ['asTask', 'asFirst', 'asSub']) $(id).hidden = !task;
  for (const id of ['toStart', 'toEnd']) $(id).hidden = !!task;
  $('newName').value = '';
  showAddHelp(false);
  $('asSub').disabled = task?.level >= 3;
  $('asFirst').disabled = task?.level >= 3;
  $('dialog').showModal();
  $('newName').focus();
}

// Instead of a window: "+" shows where the new task can go, and its name is typed right
// in the tree.
let pick; // { nodes, anchor } while the places are shown
// The task in the middle of the screen, where the tree is usually worked on, stays where it
// is while "change" adds or removes rows around it.
function keepMiddle(change) {
  const top = document.querySelector('.head').getBoundingClientRect().bottom;
  const middle = (top + document.querySelector('footer').getBoundingClientRect().top) / 2;
  const away = (row) => { const r = row.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - middle); };
  const keep = visibleRows().sort((a, b) => away(a) - away(b))[0];
  const was = keep?.getBoundingClientRect().top;
  change();
  if (keep?.isConnected) scrollBy(0, keep.getBoundingClientRect().top - was);
}
function closePick() {
  if (!pick) return;
  const { nodes } = pick;
  pick = null;
  keepMiddle(() => {
    $('list').classList.remove('picking');
    for (const node of nodes) node.remove();
    drawTree(); // the tree lines went through the places
  });
}
// a row of the given task's place: next to it (sub = false) or inside it
function slot(base, id, sub, atStart, level = base.level + (sub ? 1 : 0)) {
  const li = el('li', { className: 'slot' });
  li.dataset.level = level;
  li.style.paddingLeft = level * 22 + 'px';
  // the same words in every place; a screen reader also names the place
  const button = el('button', { type: 'button', ariaLabel: `${t('newItem')}: ${t(id)}`, onclick: () => { closePick(); startDraft(base, sub, atStart); } });
  button.append($(id).querySelector('svg').cloneNode(true), el('span', { textContent: t('newItem') }));
  li.append(button);
  return li;
}
// Shows where the new task can go, right in the tree. Without subtasks the start and
// the end are the same place; on the last level only a task next to this one is possible.
function openSlots(task, anchor) {
  if (collapsed.delete(task.id)) { saveView(); applyView(); }
  const rows = [...$('list').children].filter((x) => x.dataset.id);
  const i = rows.findIndex((x) => x.dataset.id === task.id);
  if (i < 0) return;
  let last = i;
  while (+rows[last + 1]?.dataset.level > task.level) last++;
  const nodes = [];
  if (task.level < 3 && last > i) {
    nodes.push(slot(task, 'asFirst', true, true));
    rows[i].after(nodes[0]);
  }
  const below = [...(task.level < 3 ? [slot(task, 'asSub', true, false)] : []), slot(task, 'asTask', false, false)];
  rows[last].after(...below);
  const next = below.at(-1); // the place right after the task: the one to keep in sight
  // then a place next to every task above it, after that task's whole branch
  let tail = next;
  let end = last;
  for (let j = i - 1, level = task.level; j >= 0 && level > 0; j--) {
    if (+rows[j].dataset.level >= level) continue;
    level = +rows[j].dataset.level;
    let stop = end;
    while (+rows[stop + 1]?.dataset.level > level) stop++;
    const place = slot(shownTasks.find((x) => x.id === rows[j].dataset.id), 'asTask', false, false);
    (stop === end ? tail : rows[stop]).after(place); // the same end: the deeper one stays above
    below.push(place);
    tail = place;
    end = stop;
  }
  pick = { nodes: [...nodes, ...below], anchor };
  $('list').classList.add('picking');
  drawTree();
  next.scrollIntoView({ block: 'nearest' });
}
function openPick(task, anchor) {
  closePick();
  if (task) return openSlots(task, anchor);
  keepMiddle(() => openAllSlots(anchor));
}
// The "+" of the bottom panel: every possible place gets its own row, like after the "+"
// of a task.
function openAllSlots(anchor) {
  const rows = [...$('list').children].filter((x) => x.dataset.id && !x.classList.contains('folded'));
  if (!rows.length) return startDraft(null, false, true);
  const byId = new Map(shownTasks.map((x) => [x.id, x]));
  const nodes = [slot(null, 'toStart', false, true, 0)];
  rows[0].before(nodes[0]);
  const path = []; // path[n]: the last task of level n above the gap
  rows.forEach((row, i) => {
    const task = byId.get(row.dataset.id);
    path[task.level] = task;
    path.length = task.level + 1;
    const next = +(rows[i + 1]?.dataset.level ?? 0); // a lower level would take the rows below
    // no way into a collapsed branch: the new row would be among the hidden ones
    const closed = features.fold && collapsed.has(task.id) && row.querySelector('.fold');
    const places = [];
    for (let level = closed ? task.level : Math.min(task.level + 1, 3); level >= next; level--) {
      const inside = level > task.level;
      places.push(inside ? slot(task, next > task.level ? 'asFirst' : 'asSub', true, next > task.level)
        : slot(path[level], 'asTask', false, false));
    }
    row.after(...places);
    nodes.push(...places);
  });
  pick = { nodes, anchor };
  $('list').classList.add('picking');
  drawTree();
}
// a tap elsewhere (or on the same "+" again) only closes the buttons
document.addEventListener('click', (e) => {
  if (!pick || pick.nodes.some((node) => node.contains(e.target))) return;
  const same = e.target.closest('button') === pick.anchor;
  const otherPlus = !same && e.target.closest('.plus, #add');
  closePick();
  if (otherPlus) return; // another "+" opens its own buttons at once
  e.preventDefault();
  e.stopPropagation();
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePick(); });
