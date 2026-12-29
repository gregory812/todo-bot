// Day switching, footer buttons and startup
function travel(days) {
  offset = Math.min(Math.max(days, -36500), 365);
  click(1600);
  return send('list');
}
$('toStart').onclick = () => choosePlace(false, true);
$('toEnd').onclick = () => choosePlace(false);
$('undo').onclick = () => { click(1000, 0.15); send('undo'); };
$('redo').onclick = () => { click(1500, 0.15); send('redo'); };
$('newName').onkeydown = (e) => {
  if (e.key !== 'Enter' || e.repeat) return;
  e.preventDefault();
  const start = e.ctrlKey || e.metaKey;
  if (!current) return addAfter(false, start, 0); // Ctrl: to the start of the list, Enter or Alt: to the end
  const sub = start || e.altKey;
  if (sub && $('asSub').disabled) return;
  addAfter(sub, start, 0); // Alt: to the end of the group, Ctrl: to the start
};
// every press of a button is felt; the check marks and the long presses have vibrations of their own
document.addEventListener('click', (e) => {
  if (e.isTrusted && e.target.closest('button, summary')) tg.HapticFeedback?.impactOccurred('light');
}, true);
send('list').then(() => connect());
// a hidden app closes its connection; on return it reconnects and checks the version
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return connection?.abort();
  if (!dragging) send('list');
  connect();
});
