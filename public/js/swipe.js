// Switching days with a finger on the top panel: the list follows it.
// Swiping to the right goes a day back, to the left a day forward.
let swipe; // the touch being followed
let sliding = false; // the list is on its way to another day

// The days next to the one on the screen are read when a finger touches the panel, to be seen while swiping.
const nearby = new Map(); // day -> the answer of the server
let generation = 0; // grows with every drawing: answers asked before it are outdated
let preview; // the neighbour day drawn beside the list: { day, side, list }
function forgetNearby() {
  nearby.clear();
  generation++;
}
function preload() {
  const asked = generation;
  for (const side of [1, -1]) {
    const day = offset - side;
    if (blocked(side) || nearby.has(day)) continue;
    peek(day).then((data) => { if (data && asked === generation) nearby.set(day, data); });
  }
}
function dropPreview() {
  preview?.list.remove();
  preview = null;
}
// draws the day that comes into sight when the list moves to the side "side" (1 = right)
function showPreview(side) {
  const day = offset - side;
  if (preview?.day === day) return;
  dropPreview();
  const data = nearby.get(day);
  if (!data || blocked(side)) return;
  const own = $('list');
  // the same id gives it the same looks; $('list') still finds the real list, which comes first
  const list = el('ul', { id: 'list', ariaHidden: 'true', inert: true });
  list.className = (day ? 'view' : '') + (day > 0 ? ' future' : '');
  list.dataset.check = own.dataset.check;
  list.append(...data.tasks.map((task) => buildRow(task, day, list)));
  arrange(list, data.tasks, folds[day < 0 ? 'past' : day > 0 ? 'future' : 'now']);
  if (!data.tasks.length) list.append(el('li', { className: 'empty', textContent: t('empty') }));
  Object.assign(list.style, { position: 'absolute', margin: 0, top: own.offsetTop + 'px', left: own.offsetLeft + 'px',
    width: own.offsetWidth + 'px', pointerEvents: 'none' });
  own.after(list);
  preview = { day, side, list };
}

// moves the list and its neighbour sideways, at once or smoothly; resolves when they have arrived
function shift(x, ms = 0) {
  const move = (node, to) => {
    node.style.transition = ms ? `transform ${ms}ms ease-out` : 'none';
    node.style.transform = to ? `translateX(${to}px)` : '';
  };
  move($('list'), x);
  if (preview) move(preview.list, x - preview.side * $('days').clientWidth);
  return new Promise((resolve) => setTimeout(resolve, ms));
}
const blocked = (dx) => (dx > 0 ? offset <= minOffset : offset >= 365); // no more days that way

function release() {
  if (!swipe?.following) { swipe = null; return; }
  shift(0, 200).then(() => { if (!swipe && !sliding) dropPreview(); });
  swipe = null;
}
async function turn(dx) {
  const side = Math.sign(dx);
  const width = $('days').clientWidth;
  const ms = calm() ? 0 : 160; // reduced motion: the day changes without flying
  sliding = true;
  swipe = null;
  try {
    const day = offset - side;
    showPreview(side);
    const ready = preview && nearby.get(day);
    await shift(side * width, ms);
    if (ready) { // already read: it takes the place of the list at once
      offset = day;
      click(1600);
      dropPreview();
      shift(0);
      render(ready);
      version = ready.version || version;
      shownOffset = day;
      send('list'); // in case something has changed since it was read
    } else {
      await travel(day);
      shift(-side * width); // the new day comes in from the opposite side
      $('list').getBoundingClientRect(); // apply the start position before the movement
      await shift(0, ms);
    }
  } finally {
    dropPreview();
    shift(0);
    sliding = false;
  }
}

addEventListener('touchstart', (e) => {
  if (e.touches.length > 1) return release(); // a second finger cancels the swipe
  const busy = !e.target.closest('.head') || sliding || draft || document.querySelector('dialog[open]') || e.target.closest('input, textarea');
  if (!sliding) dropPreview(); // left over from a swipe that was returning
  swipe = busy ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp, following: false };
  if (swipe) preload();
}, { passive: true });
addEventListener('touchmove', (e) => {
  if (!swipe) return;
  if (dragging) return release(); // a task is being moved
  const dx = e.touches[0].clientX - swipe.x;
  const dy = e.touches[0].clientY - swipe.y;
  if (!swipe.following) { // the first noticeable movement tells a swipe from a scroll
    if (Math.hypot(dx, dy) < 10) return;
    if (Math.abs(dx) < 1.5 * Math.abs(dy)) { swipe = null; return; }
    swipe.following = true;
  }
  showPreview(Math.sign(dx) || 1);
  shift(blocked(dx) ? dx / 4 : dx); // at the end of the history the list resists
}, { passive: true });
addEventListener('touchend', (e) => {
  if (!swipe?.following || dragging) return release();
  const dx = e.changedTouches[0].clientX - swipe.x;
  // far enough, or a short quick flick
  const enough = Math.abs(dx) > $('days').clientWidth * 0.3 || (Math.abs(dx) > 50 && e.timeStamp - swipe.at < 300);
  return enough && !blocked(dx) ? turn(dx) : release();
});
addEventListener('touchcancel', release);
