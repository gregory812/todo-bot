// Statistics screen in the Mini App
const statsAddDays = (dateStr, delta) => new Date(Date.parse(dateStr) + delta * 86400000).toISOString().slice(0, 10);
const statsDayOffset = (todayStr, dateStr) => Math.round((Date.parse(dateStr) - Date.parse(todayStr)) / 86400000);
const statsFormatDate = (dateStr) => new Intl.DateTimeFormat(t('locale'), {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
}).format(new Date(Date.parse(dateStr)));
const statsShortDate = (dateStr) => {
  const [, m, d] = dateStr.split('-');
  return `${+d}.${m}`;
};

function statsHeatLevel(count, max) {
  if (!count) return 0;
  if (max <= 1) return 4;
  const ratio = count / max;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

function renderStats(data) {
  const body = $('statsBody');
  const nodes = [];

  // 4 main KPI cards
  const kpis = el('div', { className: 'statsKpis' });
  for (const [label, value] of [
    [t('statsToday'), data.doneToday],
    [t('statsWeek'), data.week],
    [t('statsMonth'), data.month],
    [t('statsTotalShort'), data.total],
  ]) {
    const card = el('div', { className: 'statsCard' });
    card.append(el('b', { textContent: value }), el('span', { textContent: label }));
    kpis.append(card);
  }
  nodes.push(kpis);

  // Streak cards
  const streaks = el('div', { className: 'statsStreaks' });
  for (const [icon, label, value] of [
    ['🔥', t('statsStreak'), `${data.streak} ${t('daysShort')}`],
    ['🏆', t('statsBestStreak'), `${data.bestStreak} ${t('daysShort')}`],
  ]) {
    const card = el('div', { className: 'statsStreak' });
    const info = el('div');
    info.append(el('b', { textContent: value }), el('span', { textContent: label }));
    card.append(
      el('span', { className: 'statsIcon', textContent: icon, ariaHidden: 'true' }),
      info,
    );
    streaks.append(card);
  }
  nodes.push(streaks);

  // Current list snapshot
  const listRow = el('div', { className: 'statsListRow' });
  for (const [label, value] of [
    [t('statsOpenLabel'), data.list.open],
    [t('statsRepeatLabel'), data.list.repeat],
    [t('statsPausedLabel'), data.list.paused],
  ]) {
    const chip = el('div', { className: 'statsChip' });
    chip.append(el('b', { textContent: value }), el('span', { textContent: label }));
    listRow.append(chip);
  }
  nodes.push(listRow);

  if (!data.total) {
    nodes.push(el('p', { className: 'statsEmpty', textContent: t('statsNoHistory') }));
    body.replaceChildren(...nodes);
    return;
  }

  // Shared detail bar for tapped chart bars / heatmap cells
  const detail = el('div', { className: 'statsDetail', hidden: true });
  const detailText = el('span');
  const openDayBtn = el('button', { className: 'statsJump', textContent: t('statsOpenDay'), hidden: true });
  detail.append(detailText, openDayBtn);
  let selectedBtn = null;
  const selectDate = (dateStr, count, btn) => {
    selectedBtn?.classList.remove('selected');
    selectedBtn = btn;
    btn.classList.add('selected');
    detail.hidden = false;
    detailText.textContent = t('statsCompletedCount', { date: statsFormatDate(dateStr), n: count });
    const dayOff = statsDayOffset(data.today, dateStr);
    const canOpen = dayOff <= 0 && dayOff >= data.min;
    openDayBtn.hidden = !canOpen;
    if (canOpen) {
      openDayBtn.onclick = () => {
        $('statsDialog').close();
        if (dayOff !== offset) travel(dayOff);
      };
    }
  };

  // Last 14 days bar chart
  const barSection = el('section', { className: 'statsSection' });
  barSection.append(el('h3', { textContent: t('statsLast14') }));
  const bars = el('div', { className: 'statsBars' });
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const date = statsAddDays(data.today, i - 13);
    return { date, count: data.done[date] || 0 };
  });
  const max14 = Math.max(1, ...last14.map((d) => d.count));
  last14.forEach(({ date, count }, idx) => {
    const isToday = idx === 13;
    const btn = el('button', {
      type: 'button',
      className: 'statsBarCol' + (isToday ? ' today' : ''),
      title: t('statsCompletedCount', { date: statsFormatDate(date), n: count }),
      ariaLabel: t('statsCompletedCount', { date: statsFormatDate(date), n: count }),
    });
    const track = el('span', { className: 'statsBarTrack' });
    const fill = el('span', { className: 'statsBarFill' + (count ? '' : ' zero') });
    fill.style.height = count ? `${Math.max(10, Math.round((count / max14) * 100))}%` : '2px';
    track.append(fill);
    const label = el('small', { textContent: idx % 3 === 1 || isToday ? statsShortDate(date) : '' });
    btn.append(el('em', { textContent: count || '' }), track, label);
    btn.onclick = () => selectDate(date, count, btn);
    bars.append(btn);
  });
  barSection.append(bars);
  // the last seven days against the seven before them
  const diff = data.week - data.prevWeek;
  barSection.append(el('p', { className: 'statsNote',
    textContent: t(diff > 0 ? 'statsWeekMore' : diff < 0 ? 'statsWeekLess' : 'statsWeekSame', { n: data.week, diff: Math.abs(diff) }) }));
  nodes.push(barSection);

  // 12-week activity heatmap (Monday-first grid)
  const heatSection = el('section', { className: 'statsSection' });
  heatSection.append(el('h3', { textContent: t('statsHeatmap') }));
  const heatWrap = el('div', { className: 'statsHeatWrap' });
  const dayNames = t('days').split(' ');
  const heatLabels = el('div', { className: 'statsHeatLabels' });
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    heatLabels.append(el('span', { textContent: d === 1 || d === 3 || d === 5 || d === 0 ? dayNames[d] : '' }));
  }
  const heatGrid = el('div', { className: 'statsHeatGrid' });
  const todayUtc = new Date(Date.parse(data.today));
  const todayRow = (todayUtc.getUTCDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  const totalWeeks = 12;
  const startDate = statsAddDays(data.today, -((totalWeeks - 1) * 7 + todayRow));
  const cells = [];
  let heatMax = 0;
  for (let i = 0; i < totalWeeks * 7; i++) {
    const date = statsAddDays(startDate, i);
    const future = date > data.today;
    const count = future ? 0 : (data.done[date] || 0);
    if (count > heatMax) heatMax = count;
    cells.push({ date, count, future });
  }
  for (const { date, count, future } of cells) {
    if (future) {
      heatGrid.append(el('span', { className: 'statsHeatCell future' }));
      continue;
    }
    const level = statsHeatLevel(count, heatMax);
    const cell = el('button', {
      type: 'button',
      className: `statsHeatCell lv${level}` + (date === data.today ? ' today' : ''),
      title: t('statsCompletedCount', { date: statsFormatDate(date), n: count }),
      ariaLabel: t('statsCompletedCount', { date: statsFormatDate(date), n: count }),
    });
    cell.onclick = () => selectDate(date, count, cell);
    heatGrid.append(cell);
  }
  heatWrap.append(heatLabels, heatGrid);
  heatSection.append(heatWrap, detail);
  nodes.push(heatSection);

  // Productivity by weekday
  const weekSection = el('section', { className: 'statsSection' });
  weekSection.append(el('h3', { textContent: t('statsByWeekday') }));
  const weekBars = el('div', { className: 'statsWeekBars' });
  const maxWd = Math.max(1, ...data.weekdays);
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const count = data.weekdays[d];
    const row = el('div', { className: 'statsWeekRow' + (d === data.bestWeekday ? ' best' : '') });
    const barTrack = el('span', { className: 'statsWeekTrack' });
    const barFill = el('span', { className: 'statsWeekFill' });
    barFill.style.width = `${Math.round((count / maxWd) * 100)}%`;
    barTrack.append(barFill);
    row.append(
      el('span', { className: 'statsWeekDay', textContent: dayNames[d] }),
      barTrack,
      el('b', { className: 'statsWeekNum', textContent: count }),
    );
    weekBars.append(row);
  }
  weekSection.append(weekBars);
  nodes.push(weekSection);

  // Hours of the day in which tasks are checked off
  const maxHour = Math.max(...data.hours);
  if (maxHour) {
    const section = el('section', { className: 'statsSection' });
    const chart = el('div', { className: 'statsBars statsHours' });
    const clock = (h) => `${String(h % 24).padStart(2, '0')}:00`;
    data.hours.forEach((count, h) => {
      const col = el('span', { className: 'statsBarCol', title: `${clock(h)}–${clock(h + 1)}: ${count}` });
      const track = el('span', { className: 'statsBarTrack' });
      const fill = el('span', { className: 'statsBarFill' + (count ? '' : ' zero') });
      fill.style.height = count ? `${Math.max(6, Math.round((count / maxHour) * 100))}%` : '2px';
      track.append(fill);
      col.append(track, el('small', { textContent: h % 6 ? '' : h }));
      chart.append(col);
    });
    const best = data.hours.indexOf(maxHour);
    section.append(el('h3', { textContent: t('statsByHour') }), chart,
      el('p', { className: 'statsNote', textContent: t('statsBestHour', { from: clock(best), to: clock(best + 1) }) }));
    nodes.push(section);
  }

  // Repeating tasks done most often
  if (data.habits.length) {
    const section = el('section', { className: 'statsSection' });
    section.append(el('h3', { textContent: t('statsHabits') }));
    for (const { name, count } of data.habits) {
      const row = el('div', { className: 'statsHabit' });
      row.append(el('span', { textContent: name }), el('b', { textContent: `×${count}` }));
      section.append(row);
    }
    nodes.push(section);
  }

  // Additional summary numbers
  const summary = el('section', { className: 'statsSection statsSummary' });
  summary.append(el('h3', { textContent: t('statsSummary') }));
  const rows = [
    [t('statsActiveLabel'), data.activeDays],
    [t('statsAvgLabel'), data.average],
  ];
  if (data.best) {
    rows.unshift([t('statsBestDayLabel'), `${data.best.date.split('-').reverse().join('.')} — ${data.best.count}`]);
  }
  for (const [label, value] of rows) {
    const line = el('div', { className: 'statsLine' });
    line.append(el('span', { textContent: label }), el('b', { textContent: value }));
    summary.append(line);
  }
  nodes.push(summary);

  body.replaceChildren(...nodes);
}

async function openStats() {
  const body = $('statsBody');
  body.replaceChildren(el('p', { className: 'statsEmpty', textContent: t('loading') }));
  $('statsDialog').showModal();
  try {
    const r = await fetch('/api', {
      method: 'POST',
      signal: AbortSignal.timeout?.(20000),
      body: JSON.stringify({ initData: tg.initData, tz, action: 'stats' }),
    });
    if (!r.ok) throw new Error(r.status);
    renderStats(await r.json());
  } catch {
    body.replaceChildren(el('p', { className: 'statsEmpty', textContent: t('failed') }));
  }
}

$('statsOpen').onclick = openStats;
$('statsClose').onclick = () => $('statsDialog').close();
