// Guided tour, feedback and welcome windows
// Guided tour: highlights the elements one by one. Task elements are looked up in the first row.
const row = (part) => () => $('list').querySelector('li[data-id]:not(.folded)' + (part ? ' ' + part : ''));
const TOUR = [
  [() => $('today'), 'tourDate', 'tourDateText'],
  [row(), 'tourTask', 'tourTaskText'],
  [row('input'), 'tourBox', 'tourBoxText'],
  [row('.name'), 'tourName', 'tourNameText'],
  [() => row(features.grip ? '.grip' : '.name')(), 'tourDrag', 'tourDragText'],
  [row('.repeat'), 'tourSettings', 'tourSettingsText'],
  [row('.plus'), 'tourPlus', 'tourPlusText'],
  [() => $('add'), 'tourAdd', 'tourAddText'],
  [() => $('undo'), 'tourUndo', 'tourUndoText'],
  [() => document.querySelector('.head'), 'tourDays', 'tourDaysText'],
  [() => $('settings'), 'settings', 'tourOptionsText'],
];
let step = 0;
let steps = TOUR; // without the steps about what is switched off
// an empty list gets an example row that exists only on screen
function demoRow() {
  if (row()()) return;
  const li = el('li', { className: 'demo' });
  li.dataset.id = 'demo';
  li.dataset.level = 0;
  li.append(el('input', { type: 'checkbox' }), el('span', { className: 'name', textContent: t('example') }),
    el('button', { className: 'grip', textContent: '≡' }), el('button', { className: 'repeat settings', innerHTML: repeatIcon({}) }),
    el('button', { className: 'plus', textContent: '+' }));
  if (features.tapMode !== 'edit') li.append(li.querySelector('.repeat')); // as in the real rows
  $('list').replaceChildren(li);
}
function showStep() {
  demoRow();
  const [target, title, text] = steps[step];
  const node = target();
  node.scrollIntoView({ block: 'nearest' });
  const r = node.getBoundingClientRect();
  Object.assign($('spot').style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
  $('tipTitle').textContent = t(title);
  // two texts depend on what a tap on a name does
  const old = features.tapMode === 'edit' && (text === 'tourNameText' || text === 'tourSettingsText');
  $('tipText').textContent = t(old ? `${text}Edit` : text);
  $('tipCount').textContent = step + 1 + ' / ' + steps.length;
  $('tourBack').disabled = !step;
  $('tourNext').textContent = t(step === steps.length - 1 ? 'done' : 'next');
  // the tip goes to the half of the screen away from the element
  const below = r.top + r.height / 2 < innerHeight / 2;
  Object.assign($('tip').style, { top: below ? r.bottom + 14 + 'px' : 'auto', bottom: below ? 'auto' : innerHeight - r.top + 14 + 'px' });
}
async function startTour() {
  $('options').close();
  if (offset) { offset = 0; await send('list'); } // the tour describes today's view
  steps = TOUR.filter(([, title]) => features.plus || title !== 'tourPlus');
  step = 0;
  $('tour').showModal();
  showStep();
}
$('tourStart').onclick = startTour;

$('feedbackOpen').onclick = () => {
  $('options').close();
  $('feedbackStatus').textContent = '';
  $('feedback').showModal();
};
$('feedbackCancel').onclick = () => $('feedback').close();
$('feedbackSend').onclick = async () => {
  const text = $('feedbackText').value.trim();
  if (!text) return $('feedbackText').focus();
  $('feedbackSend').disabled = true;
  try {
    const r = await fetch('/api', { method: 'POST', body: JSON.stringify({ initData: tg.initData, action: 'feedback', text }) });
    if (!r.ok) throw new Error();
    const data = await r.json();
    $('feedbackStatus').textContent = data.message;
    if (data.ok) $('feedbackText').value = ''; // the text is kept if it was not sent
  } catch {
    $('feedbackStatus').textContent = t('sendFailed');
  }
  $('feedbackSend').disabled = false;
};
$('welcomeNo').onclick = () => $('welcome').close();
$('welcomeYes').onclick = () => { $('welcome').close(); startTour(); };
// any way of closing the offer (also Esc) means it has been seen
$('welcome').addEventListener('close', () => send('settings', { toured: true }));
$('tourNext').onclick = () => {
  if (step === steps.length - 1) return $('tour').close();
  step++;
  showStep();
};
$('tourBack').onclick = () => { step--; showStep(); };
$('tourSkip').onclick = () => $('tour').close();
$('tour').onclose = () => { if ($('list').querySelector('.demo')) send('list'); };
addEventListener('resize', () => { if ($('tour').open) showStep(); });
