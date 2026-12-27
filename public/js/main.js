// Day navigation, footer buttons and startup
function travel(days) {
  offset = Math.min(Math.max(days, -36500), 365);
  click(1600);
  send('list');
}
$('prevDay').onclick = () => travel(offset - 1);
$('nextDay').onclick = () => travel(offset + 1);
$('today').onclick = () => { if (offset) travel(0); };
// On past and future days a horizontal swipe switches days: to the right goes back,
// to the left goes forward. Today's list ignores it, so that it is not left by accident.
let swipe; // where and when the finger touched the screen
addEventListener('touchstart', (e) => {
  const busy = !offset || draft || document.querySelector('dialog[open]') || e.target.closest('input, textarea');
  swipe = busy || e.touches.length > 1 ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp };
}, { passive: true });
addEventListener('touchmove', () => { if (dragging) swipe = null; }, { passive: true }); // a task is being moved
addEventListener('touchcancel', () => { swipe = null; });
addEventListener('touchend', (e) => {
  if (!swipe || dragging) return;
  const dx = e.changedTouches[0].clientX - swipe.x;
  const dy = e.changedTouches[0].clientY - swipe.y;
  // long enough, mostly sideways and quick: not a tap, a scroll or a slow hold
  if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy) && e.timeStamp - swipe.at < 700) $(dx > 0 ? 'prevDay' : 'nextDay').click();
  swipe = null;
});
$('toStart').onclick = () => choosePlace(false, true);
$('toEnd').onclick = () => choosePlace(false);
$('undo').onclick = () => { click(1000, 0.15); send('undo'); };
$('redo').onclick = () => { click(1500, 0.15); send('redo'); };
$('newName').onkeydown = (e) => {
  if (e.key !== 'Enter' || e.repeat) return;
  e.preventDefault();
  const start = e.ctrlKey || e.metaKey;
  if (!current) return addAfter(false, start); // Ctrl: to the start of the list, Enter or Alt: to the end
  const sub = start || e.altKey;
  if (sub && $('asSub').disabled) return;
  addAfter(sub, start); // Alt: to the end of the group, Ctrl: to the start
};
send('list').then(() => connect());
// a hidden app closes its connection; on return it reconnects and checks the version
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return connection?.abort();
  if (!dragging) send('list');
  connect();
});
