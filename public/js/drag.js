// Drag and drop
function drag(e, li, list) {
  e.preventDefault();
  if (dragging) return;
  dragging = true;
  // where the finger holds the row, measured before anything around it changes
  const shift = e.clientY - li.getBoundingClientRect().top;
  // the page keeps its length: at the end of the list it would shrink and move the row from under the finger
  document.body.style.minHeight = scrollY + innerHeight + 'px';
  // subtasks travel with the task and keep their levels, so it cannot go deeper than they allow
  const from = shownTasks.findIndex((x) => x.id === li.dataset.id);
  const branch = from < 0 ? [] : shownTasks.slice(from, branchEnd(shownTasks, from));
  const deepest = 3 - Math.max(0, ...branch.map((x) => x.level - branch[0].level));
  while (li.nextElementSibling && +li.nextElementSibling.dataset.level > +li.dataset.level) {
    li.nextElementSibling.remove();
  }

  const rect = li.getBoundingClientRect();
  const ghost = li.cloneNode(true);
  ghost.classList.add('ghost');
  ghost.dataset.check = checkStyle; // the copy is outside the list
  ghost.classList.remove('next');
  // a row that is still flying after undo is positioned by its own style: the copy must follow the finger
  ghost.style.position = ghost.style.zIndex = '';
  // the mascot may be hiding the name or drawing a wall behind it right now: the copy shows it plainly
  const name = ghost.querySelector('.name');
  if (name) {
    name.style.color = name.style.textDecorationColor = '';
    name.classList.remove('wall', 'glass', 'behind');
  }
  ghost.style.paddingLeft = li.dataset.level * 22 + 8 + 'px'; // same as in the list, and never changes afterwards
  Object.assign(ghost.style, {
    left: rect.left - 8 + 'px', top: rect.top + 'px', width: rect.width + 16 + 'px',
  });
  ghost.style.removeProperty('--lines'); // copy without the lines
  document.body.append(ghost);
  li.classList.add('drag');
  buzz(1);
  click(1200, 0.15); // picked up

  const startX = e.clientX;
  let parent = null;   // highlighted future parent task
  let onto = false;    // hovering directly over a task
  let lockY = null;    // jitter protection after reordering

  const indent = (level) => {
    li.dataset.level = level;
    li.style.paddingLeft = level * 22 + 'px';
    li.style.setProperty('--indent', level * 22 + 'px');
  };
  indent(+li.dataset.level);
  drawTree();

  // parent: the nearest row above with a smaller level
  const highlight = () => {
    let x = li.previousElementSibling;
    while (x && +x.dataset.level >= +li.dataset.level) x = x.previousElementSibling;
    if (x === parent) return;
    parent?.classList.remove('target');
    parent = x;
    parent?.classList.add('target');
  };
  highlight();

  const place = (next, level) => {
    while (next && next !== li && next.classList.contains('folded')) next = next.nextElementSibling;
    level = Math.min(level, deepest);
    while (next && (next === li || +next.dataset.level > level)) next = next.nextElementSibling;
    const moved = li.nextElementSibling !== next;
    if (!moved && level === +li.dataset.level) return false;
    if (moved) list.insertBefore(li, next);
    indent(level);
    drawTree();
    highlight();
    click(moved ? 1800 : 2100);
    buzz(2);
    return moved;
  };

  // three vertical zones: top level, second level, free placement
  const area = list.getBoundingClientRect();
  const zones = el('div', { className: 'zones' });
  zones.append(el('div', { textContent: '1' }), el('div', { textContent: '2' }), el('div', { textContent: '↕' }));
  zones.style.setProperty('--tint', zoneTint + '%');
  zones.style.left = area.left + 'px';
  zones.style.width = area.width + 'px';
  zones.children[0].style.flex = '0 0 ' + zoneWidth[0] + '%';
  zones.children[1].style.flex = '0 0 ' + zoneWidth[1] + '%';
  const first = area.width * zoneWidth[0] / 100;
  const second = first + area.width * zoneWidth[1] / 100;
  if (features.zones) document.body.append(zones); // without them the whole width places freely
  let zone = -1;
  const setZone = (x) => {
    const current = !features.zones ? 2 : x - area.left < first ? 0 : x - area.left < second ? 1 : 2;
    if (current === zone) return;
    zone = current;
    lockY = null;
    [...zones.children].forEach((c, i) => c.classList.toggle('active', i === zone));
    zones.classList.toggle('free', zone === 2);
  };
  // offsetTop ignores the animation of the rows, so this is where the task will end up
  const followPlace = () => {
    zones.style.setProperty('--y', li.offsetTop + (li.offsetParent?.getBoundingClientRect().top ?? 0) + 'px');
    zones.style.setProperty('--h', li.offsetHeight + 'px');
  };
  setZone(e.clientX);
  followPlace();

  // a task becomes a subtask only after the finger rests on the middle of another one
  let dwell = null; // { row, x, y, timer }
  const stopDwell = () => { clearTimeout(dwell?.timer); dwell = null; };
  const nest = (row, y) => {
    onto = true;
    let next = row.nextElementSibling;
    while (next && (next === li || +next.dataset.level > +row.dataset.level)) next = next.nextElementSibling;
    if (place(next, +row.dataset.level + 1)) lockY = y; // at the end of its subtasks
    followPlace();
  };
  const rest = (row, ev) => {
    if (dwell?.row === row && Math.hypot(ev.clientX - dwell.x, ev.clientY - dwell.y) < 8) return;
    stopDwell();
    dwell = { row, x: ev.clientX, y: ev.clientY, timer: setTimeout(() => nest(row, ev.clientY), 250) };
  };

  const move = (ev) => {
    setZone(ev.clientX);
    ghost.style.top = ev.clientY - shift + 'px';
    const rows = [...list.children];
    const over = rows.find((x) => {
      const r = x.getBoundingClientRect();
      return ev.clientY >= r.top && ev.clientY < r.bottom;
    });
    const r = over?.getBoundingClientRect();
    const part = r ? (ev.clientY - r.top) / r.height : 0;
    const middle = zone === 2 && over && over !== li && part > 0.25 && part < 0.75 && +over.dataset.level < deepest;
    if (middle) rest(over, ev); else stopDwell();
    const locked = lockY !== null && Math.abs(ev.clientY - lockY) < 14;
    if (!locked && zone < 2) { // fixed level: 0 in the first zone, 1 in the second
      lockY = null;
      onto = false;
      let next = over === li ? li.nextElementSibling : rows.find((x) => {
        const box = x.getBoundingClientRect();
        return x !== li && ev.clientY < box.top + box.height / 2;
      }) || null;
      // skip deeper rows so the task does not split a group
      while (next && (next === li || +next.dataset.level > zone)) next = next.nextElementSibling;
      let prev = next ? next.previousElementSibling : list.lastElementChild;
      if (prev === li) prev = li.previousElementSibling;
      const level = prev ? Math.min(zone, +prev.dataset.level + 1) : 0;
      if (place(next, level)) lockY = ev.clientY;
    } else if (!locked && !middle) { // the middle of a row does not reorder anything
      lockY = null;
      if (over !== li || !onto) {
        // between rows: shifting right makes the level deeper
        onto = false;
        let next = li.nextElementSibling;
        if (over !== li) {
          next = rows.find((x) => {
            const box = x.getBoundingClientRect();
            return x !== li && ev.clientY < box.top + box.height / 2;
          }) || null;
        }
        let prev = next ? next.previousElementSibling : list.lastElementChild;
        if (prev === li) prev = li.previousElementSibling;
        const min = +(next?.dataset.level || 0);
        const max = prev ? Math.min(+prev.dataset.level + 1, 3) : 0;
        const steps = Math.max(0, Math.round((ev.clientX - startX) / 45));
        if (place(next, Math.min(min + steps, max))) lockY = ev.clientY;
      }
    }
    if (ev.clientY < 60) scrollBy(0, -10);
    if (ev.clientY > innerHeight - 110) scrollBy(0, 10);
    followPlace();
  };
  const end = () => {
    stopDwell();
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', end);
    removeEventListener('pointercancel', end);
    ghost.remove();
    zones.remove();
    parent?.classList.remove('target');
    click(800, 0.18); // dropped
    li.classList.remove('drag');
    dragging = false;
    // a task dropped into a collapsed branch opens it, so it does not disappear
    let level = +li.dataset.level;
    for (let x = li.previousElementSibling; x && level; x = x.previousElementSibling) {
      if (+x.dataset.level < level) { level = +x.dataset.level; collapsed.delete(x.dataset.id); }
    }
    saveView();
    send('place', { id: li.dataset.id,
      beforeId: li.nextElementSibling?.dataset.id, level: +li.dataset.level });
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
}

// Drag by any place of the row to the right of the checkbox, buttons included:
// immediately with a mouse, after holding with a finger. A short tap still presses the button.
function holdToDrag(li, list) {
  let dragged = false;
  li.oncontextmenu = (e) => e.preventDefault();
  // the click that ends a drag must not press what is under the pointer
  li.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);

  li.onpointerdown = (e) => {
    dragged = false;
    // a long press on "+" shows the places to move to; while they are shown, nothing is dragged
    if (e.button !== 0 || dragging || draft || pick || e.target.closest('.guard, .plus')) return;
    // in this mode a long press on the settings button opens the settings instead
    if (features.tapMode !== 'edit' && e.target.closest('.repeat')) return;
    // past days are read-only; on a future day a move changes only the plan of that day
    if (offset < 0) return;
    const mouse = e.pointerType === 'mouse';
    let timer;

    const stop = () => {
      clearTimeout(timer);
      removeEventListener('pointermove', check);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
    };
    const start = (clientY) => {
      stop();
      if (pick) return; // the places were opened while the finger was held
      dragged = true;
      // the list may have been redrawn while the finger was held: the pressed row is then gone
      if (!li.isConnected) {
        // touch events still go to the removed row, so the page has to be kept still from there
        li.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
        li = [...list.children].find((x) => x.dataset.id === li.dataset.id);
        if (!li) return;
      }
      drag({ preventDefault() {}, clientX: e.clientX, clientY }, li, list);
    };
    const check = (ev) => {
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 8) return;
      if (mouse) start(e.clientY); else stop();
    };

    if (!mouse) timer = setTimeout(() => start(e.clientY), e.target.closest('.grip') ? 250 : 350);
    addEventListener('pointermove', check);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  };
}

// The page does not scroll by finger while a task is being dragged
addEventListener('touchmove', (e) => { if (dragging) e.preventDefault(); }, { passive: false });
