// Celebration effects, the mascot, the falling letters and the el() helper
// Celebration effects: the higher the task level, the bigger the show
let fx, particles = [], running = false;

function burst(x, y, count, speed, o = {}) {
  const colors = o.colors || ['#ffd93d', '#ff5d8f', '#4ecdc4', '#2eb667', '#6c8cff', '#ff8c42'];
  const color = colors[Math.floor(Math.random() * colors.length)];
  for (let i = 0; i < count; i++) {
    const angle = o.ring ? (i / count) * Math.PI * 2 : Math.random() * Math.PI * 2;
    const v = o.ring ? speed : speed * (0.3 + Math.random() * 0.7);
    particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - (o.lift || 0),
      life: 1, fade: o.fade || 0.018, size: o.size || 3, gravity: o.gravity ?? 0.08,
      color: o.mixed ? colors[i % colors.length] : color, shape: o.shape || 'dot', spin: Math.random() * 6 });
  }
  if (!running) { running = true; requestAnimationFrame(draw); }
}

function draw() {
  const g = fx.getContext('2d');
  g.clearRect(0, 0, fx.width, fx.height);
  particles = particles.filter((p) => p.life > 0);
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy; p.vy += p.gravity; p.vx *= 0.97; p.vy *= 0.97;
    p.life -= p.fade; p.spin += 0.2;
    g.globalAlpha = Math.max(p.life, 0);
    g.fillStyle = g.strokeStyle = p.color;
    g.beginPath();
    if (p.shape === 'paper') { // fluttering confetti
      g.save(); g.translate(p.x, p.y); g.rotate(p.spin);
      g.fillRect(-p.size, -p.size / 2, p.size * 2, p.size * Math.abs(Math.cos(p.spin)));
      g.restore();
    } else if (p.shape === 'bubble') {
      g.lineWidth = 2; g.arc(p.x, p.y, p.size * (2 - p.life), 0, 7); g.stroke();
    } else {
      g.arc(p.x, p.y, p.size * p.life + 0.5, 0, 7); g.fill();
    }
  }
  if (particles.length) requestAnimationFrame(draw);
  else { running = false; fx.remove(); fx = null; }
}

// the mascot lives outside the list, so redrawing the list does not interrupt it
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// What the letters of a name do when the mascot is on:
// 'dance' - they fall behind the dancing mascot, the strike comes after the dance,
//           and they fly back up when the mark is taken off
// 'uncheck' - the mark is struck at once, the letters only crumble and fade when it is taken off
const LETTERS = 'dance';

function showMascot(li, happy) {
  const { id } = li.dataset; // the row is looked up every frame: redrawing replaces it
  const left = letters?.id === id ? letters.state?.() : null; // where the letters of this row are now
  Dancer.stop();
  stopLetters();
  if (!features.mascot || calm()) return;
  if (!happy) return LETTERS === 'dance' ? raiseLetters(id, left) : dropLetters(id);
  const act = LETTERS === 'dance' ? fallBehind(id) : null;
  Dancer.show(() => {
    const box = $('list').querySelector(`li[data-id="${id}"]:not(.folded) input[type=checkbox]`);
    if (!box) return;
    const row = box.closest('li').getBoundingClientRect();
    return { text: box.closest('li').querySelector('.name'), left: box.getBoundingClientRect().right, top: row.top, bottom: row.bottom, height: row.height };
  }, act?.begin).then(() => { if (act && letters === act && !act.started) stopLetters(); }); // no dance: strike at once
}

// The letters of a name: a copy of them is laid over the name, which is hidden while they move
let letters = null; // the running movement
const NAME_BACK = [0.9, 1.4]; // 'uncheck': seconds, the wall goes and the name returns while the last letters fade
const G = 500; // px/s², the pull on a falling letter
const BOUNCE = 0.16; // seconds
const STAGGER = 0.45; // seconds between the first and the last letter that comes off or flies back
const RAISE_SPEED = 2; // how much faster the letters fly back than they fell
const fallen = new Map(); // task id -> how its letters fell, so that they fly back the same way

function stopLetters() {
  if (!letters) return;
  cancelAnimationFrame(letters.frame);
  letters.layer.remove();
  letters.name.style.color = letters.name.style.textDecorationColor = '';
  letters = null;
}

// where every visible character of the name stands now, relative to its row
function findLetters(name, row) {
  const text = name.firstChild;
  if (!text) return [];
  const parts = window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(text.data)].map((x) => x.segment) : [...text.data];
  const range = document.createRange();
  let from = 0;
  return parts.flatMap((char) => {
    range.setStart(text, from);
    range.setEnd(text, from += char.length);
    const r = range.getBoundingClientRect();
    return char.trim() && r.width ? [{ char, x: r.left - row.left, y: r.top - row.top, width: r.width, height: r.height }] : [];
  });
}

