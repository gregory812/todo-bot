// Settings window and header buttons
// widths of the first two drag zones, remembered on this device
let zoneWidth = [17, 17];
try {
  const saved = JSON.parse(localStorage.getItem('zoneWidth'));
  if (Array.isArray(saved)) zoneWidth = saved;
} catch {}
[0, 1].forEach((i) => {
  const input = $('zone' + i);
  input.value = zoneWidth[i];
  input.nextElementSibling.textContent = zoneWidth[i];
  input.oninput = () => {
    zoneWidth[i] = +input.value;
    input.nextElementSibling.textContent = input.value;
    try { localStorage.setItem('zoneWidth', JSON.stringify(zoneWidth)); } catch {}
  };
});

// the sections that were open are open again, on this device
const groups = [...document.querySelectorAll('#options details.group')];
try {
  const saved = JSON.parse(localStorage.getItem('optionGroups'));
  for (const group of groups) group.open = saved.includes(group.dataset.group);
} catch {}
for (const group of groups) {
  group.addEventListener('toggle', () => {
    try { localStorage.setItem('optionGroups', JSON.stringify(groups.filter((x) => x.open).map((x) => x.dataset.group))); } catch {}
  });
}

function fillOptions() {
  const fill = (id, items, value) => $(id).replaceChildren(...items.map(([v, label]) =>
    el('option', { value: v, textContent: label, selected: v === value })));
  // language names are written in their own language
  fill('lang', [['en', 'English'], ['ru', 'Русский'], ['uk', 'Українська']], lang);
  fill('keep', [7, 30, 90, 365, 0].map((n) => [n, n || t('all')]), keep);
  fill('backup', [[0, t('off')], [1, t('day')], [3, t('days3')], [7, t('week')], [30, t('month')]], backup);
  const hours = [[0.125, t('hours3')], [0.25, t('hours6')], [0.5, t('hours12')]];
  fill('tipEvery', [[0, t('off')], ...hours, [1, t('day')], [3, t('days3')], [7, t('week')], [30, t('month')]], tipEvery);
  fill('tipIdle', [[0, t('off')], ...hours, [1, t('day')], [3, t('days3')], [7, t('week')], [14, t('weeks2')]], tipIdle);
  $('checkStyles').replaceChildren(...CHECK_STYLES.map((name) => {
    const button = el('button', { type: 'button' });
    button.dataset.check = name;
    button.append(el('input', { type: 'checkbox', checked: true, tabIndex: -1, ariaHidden: 'true' }),
      el('span', { textContent: t(`check_${name}`) }));
    button.onclick = () => { setCheckStyle(name); send('settings', { checkStyle: name }); };
    const li = el('li');
    li.append(button);
    return li;
  }));
  setCheckStyle(checkStyle);
  fill('chatList', ['full', 'app'].map((v) => [v, t(`chatList_${v}`)]), chatList);
  fill('treeStyle', ['square', 'corner', 'round'].map((v) => [v, t(`tree_${v}`)]), treeStyle);
  fill('vibration', ['off', 'light', 'medium', 'heavy'].map((v) => [v, t(v === 'off' ? v : `vibration_${v}`)]), features.vibration);
  fill('tapMode', ['fold', 'edit'].map((v) => [v, t(`tapMode_${v}`)]), features.tapMode);
  fill('leafTap', ['edit', 'none'].map((v) => [v, t(`leafTap_${v}`)]), features.leafTap);
  $('leafTap').parentElement.hidden = features.tapMode === 'edit';
  fill('slotColor', ['hue', 'huedim', 'huefade', 'flat', 'light'].map((v) => [v, t(`slotColor_${v}`)]), features.slotColor);
  $('zoneTint').value = zoneTint;
  $('zoneTint').nextElementSibling.textContent = zoneTint;
  $('notify').checked = notify;
  const mornings = Array.from({ length: 13 }, (x, i) => `${String(6 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
  fill('digest', [['', t('off')], ...mornings.map((time) => [time, time])], digest);
  // the speaker shows whether tips arrive with a sound
  $('tipSound').textContent = tipSound ? '🔊' : '🔇';
  $('tipSound').setAttribute('aria-pressed', tipSound);
  $('tipSound').ariaLabel = $('tipSound').title = t('tipSoundOption');
  $('fold').checked = features.fold;
  $('pausedButton').checked = features.pausedButton;
  $('grip').checked = features.grip;
  $('mascot').checked = features.mascot;
  $('tapPlaces').checked = features.tapPlaces;
  $('plus').checked = features.plus;
  $('chain').checked = features.chain;
  $('backdrop').checked = features.backdrop;
  $('zones').checked = features.zones;
  // nothing to tune while the zones are off
  $('zoneTint').parentElement.hidden = $('zoneWidths').hidden = !features.zones;
}
$('lang').onchange = () => send('settings', { lang: $('lang').value });
$('digest').onchange = () => send('settings', { digest: $('digest').value });
for (const id of ['keep', 'backup', 'tipEvery', 'tipIdle']) $(id).onchange = () => send('settings', { [id]: +$(id).value });
$('zoneTint').oninput = () => { $('zoneTint').nextElementSibling.textContent = $('zoneTint').value; };
$('zoneTint').onchange = () => {
  zoneTint = +$('zoneTint').value;
  send('settings', { zoneTint });
};
for (const id of ['notify', 'fold', 'pausedButton', 'grip', 'mascot', 'backdrop', 'zones', 'chain']) $(id).onchange = () => send('settings', { [id]: $(id).checked });
// one of the two ways to add a task next to another stays on: the server turns on the second one
for (const [id, other] of [['plus', 'tapPlaces'], ['tapPlaces', 'plus']]) {
  $(id).onchange = async () => {
    const forced = !$(id).checked && !features[other];
    if (!(await send('settings', { [id]: $(id).checked }))) return;
    $(other).checked = features[other];
    if (forced) toast(t(`${other}On`), $('options'));
  };
}
$('vibration').onchange = () => {
  features.vibration = $('vibration').value;
  buzz(); // to feel the chosen strength at once
  send('settings', { vibration: features.vibration });
};
$('treeStyle').onchange = () => send('settings', { treeStyle: $('treeStyle').value });
for (const id of ['tapMode', 'leafTap', 'slotColor']) $(id).onchange = () => send('settings', { [id]: $(id).value });
$('chatList').onchange = () => {
  sentFolded = JSON.stringify([...folds.now]);
  send('settings', { chatList: $('chatList').value, folded: [...folds.now] });
};
$('timesToggle').onclick = () => { showTimes = !showTimes; saveView(); applyView(); };
$('tipSound').onclick = async () => {
  await send('settings', { tipSound: !tipSound });
  $('tipSound').textContent = tipSound ? '🔊' : '🔇';
  $('tipSound').setAttribute('aria-pressed', tipSound);
};
$('settings').onclick = () => { fillOptions(); $('options').showModal(); };
$('foldAll').onclick = () => {
  const parents = parentIds();
  const open = parents.every((id) => collapsed.has(id));
  for (const id of parents) open ? collapsed.delete(id) : collapsed.add(id);
  saveView();
  applyView();
};
$('pausedToggle').onclick = () => { hidePaused = !hidePaused; saveView(); applyView(); };
$('undoneToggle').onclick = () => { hideUndone = !hideUndone; saveView(); applyView(); };
$('optionsClose').onclick = () => $('options').close();
$('checkOpen').onclick = () => $('checkDialog').showModal();
$('checkClose').onclick = () => $('checkDialog').close();
