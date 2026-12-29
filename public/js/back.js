// The "back" button of Telegram (and of Android) closes what is open on the screen, not the app.
// The error message is shown over an open window, where it can be seen.
const windows = []; // open windows, the top one last
function goBack() {
  if (windows.length) return windows.at(-1).close();
  if (draft) return draft.close(false); // like Esc in the editor and in a row being typed
  closePick();
}
function updateBack() {
  for (const dialog of document.querySelectorAll('dialog:not(#edit)')) {
    const at = windows.indexOf(dialog);
    if (dialog.open && at < 0) windows.push(dialog);
    else if (!dialog.open && at >= 0) windows.splice(at, 1);
  }
  const host = windows.at(-1) || document.body;
  if ($('error').parentElement !== host) host.append($('error'));
  if (windows.length || draft || pick) tg.BackButton?.show();
  else tg.BackButton?.hide();
}
tg.BackButton?.onClick(goBack);
new MutationObserver(updateBack).observe(document.body, { subtree: true, childList: true, attributeFilter: ['open'] });
// a tap hides the message
$('error').onclick = () => {
  delete $('error').dataset.keep;
  $('error').textContent = '';
};
