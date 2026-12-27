// Switching past and future days with a finger: the list follows it.
// Swiping to the right goes a day back, to the left a day forward. Today's list ignores
// swipes, so that it is not left by accident.
let swipe; // the touch being followed
let sliding = false; // the list is on its way to another day

// moves the list sideways, at once or smoothly; resolves when it has arrived
function shift(x, ms = 0) {
  const style = $('list').style;
  style.transition = ms ? `transform ${ms}ms ease-out` : 'none';
  style.transform = x ? `translateX(${x}px)` : '';
  return new Promise((resolve) => setTimeout(resolve, ms));
}
// the list outside the screen must not widen the page
const clip = (on) => { document.documentElement.style.overflowX = on ? 'hidden' : ''; };
const blocked = (dx) => $(dx > 0 ? 'prevDay' : 'nextDay').disabled; // no more days that way

function release() {
  if (!swipe?.following) { swipe = null; return; }
  shift(0, 200).then(() => { if (!swipe && !sliding) clip(false); });
  swipe = null;
}
async function turn(dx) {
  const side = Math.sign(dx);
  const width = innerWidth;
  const ms = calm() ? 0 : 160; // reduced motion: the day changes without flying
  sliding = true;
  swipe = null;
  try {
    await shift(side * width, ms);
    await travel(offset - side);
    shift(-side * width); // the new day comes in from the opposite side
    $('list').getBoundingClientRect(); // apply the start position before the movement
    await shift(0, ms);
  } finally {
    shift(0);
    clip(false);
    sliding = false;
  }
}

addEventListener('touchstart', (e) => {
  if (e.touches.length > 1) return release(); // a second finger cancels the swipe
  const busy = !offset || sliding || draft || document.querySelector('dialog[open]') || e.target.closest('input, textarea');
  swipe = busy ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp, following: false };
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
    clip(true);
  }
  shift(blocked(dx) ? dx / 4 : dx); // at the end of the history the list resists
}, { passive: true });
addEventListener('touchend', (e) => {
  if (!swipe?.following || dragging) return release();
  const dx = e.changedTouches[0].clientX - swipe.x;
  // far enough, or a short quick flick
  const enough = Math.abs(dx) > innerWidth * 0.3 || (Math.abs(dx) > 50 && e.timeStamp - swipe.at < 300);
  return enough && !blocked(dx) ? turn(dx) : release();
});
addEventListener('touchcancel', release);