const clamp01 = (x) => Math.max(0, Math.min(x, 1));
const faded = (color, part) => `color-mix(in srgb, ${color} ${clamp01(part) * 100}%, transparent)`;
const random = (from, to) => from + Math.random() * (to - from);

// a random way of falling for every letter; "turnAt" is its place in the queue, from 0 to 1
function deal(count) {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((place) => ({ turnAt: count > 1 ? place / (count - 1) : 0, up: random(20, 70), // a small hop
    side: random(-25, 25), turn: random(40, 110) * (Math.random() < 0.5 ? -1 : 1) }));
}

// how the name and its letters look with the given classes on the row; the row is left as it was
function measure(li, name, classes) {
  const was = li.className;
  for (const [mark, on] of Object.entries(classes)) li.classList.toggle(mark, on);
  const row = li.getBoundingClientRect();
  const found = findLetters(name, row);
  const box = name.getBoundingClientRect();
  const { font, fontSize, letterSpacing, color, opacity } = getComputedStyle(name);
  const x = box.left - row.left;
  const width = Math.min(box.width, Math.max(0, ...found.map((l) => l.x + l.width)) - x + 2);
  li.className = was;
  return { found, width, font, fontSize: parseFloat(fontSize), letterSpacing, color, opacity: +opacity,
    x, y: box.top - row.top, height: box.height, row: row.height };
}

// the row, the name and its letters before anything moves; "classes" tells how the letters are to look,
// "marked" is the name with the mark on it
function scene(id, classes = { done: false }) {
  const find = () => $('list').querySelector(`li[data-id="${id}"]:not(.folded, .editing)`);
  const li = find();
  if (!li) return;
  const name = li.querySelector('.name');
  const look = measure(li, name, classes);
  if (!look.found.length) return;
  const marked = measure(li, name, { done: true, next: false });
  return { ...look, find, name, marked, mute: marked.color };
}

// how the row will look once its mark is taken off, known before the server answers
function unmarked(id) {
  if ($('list').classList.contains('view')) return { done: false }; // nothing is highlighted on other days
  const tasks = shownTasks.map((task) => {
    const done = task.id === id ? false : checking.get(task.id)?.checked ?? task.done;
    return { ...task, done, deferred: task.done && !done ? !!task.pausedUnmarked : task.deferred };
  });
  return { done: false, next: nextTask(tasks) === id, deferred: !!tasks.find((task) => task.id === id)?.deferred };
}

// a span for a letter, placed where it stands in the name; "drop" is the way down to the bottom line of the row
function makeLetter(layer, at, l, way) {
  const node = el('span', { textContent: l.char });
  Object.assign(node.style, { left: l.x - at.left + 'px', top: l.y - at.top + 'px', lineHeight: l.height + 'px' });
  layer.append(node);
  const drop = Math.max(0, at.row - l.y - l.height * 0.75);
  return { ...way, node, drop, land: (way.up + Math.sqrt(way.up * way.up + 2 * G * drop)) / G };
}

// puts a letter where it is t seconds after it has come off; the same t gives the same place in both directions
function place(f, t) {
  const air = Math.min(t, f.land);
  const bounce = clamp01((t - f.land) / BOUNCE);
  const y = t < f.land ? -f.up * t + G * t * t / 2 : f.drop - 12 * bounce * (1 - bounce);
  f.node.style.transform = `translate(${f.side * air}px, ${y}px) rotate(${f.turn * air / f.land}deg)`;
}

// it goes under the pinned header together with its row
function clipUnderHead(layer, top) {
  const head = document.querySelector('.head').getBoundingClientRect().bottom;
  layer.style.clipPath = `inset(${Math.max(0, head - top)}px -40px -40px -40px)`;
}

