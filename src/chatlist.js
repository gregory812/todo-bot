// The task list as a chat message
const { formatter } = require('../dates');
const { isDone, pausedIds } = require('../tasks');
const { useZone, currentZone, today, tr } = require('./users');
const { list } = require('./list');

// characters per line in the chat list; lower a value if lines still wrap on that device
const PHONE_WIDTH = 30;
const PC_WIDTH = 60;

// splits text by words; "used" is the room already taken on the first line
function wrap(text, width, used = 0) {
  const max = Math.max(width, 12);
  const lines = [''];
  for (let word of text.split(/\s+/).filter(Boolean)) {
    for (;;) {
      const room = max - (lines.length === 1 ? used : 0);
      const line = lines.at(-1);
      const joined = line ? `${line} ${word}` : word;
      if (joined.length <= room) { lines[lines.length - 1] = joined; break; }
      if (line) { lines.push(''); continue; }
      lines[lines.length - 1] = word.slice(0, room); // a very long word is cut
      word = word.slice(room);
      lines.push('');
    }
  }
  return lines;
}

// The list as text; a long one is split into several messages
function textList(user, width = PHONE_WIDTH) {
  useZone(user);
  const escape = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const date = formatter(tr(user)('locale'), { timeZone: currentZone(), weekday: 'short', day: 'numeric', month: 'long' })
    .format(new Date());
  const header = `<b>${date[0].toUpperCase() + date.slice(1)}</b>\n\n`;
  const parts = [''];
  const tasks = list(user);
  const day = today();
  const paused = pausedIds(tasks, day);
  const open = (t) => !isDone(t, day) && !paused.has(t.id);

  // next task (shown in bold), same as in the Mini App
  let n = tasks.findIndex(open);
  for (let j = n + 1; n >= 0 && j < tasks.length && tasks[j].level > tasks[n].level; j++) {
    if (open(tasks[j])) n = j;
  }

  const shown = []; // for each level: whether the task on it made it into the list
  const rows = [];
  tasks.forEach((t, i) => {
    const visible = t.done_on >= day ? isDone(t, day) || open(t) : open(t);
    shown.length = t.level;
    shown[t.level] = visible;
    if (!visible) return;
    const depth = shown.slice(0, t.level).filter(Boolean).length;
    const done = isDone(t, day);
    // wrap the name by hand, because Telegram has no hanging indent
    const stamp = t.time ? t.time.length + 3 : 0;
    const pieces = wrap(t.name, width - depth * 5, stamp).map((piece) => {
      const text = escape(piece);
      if (done) return `<s>${text}</s>`;
      return i === n ? `<b><u>${text}</u></b>` : text;
    });
    // a done task is fully struck through; Telegram cannot strike monospace text, so it is not used
    if (t.time) pieces[0] = done ? `<s>[${t.time}] </s>${pieces[0]}` : `[<code>${t.time}</code>] ${pieces[0]}`;
    rows.push({ depth, mark: done ? '✅' : i === n ? '👉' : '▫️', pieces });
  });
  // tree lines: go bottom-up to know whether there are siblings below on each level
  const below = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const { depth } = rows[i];
    let prefix = '';
    for (let d = 1; d < depth; d++) prefix += below[d] ? '│\u2003' : '\u2003\u2003';
    // continuation lines keep the tree lines and start where the text starts
    // a task with subtasks also gets a line leading down to them
    const hasChild = rows[i + 1]?.depth > depth;
    const own = depth ? `\u2002${prefix}${below[depth] ? '│\u2003' : '\u2003\u2003'}` : (hasChild ? '\u2002' : '');
    const next = own + (hasChild ? '│\u2002' : '\u2003\u2002');
    if (depth) prefix = `\u2002${prefix}${below[depth] ? '├' : '└'} `;
    const { mark, pieces } = rows[i];
    rows[i].text = `${prefix}${mark} ${pieces.join(`\n${next}`)}\n`;
    below[depth] = true;
    below.length = depth + 1;
  }
  for (const { text } of rows) {
    if (parts.at(-1).length + text.length > 3500) parts.push('');
    parts[parts.length - 1] += text;
  }
  parts[0] = header + (parts[0] || tr(user)('nothingToday'));
  return parts;
}

module.exports = { PHONE_WIDTH, PC_WIDTH, textList };
