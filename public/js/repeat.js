// Task window: repetition, date and time
// icon: circular arrows with the period, date and time
function repeatIcon(task) {
  if (!task.daily && !task.date && !task.time) { // sliders: "configure"
    return '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 9h11M24 9h3M5 16h3M16 16h11M5 23h13M26 23h1"/>'
      + '<circle cx="20" cy="9" r="3"/><circle cx="12" cy="16" r="3"/><circle cx="22" cy="23" r="3"/></svg>';
  }
  const text = (value, y, cls = '') => `<text class="${cls}" x="16" y="${y}">${value}</text>`;
  const svg = (body, height = 32) =>
    `<svg viewBox="0 0 32 ${height}" style="height:${height - 4}px" aria-hidden="true">${body}</svg>`;
  if (task.date) {
    // today and tomorrow by the device's calendar are written as three letters instead of the date
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
    const near = ['dayToday', 'dayTomorrow'][(Date.parse(task.date) - Date.parse(today)) / 86400000];
    if (near) {
      const word = t(near);
      return svg(`<text class="near" x="16" y="20">${word}</text>`
        + (task.time ? text(task.time, 36, 'time') : ''), task.time ? 40 : 32);
    }
    const [, month, day] = task.date.split('-').map(Number);
    return svg(text(day, 14, 'day') + text(t('months').split(' ')[month - 1], 24, 'month')
      + (task.time ? text(task.time, 36, 'time') : ''), task.time ? 40 : 32);
  }
  if (!task.daily && task.time) return svg(text(task.time, 20, 'time'));
  const days = (task.weekdays || []).map((d) => t('days').split(' ')[d]);
  let lines = days.length > 2 ? [days[0], '+' + (days.length - 1)] : days;
  if (!days.length && task.daily) lines = [task.every || 1];
  if (task.monthdays) { // the first day of the month and how many more, marked as monthly
    const [first, ...more] = task.monthdays;
    lines = [first + (more.length ? '+' + more.length : ''), t('monthShort')];
  }
  const label = lines.map((x, i) => (lines.length > 1 ? text(x, 15 + i * 8, 'small') : text(x, 20))).join('');
  const arrows = '<path d="M4 13A12.5 12.5 0 0 1 26 8M26 2v6h-6M28 19A12.5 12.5 0 0 1 6 24M6 30v-6h6"/>';
  // the sector of the remaining wait lies under the arrows and the period
  const sector = task.cooldown ? '<path class="cool"/>' : '';
  return svg(sector + arrows + label + (task.time ? text(task.time, 41, 'time') : ''), task.time ? 43 : 32);
}
// The part of the wait that has passed, from 0 to 1, in the user's time zone
function passed({ from, to }) {
  const parts = {};
  const format = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' });
  for (const x of format.formatToParts(new Date())) parts[x.type] = +x.value;
  const now = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute);
  return Math.min(Math.max((now - Date.parse(from)) / (Date.parse(to) - Date.parse(from)), 0), 1);
}
// like a reloading skill in a game: the shaded sector gets smaller clockwise
function drawCooldown(button) {
  const part = passed(button.wait);
  const angle = part * 2 * Math.PI;
  const d = part >= 1 ? '' : part <= 0.001 ? 'M16 6a10 10 0 1 1 0 20a10 10 0 1 1 0-20z'
    : `M16 16L${16 + 10 * Math.sin(angle)} ${16 - 10 * Math.cos(angle)}A10 10 0 ${part < 0.5 ? 1 : 0} 1 16 6z`;
  button.querySelector('.cool')?.setAttribute('d', d);
}
setInterval(() => document.querySelectorAll('.repeat.cooling').forEach(drawCooldown), 60000);
let repeated;
async function saveFields() {
  const name = $('fullName').value.trim();
  const note = $('fullNote').value;
  if (name && (name !== repeated.name || note !== (repeated.note || ''))) await rename(repeated, name, note);
  const early = +$('early').value;
  if (early !== (repeated.early || 0)) await send('early', { id: repeated.id, early });
}
async function setRepeat(value) {
  $('repeat').close();
  await saveFields();
  send('repeat', { id: repeated.id, ...value });
}
function openRepeat(task) {
  repeated = task;
  $('saveTemplate').hidden = offset !== 0;
  const label = t(task.deferred ? 'resume' : 'postpone');
  Object.assign($('defer'), { title: label, ariaLabel: label,
    innerHTML: task.deferred ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>' });
  const act = async (action) => { $('repeat').close(); await saveFields(); send(action, { id: task.id }); };
  $('defer').onclick = () => act('defer');
  $('remove').onclick = () => removeTask(task.id, () => $('repeat').close());
  // the edits are sent without waiting: the places are shown at once
  $('moveTask').onclick = () => { $('repeat').close(); saveFields(); openMove(task.id); };
  $('fullName').value = task.name;
  $('fullNote').value = task.note || '';
  $('every').replaceChildren(...[1, 2, 3, 4, 5, 6, 7].map((n) => el('button', {
    textContent: n, onclick: () => setRepeat({ every: n }),
    className: task.daily && !task.weekdays && !task.monthdays && (task.every || 1) === n ? 'active' : '',
  })));
  // several weekdays can be selected and are saved with the "Done" button
  const selected = new Set(task.weekdays || []);
  $('week').replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map((d) => {
    const button = el('button', { textContent: t('days').split(' ')[d], className: selected.has(d) ? 'active' : '' });
    button.onclick = () => {
      if (!selected.delete(d)) selected.add(d);
      button.classList.toggle('active', selected.has(d));
      click(1600);
    };
    return button;
  }));
  // days of the month: counted from the start or, with the switch, from the end
  const dates = new Set(task.monthdays || []);
  const fillMonth = () => {
    const sign = $('fromEnd').checked ? -1 : 1;
    $('monthdays').replaceChildren(...Array.from({ length: 31 }, (x, i) => {
      const n = (i + 1) * sign;
      const button = el('button', { type: 'button', textContent: n, className: dates.has(n) ? 'active' : '' });
      button.onclick = () => {
        if (!dates.delete(n)) dates.add(n);
        button.classList.toggle('active', dates.has(n));
        // weekdays and days of the month replace each other
        selected.clear();
        for (const b of $('week').children) b.classList.remove('active');
        click(1600);
      };
      return button;
    }));
  };
  $('fromEnd').checked = !!task.monthdays && task.monthdays.every((n) => n < 0);
  $('fromEnd').onchange = fillMonth;
  $('monthBox').open = !!task.monthdays;
  fillMonth();
  for (const b of $('week').children) {
    const toggle = b.onclick;
    b.onclick = () => { dates.clear(); fillMonth(); toggle(); };
  }
  // "Done" saves the name and description, and the chosen days if they were changed
  const chosen = () => [...selected].sort().join() + '/' + [...dates].sort().join();
  const initial = chosen();
  $('saveDays').onclick = () => {
    if (selected.size && chosen() !== initial) return setRepeat({ weekdays: [...selected] });
    if (dates.size && chosen() !== initial) return setRepeat({ monthdays: [...dates] });
    $('repeat').close();
    saveFields();
  };
  const now = new Date();
  $('date').min = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $('date').value = task.date || '';
  $('time').value = task.time || '';
  $('early').replaceChildren(...[0, 10, 60, 1440].map((n) => el('option', {
    value: n, textContent: t(n ? `before${n}` : 'off'), selected: n === (task.early || 0) })));
  $('saveDate').onclick = async () => {
    const date = $('date').value;
    const time = $('time').value;
    if (date && date !== task.date && date < $('date').min) return $('date').focus();
    if (!date && !time && !task.date && !task.time) return $('date').focus();
    $('repeat').close();
    await saveFields();
    send('schedule', { id: task.id, date, time });
  };
  $('dateTitle').textContent = t(offset > 0 ? 'time' : 'dateTime'); // a future day has only the time
  $('repeat').classList.toggle('onlyDelete', offset > 0);
  $('repeat').classList.toggle('limited', offset > 0 && !task.editable);
  // not a text field, not even for a moment: the keyboard would flash or cover the settings.
  // An opening window focuses its first field by itself, so the fields are inert meanwhile.
  const fields = [$('fullName'), $('fullNote')];
  for (const field of fields) field.inert = true;
  $('repeat').showModal();
  $('repeat').focus();
  for (const field of fields) field.inert = false;
  fitName($('fullName'));
  fitNote($('fullNote'));
}
$('noRepeat').onclick = () => setRepeat({});
$('repeatClose').onclick = () => $('repeat').close();

// task name and description
let edited;
