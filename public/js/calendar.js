// A calendar behind the date: any day that has a list can be opened from it, and past days
// show how many tasks were finished.
let calendar; // the answer of the server: { today, min, done }
let month; // the month on the screen, as the UTC time of its first day

const dayNumber = (time) => Math.round((time - Date.parse(calendar.today)) / 86400000); // 0 = today

// the weekday names and days of the month that starts at "start"
function monthCells(start) {
  const first = new Date(start);
  const year = first.getUTCFullYear();
  const m = first.getUTCMonth();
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
  return cells;
}

function drawCalendar() {
  const first = new Date(month);
  const year = first.getUTCFullYear();
  const m = first.getUTCMonth();
  $('monthName').textContent = new Intl.DateTimeFormat(t('locale'), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first);
  $('monthDays').replaceChildren(...monthCells(month));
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

// A swipe over the calendar turns the months: the days follow the finger and the neighbour
// month comes into sight. To the left is the next one, to the right the previous.
let touched; // the touch being followed: { x, y, at, following }
let beside; // the neighbour month drawn next to the days: { side, grid } (side 1 = the previous one)
let turning = false;
const monthAt = (step) => {
  const first = new Date(month);
  return Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + step, 1);
};
const noMonth = (dx) => $(dx > 0 ? 'monthBack' : 'monthNext').disabled;
function dropMonth() {
  beside?.grid.remove();
  beside = null;
}
function slideMonth(dx, ms = 0) {
  const width = $('monthDays').offsetWidth;
  const side = Math.sign(dx);
  if (side && !noMonth(dx) && beside?.side !== side) {
    dropMonth();
    const grid = el('div', { className: 'monthGrid beside', inert: true });
    grid.replaceChildren(...monthCells(monthAt(-side)));
    grid.style.top = $('monthDays').offsetTop + 'px';
    $('monthView').append(grid);
    beside = { side, grid };
  }
  for (const [grid, x] of [[$('monthDays'), dx], [beside?.grid, dx - (beside?.side || 0) * width]]) {
    if (!grid) continue;
    grid.style.transition = ms ? `transform ${ms}ms ease-out` : 'none';
    grid.style.transform = x ? `translateX(${x}px)` : '';
  }
  return new Promise((done) => setTimeout(done, ms));
}
async function backMonth() {
  touched = null;
  await slideMonth(0, 160);
  if (!touched) dropMonth();
}
$('calendar').addEventListener('touchstart', (e) => {
  if (e.touches.length > 1 || turning) { if (!turning) backMonth(); return; }
  dropMonth();
  touched = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp, following: false };
}, { passive: true });
$('calendar').addEventListener('touchmove', (e) => {
  if (!touched) return;
  const dx = e.touches[0].clientX - touched.x;
  const dy = e.touches[0].clientY - touched.y;
  if (!touched.following) { // the first noticeable movement tells a swipe from a scroll
    if (Math.hypot(dx, dy) < 10) return;
    if (Math.abs(dx) < 1.5 * Math.abs(dy)) { touched = null; return; }
    touched.following = true;
  }
  slideMonth(noMonth(dx) ? dx / 4 : dx); // where there is no month the days resist
}, { passive: true });
$('calendar').addEventListener('touchend', async (e) => {
  if (!touched?.following) { touched = null; return; }
  const dx = e.changedTouches[0].clientX - touched.x;
  const width = $('monthDays').offsetWidth;
  const enough = Math.abs(dx) > width * 0.3 || (Math.abs(dx) > 50 && e.timeStamp - touched.at < 300);
  if (!enough || noMonth(dx)) return backMonth();
  touched = null;
  turning = true;
  await slideMonth(Math.sign(dx) * width, calm() ? 0 : 160);
  turnMonth(dx < 0 ? 1 : -1);
  slideMonth(0);
  dropMonth();
  turning = false;
});
$('calendar').addEventListener('touchcancel', backMonth);
