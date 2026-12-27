// A calendar behind the date: any day that has a list can be opened from it, and past days
// show how many tasks were finished.
let calendar; // the answer of the server: { today, min, done }
let month; // the month on the screen, as the UTC time of its first day

const dayNumber = (time) => Math.round((time - Date.parse(calendar.today)) / 86400000); // 0 = today

function drawCalendar() {
  const first = new Date(month);
  const year = first.getUTCFullYear();
  const m = first.getUTCMonth();
  $('monthName').textContent = new Intl.DateTimeFormat(t('locale'), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first);
  const names = t('days').split(' '); // from Sunday; the week here starts on Monday
  const cells = [1, 2, 3, 4, 5, 6, 0].map((d) => el('span', { textContent: names[d] }));
  for (let i = (first.getUTCDay() + 6) % 7; i > 0; i--) cells.push(el('span'));
  for (let d = 1; new Date(Date.UTC(year, m, d)).getUTCMonth() === m; d++) {
    const time = Date.UTC(year, m, d);
    const day = dayNumber(time);
    const count = day < 0 ? calendar.done[new Date(time).toISOString().slice(0, 10)] : 0;
    const cell = el('button', { textContent: d, disabled: day < calendar.min || day > 365,
      className: (day === 0 ? 'now' : '') + (day === offset ? ' active' : ''),
      onclick: () => { $('calendar').close(); if (day !== offset) travel(day); } });
    if (count) cell.append(el('small', { textContent: '✓' + count }));
    cells.push(cell);
  }
  $('monthDays').replaceChildren(...cells);
  // months without any day to open are not offered
  $('monthBack').disabled = dayNumber(month) <= calendar.min;
  $('monthNext').disabled = dayNumber(Date.UTC(year, m + 1, 1)) > 365;
}

async function openCalendar() {
  try {
    const r = await fetch('/api', { method: 'POST', signal: AbortSignal.timeout?.(20000), body: JSON.stringify({ initData: tg.initData, tz, action: 'calendar' }) });
    if (!r.ok) throw new Error(r.status);
    calendar = await r.json();
  } catch { return toast(t('failed')); }
  const shown = new Date(Date.parse(calendar.today) + offset * 86400000);
  month = Date.UTC(shown.getUTCFullYear(), shown.getUTCMonth(), 1);
  drawCalendar();
  $('calendar').showModal();
}

function turnMonth(step) {
  const first = new Date(month);
  month = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + step, 1);
  drawCalendar();
}
$('monthBack').onclick = () => turnMonth(-1);
$('monthNext').onclick = () => turnMonth(1);
$('calendarToday').onclick = () => { $('calendar').close(); if (offset) travel(0); };
$('calendarClose').onclick = () => $('calendar').close();
$('today').onclick = openCalendar;

// a swipe over the calendar turns the months: to the left the next one, to the right the previous
let touched; // where the finger went down
$('calendar').addEventListener('touchstart', (e) => {
  touched = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
}, { passive: true });
$('calendar').addEventListener('touchend', (e) => {
  if (!touched) return;
  const dx = e.changedTouches[0].clientX - touched.x;
  const dy = e.changedTouches[0].clientY - touched.y;
  touched = null;
  if (Math.abs(dx) < 50 || Math.abs(dx) < 1.5 * Math.abs(dy)) return; // a tap or a scroll
  if (!$(dx < 0 ? 'monthNext' : 'monthBack').disabled) turnMonth(dx < 0 ? 1 : -1);
});
