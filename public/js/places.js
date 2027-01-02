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
// "row" stays where it is on the screen while "change" adds or removes rows around it.
function keepStill(row, change) {
  if (!row) return change();
  const was = row.getBoundingClientRect().top;
  // the page must not get shorter than the current scroll, or the browser moves it
  document.body.style.minHeight = scrollY + innerHeight + 'px';
  change();
  // the list may have been drawn anew meanwhile
  const now = row.isConnected ? row : [...$('list').children].find((x) => x.dataset.id === row.dataset.id);
  if (!now) return;
  const moved = now.getBoundingClientRect().top - was;
  // a short list gets the room it needs to scroll that far
  if (moved > 0) document.body.style.minHeight = scrollY + moved + innerHeight + 'px';
  scrollBy(0, moved);
}
// the room added above goes away as the page is scrolled back, so the list cannot be scrolled off the screen
addEventListener('scroll', () => {
  const need = scrollY + innerHeight;
  if (parseFloat(document.body.style.minHeight) > need) document.body.style.minHeight = need + 'px';
}, { passive: true });
// the task in the middle of the screen, where the tree is usually worked on
function middleRow() {
  const top = document.querySelector('.head').getBoundingClientRect().bottom;
  const middle = (top + document.querySelector('footer').getBoundingClientRect().top) / 2;
  const away = (row) => { const r = row.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - middle); };
  return visibleRows().sort((a, b) => away(a) - away(b))[0];
}
// The row that the "+" of the bottom panel keeps in place: the first task while the start
// of the list is on the screen, otherwise the one in the middle.
function anchorRow() {
  const top = Math.max(document.querySelector('.head').getBoundingClientRect().bottom, 0);
  const first = visibleRows()[0];
  if (!first) return first;
  const r = first.getBoundingClientRect();
  return (r.top + r.bottom) / 2 > top ? first : middleRow();
}
// the "+" whose places are shown looks pressed; another tap on it cancels them
function showPressed(button, on) {
  if (!button?.matches('.plus, #add')) return;
  button.classList.toggle('pressed', on);
  button.ariaPressed = on;
}
function removeSlots() {
  if (!pick) return;
  const { nodes } = pick;
  showPressed(pick.anchor, false);
  for (const row of $('list').querySelectorAll('li.carried')) row.classList.remove('carried');
  pick = null;
  $('list').classList.remove('picking');
  for (const node of nodes) node.remove();
  drawTree(); // the tree lines went through the places
}
function closePick(row) {
  if (pick) keepStill(row || anchorRow(), removeSlots);
}
// the template whose place is being chosen: the places then carry its name
let placing = null;
// a row of the given task's place: next to it (sub = false) or inside it
function slot(base, id, sub, atStart, level = base.level + (sub ? 1 : 0)) {
  const li = el('li', { className: 'slot' });
  li.dataset.level = level;
  li.style.paddingLeft = level * 22 + 'px';
  // the same words in every place; a screen reader also names the place
  const words = placing?.name || t('newItem');
  const button = el('button', { type: 'button', ariaLabel: `${words}: ${t(id)}`, onclick: () => choose(li, base, sub, atStart) });
  button.append($(id).querySelector('svg').cloneNode(true), el('span', { textContent: words }));
  li.append(button);
  return li;
}
// A place was tapped. An editor that is open at the same time is saved first.
function choose(place, base, sub, atStart) {
  const template = pick?.template; // closing the places forgets it
  if (draft?.editor) {
    let near = place.previousElementSibling; // the visible task above stays where it is
    while (near && (!near.dataset.id || near.matches('.editing, .folded'))) near = near.previousElementSibling;
    keepStill(near, () => { removeSlots(); draft.close(true); });
  } else closePick();
  if (!template) return startDraft(base, sub, atStart);
  if (sub && collapsed.delete(base.id)) saveView(); // what was added has to be seen
  send('template', { items: template.items, id: base?.id, sub, atStart });
}
// Shows where the new task can go, right in the tree. A collapsed task stays collapsed, so
// all its places stand right under it; the branch opens when a place inside it is chosen. Without subtasks the start and
// the end are the same place; on the last level only a task next to this one is possible.
function openSlots(task, anchor) {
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
  // Then a place next to every task above it, but only for those whose branch ends here too.
  // Inside a list such places would be far below and only confuse.
  let tail = below.at(-1); // the place right after the task
  for (let j = i - 1, level = task.level; j >= 0 && level > 0; j--) {
    if (+rows[j].dataset.level >= level) continue;
    level = +rows[j].dataset.level;
    if (+rows[last + 1]?.dataset.level > level) break; // more tasks follow inside this one
    const place = slot(shownTasks.find((x) => x.id === rows[j].dataset.id), 'asTask', false, false);
    tail.after(place);
    below.push(place);
    tail = place;
  }
  pick = { nodes: [...nodes, ...below], anchor };
  showPressed(anchor, true);
  $('list').classList.add('picking');
  drawTree();
}
function openPick(task, anchor) {
  // one step from the old places to the new ones: the row of the tapped "+" does not move,
  // and after the "+" of the bottom panel the anchor row
  keepStill(task ? anchor.closest('li') : anchorRow(), () => {
    removeSlots();
    if (task) openSlots(task, anchor);
    else openAllSlots(anchor);
  });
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
  showPressed(anchor, true);
  drawTree();
}
// Moving without dragging: every place where the task can go with its subtasks gets its own row
function openMove(id) {
  if (offset < 0) return; // past days are read-only
  const at = shownTasks.findIndex((x) => x.id === id);
  const row = [...$('list').children].find((x) => x.dataset.id === id);
  if (at < 0 || !row) return;
  keepStill(row, () => {
    removeSlots();
    const task = shownTasks[at];
    const branch = shownTasks.slice(at, branchEnd(shownTasks, at));
    const moved = new Set(branch.map((x) => x.id));
    const depth = Math.max(...branch.map((x) => x.level)) - task.level; // levels below the task
    const rows = visibleRows();
    const others = rows.filter((x) => !moved.has(x.dataset.id));
    const origin = rows.slice(0, rows.indexOf(row)).filter((x) => !moved.has(x.dataset.id)).length;
    const nodes = [];
    for (let gap = 0; gap <= others.length; gap++) {
      const above = others[gap - 1], below = others[gap];
      // no way into a collapsed branch: the task would be among the hidden ones
      const closed = above && features.fold && collapsed.has(above.dataset.id) && above.querySelector('.fold');
      const max = Math.min(above ? +above.dataset.level + (closed ? 0 : 1) : 0, 3 - depth); // the subtasks keep their levels
      for (let level = max; level >= +(below?.dataset.level ?? 0); level--) {
        if (gap === origin && level === task.level) continue; // where it stands now
        const node = moveSlot(id, below?.dataset.id, level);
        if (gap === origin && level > task.level) row.before(node); // its line must not cross the task
        else if (below) below.before(node);
        else $('list').append(node);
        nodes.push(node);
      }
    }
    if (!nodes.length) return toast(t('nowhere'));
    for (const x of $('list').children) x.classList.toggle('carried', moved.has(x.dataset.id));
    pick = { nodes, anchor: row.querySelector('.grip'), move: id, day: offset };
    $('list').classList.add('picking');
    drawTree();
  });
}
const MOVE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14M13 7l5 5-5 5"/></svg>';
function moveSlot(id, beforeId, level) {
  const li = el('li', { className: 'slot' });
  li.dataset.level = level;
  li.style.paddingLeft = level * 22 + 'px';
  const button = el('button', { type: 'button', innerHTML: MOVE_ICON, ariaLabel: `${t('moveHere')}: ${t('level', { n: level + 1 })}`,
    onclick: () => { keepStill(li.nextElementSibling || li.previousElementSibling, removeSlots); moveTask(id, beforeId, level); } });
  button.append(el('span', { textContent: t('moveHere') }));
  li.append(button);
  return li;
}
// a tap elsewhere (or on the same "+" again) only closes the buttons
document.addEventListener('click', (e) => {
  if (!pick || e.target.closest('#templatesOpen') || pick.nodes.some((node) => node.contains(e.target))) return;
  // while moving, branches can be folded and unfolded: the places are then shown anew
  if (pick.move && e.target.closest('.fold, #foldAll')) {
    const { move } = pick;
    removeSlots();
    setTimeout(() => openMove(move));
    return;
  }
  // the places around an open editor stay while it is being used
  if (draft?.editor && (draft.li.contains(e.target) || e.target.closest('dialog'))) return;
  const same = e.target.closest('button') === pick.anchor;
  const otherPlus = !same && e.target.closest('.plus, #add, .grip');
  if (otherPlus) return; // another "+" replaces the places with its own at once
  closePick(e.target.closest('#list li[data-id]'));
  e.preventDefault();
  e.stopPropagation();
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePick(); });
