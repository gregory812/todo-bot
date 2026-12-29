// Celebration effects, the mascot and the el() helper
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
  if (!happy || !features.mascot || calm()) return Dancer.stop();
  const { id } = li.dataset; // the row is looked up every frame: redrawing replaces it
  Dancer.show(() => {
    const box = $('list').querySelector(`li[data-id="${id}"]:not(.folded) input[type=checkbox]`);
    if (!box) return;
    const row = box.closest('li').getBoundingClientRect();
    return { text: box.closest('li').querySelector('.name'), left: box.getBoundingClientRect().right, top: row.top, bottom: row.bottom, height: row.height };
  });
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