// 'dance': a layer exactly over the name, turned together with the wall of the mascot, with the letters,
// a wall of its own for the moments without the mascot, and the lines of the strike
function overlay(id, classes) {
  const at = scene(id, classes);
  if (!at) return;
  const layer = el('div', { className: 'letters', ariaHidden: 'true' });
  Object.assign(layer.style, { font: at.font, letterSpacing: at.letterSpacing, color: at.color,
    width: at.width + 'px', height: at.height + 'px' });
  const wall = el('i');
  Object.assign(wall.style, { left: 0, top: 0, width: '100%', height: '100%', opacity: 0 });
  wall.style.setProperty('--wall', at.width + 'px');
  layer.append(wall);
  let way = fallen.get(id);
  if (way?.text !== at.name.textContent || way.letters.length !== at.found.length) {
    way = { text: at.name.textContent, letters: deal(at.found.length) };
    fallen.set(id, way);
  }
  const falling = at.found.map((l, i) => makeLetter(layer, { left: at.x, top: at.y, row: at.row }, l, way.letters[i]));
  // one line of the strike for every line of the text
  const rows = new Map();
  for (const l of at.marked.found) { // where the text will be once it is struck
    const line = rows.get(Math.round(l.y)) || { from: l.x, to: l.x, y: l.y + l.height * 0.55 };
    line.to = l.x + l.width;
    rows.set(Math.round(l.y), line);
  }
  const thick = Math.max(1, at.marked.fontSize / 15);
  const strikes = [...rows.values()].map((line) => {
    const node = el('b');
    Object.assign(node.style, { left: line.from - at.x + 'px', top: line.y - at.y - thick / 2 + 'px',
      width: line.to - line.from + 'px', height: thick + 'px', background: at.mute, transform: 'scaleX(0)' });
    layer.append(node);
    return node;
  });
  document.body.append(layer);
  return { ...at, id, layer, wall, falling, strikes, day: offset };
}

// draws an overlay every frame until move(seconds) says that it is over
function run(act, move) {
  let start;
  const draw = (now) => {
    start ??= now;
    const current = act.find(); // redrawing replaces the row
    if (!current || offset !== act.day) return stopLetters();
    const r = current.getBoundingClientRect();
    const name = act.name = current.querySelector('.name');
    const top = r.top + act.y;
    Object.assign(act.layer.style, { left: r.left + act.x + 'px', top: top + 'px',
      transform: name.style.transform, transformOrigin: name.style.transformOrigin });
    // under the figure, and over the wall when the camera is behind them
    act.layer.style.zIndex = name.classList.contains('behind') ? 6 : 20;
    clipUnderHead(act.layer, top);
    name.style.textDecorationColor = 'transparent';
    if (move((now - start) / 1000)) stopLetters();
    else act.frame = requestAnimationFrame(draw);
  };
  draw(performance.now());
}

// the mark is put: the letters come off the wall one by one while she dances and lie on the floor;
// after the dance they fade, the name comes back and the line is drawn through it
function fallBehind(id) {
  const act = overlay(id);
  if (!act) return;
  letters = act;
  let length = 0, time = 0;
  const delay = (f) => length * (0.15 + 0.5 * f.turnAt);
  const after = () => (length ? time - length : -1); // seconds since the end of the dance
  const move = (s) => {
    time = s;
    const end = after();
    const gone = clamp01(end / 0.35);
    for (const f of act.falling) {
      place(f, length ? Math.min(Math.max(0, s - delay(f)), f.land + BOUNCE) : 0);
      f.node.style.opacity = 1 - gone;
    }
    act.wall.style.opacity = end > 0 ? 1 - gone : 0; // during the dance the wall is the mascot's own
    act.name.style.color = faded(act.mute, gone);
    for (const node of act.strikes) node.style.transform = `scaleX(${clamp01((end - 0.15) / 0.35)})`;
    return end >= 0.5;
  };
  run(act, move);
  act.begin = (seconds) => {
    if (letters !== act) return;
    length = seconds;
    act.started = true;
    cancelAnimationFrame(act.frame);
    run(act, move); // asked for after the frame of the mascot, so the wall is followed without a lag
  };
  act.state = () => ({ struck: after() > 0.15,
    times: act.falling.map((f) => (length ? Math.min(Math.max(0, time - delay(f)), f.land + BOUNCE) : 0)) });
  return act;
}

// the mark is taken off: the line is wiped off and the letters fly from the floor back to the wall,
// the last fallen one first. "left" is where they were if the dance was not over
function raiseLetters(id, left) {
  const look = unmarked(id);
  const act = overlay(id, look);
  if (!act) return;
  letters = act;
  const struck = left ? left.struck : true;
  const from = act.falling.map((f, i) => (left ? left.times[i] : f.land + BOUNCE));
  const ready = struck ? 0.3 : 0; // the line goes first
  const flight = Math.max(...act.falling.map((f, i) => (1 - f.turnAt) * STAGGER + from[i]));
  const paused = act.opacity < 1; // a paused name is pale and gray
  run(act, (seconds) => {
    const s = seconds * RAISE_SPEED;
    const since = s - ready, back = since - flight;
    const shown = struck ? clamp01(s / 0.25) : 1;
    act.falling.forEach((f, i) => {
      const t = Math.max(0, from[i] - Math.max(0, since - (1 - f.turnAt) * STAGGER));
      place(f, t);
      const home = 1 - clamp01(t / (f.land + BOUNCE)); // 0 on the floor, 1 in its place
      f.node.style.opacity = back < 0 ? shown * (1 - (1 - act.opacity) * home) : 0;
      f.node.style.filter = paused ? `grayscale(${home})` : '';
    });
    for (const node of act.strikes) node.style.transform = `scaleX(${struck ? 1 - clamp01(s / 0.2) : 0})`;
    act.wall.style.opacity = Math.min(struck ? s / 0.15 : 1, 1 - clamp01(back / 0.2));
    // the struck name melts away, and in the end the letters in their places give way to the name itself
    act.name.style.color = back >= 0 ? '' : struck ? faded(act.mute, 1 - s / 0.25) : 'transparent';
    // the name that takes over from the letters looks as they do, even if the server has not answered yet
    if (back >= 0) for (const [mark, on] of Object.entries(look)) act.name.parentElement.classList.toggle(mark, on);
    return back >= 0.2;
  });
}

