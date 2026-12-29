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
function showMascot(li, happy) {
  Dancer.stop();
  stopLetters();
  if (!features.mascot || calm()) return;
  const { id } = li.dataset; // the row is looked up every frame: redrawing replaces it
  if (!happy) return dropLetters(id);
  Dancer.show(() => {
    const box = $('list').querySelector(`li[data-id="${id}"]:not(.folded) input[type=checkbox]`);
    if (!box) return;
    const row = box.closest('li').getBoundingClientRect();
    return { text: box.closest('li').querySelector('.name'), left: box.getBoundingClientRect().right, top: row.top, bottom: row.bottom, height: row.height };
  });
}

// The same scene without the mascot, for a mark that is taken off: the wall comes up behind the name,
// its letters come off one by one in random order, drop to the floor (the bottom line of the row) and fade
let letters = null; // the running fall
const NAME_BACK = [0.9, 1.4]; // seconds: the wall goes and the name returns while the last letters fade

function stopLetters() {
  if (!letters) return;
  cancelAnimationFrame(letters.frame);
  letters.layer.remove();
  letters.name.style.color = '';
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

function dropLetters(id) {
  const find = () => $('list').querySelector(`li[data-id="${id}"]:not(.folded, .editing)`);
  const li = find();
  if (!li) return;
  const name = li.querySelector('.name');
  const row = li.getBoundingClientRect();
  const found = findLetters(name, row);
  if (!found.length) return;
  const { font, color, letterSpacing } = getComputedStyle(name);
  const layer = el('div', { className: 'letters', ariaHidden: 'true' });
  Object.assign(layer.style, { font, color, letterSpacing });
  // the wall is as wide as the text itself, as behind the mascot
  const box = name.getBoundingClientRect();
  const wall = el('i');
  const width = Math.min(box.width, Math.max(...found.map((l) => l.x + l.width)) - (box.left - row.left) + 2);
  Object.assign(wall.style, { left: box.left - row.left + 'px', top: box.top - row.top + 'px', width: width + 'px', height: box.height + 'px' });
  wall.style.setProperty('--wall', width + 'px');
  layer.append(wall);

  const order = found.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const G = 500; // px/s²
  const random = (from, to) => from + Math.random() * (to - from);
  const falling = found.map((l, i) => {
    const node = el('span', { textContent: l.char });
    Object.assign(node.style, { left: l.x + 'px', top: l.y + 'px', lineHeight: l.height + 'px' });
    layer.append(node);
    const up = random(20, 70); // a small hop as the letter comes off
    const drop = Math.max(0, row.height - l.y - l.height * 0.75); // down to the bottom line
    return { node, up, drop,
      delay: found.length > 1 ? order[i] / (found.length - 1) * 0.45 : 0,
      land: (up + Math.sqrt(up * up + 2 * G * drop)) / G,
      side: random(-25, 25), turn: random(40, 110) * (Math.random() < 0.5 ? -1 : 1) };
  });
  document.body.append(layer);
  letters = { layer, name };

  let start;
  const draw = (now) => {
    start ??= now;
    const s = (now - start) / 1000;
    const current = find(); // redrawing replaces the row
    if (!current) return stopLetters();
    const r = current.getBoundingClientRect();
    Object.assign(layer.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    // it goes under the pinned header together with its row
    const head = document.querySelector('.head').getBoundingClientRect().bottom;
    layer.style.clipPath = `inset(${Math.max(0, head - r.top)}px -40px -20px -40px)`;
    letters.name = current.querySelector('.name');
    const back = Math.max(0, Math.min((s - NAME_BACK[0]) / (NAME_BACK[1] - NAME_BACK[0]), 1));
    letters.name.style.color = `color-mix(in srgb, ${color} ${back * 100}%, transparent)`;
    wall.style.opacity = Math.min(s / 0.15, 1 - back);
    let done = back === 1;
    for (const f of falling) {
      const t = Math.max(0, s - f.delay);
      const air = Math.min(t, f.land);
      const bounce = Math.max(0, Math.min((t - f.land) / 0.16, 1));
      const y = t < f.land ? -f.up * t + G * t * t / 2 : f.drop - 12 * bounce * (1 - bounce);
      f.node.style.transform = `translate(${f.side * air}px, ${y}px) rotate(${f.turn * air / f.land}deg)`;
      const opacity = Math.max(0, Math.min(1 - (t - f.land - 0.2) / 0.35, 1));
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
    tg.HapticFeedback?.notificationOccurred('success');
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