// 'uncheck': the wall comes up behind the name, its letters come off one by one in random order,
// drop to the floor (the bottom line of the row) and fade
function dropLetters(id) {
  const at = scene(id);
  if (!at) return;
  const { found, name, color, width, find } = at;
  const layer = el('div', { className: 'letters', ariaHidden: 'true' });
  Object.assign(layer.style, { font: at.font, color, letterSpacing: at.letterSpacing });
  // the wall is as wide as the text itself, as behind the mascot
  const wall = el('i');
  Object.assign(wall.style, { left: at.x + 'px', top: at.y + 'px', width: width + 'px', height: at.height + 'px' });
  wall.style.setProperty('--wall', width + 'px');
  layer.append(wall);
  const ways = deal(found.length);
  const falling = found.map((l, i) => makeLetter(layer, { left: 0, top: 0, row: at.row }, l, ways[i]));
  document.body.append(layer);
  letters = { id, layer, name };

  let start;
  const draw = (now) => {
    start ??= now;
    const s = (now - start) / 1000;
    const current = find(); // redrawing replaces the row
    if (!current) return stopLetters();
    const r = current.getBoundingClientRect();
    Object.assign(layer.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    clipUnderHead(layer, r.top);
    letters.name = current.querySelector('.name');
    const back = clamp01((s - NAME_BACK[0]) / (NAME_BACK[1] - NAME_BACK[0]));
    letters.name.style.color = faded(color, back);
    wall.style.opacity = Math.min(s / 0.15, 1 - back);
    let done = back === 1;
    for (const f of falling) {
      const t = Math.max(0, s - f.turnAt * STAGGER);
      place(f, t);
      const opacity = clamp01(1 - (t - f.land - 0.2) / 0.35);
      f.node.style.opacity = opacity;
      if (opacity) done = false;
    }
    if (done) stopLetters();
    else letters.frame = requestAnimationFrame(draw);
  };
  draw(performance.now());
}

function celebrate(level, box) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!fx) {
    fx = el('canvas', { width: innerWidth, height: innerHeight });
    fx.style.cssText = 'position:fixed;inset:0;z-index:20;pointer-events:none';
    document.body.append(fx);
  }
  const r = box.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (level === 0) { // fireworks all over the screen
    if (features.vibration !== 'off') tg.HapticFeedback?.notificationOccurred('success');
    burst(x, y, 70, 9, { mixed: true, size: 4 });
    for (let i = 0; i < 7; i++) {
      setTimeout(() => {
        if (!fx) { celebrate(2, box); return; }
        const px = innerWidth * (0.15 + Math.random() * 0.7);
        const py = innerHeight * (0.12 + Math.random() * 0.45);
        burst(px, py, 60, 7, { fade: 0.014, size: 3.5 });
        burst(px, py, 24, 3, { ring: true, fade: 0.02, colors: ['#ffd93d'] });
        click(500 + Math.random() * 900, 0.12);
      }, 150 + i * 220);
    }
  } else if (level === 1) { // confetti
    burst(x, y, 90, 10, { shape: 'paper', mixed: true, size: 5, lift: 4, gravity: 0.22, fade: 0.013 });
    click(1400, 0.15);
  } else if (level === 2) { // golden ring of sparks
    const gold = { colors: ['#ffd93d', '#ffb000'] };
    burst(x, y, 28, 5, { ...gold, ring: true, gravity: 0, fade: 0.03 });
    burst(x, y, 18, 3, gold);
    click(1900, 0.12);
  } else { // small green bubbles
    burst(x, y, 10, 2.5, { shape: 'bubble', colors: ['#2eb667'], size: 4, gravity: -0.05, fade: 0.03 });
    click(2400, 0.1);
  }
}

function el(tag, props) { return Object.assign(document.createElement(tag), props); }
